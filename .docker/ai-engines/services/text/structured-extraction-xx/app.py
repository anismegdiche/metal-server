"""
Structured Extraction Service

FastAPI service filling a JSON template from free text with NuExtract
(numind/NuExtract-1.5-tiny, MIT, Qwen2.5-0.5B fine-tune, multilingual). Greedy decoding on CPU.

Request:  {"input_data": str | list[str], "params": {"template": object | str, "examples"?: [...], "max_new_tokens"?: int}}
Response: {"result": [object | null, ...]}  (aligned with the input order)
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

import torch
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from transformers import AutoModelForCausalLM, AutoTokenizer

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}
MODEL_NAME = os.getenv("MODEL_NAME", "numind/NuExtract-1.5-tiny")
MODEL_REVISION = os.getenv("MODEL_REVISION", "63e2e80c804d9c97f3f19a4aa25613e7beca83c9")
# Max number of tokens of the input text kept in the prompt (longer texts are truncated).
MAX_INPUT_TOKENS = int(os.getenv("MAX_INPUT_TOKENS", "4000"))
DEFAULT_MAX_NEW_TOKENS = int(os.getenv("DEFAULT_MAX_NEW_TOKENS", "512"))
MAX_NEW_TOKENS_LIMIT = int(os.getenv("MAX_NEW_TOKENS_LIMIT", "2048"))
# Number of texts generated together (left-padded batch)
GENERATION_BATCH_SIZE = int(os.getenv("GENERATION_BATCH_SIZE", "4"))
MAX_EXAMPLES = 5
END_OUTPUT = "<|end-output|>"


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_model)
    except Exception:
        logger.exception("Failed to load structured-extraction-xx model")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Structured Extraction Service",
    description="API for template-based structured extraction (NuExtract)",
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

router = APIRouter(prefix="/text-structured-extraction-xx")


class ExtractionRequest(BaseModel):
    input_data: Any = Field(..., description="Text or list of texts")
    params: Optional[Dict[str, Any]] = None


class ExtractionResponse(BaseModel):
    result: Any


def load_model() -> Any:
    """Load and cache the tokenizer + causal LM."""
    if "model" not in TASK_CACHE:
        logger.info("Loading structured-extraction-xx model (model=%s)...", MODEL_NAME)
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, revision=MODEL_REVISION)
        tokenizer.padding_side = "left"
        if tokenizer.pad_token is None:
            tokenizer.pad_token = tokenizer.eos_token
        model = AutoModelForCausalLM.from_pretrained(MODEL_NAME, revision=MODEL_REVISION, torch_dtype=torch.float32)
        model.eval()
        eos_ids = [tokenizer.eos_token_id]
        end_id = tokenizer.convert_tokens_to_ids(END_OUTPUT)
        if isinstance(end_id, int) and end_id != tokenizer.unk_token_id and end_id not in eos_ids:
            eos_ids.append(end_id)
        TASK_CACHE["tokenizer"] = tokenizer
        TASK_CACHE["eos_ids"] = [i for i in eos_ids if i is not None]
        TASK_CACHE["model"] = model
        logger.info("Structured-extraction model loaded successfully.")
    return TASK_CACHE["model"]


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def _parse_json_param(value: Any, name: str) -> Any:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError as e:
            raise _unprocessable(f"'{name}' is not valid JSON: {e}")
    if not isinstance(value, (dict, list)) or not value:
        raise _unprocessable(f"'{name}' must be a non-empty JSON object")
    return value


def validate_request(request: ExtractionRequest) -> tuple[List[str], str, List[str], int]:
    data = request.input_data
    if isinstance(data, str):
        texts = [data]
    elif isinstance(data, list) and data and all(isinstance(t, str) for t in data):
        texts = data
    else:
        raise _unprocessable("'input_data' must be a string or a non-empty list of strings")

    params = request.params or {}
    if "template" not in params or params["template"] in (None, ""):
        raise _unprocessable("'params.template' is required (JSON object or JSON string)")
    template = json.dumps(_parse_json_param(params["template"], "params.template"), indent=4, ensure_ascii=False)

    examples_raw = params.get("examples") or []
    if not isinstance(examples_raw, list) or len(examples_raw) > MAX_EXAMPLES:
        raise _unprocessable(f"'params.examples' must be a list of at most {MAX_EXAMPLES} items")
    examples: List[str] = []
    for i, ex in enumerate(examples_raw):
        if not isinstance(ex, dict) or "output" not in ex:
            raise _unprocessable(f"'params.examples[{i}]' must be an object {{input, output}}")
        output = _parse_json_param(ex["output"], f"params.examples[{i}].output")
        # NuExtract's documented few-shot format only carries the filled template ("### Example:" blocks);
        # the example's "input" text is accepted for readability but not sent to the model.
        examples.append(json.dumps(output, indent=4, ensure_ascii=False))

    max_new_tokens = params.get("max_new_tokens", DEFAULT_MAX_NEW_TOKENS)
    if not isinstance(max_new_tokens, int) or isinstance(max_new_tokens, bool) or not (
        1 <= max_new_tokens <= MAX_NEW_TOKENS_LIMIT
    ):
        raise _unprocessable(f"'params.max_new_tokens' must be an integer between 1 and {MAX_NEW_TOKENS_LIMIT}")
    return texts, template, examples, max_new_tokens


def _truncate_text(tokenizer: Any, text: str) -> str:
    ids = tokenizer(text, add_special_tokens=False)["input_ids"]
    if len(ids) <= MAX_INPUT_TOKENS:
        return text
    logger.info("Input truncated from %d to %d tokens", len(ids), MAX_INPUT_TOKENS)
    return tokenizer.decode(ids[:MAX_INPUT_TOKENS], skip_special_tokens=True)


def build_prompt(template: str, examples: List[str], text: str) -> str:
    prompt = f"<|input|>\n### Template:\n{template}\n"
    for example in examples:
        prompt += f"### Example:\n{example}\n"
    prompt += f"### Text:\n{text}\n\n<|output|>"
    return prompt


_TRAILING_COMMA = re.compile(r",\s*([}\]])")


def parse_output(output: str) -> Optional[Any]:
    """Parse the generated JSON (null when it can't be parsed)."""
    output = output.split(END_OUTPUT)[0].strip()
    candidates = [output]
    start, end = output.find("{"), output.rfind("}")
    if start != -1 and end > start:
        candidates.append(output[start : end + 1])
    for candidate in candidates:
        for c in (candidate, _TRAILING_COMMA.sub(r"\1", candidate)):
            try:
                parsed = json.loads(c)
                if isinstance(parsed, (dict, list)):
                    return parsed
            except json.JSONDecodeError:
                continue
    return None


def extract(texts: List[str], template: str, examples: List[str], max_new_tokens: int) -> List[Optional[Any]]:
    model = load_model()
    tokenizer = TASK_CACHE["tokenizer"]
    prompts = [build_prompt(template, examples, _truncate_text(tokenizer, t)) for t in texts]
    order, sorted_prompts = worker_common.prepare_batch_inputs(prompts)
    results: List[Optional[Any]] = []
    with torch.inference_mode():
        for i in range(0, len(sorted_prompts), GENERATION_BATCH_SIZE):
            batch = sorted_prompts[i : i + GENERATION_BATCH_SIZE]
            enc = tokenizer(batch, return_tensors="pt", padding=True)
            out = model.generate(
                **enc,
                max_new_tokens=max_new_tokens,
                do_sample=False,
                num_beams=1,
                eos_token_id=TASK_CACHE["eos_ids"],
                pad_token_id=tokenizer.pad_token_id,
            )
            generated = out[:, enc["input_ids"].shape[1] :]
            for seq in tokenizer.batch_decode(generated, skip_special_tokens=False):
                seq = seq.replace(tokenizer.pad_token or "", "").replace(tokenizer.eos_token or "", "")
                results.append(parse_output(seq))
    return worker_common.restore_batch_order(results, order)


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=ExtractionResponse)
async def run(request: ExtractionRequest) -> ExtractionResponse:
    """Fill the JSON template from each input text."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    texts, template, examples, max_new_tokens = validate_request(request)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(extract, texts, template, examples, max_new_tokens)
                return ExtractionResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing structured extraction: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing structured extraction",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Structured extraction utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the model and exit")
    args = parser.parse_args()

    if args.load_pipe:
        worker_common.apply_torch_threads()
        try:
            load_model()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
