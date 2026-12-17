"""
HuggingFace Token Classification Service

This module provides a FastAPI-based service for running HuggingFace token classification (e.g., NER).
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Union

import numpy as np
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
MODEL_NAME = os.getenv("MODEL_NAME", "Babelscape/wikineural-multilingual-ner")
MODEL_REVISION = os.getenv("MODEL_REVISION", "bed6ee7a45d2827b6c90a4fd7983f0241ae0a5c1")


class TokenClassificationRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts for token classification")
    params: Dict[str, Any] = Field(default_factory=dict, description="Additional parameters for the model")


class TokenClassificationResponse(BaseModel):
    result: Any = Field(..., description="The token classification result")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    if isinstance(item, (np.integer, np.floating)):
        return item.item()
    return item


def load_token_classification_pipeline(aggregation_strategy: str = "simple") -> Any:
    cache_key = f"token-classification-{aggregation_strategy}"
    if cache_key not in TASK_CACHE:
        logger.info(
            "Loading token-classification pipeline with Babelscape's multilingual NER model "
            f"(aggregation: {aggregation_strategy})..."
        )
        TASK_CACHE[cache_key] = pipeline(
            task="token-classification",
            model=MODEL_NAME,
            revision=MODEL_REVISION,
            aggregation_strategy=aggregation_strategy,
        )
    return TASK_CACHE[cache_key]


def _load_runtime_sync() -> None:
    for strategy in ("simple", "none"):
        load_token_classification_pipeline(strategy)


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(_load_runtime_sync)
    except Exception:
        logger.exception("Failed to load token-classification pipelines")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Token Classification Service",
    description="API for HuggingFace token classification (e.g., NER)",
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

router = APIRouter(prefix="/text-ner")


def _infer(inputs: List[str], aggregation_strategy: str) -> List[Any]:
    _, batch_size = worker_common.get_gate_limits()
    order, sorted_inputs = worker_common.prepare_batch_inputs(inputs)
    result = load_token_classification_pipeline(aggregation_strategy)(sorted_inputs, batch_size=batch_size)
    return worker_common.restore_batch_order(list(result), order)


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=TokenClassificationResponse)
async def run_token_classification(request: Union[TokenClassificationRequest, Dict[str, Any]]) -> TokenClassificationResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                request = TokenClassificationRequest(**request)
            input_data = request.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            aggregation_strategy = "simple" if request.params.get("grouped", False) else "none"
            result = await asyncio.to_thread(_infer, inputs, aggregation_strategy)
            return TokenClassificationResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Token classification service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the token-classification pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            _load_runtime_sync()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
