"""
Image Barcode Reading Service

This module provides a FastAPI-based service decoding 1D/2D barcodes (QR Code, EAN/UPC, Code 128,
Data Matrix, PDF417, Aztec, ...) from an image with zxing-cpp. No model download is needed.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

import numpy as np
import zxingcpp
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

# Readable format names, e.g. "QRCode", "EAN13", "Code128", "DataMatrix", "PDF417", "Aztec", ...
READABLE_FORMATS: List[str] = sorted(
    name
    for name in dir(zxingcpp.BarcodeFormat)
    if not name.startswith("_")
    and isinstance(getattr(zxingcpp.BarcodeFormat, name), zxingcpp.BarcodeFormat)
    and name != "NONE"
)


def load_reader() -> None:
    """Sanity check of the native zxing-cpp library (nothing to download)."""
    blank = np.full((32, 32), 255, dtype=np.uint8)
    zxingcpp.read_barcodes(blank)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.to_thread(load_reader)
    except Exception:
        logger.exception("Failed to initialize zxing-cpp")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Image Barcode Reading Service",
    description="API for reading 1D/2D barcodes from images (zxing-cpp)",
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

router = APIRouter(prefix="/image-barcode-reading")


class BarcodeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    formats: Optional[List[str]] = Field(None, description="Formats to look for (default: all)")
    try_harder: bool = Field(True, description="Also try rotated / downscaled / inverted / denoised variants")

    @field_validator("formats")
    @classmethod
    def _check_formats(cls, formats: Optional[List[str]]) -> Optional[List[str]]:
        if not formats:
            return None
        unknown = []
        for name in formats:
            try:
                zxingcpp.barcode_format_from_str(name.strip())
            except Exception:
                unknown.append(name)
        if unknown:
            raise ValueError(
                f"unknown barcode format(s) {unknown}; supported: {', '.join(READABLE_FORMATS)}"
            )
        return [name.strip() for name in formats]


class BarcodeRequest(BaseModel):
    input_data: str = Field(..., description="Base64-encoded image data")
    params: Optional[Dict[str, Any]] = None


class BarcodeResponse(BaseModel):
    result: Any


def _validation_detail(e: ValidationError) -> str:
    return "; ".join(
        f"params.{'.'.join(str(p) for p in err['loc'])}: {err['msg']}" if err["loc"] else err["msg"]
        for err in e.errors()
    )


def parse_params(raw: Optional[Dict[str, Any]]) -> BarcodeParams:
    try:
        return BarcodeParams(**(raw or {}))
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=_validation_detail(e))


def decode_image(data: str) -> Image.Image:
    """Decode a base64 (optionally data-URL) string into a grayscale PIL image."""
    if data.startswith("data:") and "," in data:
        data = data.split(",", 1)[1]
    try:
        raw = base64.b64decode(data, validate=False)
        image = Image.open(io.BytesIO(raw))
        image = ImageOps.exif_transpose(image)
        if image.mode in ("RGBA", "LA", "P"):
            # Flatten transparency on white so dark bars stay dark
            rgba = image.convert("RGBA")
            background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            image = Image.alpha_composite(background, rgba)
        return image.convert("L")
    except (binascii.Error, ValueError, UnidentifiedImageError, OSError) as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"input_data is not a valid base64-encoded image: {e}",
        )


def read_barcodes(image: Image.Image, params: BarcodeParams) -> List[Dict[str, Any]]:
    kwargs: Dict[str, Any] = {
        "try_rotate": params.try_harder,
        "try_downscale": params.try_harder,
        "try_invert": params.try_harder,
        "try_denoise": params.try_harder,
    }
    if params.formats:
        kwargs["formats"] = zxingcpp.barcode_formats_from_str(",".join(params.formats))

    pixels = np.asarray(image, dtype=np.uint8)
    results: List[Dict[str, Any]] = []
    for barcode in zxingcpp.read_barcodes(pixels, **kwargs):
        pos = barcode.position
        xs = [pos.top_left.x, pos.top_right.x, pos.bottom_right.x, pos.bottom_left.x]
        ys = [pos.top_left.y, pos.top_right.y, pos.bottom_right.y, pos.bottom_left.y]
        x, y = max(0, min(xs)), max(0, min(ys))
        results.append(
            {
                "format": barcode.format.name,
                "text": barcode.text,
                "position": {
                    "x": int(x),
                    "y": int(y),
                    "width": int(max(xs) - x + 1),
                    "height": int(max(ys) - y + 1),
                },
            }
        )
    # Reading order: top-to-bottom, then left-to-right
    results.sort(key=lambda r: (r["position"]["y"], r["position"]["x"]))
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=BarcodeResponse)
async def run(request: BarcodeRequest) -> BarcodeResponse:
    """Decode every barcode found in one image (empty list when none)."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    params = parse_params(request.params)
    image = decode_image(request.input_data)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(read_barcodes, image, params)
                return BarcodeResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing barcode reading: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing barcode reading",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Barcode Reading utility")
    parser.add_argument("--load-pipe", action="store_true", help="Check the barcode reader and exit")
    args = parser.parse_args()

    if args.load_pipe:
        try:
            load_reader()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
