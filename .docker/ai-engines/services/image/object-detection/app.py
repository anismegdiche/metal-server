"""
HuggingFace Object Detection Service

This module provides a FastAPI-based service for running object detection (RT-DETR).
"""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from PIL import Image
from pydantic import BaseModel, Field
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
MODEL_NAME = os.getenv("MODEL_NAME", "PekingU/rtdetr_r18vd")
MODEL_REVISION = os.getenv("MODEL_REVISION", "ac77a11ff0170a41b771c03264987f8ce2b0d753")


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load object-detection model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Object Detection Service",
    description="API for object detection (RT-DETR)",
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

router = APIRouter(prefix="/image-object-detection")


class ObjectDetectionRequest(BaseModel):
    input_data: str = Field(..., description="Base64-encoded image data")
    model: Optional[str] = None
    parameters: Optional[Dict[str, Any]] = None


class ObjectDetectionResponse(BaseModel):
    result: Any


def process_item(item: Any) -> Any:
    """Convert tensors and NumPy types to native Python types for JSON serialization."""
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    if hasattr(item, "tolist"):
        return item.tolist()
    if hasattr(item, "item"):
        try:
            return item.item()
        except Exception:
            return item
    return item


def load_pipeline() -> Any:
    """Load and cache the object detection pipeline."""
    cache_key = "object-detection"
    if cache_key not in TASK_CACHE:
        logger.info("Loading object-detection pipeline (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = pipeline(task="object-detection", model=MODEL_NAME, revision=MODEL_REVISION)
        logger.info("Object-detection pipeline loaded successfully.")
    return TASK_CACHE[cache_key]


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ObjectDetectionResponse)
async def run(request: ObjectDetectionRequest) -> ObjectDetectionResponse:
    """Run object detection on the provided image data."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                image_data = base64.b64decode(request.input_data)
                image = Image.open(io.BytesIO(image_data)).convert("RGB")
                pipe = load_pipeline()
                params = {} if request.parameters is None else dict(request.parameters)
                result = await asyncio.to_thread(pipe, image, **params)
                return ObjectDetectionResponse(result=process_item(result))
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing object detection: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing object detection",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Object Detection utility")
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
