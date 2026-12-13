"""
Text Embedding Service

This module provides a FastAPI-based service computing multilingual sentence embeddings
(sentence-transformers, 384 dimensions) for one text or a batch of texts.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sentence_transformers import SentenceTransformer

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
# Set (and pre-downloaded) by the model-sentence-transformers image
MODEL_NAME = os.getenv("MODEL_NAME", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
# Maximum number of texts accepted in one request
MAX_INPUTS = int(os.getenv("MAX_INPUTS", "1024"))
# Decimals kept in the returned vectors (keeps payloads small)
ROUND_DECIMALS = int(os.getenv("ROUND_DECIMALS", "6"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_model)
    except Exception:
        logger.exception("Failed to load embedding model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Text Embedding Service",
    description="API for multilingual sentence embeddings (sentence-transformers)",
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

router = APIRouter(prefix="/text-embedding")


class EmbeddingRequest(BaseModel):
    input_data: Any = Field(..., description="A text or a list of texts")
    params: Optional[Dict[str, Any]] = Field(None, description="{ normalize?: bool (default true) }")


class EmbeddingResponse(BaseModel):
    result: Any = Field(..., description="One embedding (list of floats) per input, aligned with the inputs")


def load_model() -> SentenceTransformer:
    """Load and cache the sentence-transformers model."""
    cache_key = "embedding"
    if cache_key not in TASK_CACHE:
        logger.info("Loading sentence-transformers model for embedding (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = SentenceTransformer(MODEL_NAME)
        logger.info("Embedding model loaded successfully.")
    return TASK_CACHE[cache_key]


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def resolve_inputs(input_data: Any) -> List[str]:
    """Normalize input_data to a non-empty list of strings."""
    if isinstance(input_data, str):
        return [input_data]
    if isinstance(input_data, list):
        if not input_data:
            raise _unprocessable("input_data must not be an empty list")
        if len(input_data) > MAX_INPUTS:
            raise _unprocessable(f"input_data accepts at most {MAX_INPUTS} texts")
        for i, item in enumerate(input_data):
            if not isinstance(item, str):
                raise _unprocessable(f"input_data[{i}] must be a string")
        return list(input_data)
    raise _unprocessable("input_data must be a string or a list of strings")


def resolve_params(params: Optional[Dict[str, Any]]) -> bool:
    """Return the normalize flag."""
    params = params or {}
    normalize = params.get("normalize", True)
    if normalize is None:
        normalize = True
    if not isinstance(normalize, bool):
        raise _unprocessable("params.normalize must be a boolean")
    return normalize


def embed(texts: List[str], normalize: bool) -> List[List[float]]:
    model = load_model()
    _, batch_size = worker_common.get_gate_limits()
    vectors = model.encode(
        texts,
        batch_size=batch_size,
        convert_to_numpy=True,
        normalize_embeddings=normalize,
        show_progress_bar=False,
    )
    return np.round(vectors.astype(np.float64), ROUND_DECIMALS).tolist()


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=EmbeddingResponse)
async def run(request: EmbeddingRequest) -> EmbeddingResponse:
    """Compute one embedding per input text."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    texts = resolve_inputs(request.input_data)
    normalize = resolve_params(request.params)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(embed, texts, normalize)
                return EmbeddingResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing embedding: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing embedding",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Text embedding utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the model and exit")
    args = parser.parse_args()

    if args.load_pipe:
        worker_common.apply_torch_threads()
        try:
            load_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
