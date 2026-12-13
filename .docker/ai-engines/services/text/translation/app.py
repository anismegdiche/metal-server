"""
HuggingFace Translation Service

This module provides a FastAPI-based service for running translation with NLLB
via CTranslate2 (int8) for fast CPU inference.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Union

import ctranslate2
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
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

MODEL_NAME = os.getenv("MODEL_NAME", "facebook/nllb-200-distilled-600M")
MODEL_PATH = os.getenv("MODEL_PATH", "/app/model")


class TranslationParams(BaseModel):
    src_lang: str = Field(..., description="Source language code (e.g., 'eng_Latn')")
    tgt_lang: str = Field(..., description="Target language code (e.g., 'fra_Latn')")


class TranslationRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts to translate")
    params: TranslationParams = Field(..., description="Translation parameters")


class TranslationResponse(BaseModel):
    result: Any = Field(..., description="The translation result")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


def load_translation_model() -> Dict[str, Any]:
    """Load the CTranslate2 translator and tokenizer once and cache them."""
    cache_key = "translation"
    if cache_key not in TASK_CACHE:
        logger.info("Loading translation model (name=%s, path=%s)...", MODEL_NAME, MODEL_PATH)
        tokenizer = AutoTokenizer.from_pretrained(MODEL_PATH)
        translator = ctranslate2.Translator(MODEL_PATH, device="cpu", compute_type="int8")
        TASK_CACHE[cache_key] = {"translator": translator, "tokenizer": tokenizer}
        logger.info("Translation model loaded successfully.")
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_translation_model)
    except Exception:
        logger.exception("Failed to load translation model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Translation Service",
    description="API for HuggingFace translation",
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

router = APIRouter(prefix="/text-translation")


def _infer(inputs: List[str], src_lang: str, tgt_lang: str) -> List[Any]:
    bundle = load_translation_model()
    translator: ctranslate2.Translator = bundle["translator"]
    tokenizer = bundle["tokenizer"]

    _, batch_size = worker_common.get_gate_limits()
    order, sorted_inputs = worker_common.prepare_batch_inputs(inputs)

    tokenizer.src_lang = src_lang
    source_tokens = [tokenizer.convert_ids_to_tokens(tokenizer.encode(text)) for text in sorted_inputs]
    target_prefix = [[tgt_lang]] * len(source_tokens)

    results = translator.translate_batch(
        source_tokens,
        target_prefix=target_prefix,
        max_batch_size=batch_size,
        max_decoding_length=400,
        beam_size=4,
    )

    outputs: List[Dict[str, str]] = []
    for result in results:
        tokens = list(result.hypotheses[0])
        if tokens and tokens[0] == tgt_lang:
            tokens = tokens[1:]
        if tokens and tokens[-1] in {"</s>", "<pad>"}:
            tokens = tokens[:-1]
        text = tokenizer.convert_tokens_to_string(tokens).strip()
        outputs.append({"translation_text": text})

    return worker_common.restore_batch_order(outputs, order)


def _with_language(result: Any, src_lang: str, tgt_lang: str) -> Any:
    processed = process_item(result)
    if isinstance(processed, dict):
        processed["src_lang"] = src_lang
        processed["tgt_lang"] = tgt_lang
    elif isinstance(processed, list):
        processed = [
            {**item, "src_lang": src_lang, "tgt_lang": tgt_lang} if isinstance(item, dict) else item
            for item in processed
        ]
    return processed


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=TranslationResponse)
async def run_translation(request: Union[TranslationRequest, Dict[str, Any]]) -> TranslationResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                request = TranslationRequest(**request)
            input_data = request.input_data
            params = request.params
            src_lang = params.src_lang
            tgt_lang = params.tgt_lang
            if not input_data or not params or not src_lang or not tgt_lang:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Input data, src_lang, and tgt_lang are required",
                )
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            try:
                result = await asyncio.to_thread(_infer, inputs, src_lang, tgt_lang)
            except Exception as e:
                logger.error(f"Error processing translation: {str(e)}", exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="An unexpected error occurred",
                )
            return TranslationResponse(result=_with_language(result, src_lang, tgt_lang))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Translation service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the translation pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_translation_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
