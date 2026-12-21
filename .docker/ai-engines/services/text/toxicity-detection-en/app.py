"""
HuggingFace Toxicity Detection Service

This module provides a FastAPI-based service for running HuggingFace toxicity detection.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Union

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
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
MODEL_NAME = os.getenv("MODEL_NAME", "unitary/toxic-bert")
MODEL_REVISION = os.getenv("MODEL_REVISION", "4d6c22e74ba2fdd26bc4f7238f50766b045a0d94")


class ToxicityRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts to check for toxicity")
    params: Dict[str, Any] = Field(default_factory=dict, description="Additional parameters for the model")


class ToxicityResponse(BaseModel):
    result: Any = Field(..., description="The toxicity detection result")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def load_toxicity_pipeline() -> Any:
    cache_key = "toxicity-detection-en"
    if cache_key not in TASK_CACHE:
        logger.info("Loading toxicity-detection-en pipeline...")
        TASK_CACHE[cache_key] = pipeline(
            task="text-classification",
            model=MODEL_NAME,
            revision=MODEL_REVISION,
        )
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_toxicity_pipeline)
    except Exception:
        logger.exception("Failed to load toxicity-detection-en pipeline")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Toxicity Detection Service",
    description="API for HuggingFace toxicity detection",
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

router = APIRouter(prefix="/text-toxicity-detection-en")


def _infer(inputs: List[str], top_k: int) -> List[Any]:
    _, batch_size = worker_common.get_gate_limits()
    order, sorted_inputs = worker_common.prepare_batch_inputs(inputs)
    result = load_toxicity_pipeline()(sorted_inputs, top_k=top_k, batch_size=batch_size)
    return worker_common.restore_batch_order(list(result), order)


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ToxicityResponse)
async def run_toxicity_detection(request: Union[ToxicityRequest, Dict[str, Any]]) -> ToxicityResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                request = ToxicityRequest(**request)
            input_data = request.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            top_k = request.params.get("top_k", 1)
            result = await asyncio.to_thread(_infer, inputs, top_k)
            return ToxicityResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Toxicity detection service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the toxicity-detection-en pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_toxicity_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
