"""
HuggingFace Audio Classification Service

This module provides a FastAPI-based service for running HuggingFace audio classification.
"""

from fastapi import FastAPI, HTTPException, status, APIRouter, UploadFile, File
from fastapi.responses import PlainTextResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Dict, Any, List, Optional, Union
import asyncio
from contextlib import asynccontextmanager
import logging
import os
import psutil
import io
import tempfile
import time
import json
import numpy as np

# CPU monitoring history
CPU_HISTORY: List[float] = []
MAX_HISTORY = int(os.getenv("MAX_HISTORY", 5))
MAX_LOAD = float(os.getenv("MAX_LOAD", 70))

# Initialize psutil to get accurate readings later
# Using Process().cpu_percent() provides usage relative to one CPU core (100% = 1 core)
# which is consistent with Docker monitoring and container limits.
process = psutil.Process()
process.cpu_percent(interval=None)

# Configure logging
import worker_common

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
    force=True,
)
logger = logging.getLogger(__name__)

# FastAPI app and CORS

@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load service")
    else:
        app.state.ready = True
    yield

app = FastAPI(
    title="HuggingFace Audio Classification Service",
    description="API for HuggingFace audio classification",
    version="1.0.0",
    lifespan=lifespan,
)
# CORS configuration - restrict origins for better security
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

router = APIRouter(prefix="/audio-audio-classification")

# Model cache
PIPELINE_CACHE: Dict[str, Any] = {}

# Default model configuration (pre-downloaded at build time at this exact revision)
DEFAULT_MODEL = os.getenv("MODEL_NAME", "superb/wav2vec2-base-superb-er")
MODEL_REVISION = os.getenv("MODEL_REVISION", "441a7599c3b22107314dcbd9166621c5c83f2cc5")

class AudioTaskRequest(BaseModel):
    """Request model for audio classification."""
    input_data: str = Field(
        ...,
        description="Base64-encoded audio data. Must be a valid audio format (WAV, MP3, etc.)"
    )
    model: Optional[str] = Field(
        default=None,
        description="Optional model name to override the default model"
    )
    parameters: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        description="Additional parameters for the pipeline"
    )

class AudioClassificationResponse(BaseModel):
    """Response model for audio classification results.
    
    Attributes:
        result: The classification results including labels and scores
    """
    result: Any

def process_item(item: Any) -> Any:
    """Convert tensors and NumPy types to native Python types for JSON serialization."""
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item

def load_pipeline(model_name: Optional[str] = None) -> Any:
    """Load and cache the audio classification pipeline.
    
    Args:
        model_name: Optional model name to override the default model
    """
    model_to_use = model_name or DEFAULT_MODEL
    if model_to_use not in PIPELINE_CACHE:
        logger.info(f"Loading audio classification pipeline with model: {model_to_use}")
        try:
            from transformers import pipeline
            # A request may override the model: pin only the baked-in default, whose
            # cache was downloaded at MODEL_REVISION, so overrides keep working.
            pipeline_kwargs: Dict[str, Any] = {"model": model_to_use}
            if model_to_use == DEFAULT_MODEL:
                pipeline_kwargs["revision"] = MODEL_REVISION
            PIPELINE_CACHE[model_to_use] = pipeline(task="audio-classification", **pipeline_kwargs)
        except Exception as e:
            logger.error(f"Error loading pipeline: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to load pipeline: {str(e)}"
            )
    return PIPELINE_CACHE[model_to_use]

@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"

class AudioRequest(BaseModel):
    """Request model for audio classification."""
    input_data: str = Field(..., description="Base64 encoded audio data")
    params: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        description="Additional parameters for the pipeline"
    )

@router.post("/run", response_model=AudioClassificationResponse)
async def run_audio_classification(
    request: AudioRequest,
    model: Optional[str] = None
) -> AudioClassificationResponse:
    """Run audio classification on the provided audio data.
    
    Args:
        request: The request containing base64 audio data and parameters
        model: Optional model name to override the default
    """
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    await worker_common._gate.acquire()

    try:
        import base64
        
        # Decode base64 audio data
        try:
            audio_data = base64.b64decode(request.input_data)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid base64 data: {str(e)}"
            )
        
        # Save to a temporary file for processing
        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
            tmp.write(audio_data)
            tmp_path = tmp.name
        
        try:
            # Load the pipeline with the specified model
            pipe = load_pipeline(model)
            
            # Run inference
            result = pipe(tmp_path, **request.params)
            
            # Process the result for JSON serialization
            processed_result = process_item(result)
            
            return AudioClassificationResponse(result=processed_result)
            
        finally:
            # Clean up the temporary file
            try:
                os.unlink(tmp_path)
            except Exception as e:
                logger.warning(f"Failed to delete temporary file {tmp_path}: {e}")
                
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error processing audio classification: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error processing audio classification: {str(e)}"
        )
    finally:
        worker_common._gate.release()
        worker_common.release_waiting_slot()

app.include_router(router)

# ------------------------
# CLI Entry Point
# ------------------------

if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Audio Classification utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the pipeline and exit")
    args = parser.parse_args()
    
    if args.load_pipe:
        worker_common.apply_torch_threads()
        try:
            load_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
