"""
Automatic Speech Recognition Service

FastAPI service for speech-to-text using faster-whisper.
"""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

import numpy as np
import soundfile as sf
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from faster_whisper import WhisperModel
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

MODEL_ID = os.getenv("MODEL_ID", "Systran/faster-whisper-small")
MODEL_PATH = os.getenv("MODEL_PATH", "/app/model")
COMPUTE_TYPE = os.getenv("COMPUTE_TYPE", "int8")


class ASRRequest(BaseModel):
    """Request model for automatic speech recognition."""

    input_data: str = Field(
        ...,
        description="Base64-encoded audio data. Must be a valid audio format (WAV, MP3, etc.)",
    )
    model: Optional[str] = None
    parameters: Optional[Dict[str, Any]] = None


class ASRResponse(BaseModel):
    """Response model for ASR results."""

    result: Any


def process_item(item: Any) -> Any:
    """Convert nested values to plain Python types for JSON serialization."""
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def load_pipeline() -> WhisperModel:
    """Load and cache the faster-whisper model."""
    cache_key = "automatic-speech-recognition"
    if cache_key not in TASK_CACHE:
        logger.info(
            "Loading faster-whisper model (model=%s, path=%s, compute_type=%s)...",
            MODEL_ID,
            MODEL_PATH,
            COMPUTE_TYPE,
        )
        os.makedirs(MODEL_PATH, exist_ok=True)
        # Support either a direct CTranslate2 model directory (contains model.bin)
        # or a Hugging Face cache/download root containing the named model.
        if os.path.isfile(os.path.join(MODEL_PATH, "model.bin")):
            model_source = MODEL_PATH
            kwargs: Dict[str, Any] = {}
        else:
            model_source = MODEL_ID
            kwargs = {"download_root": MODEL_PATH}
        TASK_CACHE[cache_key] = WhisperModel(
            model_source,
            device="cpu",
            compute_type=COMPUTE_TYPE,
            **kwargs,
        )
        logger.info("ASR model loaded successfully.")
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load ASR model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Automatic Speech Recognition Service",
    description="API for automatic speech recognition (faster-whisper)",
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

router = APIRouter(prefix="/audio-automatic-speech-recognition")


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


def _infer(audio_array: np.ndarray, sample_rate: int, parameters: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    model = load_pipeline()
    kwargs: Dict[str, Any] = {"beam_size": 1}
    if parameters:
        # pass through safe known params
        for key in ("language", "task", "beam_size", "initial_prompt", "vad_filter"):
            if key in parameters and parameters[key] is not None:
                kwargs[key] = parameters[key]
    segments, _info = model.transcribe(audio_array, **kwargs)
    text = "".join(segment.text for segment in segments).strip()
    return {"text": text}


@router.post("/run", response_model=ASRResponse)
async def run(request: ASRRequest) -> ASRResponse:
    """Run automatic speech recognition on the provided audio data."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                audio_data = base64.b64decode(request.input_data)
                with io.BytesIO(audio_data) as audio_file:
                    audio_array, sample_rate = sf.read(audio_file, dtype="float32", always_2d=False)

                if len(audio_array.shape) > 1:
                    audio_array = np.mean(audio_array, axis=1)

                # faster-whisper expects 16kHz mono float32; resample if needed
                target_sr = 16000
                if sample_rate != target_sr:
                    duration = audio_array.shape[0] / float(sample_rate)
                    target_len = max(1, int(duration * target_sr))
                    x_old = np.linspace(0.0, duration, num=audio_array.shape[0], endpoint=False)
                    x_new = np.linspace(0.0, duration, num=target_len, endpoint=False)
                    audio_array = np.interp(x_new, x_old, audio_array).astype(np.float32)
                    sample_rate = target_sr

                result = await asyncio.to_thread(_infer, audio_array, sample_rate, request.parameters)
                return ASRResponse(result=process_item(result))
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing speech recognition: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=f"Error processing speech recognition: {str(e)}",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Automatic Speech Recognition utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the model and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_pipeline()
            print("Model loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load model: {str(e)}")
            sys.exit(1)
