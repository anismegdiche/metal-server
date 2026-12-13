"""
Shared helpers for Metal AI Engine FastAPI services (Phase 2).
"""
from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Callable, List, Tuple

from fastapi import HTTPException, Request, status

logger = logging.getLogger(__name__)

_gate = asyncio.Semaphore(1)
_waiting = 0


def get_gate_limits() -> tuple[int, int]:
    max_queue = int(os.getenv("MAX_QUEUE", "2"))
    batch_size = int(os.getenv("BATCH_SIZE", "16"))
    return max_queue, batch_size


async def acquire_inference_slot(max_queue: int) -> None:
    global _waiting
    if _waiting >= max_queue:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="queue full",
            headers={"Retry-After": "1"},
        )
    _waiting += 1


def release_waiting_slot() -> None:
    global _waiting
    _waiting = max(0, _waiting - 1)


def prepare_batch_inputs(inputs: List[str]) -> Tuple[List[int], List[str]]:
    """Return (original_indices, sorted_inputs)."""
    indexed = list(enumerate(inputs))
    indexed.sort(key=lambda t: len(t[1]))
    order = [i for i, _ in indexed]
    sorted_inputs = [s for _, s in indexed]
    return order, sorted_inputs


def restore_batch_order(results: List[Any], order: List[int]) -> List[Any]:
    out: List[Any] = [None] * len(results)  # type: ignore[list-item]
    for new_pos, orig_idx in enumerate(order):
        out[orig_idx] = results[new_pos]
    return out


def apply_torch_threads() -> None:
    try:
        import torch

        n = int(os.getenv("TORCH_THREADS", "1"))
        if n > 0:
            torch.set_num_threads(n)
    except Exception:
        pass