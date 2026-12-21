"""
Similarity Service

This module provides a FastAPI-based service scoring the semantic similarity (cosine, multilingual)
between a source text and candidate sentences. Paraphrase detection is a threshold on this score, applied by the server.
"""

from fastapi import FastAPI, HTTPException, status, APIRouter
from fastapi.responses import PlainTextResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Dict, Any, List, Union, Optional
import logging
import os
import psutil
from sentence_transformers import SentenceTransformer, util

# CPU monitoring history
CPU_HISTORY: List[float] = []
MAX_HISTORY = int(os.getenv("MAX_HISTORY", 5))
MAX_LOAD = float(os.getenv("MAX_LOAD", 70))

# Initialize psutil to get accurate readings later
# Using Process().cpu_percent() provides usage relative to one CPU core (100% = 1 core)
# which is consistent with Docker monitoring and container limits.
process = psutil.Process()
process.cpu_percent(interval=None)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
    force=True,
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Similarity Service",
    description="API for semantic similarity using sentence-transformers",
    version="1.0.0"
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

router = APIRouter(prefix="/text-similarity-xx")
TASK_CACHE: Dict[str, Any] = {}
# Set (and pre-downloaded) by the model-sentence-transformers image
MODEL_NAME = os.getenv("MODEL_NAME", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
MODEL_REVISION = os.getenv("MODEL_REVISION", "e8f8c211226b894fcb81acc59f3b34ba3efd5f42")

class SimilarityInput(BaseModel):
    source_sentence: str = Field(..., description="The source sentence to compare against")
    sentences: List[str] = Field(..., description="List of sentences to compare with the source sentence")

class SimilarityRequest(BaseModel):
    input_data: Union[SimilarityInput, Dict[str, Any]]

class SimilarityResponse(BaseModel):
    result: Any = Field(..., description="The similarity scores")

def load_similarity_model() -> Any:
    cache_key = "similarity-xx"
    if cache_key not in TASK_CACHE:
        logger.info("Loading sentence-transformers model for similarity-xx (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = SentenceTransformer(MODEL_NAME, revision=MODEL_REVISION)
    return TASK_CACHE[cache_key]

@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    return "healthy"

@router.post("/run", response_model=SimilarityResponse)
async def run_similarity(request: Union[SimilarityRequest, Dict[str, Any]]) -> SimilarityResponse:
    # Update CPU history with a new snapshot (per-process usage)
    current_cpu = process.cpu_percent(interval=None)
    CPU_HISTORY.append(current_cpu)
    if len(CPU_HISTORY) > MAX_HISTORY:
        CPU_HISTORY.pop(0)
    
    # Calculate average
    avg_cpu = sum(CPU_HISTORY) / len(CPU_HISTORY)

    logger.info(f"ℹ️ Average CPU usage: {avg_cpu:.2f}%")
    
    if avg_cpu > MAX_LOAD:
        logger.warning(f"⚠️ Average CPU usage too high: {avg_cpu:.2f}%")
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Server is overloaded. Please try again later.",
            headers={"Retry-After": "15"}
        )

    if isinstance(request, dict):
        request = SimilarityRequest(**request)
    input_data = request.input_data
    # Accept both dict and SimilarityInput
    if isinstance(input_data, dict):
        input_data = SimilarityInput(**input_data)
    if not input_data.source_sentence or not input_data.sentences:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both 'source_sentence' and 'sentences' are required"
        )
    try:
        model = load_similarity_model()
        all_sentences = [input_data.source_sentence] + input_data.sentences
        embeddings = model.encode(all_sentences, convert_to_tensor=True)
        source_embedding = embeddings[0]
        results = []
        for i, sentence in enumerate(input_data.sentences, 1):
            similarity = float(util.pytorch_cos_sim(source_embedding, embeddings[i])[0][0])
            results.append({
                "sentence1": input_data.source_sentence,
                "sentence2": sentence,
                "similarity": similarity,
                "rank": i
            })
        # Sort results by similarity in descending order
        results.sort(key=lambda x: x["similarity"], reverse=True)
        # Update ranks after sorting
        for i, result in enumerate(results, 1):
            result["rank"] = i
        return SimilarityResponse(result=results)
    except Exception as e:
        logger.error(f"Error processing similarity-xx: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred"
        )

app.include_router(router)

# ------------------------
# CLI Entry Point
# ------------------------

if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Similarity service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the similarity-xx model and exit")
    args = parser.parse_args()
    
    if args.load_pipe:
        try:
            load_similarity_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
