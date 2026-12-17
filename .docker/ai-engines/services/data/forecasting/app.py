"""
Data Forecasting Service

FastAPI service forecasting univariate time series with Amazon Chronos-2 (`amazon/chronos-2`, Apache-2.0,
zero-shot, CPU). Row-level: each input is one time series.

- input_data: list of series (list[list[number | null]]); each series has >= 3 non-null points, nulls are
  passed as NaN (Chronos-2 treats them as missing values). A flat list of numbers is accepted as ONE series.
  Only the last CONTEXT_LENGTH points (Chronos-2 context, 8192) are used.
- params: {horizon: int (1-366, required), quantiles?: list[float] in [0.01, 0.99] (default [0.1, 0.5, 0.9])}
- result: list aligned with input of {"values": [median forecast], "quantiles": {"0.1": [...], ...}}
  (6 decimals).
"""

from __future__ import annotations

import asyncio
import logging
import math
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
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
# Set (and pre-downloaded) by the Dockerfile
MODEL_NAME = os.getenv("MODEL_NAME", "amazon/chronos-2")
MODEL_REVISION = os.getenv("MODEL_REVISION", "29ec3766d36d6f73f0696f85560a422f50e8498c")

MIN_POINTS = 3
MAX_HORIZON = 366
CONTEXT_LENGTH = int(os.getenv("CONTEXT_LENGTH", "8192"))
MAX_SERIES = int(os.getenv("MAX_SERIES", "10000"))
DEFAULT_QUANTILES = [0.1, 0.5, 0.9]
# Chronos-2 is trained on the 0.01 .. 0.99 quantile range.
MIN_QUANTILE, MAX_QUANTILE = 0.01, 0.99
MAX_QUANTILES = 21


class ForecastingRequest(BaseModel):
    input_data: Any = Field(..., description="List of time series (lists of numbers / nulls)")
    params: Optional[Dict[str, Any]] = None


class ForecastingResponse(BaseModel):
    result: Any


def load_pipeline() -> Any:
    """Load and cache the Chronos-2 pipeline."""
    cache_key = "forecasting"
    if cache_key not in TASK_CACHE:
        import torch
        from chronos import BaseChronosPipeline

        logger.info("Loading forecasting pipeline (model=%s)...", MODEL_NAME)
        TASK_CACHE[cache_key] = BaseChronosPipeline.from_pretrained(
            MODEL_NAME, revision=MODEL_REVISION, device_map="cpu", torch_dtype=torch.float32
        )
        logger.info("Forecasting pipeline loaded successfully.")
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load forecasting model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Data Forecasting Service",
    description="API for zero-shot time series forecasting (Chronos-2)",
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

router = APIRouter(prefix="/data-forecasting")


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _quantile_key(q: float) -> str:
    return f"{q:g}"


def parse_params(params: Optional[Dict[str, Any]]) -> Tuple[int, List[float]]:
    if not isinstance(params, dict):
        raise _bad_request("params.horizon is required (integer between 1 and 366)")
    horizon = params.get("horizon")
    if isinstance(horizon, bool) or not isinstance(horizon, int) or not (1 <= horizon <= MAX_HORIZON):
        raise _bad_request(f"params.horizon must be an integer between 1 and {MAX_HORIZON}")
    quantiles = params.get("quantiles")
    if quantiles is None:
        return horizon, list(DEFAULT_QUANTILES)
    if not isinstance(quantiles, list) or not quantiles or len(quantiles) > MAX_QUANTILES:
        raise _bad_request(f"params.quantiles must be a non-empty list of at most {MAX_QUANTILES} numbers")
    out: List[float] = []
    for q in quantiles:
        if not _is_number(q) or not (MIN_QUANTILE <= float(q) <= MAX_QUANTILE):
            raise _bad_request(f"params.quantiles values must be numbers between {MIN_QUANTILE} and {MAX_QUANTILE}")
        if float(q) not in out:
            out.append(float(q))
    return horizon, out


def parse_input(input_data: Any) -> List[np.ndarray]:
    if not isinstance(input_data, list) or not input_data:
        raise _bad_request("input_data must be a non-empty list of time series (lists of numbers / nulls)")
    # A flat list of numbers is one series.
    if all(v is None or not isinstance(v, list) for v in input_data):
        input_data = [input_data]
    if len(input_data) > MAX_SERIES:
        raise _bad_request(f"input_data has {len(input_data)} series, the maximum is {MAX_SERIES}")
    series: List[np.ndarray] = []
    for i, values in enumerate(input_data):
        if not isinstance(values, list):
            raise _bad_request(f"input_data[{i}] must be a list of numbers / nulls")
        row: List[float] = []
        for j, v in enumerate(values):
            if v is None:
                row.append(math.nan)
            elif _is_number(v) and math.isfinite(float(v)):
                row.append(float(v))
            else:
                raise _bad_request(f"input_data[{i}][{j}]: expected a finite number or null, got {v!r:.50}")
        arr = np.asarray(row[-CONTEXT_LENGTH:], dtype=np.float32)
        if int(np.count_nonzero(~np.isnan(arr))) < MIN_POINTS:
            raise _bad_request(f"input_data[{i}]: a series needs at least {MIN_POINTS} non-null points")
        series.append(arr)
    return series


def _to_numpy(x: Any) -> np.ndarray:
    if hasattr(x, "detach"):
        x = x.detach().cpu().float().numpy()
    return np.asarray(x, dtype=np.float64)


def forecast(input_data: Any, params: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    horizon, quantiles = parse_params(params)
    series = parse_input(input_data)
    # The point forecast is the median: always predict it, even when not requested.
    levels = sorted(set(quantiles) | {0.5})
    pipe = load_pipeline()
    _, batch_size = worker_common.get_gate_limits()

    import torch

    results: List[Dict[str, Any]] = []
    for start in range(0, len(series), max(1, batch_size)):
        chunk = [torch.from_numpy(s) for s in series[start : start + batch_size]]
        q_pred, _mean = pipe.predict_quantiles(chunk, prediction_length=horizon, quantile_levels=levels)
        for item in q_pred:
            # Chronos-2: (n_variates=1, horizon, n_quantiles); Chronos-Bolt: (horizon, n_quantiles)
            arr = _to_numpy(item).reshape(-1, horizon, len(levels))[0]
            arr = np.round(arr, 6)
            by_level = {lv: arr[:, k].tolist() for k, lv in enumerate(levels)}
            results.append(
                {
                    "values": by_level[0.5],
                    "quantiles": {_quantile_key(q): by_level[q] for q in quantiles},
                }
            )
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ForecastingResponse)
async def run(request: ForecastingRequest) -> ForecastingResponse:
    """Forecast every series of input_data `horizon` steps ahead."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(forecast, request.input_data, request.params)
                return ForecastingResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing forecasting: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing forecasting",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Forecasting utility")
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
