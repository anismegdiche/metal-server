"""
HuggingFace Summarization Service

This module provides a FastAPI-based service for running summarization.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple, Union

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field, ValidationError, root_validator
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
MODEL_NAME = os.getenv("MODEL_NAME", "sshleifer/distilbart-cnn-12-6")
MODEL_REVISION = os.getenv("MODEL_REVISION", "a4f8f3ea906ed274767e9906dbaede7531d660ff")

# distilbart-cnn-12-6 generation defaults, used when the request gives no length
DEFAULT_MAX_LENGTH = int(os.getenv("DEFAULT_MAX_LENGTH", "142"))
DEFAULT_MIN_LENGTH = int(os.getenv("DEFAULT_MIN_LENGTH", "56"))
# lengths capped to the input are rounded down to this step so similar texts still batch together
LENGTH_BUCKET = 8


class SummarizationParams(BaseModel):
    """Lengths are in tokens. Accepts `max_length` / `min_length` and the plan spelling `max-length` / `min-length`."""

    class Config:  # pydantic v1 (pinned < 2)
        allow_population_by_field_name = True

    max_length: Optional[int] = Field(None, ge=1, alias="max-length", description="Maximum summary length")
    min_length: Optional[int] = Field(None, ge=0, alias="min-length", description="Minimum summary length")

    @root_validator(skip_on_failure=True)
    def _check_range(cls, values: Dict[str, Any]) -> Dict[str, Any]:
        max_len, min_len = values.get("max_length"), values.get("min_length")
        if max_len is not None and min_len is not None and min_len > max_len:
            raise ValueError("min_length must be <= max_length")
        return values


class SummarizationRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts to summarize")
    params: Optional[SummarizationParams] = None


class SummarizationResponse(BaseModel):
    result: Any = Field(..., description="The summarization result")


def process_item(item: Any) -> Any:
    # the model's summary_text usually starts with a space (and may end with one)
    if isinstance(item, str):
        return item.strip()
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def load_summarization_pipeline() -> Any:
    cache_key = "summarization-en"
    if cache_key not in TASK_CACHE:
        logger.info("Loading summarization-en pipeline (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = pipeline(
            task="summarization",
            model=MODEL_NAME,
            revision=MODEL_REVISION,
        )
        logger.info("Summarization pipeline loaded successfully.")
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_summarization_pipeline)
    except Exception:
        logger.exception("Failed to load summarization-en pipeline")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Summarization Service",
    description="API for HuggingFace summarization",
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

router = APIRouter(prefix="/text-summarization-en")


def _lengths(input_tokens: int, params: SummarizationParams) -> Tuple[int, int]:
    """(max_length, min_length) for one text: never longer than the text itself.

    Without an explicit max the summary targets half the input, as transformers suggests.
    """
    if params.max_length is not None:
        max_len = params.max_length
    else:
        max_len = min(DEFAULT_MAX_LENGTH, input_tokens // 2)
    if max_len > input_tokens:
        max_len = input_tokens
    if max_len < (params.max_length or DEFAULT_MAX_LENGTH):
        # capped by the input: bucket it so texts of similar size share a batch
        max_len = max(LENGTH_BUCKET, max_len - max_len % LENGTH_BUCKET)
        max_len = min(max_len, input_tokens)
    max_len = max(1, max_len)

    min_len = params.min_length if params.min_length is not None else min(DEFAULT_MIN_LENGTH, max_len // 2)
    return max_len, min(min_len, max_len)


def _infer(inputs: List[str], params: SummarizationParams) -> List[Any]:
    _, batch_size = worker_common.get_gate_limits()
    pipe = load_summarization_pipeline()

    # one pipeline call per (max, min) pair: generation lengths apply to the whole batch
    token_counts = [len(pipe.tokenizer(text, truncation=True)["input_ids"]) for text in inputs]
    groups: Dict[Tuple[int, int], List[int]] = {}
    for index, count in enumerate(token_counts):
        groups.setdefault(_lengths(count, params), []).append(index)

    results: List[Any] = [None] * len(inputs)
    for (max_len, min_len), indexes in groups.items():
        indexes.sort(key=lambda i: token_counts[i])
        outputs = pipe(
            [inputs[i] for i in indexes],
            batch_size=batch_size,
            max_length=max_len,
            min_length=min_len,
            truncation=True,
        )
        for index, output in zip(indexes, outputs):
            results[index] = output
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=SummarizationResponse)
async def run_summarization(request: Union[SummarizationRequest, Dict[str, Any]]) -> SummarizationResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                try:
                    request = SummarizationRequest(**request)
                except ValidationError as e:
                    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=e.errors()) from e
            input_data = request.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            result = await asyncio.to_thread(_infer, inputs, request.params or SummarizationParams())
            return SummarizationResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Summarization service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the summarization-en pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_summarization_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)

