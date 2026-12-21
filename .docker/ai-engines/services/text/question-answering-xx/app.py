"""
HuggingFace Question Answering Service

Extractive QA: the answer is a span of the context, or nothing when the context
does not hold it (`found: false`). Answers are never generated.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple, Union

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field, ValidationError
from transformers import pipeline

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
MODEL_NAME = os.getenv("MODEL_NAME", "deepset/xlm-roberta-base-squad2")
MODEL_REVISION = os.getenv("MODEL_REVISION", "a5fab9908c8d856e8c583fd41ba6d92444e46477")
MAX_SEQ_LEN = int(os.getenv("MAX_SEQ_LEN", "384"))
DOC_STRIDE = int(os.getenv("DOC_STRIDE", "128"))
MAX_CONTEXT_CHARS = int(os.getenv("MAX_CONTEXT_CHARS", "50000"))


class QuestionAnsweringParams(BaseModel):
    """`question` is shared by every plain-string input; `min-score` drops low-confidence spans."""

    class Config:  # pydantic v1 (pinned < 2)
        allow_population_by_field_name = True

    question: Optional[str] = Field(None, description="Question asked of each input when the input is text")
    min_score: float = Field(
        0.0,
        ge=0.0,
        le=1.0,
        alias="min-score",
        description="A span scoring below it is reported as not found",
    )


class QuestionAnsweringRequest(BaseModel):
    input_data: Any = Field(
        ...,
        description="A context string, a {question, context} object, or a list of either",
    )
    params: Optional[QuestionAnsweringParams] = None


class QuestionAnsweringResponse(BaseModel):
    result: Any = Field(..., description="One answer object, or a list of them in input order")


def load_qa_pipeline() -> Any:
    cache_key = "question-answering-xx"
    if cache_key not in TASK_CACHE:
        logger.info("Loading question-answering-xx pipeline (model=%s, revision=%s)...", MODEL_NAME, MODEL_REVISION)
        TASK_CACHE[cache_key] = pipeline(
            task="question-answering",
            model=MODEL_NAME,
            tokenizer=MODEL_NAME,
            revision=MODEL_REVISION,
            device="cpu",
        )
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_qa_pipeline)
    except Exception:
        logger.exception("Failed to load question-answering-xx pipeline")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="HuggingFace Question Answering Service",
    description="API for HuggingFace extractive question answering",
    version="2.0.0",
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

router = APIRouter(prefix="/text-question-answering-xx")


def _normalize(input_data: Any, params: QuestionAnsweringParams) -> List[Any]:
    """One entry per input, in input order: a (question, context) pair or {"error": reason}.

    A bad entry fails alone: the other inputs of the same request are still answered.
    """
    shared_question = (params.question or "").strip()
    single = not isinstance(input_data, (list, tuple))
    items = [input_data] if single else list(input_data)

    entries: List[Any] = []
    for item in items:
        if isinstance(item, dict):
            question = str(item.get("question") or "").strip()
            context = item.get("context")
        elif isinstance(item, str):
            question, context = shared_question, item
        else:
            entries.append({"error": f"unsupported input item: {type(item).__name__}"})
            continue

        if isinstance(context, str) and not question:
            entries.append({"error": "'question' is required (use params.question for string inputs)"})
        elif not isinstance(context, str):
            entries.append({"error": "'context' must be a string"})
        elif not context.strip():
            entries.append({"error": "'context' cannot be empty"})
        elif len(context) > MAX_CONTEXT_CHARS:
            entries.append({"error": f"'context' is {len(context)} characters, the limit is {MAX_CONTEXT_CHARS}"})
        else:
            entries.append((question, context))
    return entries


def _answer(output: Dict[str, Any], min_score: float) -> Dict[str, Any]:
    """The reported span, whitespace trimmed, with `start`/`end` kept on the same characters."""
    raw = output.get("answer") or ""
    score = float(output.get("score") or 0.0)
    text = raw.strip()

    if not text or score < min_score:
        return {"text": "", "score": score, "start": 0, "end": 0, "found": False}

    start = int(output.get("start") or 0)
    end = int(output.get("end") or 0)
    leading = len(raw) - len(raw.lstrip())
    trailing = len(raw) - len(raw.rstrip())
    start, end = start + leading, max(start + leading, end - trailing)
    return {"text": text, "score": score, "start": start, "end": end, "found": True}


def _infer(entries: List[Any], min_score: float) -> List[Dict[str, Any]]:
    """Answers every valid entry in one batched call (longest contexts last), in input order."""
    _, batch_size = worker_common.get_gate_limits()
    results: List[Any] = list(entries)

    pairs: List[Tuple[int, Tuple[str, str]]] = [
        (index, entry) for index, entry in enumerate(entries) if isinstance(entry, tuple)
    ]
    if not pairs:
        return results

    pairs.sort(key=lambda indexed: len(indexed[1][1]))
    questions = [pair[0] for _, pair in pairs]
    contexts = [pair[1] for _, pair in pairs]

    try:
        outputs = load_qa_pipeline()(
            question=questions,
            context=contexts,
            top_k=1,
            handle_impossible_answer=True,
            max_seq_len=MAX_SEQ_LEN,
            doc_stride=DOC_STRIDE,
            batch_size=batch_size,
        )
        if len(outputs) != len(pairs):
            raise RuntimeError(f"expected {len(pairs)} answers, got {len(outputs)}")
    except Exception:
        # One entry failing must not sink the request: retry alone so the others still answer.
        logger.exception("Batched question answering failed, retrying entry by entry")
        for index, (question, context) in pairs:
            try:
                output = load_qa_pipeline()(
                    question=question,
                    context=context,
                    top_k=1,
                    handle_impossible_answer=True,
                    max_seq_len=MAX_SEQ_LEN,
                    doc_stride=DOC_STRIDE,
                )
            except Exception as error:
                results[index] = {"error": f"inference failed: {error}"}
            else:
                results[index] = _answer(output, min_score)
        return results

    for (index, _), output in zip(pairs, outputs):
        results[index] = _answer(output, min_score)
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=QuestionAnsweringResponse)
async def run_qa(request: Union[QuestionAnsweringRequest, Dict[str, Any]]) -> QuestionAnsweringResponse:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            if not isinstance(request, QuestionAnsweringRequest):
                try:
                    request = QuestionAnsweringRequest(**request)
                except ValidationError as e:
                    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=e.errors()) from e
            params = request.params or QuestionAnsweringParams()
            entries = _normalize(request.input_data, params)
            if not entries:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Input data cannot be empty")

            results = await asyncio.to_thread(_infer, entries, params.min_score)
            result = results if isinstance(request.input_data, (list, tuple)) else results[0]
            return QuestionAnsweringResponse(result=result)
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Question answering service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the question-answering-xx pipeline and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_qa_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)

    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=5000)
