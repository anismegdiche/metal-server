"""
Document Parsing Service

FastAPI service converting a PDF or an image (PNG/JPEG/TIFF) into Markdown, text, HTML or Docling JSON
with Docling (layout analysis + TableFormer + RapidOCR for scanned pages/bitmaps), fully offline.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

import docling_common
import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

SERVICE_NAME = "document-parsing"
FORMATS = ("markdown", "text", "html", "json")


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load docling models")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Document Parsing Service",
    description="API converting PDF / images to Markdown, text, HTML or JSON (Docling)",
    version="1.0.0",
    lifespan=lifespan,
)

ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
ALLOWED_METHODS = [m.strip() for m in os.getenv("ALLOWED_METHODS", "*").split(",") if m.strip()]
ALLOWED_HEADERS = [h.strip() for h in os.getenv("ALLOWED_HEADERS", "*").split(",") if h.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=ALLOWED_METHODS,
    allow_headers=ALLOWED_HEADERS,
)

router = APIRouter(prefix=f"/{SERVICE_NAME}")


class ParsingRequest(BaseModel):
    input_data: Any = Field(..., description="Base64-encoded PDF or image (PNG, JPEG, TIFF)")
    params: Optional[Dict[str, Any]] = None


class ParsingResponse(BaseModel):
    result: Any


def load_pipeline() -> None:
    """Load the docling converters (with/without OCR) and run a warmup conversion."""
    docling_common.load_all()
    docling_common.warmup()


def validate_params(params: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    params = params or {}
    if not isinstance(params, dict):
        raise docling_common.InputError("params must be an object")
    unknown = set(params) - {"format", "ocr", "max_pages"}
    if unknown:
        raise docling_common.InputError(f"unknown params: {sorted(unknown)}")
    fmt = params.get("format") or "markdown"
    if fmt not in FORMATS:
        raise docling_common.InputError(f"params.format must be one of {list(FORMATS)}")
    return {
        "format": fmt,
        "ocr": docling_common.parse_bool(params.get("ocr"), "ocr", True),
        "max_pages": docling_common.parse_max_pages(params.get("max_pages")),
    }


def parse_document(raw: bytes, name: str, opts: Dict[str, Any]) -> Dict[str, Any]:
    t0 = time.perf_counter()
    doc = docling_common.convert(raw, name, do_ocr=opts["ocr"], max_pages=opts["max_pages"])
    fmt = opts["format"]
    if fmt == "markdown":
        content: Any = doc.export_to_markdown()
    elif fmt == "text":
        content = doc.export_to_text()
    elif fmt == "html":
        content = doc.export_to_html()
    else:
        content = doc.export_to_dict()
    pages = docling_common.page_count(doc)
    logger.info("Parsed %s: %d page(s), %.2fs", name, pages, time.perf_counter() - t0)
    return {"content": content, "pages": pages, "tables": len(doc.tables or [])}


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ParsingResponse)
async def run(request: ParsingRequest) -> ParsingResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    try:
        opts = validate_params(request.params)
        raw, name, _kind = docling_common.decode_input(request.input_data)
    except docling_common.InputError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(parse_document, raw, name, opts)
                return ParsingResponse(result=result)
            except docling_common.InputError as e:
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error parsing document: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error parsing document",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Document parsing utility")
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
