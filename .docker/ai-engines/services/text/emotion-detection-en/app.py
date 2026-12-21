"""
HuggingFace Emotion Detection Service

This module provides a FastAPI-based service for running HuggingFace emotion detection.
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
MODEL_NAME = os.getenv("MODEL_NAME", "bhadresh-savani/distilbert-base-uncased-emotion")
MODEL_REVISION = os.getenv("MODEL_REVISION", "98864ce5bb9cb58a41e882e62f1d8e55173b5ac6")


class TextTaskRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts")


class TaskResponse(BaseModel):
    result: Any = Field(..., description="The processed result from the task")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def load_emotion_model() -> Any:
    cache_key = "emotion-detection-en"
    if cache_key not in TASK_CACHE:
        try:
            logger.info("Loading emotion-detection-en model...")
            TASK_CACHE[cache_key] = pipeline(
                task="text-classification",
                model=MODEL_NAME,
                revision=MODEL_REVISION,
            )
        except Exception as e:
            logger.error(f"Failed to load model: {str(e)}", exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to load model: {str(e)}",
            )
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_emotion_model)
    except Exception:
        logger.exception("Failed to load emotion-detection-en model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Emotion Detection Service",
    description="API for running HuggingFace emotion detection",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

router = APIRouter(prefix="/text-emotion-detection-en")


def _infer(inputs: List[str]) -> List[Any]:
    _, batch_size = worker_common.get_gate_limits()
    order, sorted_inputs = worker_common.prepare_batch_inputs(inputs)
    result = load_emotion_model()(sorted_inputs, batch_size=batch_size)
    return worker_common.restore_batch_order(list(result), order)


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=TaskResponse)
async def run_emotion_detection(request: Union[TextTaskRequest, Dict[str, Any]]) -> TaskResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                request = TextTaskRequest(**request)
            input_data = request.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            result = await asyncio.to_thread(_infer, inputs)
            return TaskResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Emotion detection service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the emotion detection pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_emotion_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
