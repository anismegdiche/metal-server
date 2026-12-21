"""
Keyword Extraction Service

FastAPI service for keyword extraction using YAKE (statistical, CPU-fast).

YAKE is language-independent except for its stopword list. With ``lang="auto"``
(the default) the language of each text is detected with fastText ``lid.176.ftz``
so that a batch mixing languages gets the right stopwords for every text. An explicit
``lang`` without a YAKE stopword list falls back to the same per-text detection.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import Any, Dict, FrozenSet, List, Optional, Union

import fasttext
import yake
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field, ValidationError

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)


DEFAULT_TOP_K = 5


class KeywordExtractionParams(BaseModel):
    top_k: Optional[int] = Field(None, ge=1, description="Number of top keywords to return (default 5)")
    lang: Optional[str] = Field(
        None,
        description="Stopword language: 'auto' (detect per text) or an ISO 639-1 code applied to all texts, e.g. en, fr",
    )


class KeywordExtractionRequest(BaseModel):
    """Options may be sent in ``params`` (as the Node server does) or at the top level;
    ``params`` wins. A null value means "use the default"."""

    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts")
    params: Optional[KeywordExtractionParams] = None
    top_k: Optional[int] = Field(None, ge=1, description="Same as params.top_k")
    lang: Optional[str] = Field(None, description="Same as params.lang")

    def resolved_top_k(self) -> int:
        value = self.params.top_k if self.params and self.params.top_k is not None else self.top_k
        return DEFAULT_TOP_K if value is None else value

    def resolved_lang(self) -> str:
        value = self.params.lang if self.params and self.params.lang else self.lang
        return value or "auto"


class KeywordExtractionResponse(BaseModel):
    result: Any = Field(..., description="The extracted keywords")


def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item


LID_MODEL_PATH = os.getenv("LID_MODEL_PATH", "/app/models/lid.176.ftz")
DEFAULT_LANG = "en"
AUTO_LANG = "auto"
# Below this confidence the detected language is not trusted and DEFAULT_LANG is used.
MIN_LANG_CONFIDENCE = float(os.getenv("MIN_LANG_CONFIDENCE", "0.5"))
# fastText ISO 639-1 codes whose YAKE stopword file uses a different name.
YAKE_LANG_ALIASES = {"cs": "cz"}

TASK_CACHE: Dict[str, Any] = {}


def load_keyword_extraction_pipeline() -> Any:
    # YAKE has no weights; only the fastText language-ID model is loaded.
    if "lid" not in TASK_CACHE:
        logger.info("Loading fastText language-ID model (%s)...", LID_MODEL_PATH)
        TASK_CACHE["lid"] = fasttext.load_model(LID_MODEL_PATH)
    return TASK_CACHE["lid"]


def _detect_lang(text: str) -> str:
    # fastText rejects newlines in predict(); its labels look like "__label__fr".
    labels, scores = load_keyword_extraction_pipeline().predict(" ".join(text.split()), k=1)
    if not labels or float(scores[0]) < MIN_LANG_CONFIDENCE:
        return DEFAULT_LANG
    return labels[0].replace("__label__", "")


@lru_cache(maxsize=1)
def _yake_languages() -> FrozenSet[str]:
    """Language codes that have a bundled YAKE stopword list (e.g. en, fr, cz)."""
    folder = os.path.join(os.path.dirname(yake.__file__), "StopwordsList")
    names = (f[len("stopwords_") : -len(".txt")] for f in os.listdir(folder))
    return frozenset(name for name in names if name and name != "noLang")


def _normalize_lang(code: str) -> str:
    # Accept locales such as fr_FR / en-US, and map fastText codes to YAKE file names.
    short = code.strip().lower().replace("-", "_").split("_")[0][:2]
    return YAKE_LANG_ALIASES.get(short, short)


@lru_cache(maxsize=64)
def _warn_unsupported_lang(lang: str) -> None:
    # Cached so a large batch logs each bad code once, not once per row.
    logger.warning("lang=%r has no YAKE stopword list, detecting the language of each text instead", lang)


def _yake_lang(lang: Optional[str], text: str) -> str:
    requested = (lang or AUTO_LANG).strip().lower()
    if requested != AUTO_LANG:
        code = _normalize_lang(requested)
        if code in _yake_languages():
            return code
        _warn_unsupported_lang(requested)
    # Auto, or fallback for an unsupported code. A detected language without a stopword
    # list (e.g. ko) is passed as-is and YAKE uses its generic list.
    return _normalize_lang(_detect_lang(text)) or DEFAULT_LANG


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_keyword_extraction_pipeline)
    except Exception:
        logger.exception("Failed to initialize keyword-extraction-xx")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Keyword Extraction Service",
    description="API for keyword extraction (YAKE)",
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

router = APIRouter(prefix="/text-keyword-extraction-xx")


def _extract_keywords(text: str, top_k: int, lang: str = AUTO_LANG) -> List[str]:
    text = str(text or "").strip()
    if not text:
        return []
    top = max(1, int(top_k))
    extractor = yake.KeywordExtractor(lan=_yake_lang(lang, text), n=2, top=top, features=None)
    keywords = extractor.extract_keywords(text)
    # lower score is better in YAKE
    keywords.sort(key=lambda item: item[1])
    return [kw for kw, _score in keywords[:top]]


def _infer(inputs: List[str], top_k: int, lang: str = AUTO_LANG) -> List[Any]:
    return [_extract_keywords(text, top_k, lang) for text in inputs]


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=KeywordExtractionResponse)
async def run_keyword_extraction(request: Union[KeywordExtractionRequest, Dict[str, Any]]) -> KeywordExtractionResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if isinstance(request, dict):
                try:
                    request = KeywordExtractionRequest(**request)
                except ValidationError as e:
                    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=e.errors())
            input_data = request.input_data
            if not input_data:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")
            inputs = [input_data] if isinstance(input_data, str) else list(input_data)
            result = await asyncio.to_thread(_infer, inputs, request.resolved_top_k(), request.resolved_lang())
            return KeywordExtractionResponse(result=process_item(result))
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Keyword extraction service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Initialize keyword extractor and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_keyword_extraction_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
