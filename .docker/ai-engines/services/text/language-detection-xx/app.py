"""
Language Detection Service

FastAPI service for language detection using fastText lid.176.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Union

import fasttext
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
MODEL_PATH = os.getenv("MODEL_PATH", "/app/models/lid.176.bin")


class LanguageDetectionRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts")


class LanguageDetectionResponse(BaseModel):
    result: Any = Field(..., description="The detected language(s)")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def load_language_detection_model() -> Any:
    cache_key = "language-detection-xx"
    if cache_key not in TASK_CACHE:
        logger.info("Loading fastText language-detection-xx model (path=%s)...", MODEL_PATH)
        TASK_CACHE[cache_key] = fasttext.load_model(MODEL_PATH)
        logger.info("Language-detection model loaded successfully.")
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_language_detection_model)
    except Exception:
        logger.exception("Failed to load language-detection-xx model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Language Detection Service",
    description="API for language detection (fastText lid.176)",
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

router = APIRouter(prefix="/text-language-detection-xx")


def _normalize_label(label: str) -> str:
    # fastText returns labels like "__label__en"
    return label.replace("__label__", "")


def _infer(inputs: List[str]) -> List[Any]:
    model = load_language_detection_model()
    outputs: List[Dict[str, Any]] = []
    for text in inputs:
        # fastText expects a single line without newlines
        cleaned = " ".join(str(text).splitlines()).strip() or " "
        labels, scores = model.predict(cleaned, k=1)
        label = _normalize_label(labels[0]) if labels else "unknown"
        score = float(scores[0]) if len(scores) else 0.0
        outputs.append({"label": label, "score": score})
    return outputs


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=LanguageDetectionResponse)
async def run_language_detection(request: Union[LanguageDetectionRequest, Dict[str, Any]]) -> LanguageDetectionResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                request = LanguageDetectionRequest(**request)
            input_data = request.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            result = await asyncio.to_thread(_infer, inputs)
            return LanguageDetectionResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Language detection service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the language detection pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_language_detection_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
