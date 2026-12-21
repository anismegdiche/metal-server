"""
HuggingFace Sentiment Analysis Service
"""
from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Union

from fastapi import FastAPI, HTTPException, status, APIRouter
from fastapi.responses import PlainTextResponse
from fastapi.middleware.cors import CORSMiddleware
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
MODEL_NAME = os.getenv("MODEL_NAME", "lxyuan/distilbert-base-multilingual-cased-sentiments-student")
MODEL_REVISION = os.getenv("MODEL_REVISION", "cf991100d706c13c0a080c097134c05b7f436c45")
_pipe = None


def _load_pipe_sync() -> None:
    global _pipe
    if _pipe is None:
        logger.info("Loading text-classification pipeline...")
        _pipe = pipeline(task="text-classification", model=MODEL_NAME, revision=MODEL_REVISION)
    TASK_CACHE["sentiment-analysis-xx"] = _pipe


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    await asyncio.to_thread(_load_pipe_sync)
    app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Sentiment Analysis Service",
    description="API for HuggingFace sentiment analysis",
    version="1.0.0",
    lifespan=lifespan,
)
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "*").split(",")
ALLOWED_ORIGINS = [origin.strip() for origin in ALLOWED_ORIGINS if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
)

router = APIRouter(prefix="/text-sentiment-analysis-xx")


class SentimentRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts")


class SentimentResponse(BaseModel):
    result: Any = Field(..., description="The sentiment analysis result")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def _infer(inputs: List[str]) -> List[Any]:
    assert _pipe is not None
    _, batch_size = worker_common.get_gate_limits()
    order, sorted_inputs = worker_common.prepare_batch_inputs(inputs)
    out = _pipe(sorted_inputs, batch_size=batch_size)
    return worker_common.restore_batch_order(list(out), order)


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=SentimentResponse)
async def run_sentiment_analysis(request: Union[SentimentRequest, Dict[str, Any]]) -> SentimentResponse:
    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                req = SentimentRequest(**request)
            else:
                req = request
            input_data = req.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            if isinstance(input_data, str):
                inputs = [input_data]
            else:
                inputs = list(input_data)
            result = await asyncio.to_thread(_infer, inputs)
            return SentimentResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Sentiment Analysis utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()
    if args.load_pipe:
        try:
            _load_pipe_sync()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
