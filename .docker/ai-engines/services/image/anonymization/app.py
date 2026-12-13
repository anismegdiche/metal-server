"""
Image Anonymization Service

This module provides a FastAPI-based service detecting faces with OpenCV YuNet (cv2.FaceDetectorYN)
and anonymizing them (blur / pixelate / fill). Returns the anonymized image (base64) and the faces found.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Literal, Optional, Tuple

import cv2
import numpy as np
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field, ValidationError

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
# Downloaded at build time (opencv_zoo, MIT)
MODEL_PATH = os.getenv("MODEL_PATH", "/data/models/yunet/face_detection_yunet_2023mar.onnx")
# Faces are detected on a copy whose longest side is at most DETECT_MAX_SIDE px; boxes are mapped back.
DETECT_MAX_SIDE = int(os.getenv("DETECT_MAX_SIDE", "1600"))
# Fraction of the face width/height added on EACH side before anonymizing (hair, ears, chin).
BOX_EXPAND = float(os.getenv("BOX_EXPAND", "0.15"))
NMS_THRESHOLD = float(os.getenv("NMS_THRESHOLD", "0.3"))
JPEG_QUALITY = int(os.getenv("JPEG_QUALITY", "92"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load YuNet face detector")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Image Anonymization Service",
    description="API for face anonymization (OpenCV YuNet face detection + blur/pixelate/fill)",
    version="1.0.0",
    lifespan=lifespan,
)

ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "*").split(",")
ALLOWED_ORIGINS = [origin.strip() for origin in ALLOWED_ORIGINS if origin.strip()]
ALLOWED_METHODS = os.getenv("ALLOWED_METHODS", "*").split(",")
ALLOWED_METHODS = [method.strip() for method in ALLOWED_METHODS if method.strip()]
ALLOWED_HEADERS = os.getenv("ALLOWED_HEADERS", "*").split(",")
ALLOWED_HEADERS = [header.strip() for header in ALLOWED_HEADERS if header.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=ALLOWED_METHODS,
    allow_headers=ALLOWED_HEADERS,
)

router = APIRouter(prefix="/image-anonymization")


class AnonymizationParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    method: Literal["blur", "pixelate", "fill"] = "blur"
    threshold: float = Field(0.6, ge=0.0, le=1.0, description="Minimum face detection score")
    format: Optional[Literal["jpeg", "png"]] = Field(
        None, description="Output format (default: same as input when jpeg/png, else jpeg)"
    )


class AnonymizationRequest(BaseModel):
    input_data: str = Field(..., description="Base64-encoded image data")
    params: Optional[Dict[str, Any]] = None


class AnonymizationResponse(BaseModel):
    result: Any


def _validation_detail(e: ValidationError) -> str:
    return "; ".join(
        f"params.{'.'.join(str(p) for p in err['loc'])}: {err['msg']}" if err["loc"] else err["msg"]
        for err in e.errors()
    )


def parse_params(raw: Optional[Dict[str, Any]]) -> AnonymizationParams:
    try:
        return AnonymizationParams(**(raw or {}))
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=_validation_detail(e))


def decode_image(data: str) -> Tuple[Image.Image, Optional[str]]:
    """Decode a base64 (optionally data-URL) string; returns the upright image and its source format."""
    if data.startswith("data:") and "," in data:
        data = data.split(",", 1)[1]
    try:
        raw = base64.b64decode(data, validate=False)
        image = Image.open(io.BytesIO(raw))
        source_format = (image.format or "").lower() or None
        image = ImageOps.exif_transpose(image)
        image.load()
        return image, source_format
    except (binascii.Error, ValueError, UnidentifiedImageError, OSError) as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"input_data is not a valid base64-encoded image: {e}",
        )


def load_pipeline() -> Any:
    """Load and cache the YuNet face detector."""
    cache_key = "face-detector"
    if cache_key not in TASK_CACHE:
        logger.info("Loading YuNet face detector (model=%s)...", MODEL_PATH)
        if not os.path.isfile(MODEL_PATH):
            raise FileNotFoundError(MODEL_PATH)
        TASK_CACHE[cache_key] = cv2.FaceDetectorYN.create(MODEL_PATH, "", (320, 320), 0.6, NMS_THRESHOLD, 5000)
        logger.info("YuNet face detector loaded successfully.")
    return TASK_CACHE[cache_key]


def detect_faces(bgr: np.ndarray, threshold: float) -> List[Dict[str, Any]]:
    height, width = bgr.shape[:2]
    scale = min(1.0, DETECT_MAX_SIDE / float(max(height, width)))
    small = bgr
    if scale < 1.0:
        small = cv2.resize(bgr, (max(1, round(width * scale)), max(1, round(height * scale))), interpolation=cv2.INTER_AREA)

    detector = load_pipeline()
    detector.setInputSize((small.shape[1], small.shape[0]))
    detector.setScoreThreshold(float(threshold))
    _, detections = detector.detect(small)

    faces: List[Dict[str, Any]] = []
    if detections is None:
        return faces
    for det in detections:
        x, y, w, h = (float(v) / scale for v in det[:4])
        score = float(det[-1])
        if score < threshold or w <= 0 or h <= 0:
            continue
        faces.append(
            {
                "score": round(score, 4),
                "box": {
                    "xmin": int(max(0, np.floor(x))),
                    "ymin": int(max(0, np.floor(y))),
                    "xmax": int(min(width, np.ceil(x + w))),
                    "ymax": int(min(height, np.ceil(y + h))),
                },
            }
        )
    faces.sort(key=lambda f: f["score"], reverse=True)
    return faces


def _expand(box: Dict[str, int], width: int, height: int) -> Tuple[int, int, int, int]:
    bw, bh = box["xmax"] - box["xmin"], box["ymax"] - box["ymin"]
    dx, dy = int(round(bw * BOX_EXPAND)), int(round(bh * BOX_EXPAND))
    return (
        max(0, box["xmin"] - dx),
        max(0, box["ymin"] - dy),
        min(width, box["xmax"] + dx),
        min(height, box["ymax"] + dy),
    )


def anonymize_region(img: np.ndarray, x0: int, y0: int, x1: int, y1: int, method: str) -> None:
    roi = img[y0:y1, x0:x1]
    rh, rw = roi.shape[:2]
    if rh < 2 or rw < 2:
        return
    if method == "fill":
        roi[:] = 0
    elif method == "pixelate":
        blocks = 8  # ~8 blocks across the longest side: identity is not recoverable
        sw = max(1, round(rw * blocks / max(rw, rh)))
        sh = max(1, round(rh * blocks / max(rw, rh)))
        tiny = cv2.resize(roi, (sw, sh), interpolation=cv2.INTER_AREA)
        roi[:] = cv2.resize(tiny, (rw, rh), interpolation=cv2.INTER_NEAREST)
    else:
        # Strong blur proportional to the face size (downscale + gaussian, cheap even on big faces)
        sigma = max(rw, rh) / 6.0
        tiny = cv2.resize(roi, (max(1, rw // 4), max(1, rh // 4)), interpolation=cv2.INTER_AREA)
        tiny = cv2.GaussianBlur(tiny, (0, 0), sigmaX=max(1.0, sigma / 4.0))
        roi[:] = cv2.GaussianBlur(cv2.resize(tiny, (rw, rh), interpolation=cv2.INTER_LINEAR), (0, 0), 3)


def anonymize(image: Image.Image, source_format: Optional[str], params: AnonymizationParams) -> Dict[str, Any]:
    out_format = params.format or (source_format if source_format in ("jpeg", "png") else "jpeg")

    alpha: Optional[Image.Image] = None
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        alpha = rgba.getchannel("A")
        rgb = rgba.convert("RGB")
    else:
        rgb = image.convert("RGB")

    bgr = cv2.cvtColor(np.asarray(rgb), cv2.COLOR_RGB2BGR)
    height, width = bgr.shape[:2]
    faces = detect_faces(bgr, params.threshold)
    for face in faces:
        anonymize_region(bgr, *_expand(face["box"], width, height), params.method)

    result_image = Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
    buffer = io.BytesIO()
    if out_format == "png":
        if alpha is not None:
            result_image.putalpha(alpha)
        result_image.save(buffer, format="PNG", compress_level=6)
    else:
        result_image.save(buffer, format="JPEG", quality=JPEG_QUALITY)
    return {"image": base64.b64encode(buffer.getvalue()).decode("ascii"), "faces": faces}


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=AnonymizationResponse)
async def run(request: AnonymizationRequest) -> AnonymizationResponse:
    """Detect and anonymize the faces of one image."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    params = parse_params(request.params)
    image, source_format = decode_image(request.input_data)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(anonymize, image, source_format, params)
                return AnonymizationResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing image anonymization: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing image anonymization",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Image Anonymization utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the face detector and exit")
    args = parser.parse_args()

    if args.load_pipe:
        try:
            load_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
