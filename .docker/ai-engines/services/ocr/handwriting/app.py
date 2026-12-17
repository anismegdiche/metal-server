"""
OCR Handwriting Service

This module provides a FastAPI-based service for handwritten text recognition.
TrOCR (microsoft/trocr-base-handwritten) reads ONE text line, so the page is first segmented into lines
with OpenCV (illumination normalization -> binarization -> horizontal projection profile), then every line
crop is recognized (batched) and the lines are joined top-to-bottom with "\\n".
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
import torch
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field
from transformers import TrOCRProcessor, VisionEncoderDecoderModel

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
MODEL_NAME = os.getenv("MODEL_NAME", "microsoft/trocr-base-handwritten")
MODEL_REVISION = os.getenv("MODEL_REVISION", "eaacaf452b06415df8f10bb6fad3a4c11e609406")
# Segmentation runs on a copy whose longest side is at most SEG_MAX_SIDE px; boxes are mapped back.
SEG_MAX_SIDE = int(os.getenv("SEG_MAX_SIDE", "2000"))
MAX_LINES = int(os.getenv("MAX_LINES", "200"))
MAX_NEW_TOKENS = int(os.getenv("MAX_NEW_TOKENS", "96"))
NUM_BEAMS = int(os.getenv("NUM_BEAMS", "3"))
LINE_BATCH_SIZE = int(os.getenv("LINE_BATCH_SIZE", "8"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load handwriting OCR model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="OCR Handwriting Service",
    description="API for handwritten text recognition (line segmentation + TrOCR)",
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

router = APIRouter(prefix="/ocr-handwriting")


class HandwritingRequest(BaseModel):
    input_data: str = Field(..., description="Base64-encoded image data")
    params: Optional[Dict[str, Any]] = None


class HandwritingResponse(BaseModel):
    result: Any


def decode_image(data: str) -> Image.Image:
    """Decode a base64 (optionally data-URL) string into an upright RGB PIL image."""
    if data.startswith("data:") and "," in data:
        data = data.split(",", 1)[1]
    try:
        raw = base64.b64decode(data, validate=False)
        image = Image.open(io.BytesIO(raw))
        image = ImageOps.exif_transpose(image)
        if image.mode in ("RGBA", "LA", "P"):
            rgba = image.convert("RGBA")
            background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            image = Image.alpha_composite(background, rgba)
        return image.convert("RGB")
    except (binascii.Error, ValueError, UnidentifiedImageError, OSError) as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"input_data is not a valid base64-encoded image: {e}",
        )


def load_pipeline() -> Tuple[Any, Any]:
    """Load and cache the TrOCR processor + model."""
    cache_key = "handwriting"
    if cache_key not in TASK_CACHE:
        logger.info("Loading handwriting OCR model (model=%s)...", MODEL_NAME)
        processor = TrOCRProcessor.from_pretrained(MODEL_NAME, revision=MODEL_REVISION)
        model = VisionEncoderDecoderModel.from_pretrained(MODEL_NAME, revision=MODEL_REVISION)
        model.eval()
        TASK_CACHE[cache_key] = (processor, model)
        logger.info("Handwriting OCR model loaded successfully.")
    return TASK_CACHE[cache_key]


# ---------------------------------------------------------------------------
# Line segmentation
# ---------------------------------------------------------------------------


def _binarize(gray: np.ndarray) -> np.ndarray:
    """Ink = 255, background = 0. Normalizes uneven lighting (photos of paper) before Otsu."""
    h, w = gray.shape
    k = max(15, (min(h, w) // 25) | 1)
    background = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    norm = cv2.divide(gray, background, scale=255)
    norm = cv2.GaussianBlur(norm, (3, 3), 0)
    _, binary = cv2.threshold(norm, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    # A nearly white page makes Otsu pick a noise threshold: require a real contrast with the paper
    binary[norm > 235] = 0

    # Drop specks (dust, JPEG noise, paper texture)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    min_area = max(4, int(h * w * 0.000005))
    keep = np.zeros(n, dtype=bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= min_area
    # Remove long thin page borders / ruling lines spanning most of the width
    keep[1:] &= ~((stats[1:, cv2.CC_STAT_WIDTH] > 0.9 * w) & (stats[1:, cv2.CC_STAT_HEIGHT] < 0.02 * h))
    return np.where(keep[labels], 255, 0).astype(np.uint8)


def _runs(mask: np.ndarray) -> List[Tuple[int, int]]:
    """[start, end) runs of True values."""
    runs: List[Tuple[int, int]] = []
    start = None
    for i, v in enumerate(mask):
        if v and start is None:
            start = i
        elif not v and start is not None:
            runs.append((start, i))
            start = None
    if start is not None:
        runs.append((start, len(mask)))
    return runs


def _split_tall_band(profile: np.ndarray, y0: int, y1: int, line_h: float) -> List[Tuple[int, int]]:
    """Split a band holding several touching lines at the profile minima."""
    pieces = int(round((y1 - y0) / line_h))
    if pieces < 2:
        return [(y0, y1)]
    cuts = [y0]
    for i in range(1, pieces):
        expected = y0 + i * (y1 - y0) / pieces
        lo, hi = int(expected - line_h * 0.35), int(expected + line_h * 0.35)
        lo, hi = max(cuts[-1] + 1, lo), min(y1 - 1, hi)
        if hi <= lo:
            continue
        cuts.append(lo + int(np.argmin(profile[lo:hi])))
    cuts.append(y1)
    return [(a, b) for a, b in zip(cuts[:-1], cuts[1:]) if b - a > 2]


def segment_lines(rgb: np.ndarray) -> List[Tuple[int, int, int, int]]:
    """Return text-line boxes (xmin, ymin, xmax, ymax) in original image coordinates, top-to-bottom."""
    height, width = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    scale = min(1.0, SEG_MAX_SIDE / float(max(height, width)))
    if scale < 1.0:
        gray = cv2.resize(gray, (max(1, round(width * scale)), max(1, round(height * scale))), interpolation=cv2.INTER_AREA)
    binary = _binarize(gray)
    h, w = binary.shape

    profile = (binary > 0).sum(axis=1).astype(np.float32)
    if profile.max() <= 0:
        return []
    window = max(3, h // 200)
    smooth = np.convolve(profile, np.ones(window, dtype=np.float32) / window, mode="same")
    bands = _runs(smooth > max(1.0, 0.03 * float(smooth.max())))
    if not bands:
        return []

    # Typical line height from the larger bands (ignores i-dots / accents / punctuation bands)
    heights = np.array([b - a for a, b in bands], dtype=np.float32)
    line_h = float(np.median(heights[heights >= 0.5 * heights.max()]))

    # Main bands (real lines): merge those separated by a tiny gap (broken strokes)
    main: List[List[int]] = []
    small: List[Tuple[int, int]] = []
    for a, b in bands:
        if (b - a) < 0.35 * line_h:
            small.append((a, b))
        elif main and a - main[-1][1] < 0.2 * line_h:
            main[-1][1] = b
        else:
            main.append([a, b])
    # Small bands (i-dots, accents, cut descenders) go to the NEAREST main band, or are dropped as noise
    for a, b in small:
        best, best_gap = None, None
        for band in main:
            gap = max(band[0] - b, a - band[1], 0)
            if best_gap is None or gap < best_gap:
                best, best_gap = band, gap
        if best is not None and best_gap is not None and best_gap < 0.6 * line_h:
            best[0], best[1] = min(best[0], a), max(best[1], b)
    final: List[Tuple[int, int]] = [(a, b) for a, b in main]

    lines: List[Tuple[int, int]] = []
    for a, b in final:
        if (b - a) > 1.7 * line_h:
            lines.extend(_split_tall_band(smooth, a, b, line_h))
        else:
            lines.append((a, b))

    boxes: List[Tuple[int, int, int, int]] = []
    for a, b in lines:
        if (b - a) < 0.3 * line_h:  # isolated noise band
            continue
        cols = np.where((binary[a:b] > 0).sum(axis=0) > 0)[0]
        if cols.size == 0:
            continue
        pad_y = int(round((b - a) * 0.15))
        pad_x = int(round((b - a) * 0.3))
        x0, x1 = max(0, int(cols[0]) - pad_x), min(w, int(cols[-1]) + 1 + pad_x)
        y0, y1 = max(0, a - pad_y), min(h, b + pad_y)
        boxes.append(
            (
                int(x0 / scale),
                int(y0 / scale),
                min(width, int(np.ceil(x1 / scale))),
                min(height, int(np.ceil(y1 / scale))),
            )
        )
        if len(boxes) >= MAX_LINES:
            break
    return boxes


# ---------------------------------------------------------------------------
# Recognition
# ---------------------------------------------------------------------------


def recognize(image: Image.Image) -> Dict[str, Any]:
    processor, model = load_pipeline()
    rgb = np.asarray(image)
    boxes = segment_lines(rgb)
    texts: List[str] = []
    for start in range(0, len(boxes), max(1, LINE_BATCH_SIZE)):
        chunk = boxes[start : start + max(1, LINE_BATCH_SIZE)]
        crops = [image.crop(box) for box in chunk]
        pixel_values = processor(images=crops, return_tensors="pt").pixel_values
        with torch.inference_mode():
            generated = model.generate(pixel_values, max_new_tokens=MAX_NEW_TOKENS, num_beams=max(1, NUM_BEAMS))
        texts.extend(t.strip() for t in processor.batch_decode(generated, skip_special_tokens=True))

    lines = [
        {"text": text, "box": {"xmin": box[0], "ymin": box[1], "xmax": box[2], "ymax": box[3]}}
        for text, box in zip(texts, boxes)
        if text
    ]
    return {"text": "\n".join(line["text"] for line in lines), "lines": lines}


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=HandwritingResponse)
async def run(request: HandwritingRequest) -> HandwritingResponse:
    """Recognize the handwritten text of one image (English)."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    if request.params:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"ocr-handwriting accepts no params (got: {', '.join(sorted(request.params))})",
        )
    image = decode_image(request.input_data)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(recognize, image)
                return HandwritingResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing handwriting OCR: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing handwriting OCR",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Handwriting OCR utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the pipeline and exit")
    args = parser.parse_args()

    if args.load_pipe:
        worker_common.apply_torch_threads()
        try:
            load_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
