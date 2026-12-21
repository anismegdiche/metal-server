"""
Text Few-Shot Classification Service

This module provides a FastAPI-based service classifying texts by their nearest labelled
examples (multilingual sentence-transformers embeddings + cosine similarity, no training).
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
from collections import OrderedDict
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple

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
MODEL_REVISION = os.getenv("MODEL_REVISION", "e8f8c211226b894fcb81acc59f3b34ba3efd5f42")
# Maximum number of texts to classify in one request
MAX_INPUTS = int(os.getenv("MAX_INPUTS", "1024"))
# Maximum number of labelled examples (all labels together) in one request
MAX_EXAMPLES = int(os.getenv("MAX_EXAMPLES", "2000"))
# Number of distinct example sets whose embeddings are kept in memory (LRU)
EXAMPLES_CACHE_SIZE = int(os.getenv("EXAMPLES_CACHE_SIZE", "32"))
# Per-label score: "max" = best matching example (default), "top2" = mean of the 2 best examples
AGGREGATION = os.getenv("FEW_SHOT_AGGREGATION", "max").strip().lower()
SCORE_DECIMALS = 4

# hash(examples) -> (labels, example embeddings [n, dim], label index per example [n])
EXAMPLES_CACHE: "OrderedDict[str, Tuple[List[str], np.ndarray, np.ndarray]]" = OrderedDict()


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_model)
    except Exception:
        logger.exception("Failed to load few-shot classification model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Text Few-Shot Classification Service",
    description="API for few-shot text classification by nearest labelled examples (sentence-transformers)",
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

router = APIRouter(prefix="/text-few-shot-classification-xx")


class FewShotRequest(BaseModel):
    input_data: Any = Field(..., description="A text or a list of texts")
    params: Optional[Dict[str, Any]] = Field(
        None, description='{ examples: { "<label>": [str, ...] }, threshold?: float 0-1 }'
    )


class FewShotResponse(BaseModel):
    result: Any = Field(..., description="One { label, score, scores } per input, aligned with the inputs")


def load_model() -> SentenceTransformer:
    """Load and cache the sentence-transformers model."""
    cache_key = "few-shot-classification-xx"
    if cache_key not in TASK_CACHE:
        logger.info("Loading sentence-transformers model for few-shot classification (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = SentenceTransformer(MODEL_NAME, revision=MODEL_REVISION)
        logger.info("Few-shot classification model loaded successfully.")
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


def resolve_params(params: Optional[Dict[str, Any]]) -> Tuple[Dict[str, List[str]], Optional[float]]:
    """Validate params and return (examples, threshold). Blank examples are dropped."""
    params = params or {}
    raw_examples = params.get("examples")
    if not isinstance(raw_examples, dict) or not raw_examples:
        raise _unprocessable('params.examples is required: { "<label>": ["example", ...], ... } with at least one label')

    examples: Dict[str, List[str]] = {}
    total = 0
    for label, values in raw_examples.items():
        if not isinstance(label, str) or not label.strip():
            raise _unprocessable("params.examples labels must be non-empty strings")
        if not isinstance(values, list):
            raise _unprocessable(f"params.examples['{label}'] must be a list of strings")
        cleaned: List[str] = []
        for value in values:
            if not isinstance(value, str):
                raise _unprocessable(f"params.examples['{label}'] must only contain strings")
            if value.strip():
                cleaned.append(value.strip())
        if not cleaned:
            raise _unprocessable(f"params.examples['{label}'] must contain at least one non-empty example")
        examples[label] = cleaned
        total += len(cleaned)
    if total > MAX_EXAMPLES:
        raise _unprocessable(f"params.examples accepts at most {MAX_EXAMPLES} examples in total")

    threshold = params.get("threshold")
    if threshold is not None:
        if isinstance(threshold, bool) or not isinstance(threshold, (int, float)) or not 0 <= threshold <= 1:
            raise _unprocessable("params.threshold must be a number between 0 and 1")
        threshold = float(threshold)
    return examples, threshold


def _encode(model: SentenceTransformer, texts: List[str]) -> np.ndarray:
    _, batch_size = worker_common.get_gate_limits()
    return model.encode(
        texts,
        batch_size=batch_size,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )


def _examples_key(examples: Dict[str, List[str]]) -> str:
    # Label order is part of the key: it drives the order of "scores" and tie-breaking.
    payload = json.dumps(examples, ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def get_example_embeddings(
    model: SentenceTransformer, examples: Dict[str, List[str]]
) -> Tuple[List[str], np.ndarray, np.ndarray]:
    """Return (labels, example embeddings, label index per example), cached by a hash of the examples."""
    key = _examples_key(examples)
    cached = EXAMPLES_CACHE.get(key)
    if cached is not None:
        EXAMPLES_CACHE.move_to_end(key)
        return cached

    labels = list(examples.keys())
    texts: List[str] = []
    owners: List[int] = []
    for idx, label in enumerate(labels):
        texts.extend(examples[label])
        owners.extend([idx] * len(examples[label]))
    entry = (labels, _encode(model, texts), np.asarray(owners, dtype=np.int64))

    EXAMPLES_CACHE[key] = entry
    while len(EXAMPLES_CACHE) > max(1, EXAMPLES_CACHE_SIZE):
        EXAMPLES_CACHE.popitem(last=False)
    return entry


def _label_score(sims: np.ndarray) -> float:
    """Aggregate the similarities between one input and the examples of one label."""
    if AGGREGATION == "top2" and sims.size >= 2:
        return float(np.mean(np.sort(sims)[-2:]))
    return float(np.max(sims))


def classify(texts: List[str], examples: Dict[str, List[str]], threshold: Optional[float]) -> List[Dict[str, Any]]:
    model = load_model()
    labels, example_vectors, owners = get_example_embeddings(model, examples)

    results: List[Dict[str, Any]] = [{}] * len(texts)
    non_blank = [i for i, text in enumerate(texts) if text.strip()]
    for i, text in enumerate(texts):
        if not text.strip():
            results[i] = {"label": None, "score": 0.0, "scores": {label: 0.0 for label in labels}}
    if not non_blank:
        return results

    input_vectors = _encode(model, [texts[i] for i in non_blank])
    similarities = input_vectors @ example_vectors.T  # cosine (embeddings are normalized)

    for row, i in enumerate(non_blank):
        sims = similarities[row]
        scores: Dict[str, float] = {}
        for idx, label in enumerate(labels):
            score = min(1.0, max(0.0, _label_score(sims[owners == idx])))
            scores[label] = round(score, SCORE_DECIMALS)
        best_label = max(scores, key=lambda label: scores[label])
        best_score = scores[best_label]
        results[i] = {
            "label": None if threshold is not None and best_score < threshold else best_label,
            "score": best_score,
            "scores": scores,
        }
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=FewShotResponse)
async def run(request: FewShotRequest) -> FewShotResponse:
    """Classify each input text by its nearest labelled examples."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    texts = resolve_inputs(request.input_data)
    examples, threshold = resolve_params(request.params)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(classify, texts, examples, threshold)
                return FewShotResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing few-shot classification: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing few-shot classification",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Few-shot classification utility")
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
