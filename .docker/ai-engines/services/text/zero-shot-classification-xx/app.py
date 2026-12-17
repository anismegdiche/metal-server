"""
GLiClass Zero-Shot Classification Service

This module provides a FastAPI-based service for running zero-shot text classification
with Knowledgator's GLiClass multilingual model.

The legacy `{ sequence, labels, scores }` response shape is preserved (labels ranked by
descending score) so the Metal server wrapper does not need to change. Classification runs
in `single-label` mode by default, which normalizes scores across candidate labels (softmax);
callers can opt into `multi-label` mode (sigmoid scores, thresholded) per request.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple, Union

import torch
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from gliclass import GLiClassModel, ZeroShotClassificationPipeline
from pydantic import BaseModel, Field
from transformers import AutoTokenizer

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}

MODEL_NAME = os.getenv("MODEL_NAME", "knowledgator/gliclass-multilang-mini")
MODEL_REVISION = os.getenv("MODEL_REVISION", "0bd888b6c3ef9fca5f0a9d407bddfbbc7623486b")
MODEL_MAX_LENGTH = int(os.getenv("MODEL_MAX_LENGTH", "1024"))
DEFAULT_CLASSIFICATION_TYPE = "single-label"
DEFAULT_THRESHOLD = 0.5
CLASSIFICATION_TYPE_ALIASES = {
    "single": "single-label",
    "single-label": "single-label",
    "single_label": "single-label",
    "multi": "multi-label",
    "multi-label": "multi-label",
    "multi_label": "multi-label",
}


class ZeroShotParams(BaseModel):
    candidate_labels: Union[str, List[str]] = Field(..., description="Candidate labels (comma-separated or list)")
    classification_type: Optional[str] = Field(
        None, description="'single-label' (default, softmax) or 'multi-label' (sigmoid, thresholded)"
    )
    threshold: Optional[float] = Field(
        None, ge=0.0, le=1.0, description="Score threshold applied in multi-label mode (default 0.5)"
    )
    prompt: Optional[str] = Field(None, description="Optional task description prepended to the text")


class ZeroShotRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts to classify")
    params: ZeroShotParams


class ZeroShotResponse(BaseModel):
    result: Any = Field(..., description="The zero-shot classification result")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def _resolve_device() -> str:
    return "cuda:0" if torch.cuda.is_available() else "cpu"


def _resolve_dtype(device: str) -> torch.dtype:
    override = os.getenv("MODEL_DTYPE", "").strip().lower()
    allowed = {"float32": torch.float32, "float16": torch.float16, "bfloat16": torch.bfloat16}
    if override in allowed:
        return allowed[override]
    # The checkpoint ships as bfloat16 (~3.4 GB). Float32 doubles that (~6.9 GB) and only
    # fits on hosts with plenty of RAM, so it must be requested explicitly via MODEL_DTYPE.
    if device == "cpu":
        return torch.bfloat16
    return torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16


def _normalize_classification_type(value: Optional[str]) -> str:
    if not value:
        return DEFAULT_CLASSIFICATION_TYPE
    normalized = CLASSIFICATION_TYPE_ALIASES.get(value.strip().lower())
    if not normalized:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="classification_type must be 'single-label' or 'multi-label'",
        )
    return normalized


def load_zero_shot_pipeline() -> Any:
    cache_key = "zero-shot-classification"
    if cache_key not in TASK_CACHE:
        device = _resolve_device()
        dtype = _resolve_dtype(device)
        logger.info("Loading zero-shot-classification-xx pipeline (model=%s, device=%s, dtype=%s)...", MODEL_NAME, device, dtype)
        model = GLiClassModel.from_pretrained(MODEL_NAME, revision=MODEL_REVISION, dtype=dtype)
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, revision=MODEL_REVISION)
        TASK_CACHE[cache_key] = ZeroShotClassificationPipeline(
            model,
            tokenizer,
            max_length=MODEL_MAX_LENGTH,
            classification_type=DEFAULT_CLASSIFICATION_TYPE,
            device=device,
            progress_bar=False,
        )
        logger.info("Zero-shot-classification pipeline loaded")
    return TASK_CACHE[cache_key]


def _resolve_params(params: ZeroShotParams) -> Tuple[List[str], str, float, Optional[str]]:
    candidate_labels = params.candidate_labels
    if isinstance(candidate_labels, str):
        labels = [label.strip() for label in candidate_labels.split(",") if label.strip()]
    else:
        labels = list(candidate_labels)
    if not labels:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="params.candidate_labels must contain at least one label",
        )
    classification_type = _normalize_classification_type(params.classification_type)
    threshold = params.threshold if params.threshold is not None else DEFAULT_THRESHOLD
    return labels, classification_type, threshold, params.prompt


def _format_result(
    text: str,
    scores: Dict[str, float],
    classification_type: str,
    threshold: float,
) -> Dict[str, Any]:
    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    if classification_type == "multi-label":
        ranked = [item for item in ranked if item[1] >= threshold]
    return {
        "sequence": text,
        "labels": [label for label, _ in ranked],
        "scores": [float(score) for _, score in ranked],
    }


def _infer(
    inputs: List[str],
    labels: List[str],
    classification_type: str,
    threshold: float,
    prompt: Optional[str],
) -> List[Dict[str, Any]]:
    _, batch_size = worker_common.get_gate_limits()
    order, sorted_inputs = worker_common.prepare_batch_inputs(inputs)
    call_kwargs: Dict[str, Any] = {
        "batch_size": batch_size,
        # Return every label's score so the legacy `{ labels, scores }` shape stays complete.
        "return_hierarchical": True,
    }
    if classification_type != DEFAULT_CLASSIFICATION_TYPE:
        call_kwargs["classification_type"] = classification_type
    if prompt:
        call_kwargs["prompt"] = prompt
    raw = load_zero_shot_pipeline()(sorted_inputs, labels, **call_kwargs)
    results = [
        _format_result(text, scores, classification_type, threshold)
        for text, scores in zip(sorted_inputs, raw)
    ]
    return worker_common.restore_batch_order(results, order)


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_zero_shot_pipeline)
    except Exception:
        logger.exception("Failed to load zero-shot-classification-xx pipeline")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="GLiClass Zero-Shot Classification Service",
    description="API for GLiClass multilingual zero-shot classification",
    version="2.0.0",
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

router = APIRouter(prefix="/text-zero-shot-classification-xx")


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ZeroShotResponse)
async def run_zero_shot(request: Union[ZeroShotRequest, Dict[str, Any]]) -> ZeroShotResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                request = ZeroShotRequest(**request)
            input_data = request.input_data
            if not input_data:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="input_data is required",
                )
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            labels, classification_type, threshold, prompt = _resolve_params(request.params)
            result = await asyncio.to_thread(
                _infer,
                inputs,
                labels,
                classification_type,
                threshold,
                prompt,
            )
            return ZeroShotResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Zero-shot classification service utility")
    parser.add_argument(
        "--load-pipe",
        action="store_true",
        help="Load the zero-shot-classification-xx pipeline and exit",
    )
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_zero_shot_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
