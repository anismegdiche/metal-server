"""
GLiNER PII Detection Service

This module provides a FastAPI-based service detecting (and masking) personally identifiable
information in free text with GLiNER (urchade/gliner_multi_pii-v1, zero-shot, multilingual),
completed by deterministic validators (email regex, IBAN mod-97 checksum, credit card Luhn +
network prefix, IPv4/IPv6 parsing, international / FR / NA phone formats).

Overlapping spans are de-duplicated (higher score first, then longer span); validated pattern
matches score 0.9-1.0 so they win over the model on the same span. Long texts are chunked
(~200 words, on sentence boundaries) and offsets are mapped back to the original text.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field, validator

import gliner_common
import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

SERVICE_NAME = "text-pii-detection-xx"
DEFAULT_THRESHOLD = 0.5
# Human-readable on purpose: GLiNER is zero-shot and matches the label text itself.
DEFAULT_PII_LABELS: List[str] = [
    "person",
    "email",
    "phone number",
    "address",
    "date of birth",
    "iban",
    "credit card number",
    "social security number",
    "passport number",
    "identity card number",
    "tax identification number",
    "ip address",
    "username",
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(gliner_common.load_model)
    except Exception:
        logger.exception("Failed to load GLiNER model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="GLiNER PII Detection Service",
    description="API for PII detection and masking (GLiNER + deterministic validators)",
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

router = APIRouter(prefix=f"/{SERVICE_NAME}")


class PiiParams(BaseModel):
    labels: Optional[List[str]] = Field(None, description="PII labels to detect (default: a common PII set)")
    threshold: Optional[float] = Field(None, ge=0.0, le=1.0, description="Model score threshold (default 0.5)")

    @validator("labels")
    def _labels(cls, value: Optional[List[str]]) -> Optional[List[str]]:
        if value is None:
            return None
        labels = gliner_common.normalize_labels(value)
        if not labels:
            raise ValueError("labels must contain at least one non-empty label")
        return labels


class PiiRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Text or list of texts")
    params: Optional[PiiParams] = None

    @validator("input_data", pre=True)
    def _input(cls, value: Any) -> Any:
        if isinstance(value, list) and not all(isinstance(v, str) for v in value):
            raise ValueError("input_data must be a string or a list of strings")
        if not isinstance(value, (str, list)):
            raise ValueError("input_data must be a string or a list of strings")
        return value


class PiiResponse(BaseModel):
    result: Any


def detect(texts: List[str], labels: List[str], threshold: float) -> List[Dict[str, Any]]:
    _, batch_size = worker_common.get_gate_limits()
    model_entities = gliner_common.predict(texts, labels, threshold, batch_size)
    results: List[Dict[str, Any]] = []
    for text, entities in zip(texts, model_entities):
        candidates = entities + gliner_common.detect_patterns(text, labels)
        kept = gliner_common.resolve_overlaps(candidates)
        results.append(
            {
                "entities": [gliner_common.public_entity(e) for e in kept],
                "masked": gliner_common.mask_text(text, kept),
            }
        )
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=PiiResponse)
async def run(request: PiiRequest) -> PiiResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    texts = [request.input_data] if isinstance(request.input_data, str) else list(request.input_data)
    params = request.params or PiiParams()
    labels = params.labels or list(DEFAULT_PII_LABELS)
    threshold = DEFAULT_THRESHOLD if params.threshold is None else params.threshold

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(detect, texts, labels, threshold)
                return PiiResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing PII detection: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing PII detection",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="PII detection utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the model and exit")
    args = parser.parse_args()

    if args.load_pipe:
        worker_common.apply_torch_threads()
        try:
            gliner_common.load_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
