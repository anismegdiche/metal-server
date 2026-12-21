"""
Address Parsing Service

FastAPI service parsing postal addresses into components with libpostal (MIT) via the `postal` binding.
libpostal is trained on OpenStreetMap/OpenAddresses data and handles addresses from most countries/languages.

Request:  {"input_data": str | list[str], "params": {"language"?: "fr", "country"?: "FR"} | null}
Response: {"result": [{"house_number": "...", "road": "...", ..., "normalized": "..."}, ...]}
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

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
MAX_INPUT_CHARS = int(os.getenv("MAX_INPUT_CHARS", "1000"))
_LANG_RE = re.compile(r"^[a-z]{2}$")
_COUNTRY_RE = re.compile(r"^[a-z]{2}$")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load libpostal")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Address Parsing Service",
    description="API for postal address parsing / normalization (libpostal)",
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

router = APIRouter(prefix="/text-address-parsing-xx")


class AddressParsingRequest(BaseModel):
    input_data: Any = Field(..., description="Address or list of addresses")
    params: Optional[Dict[str, Any]] = None


class AddressParsingResponse(BaseModel):
    result: Any


def load_pipeline() -> Any:
    """Import the binding and warm up libpostal (loads the parser + expansion models, ~2 GB RAM)."""
    if "postal" not in TASK_CACHE:
        logger.info("Loading libpostal models...")
        from postal.expand import expand_address
        from postal.parser import parse_address

        parse_address("10 rue de la Paix 75002 Paris")
        expand_address("10 rue de la Paix 75002 Paris")
        TASK_CACHE["postal"] = (parse_address, expand_address)
        logger.info("libpostal loaded successfully.")
    return TASK_CACHE["postal"]


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def validate_request(request: AddressParsingRequest) -> tuple[List[str], Optional[str], Optional[str]]:
    data = request.input_data
    if isinstance(data, str):
        texts = [data]
    elif isinstance(data, list) and data and all(isinstance(t, str) for t in data):
        texts = data
    else:
        raise _unprocessable("'input_data' must be a string or a non-empty list of strings")

    params = request.params or {}
    language = params.get("language")
    if language is not None:
        if not isinstance(language, str) or not _LANG_RE.match(language.strip().lower()):
            raise _unprocessable("'params.language' must be an ISO 639-1 code (e.g. 'fr')")
        language = language.strip().lower()
    country = params.get("country")
    if country is not None:
        if not isinstance(country, str) or not _COUNTRY_RE.match(country.strip().lower()):
            raise _unprocessable("'params.country' must be an ISO 3166-1 alpha-2 code (e.g. 'FR')")
        country = country.strip().lower()
    return texts, language, country


def parse_one(text: str, language: Optional[str], country: Optional[str]) -> Dict[str, str]:
    parse_address, expand_address = load_pipeline()
    text = text.strip()[:MAX_INPUT_CHARS]
    if not text:
        return {}
    kwargs: Dict[str, Any] = {}
    if language:
        kwargs["language"] = language
    if country:
        kwargs["country"] = country
    components: Dict[str, str] = {}
    for value, label in parse_address(text, **kwargs):
        # libpostal can emit the same label twice (e.g. split road): keep them joined in order
        components[label] = f"{components[label]} {value}" if label in components else value
    expansions = expand_address(text, languages=[language]) if language else expand_address(text)
    components["normalized"] = expansions[0] if expansions else text.lower()
    return components


def parse_batch(texts: List[str], language: Optional[str], country: Optional[str]) -> List[Dict[str, str]]:
    return [parse_one(t, language, country) for t in texts]


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=AddressParsingResponse)
async def run(request: AddressParsingRequest) -> AddressParsingResponse:
    """Parse each address into libpostal components (+ "normalized" expansion)."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    texts, language, country = validate_request(request)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        # libpostal is not thread-safe: the gate serializes calls
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(parse_batch, texts, language, country)
                return AddressParsingResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing address parsing: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing address parsing",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Address parsing utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load libpostal and exit")
    args = parser.parse_args()

    if args.load_pipe:
        try:
            load_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
