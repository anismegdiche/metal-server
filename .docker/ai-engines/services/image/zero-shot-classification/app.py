"""
Image Zero-Shot Classification Service

This module provides a FastAPI-based service scoring an image against free-form candidate labels
(any language) with a multilingual SigLIP model (zero-shot-image-classification pipeline).
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from transformers import pipeline

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
MODEL_NAME = os.getenv("MODEL_NAME", "google/siglip-base-patch16-256-multilingual")
MODEL_REVISION = os.getenv("MODEL_REVISION", "8952a4eafcde3cb7ab46b1dd629b33f8784ca9c6")
# SigLIP was trained on (lowercased) web captions: a short caption-like template works best.
DEFAULT_TEMPLATE = os.getenv("DEFAULT_TEMPLATE", "a photo of {}.")
MAX_LABELS = int(os.getenv("MAX_LABELS", "100"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load zero-shot-image-classification model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Image Zero-Shot Classification Service",
    description="API for zero-shot image classification with free-form (multilingual) labels",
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

router = APIRouter(prefix="/image-zero-shot-classification")


class ZeroShotParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    labels: List[str] = Field(..., min_length=1, description="Candidate labels (any language)")
    template: Optional[str] = Field(None, description="Hypothesis template containing '{}'")

    @field_validator("labels")
    @classmethod
    def _check_labels(cls, labels: List[str]) -> List[str]:
        cleaned = [label.strip() for label in labels]
        if any(not label for label in cleaned):
            raise ValueError("labels must be non-empty strings")
        if len(cleaned) > MAX_LABELS:
            raise ValueError(f"at most {MAX_LABELS} labels are allowed")
        # De-duplicate while keeping the caller's order
        return list(dict.fromkeys(cleaned))

    @field_validator("template")
    @classmethod
    def _check_template(cls, template: Optional[str]) -> Optional[str]:
        if template is not None and "{}" not in template:
            raise ValueError("template must contain the '{}' placeholder")
        return template


class ZeroShotRequest(BaseModel):
    input_data: str = Field(..., description="Base64-encoded image data")
    params: Optional[Dict[str, Any]] = None


class ZeroShotResponse(BaseModel):
    result: Any


def _validation_detail(e: ValidationError) -> str:
    return "; ".join(
        f"params.{'.'.join(str(p) for p in err['loc'])}: {err['msg']}" if err["loc"] else err["msg"]
        for err in e.errors()
    )


def parse_params(raw: Optional[Dict[str, Any]]) -> ZeroShotParams:
    try:
        return ZeroShotParams(**(raw or {}))
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=_validation_detail(e))


def decode_image(data: str) -> Image.Image:
    """Decode a base64 (optionally data-URL) string into an RGB PIL image."""
    if data.startswith("data:") and "," in data:
        data = data.split(",", 1)[1]
    try:
        raw = base64.b64decode(data, validate=False)
        image = Image.open(io.BytesIO(raw))
        image = ImageOps.exif_transpose(image)
        return image.convert("RGB")
    except (binascii.Error, ValueError, UnidentifiedImageError, OSError) as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"input_data is not a valid base64-encoded image: {e}",
        )


def load_pipeline() -> Any:
    """Load and cache the zero-shot image classification pipeline."""
    cache_key = "zero-shot-image-classification"
    if cache_key not in TASK_CACHE:
        logger.info("Loading zero-shot-image-classification pipeline (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = pipeline(
            task="zero-shot-image-classification", model=MODEL_NAME, revision=MODEL_REVISION
        )
        logger.info("Zero-shot-image-classification pipeline loaded successfully.")
    return TASK_CACHE[cache_key]


def classify(image: Image.Image, params: ZeroShotParams) -> List[Dict[str, Any]]:
    pipe = load_pipeline()
    template = params.template or DEFAULT_TEMPLATE
    # SigLIP text towers are trained on lowercased captions: score lowercased hypotheses,
    # but report the labels exactly as the caller sent them.
    hypotheses = {label.lower(): label for label in params.labels}
    if len(hypotheses) != len(params.labels):
        hypotheses = {label: label for label in params.labels}
    outputs = pipe(image, candidate_labels=list(hypotheses.keys()), hypothesis_template=template)
    result = [{"label": hypotheses[o["label"]], "score": float(o["score"])} for o in outputs]
    result.sort(key=lambda r: r["score"], reverse=True)
    return result


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ZeroShotResponse)
async def run(request: ZeroShotRequest) -> ZeroShotResponse:
    """Score one image against the candidate labels (independent sigmoid scores, sorted desc)."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    params = parse_params(request.params)
    image = decode_image(request.input_data)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(classify, image, params)
                return ZeroShotResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing zero-shot image classification: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing zero-shot image classification",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Image Zero-Shot Classification utility")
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
