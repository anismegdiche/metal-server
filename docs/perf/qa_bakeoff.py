"""
Question-answering bake-off harness (Phase 0).

Runs extractive-QA candidates on docs/perf/qa-eval.json inside the existing
`ai-engines-text-question-answering-xx` image (transformers 4.57 + torch CPU), and writes
docs/perf/qa-bakeoff.json. One model per subprocess so RAM is released between runs.

    docker run --rm \
        -v "$PWD/docs/perf:/work" -v "$cachedir:/hf-cache" \
        -e HF_HOME=/hf-cache -e HF_HUB_DISABLE_XET=1 \
        ai-engines-text-question-answering-xx:latest \
        python /work/qa_bakeoff.py --eval /work/qa-eval.json --out /work/qa-bakeoff.json

This is a benchmark tool, not part of the server: it exists to prove the model choice
(pinned revisions below) and must run where `transformers` and `torch` are installed.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import re
import resource
import statistics
import subprocess
import sys
import time
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional

# Verified with the Hugging Face API (existence, license, weight size) on 2026-12-12.
CANDIDATES: List[Dict[str, Any]] = [
    {
        "id": "distilbert-base-cased-distilled-squad",
        "revision": "564e9b582944a57a3e586bbb98fd6f0a4118db7f",
        "label": "baseline (current)",
        "license": "apache-2.0",
        "weights_mb": 261,
        "training": "SQuAD v1.1 (no unanswerable examples)",
        "languages": "en",
    },
    {
        "id": "deepset/tinyroberta-squad2",
        "revision": "12b287c9df677e28b07f0a023850dba68c997dbf",
        "label": "small SQuAD2",
        "license": "cc-by-4.0",
        "weights_mb": 326,
        "training": "SQuAD v2.0 (unanswerable examples)",
        "languages": "en",
    },
    {
        "id": "deepset/roberta-base-squad2",
        "revision": "adc3b06f79f797d1c575d5479d6f5efe54a9e3b4",
        "label": "accurate SQuAD2",
        "license": "cc-by-4.0",
        "weights_mb": 496,
        "training": "SQuAD v2.0 (unanswerable examples)",
        "languages": "en",
    },
    {
        "id": "deepset/xlm-roberta-base-squad2",
        "revision": "a5fab9908c8d856e8c583fd41ba6d92444e46477",
        "label": "multilingual",
        "license": "cc-by-4.0",
        "weights_mb": 1110,
        "training": "SQuAD v2.0, XLM-R base encoder",
        "languages": "multilingual (trained on English SQuAD2)",
    },
]

BATCH_SIZE = 16
MAX_SEQ_LEN = 384
DOC_STRIDE = 128
TIMED_RUNS = 3


def normalize(text: str) -> str:
    """Case/accent/quote/whitespace insensitive form used for scoring."""
    text = unicodedata.normalize("NFKD", text or "")
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    text = text.replace("\u00a0", " ").replace("\u202f", " ")
    text = text.lower()
    text = re.sub(r"\s+", " ", text).strip()
    return text.strip(" .,;:!?\"'()[]{}")


def is_correct(prediction: str, expected: str) -> bool:
    """The expected span must appear in the predicted span."""
    p, g = normalize(prediction), normalize(expected)
    return bool(p) and bool(g) and g in p


def is_exact(prediction: str, expected: str) -> bool:
    return normalize(prediction) == normalize(expected)


def _ratio(items: List[Dict[str, Any]], predicate: Any) -> float:
    return round(sum(1 for item in items if predicate(item)) / len(items), 4) if items else 0.0


def summarize(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    """All reported metrics, computed from per-row predictions only."""
    answerable = [r for r in rows if r["expected"] is not None]
    unanswerable = [r for r in rows if r["expected"] is None]
    en = [r for r in answerable if r["lang"] == "en"]
    fr = [r for r in answerable if r["lang"] == "fr"]
    fp_en = [r for r in unanswerable if r["lang"] == "en"]
    fp_fr = [r for r in unanswerable if r["lang"] == "fr"]
    return {
        "answerable": len(answerable),
        "unanswerable": len(unanswerable),
        "accuracy": _ratio(answerable, lambda r: r["correct"]),
        "exact_match": _ratio(answerable, lambda r: r["exact"]),
        "abstention_rate_answerable": _ratio(answerable, lambda r: not r["found"]),
        "false_positive_rate": _ratio(unanswerable, lambda r: r["found"]),
        "accuracy_en": _ratio(en, lambda r: r["correct"]),
        "accuracy_fr": _ratio(fr, lambda r: r["correct"]),
        "abstention_rate_answerable_en": _ratio(en, lambda r: not r["found"]),
        "abstention_rate_answerable_fr": _ratio(fr, lambda r: not r["found"]),
        "false_positive_rate_en": _ratio(fp_en, lambda r: r["found"]),
        "false_positive_rate_fr": _ratio(fp_fr, lambda r: r["found"]),
    }


def sweep(rows: List[Dict[str, Any]], thresholds: List[float] = [0.05, 0.1, 0.2, 0.3, 0.5, 0.7]) -> List[Dict[str, Any]]:
    """What a `min_score` threshold would do: a found span below it becomes 'no answer'."""
    answerable = [r for r in rows if r["expected"] is not None]
    unanswerable = [r for r in rows if r["expected"] is None]
    out = []
    for threshold in thresholds:
        def kept(r: Dict[str, Any]) -> bool:
            return bool(r["found"]) and r["score"] >= threshold

        out.append(
            {
                "min_score": threshold,
                "accuracy": _ratio(answerable, lambda r: kept(r) and r["correct"]),
                "false_positive_rate": _ratio(unanswerable, kept),
                "abstention_rate_answerable": _ratio(answerable, lambda r: not kept(r)),
            }
        )
    return out


def load_rows(path: Path) -> List[Dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    rows = data["rows"]
    ids = set()
    answerable = 0
    for row in rows:
        assert row["id"] not in ids, f"duplicate id {row['id']}"
        ids.add(row["id"])
        assert row["context"].strip() and row["question"].strip(), f"empty row {row['id']}"
        if row["expected"] is not None:
            answerable += 1
            assert normalize(row["expected"]) in normalize(row["context"]), (
                f"expected span of {row['id']} is not literally in its context"
            )
    assert answerable and answerable < len(rows), "eval set needs answerable and unanswerable rows"
    return rows


def predict(pipe: Any, rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Run the pipeline in batches, sorted by context length, restored to input order."""
    order = sorted(range(len(rows)), key=lambda i: len(rows[i]["context"]))
    pairs = [{"question": rows[i]["question"], "context": rows[i]["context"]} for i in order]
    outputs = pipe(
        pairs,
        batch_size=BATCH_SIZE,
        top_k=1,
        handle_impossible_answer=True,
        max_seq_len=MAX_SEQ_LEN,
        doc_stride=DOC_STRIDE,
    )
    restored: List[Optional[Dict[str, Any]]] = [None] * len(rows)
    for position, index in enumerate(order):
        restored[index] = outputs[position]
    return [item for item in restored if item is not None]


def evaluate(model: Dict[str, Any], rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    # Imported here so the driver process never loads torch.
    import torch  # noqa: F401  (selects the CPU build, prints nothing)
    from transformers import pipeline

    started = time.perf_counter()
    pipe = pipeline(
        task="question-answering-xx",
        model=model["id"],
        tokenizer=model["id"],
        revision=model["revision"],
        device="cpu",
    )
    load_seconds = time.perf_counter() - started

    # Warm-up: first call also finishes lazy initialisation of tokenizer/model buffers.
    pipe(
        {"question": "Where is Paris?", "context": "Paris is the capital of France."},
        top_k=1,
        handle_impossible_answer=True,
        max_seq_len=MAX_SEQ_LEN,
        doc_stride=DOC_STRIDE,
    )

    outputs = predict(pipe, rows)
    assert len(outputs) == len(rows), "pipeline returned a different number of answers"

    results: List[Dict[str, Any]] = []
    for row, output in zip(rows, outputs):
        answer = (output.get("answer") or "").strip()
        results.append(
            {
                "id": row["id"],
                "lang": row["lang"],
                "kind": row["kind"],
                "expected": row["expected"],
                "answer": answer,
                "found": bool(answer),
                "score": round(float(output.get("score") or 0.0), 6),
                "correct": None if row["expected"] is None else is_correct(answer, row["expected"]),
                "exact": None if row["expected"] is None else is_exact(answer, row["expected"]),
            }
        )

    metrics = summarize(results)

    # Throughput: whole pipeline call (tokenize + forward + post-process), batch of 16.
    timings: List[float] = []
    for _ in range(TIMED_RUNS):
        started = time.perf_counter()
        predict(pipe, rows)
        timings.append(time.perf_counter() - started)
    best_seconds = min(timings)

    return {
        **{k: model[k] for k in ("id", "revision", "label", "license", "weights_mb", "training", "languages")},
        "load_seconds": round(load_seconds, 2),
        "rows_per_second": round(len(rows) / best_seconds, 2),
        "batch_seconds": round(best_seconds, 4),
        "timings_seconds": [round(t, 4) for t in timings],
        "median_seconds": round(statistics.median(timings), 4),
        "peak_rss_mb": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1),
        "metrics": metrics,
        "rows": results,
    }


def slug(model_id: str) -> str:
    return model_id.replace("/", "__")


def child(args: argparse.Namespace) -> None:
    model = next(m for m in CANDIDATES if m["id"] == args.model)
    rows = load_rows(Path(args.eval))
    result = evaluate(model, rows)
    out = Path(args.outdir) / f"{slug(model['id'])}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    m = result["metrics"]
    print(
        f"{model['id']}: acc={m['accuracy']:.3f} em={m['exact_match']:.3f} "
        f"fp={m['false_positive_rate']:.3f} en={m['accuracy_en']:.3f} fr={m['accuracy_fr']:.3f} "
        f"{result['rows_per_second']:.1f} rows/s",
        flush=True,
    )


def driver(args: argparse.Namespace) -> int:
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    selected = CANDIDATES if args.models == "all" else [m for m in CANDIDATES if m["id"] in args.models.split(",")]

    for model in selected:
        part = outdir / f"{slug(model['id'])}.json"
        if part.exists() and not args.force:
            print(f"{model['id']}: reusing {part}", flush=True)
            continue
        print(f"=== {model['id']} (revision {model['revision'][:12]})", flush=True)
        code = subprocess.call(
            [sys.executable, __file__, "--child", "--model", model["id"], "--eval", args.eval, "--outdir", str(outdir)],
            env={**os.environ, "TOKENIZERS_PARALLELISM": "false"},
        )
        if code != 0:
            print(f"{model['id']}: FAILED (exit {code})", flush=True)

    results = []
    for model in selected:
        part = outdir / f"{slug(model['id'])}.json"
        if part.exists():
            result = json.loads(part.read_text(encoding="utf-8"))
            # Recompute derived metrics from the stored predictions so the report always
            # matches the current metric definition (no re-inference needed).
            result["metrics"] = summarize(result["rows"])
            result["threshold_sweep"] = sweep(result["rows"])
            results.append(result)

    if not results:
        print("no model produced a result", file=sys.stderr)
        return 1

    best_accuracy = max(r["metrics"]["accuracy"] for r in results)
    eligible = [
        r for r in results if r["metrics"]["accuracy"] >= best_accuracy - 0.03 and r["metrics"]["false_positive_rate"] <= 0.15
    ]
    winner = max(eligible, key=lambda r: r["rows_per_second"]) if eligible else None

    report = {
        "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "eval_set": str(Path(args.eval).name),
        "environment": {
            "platform": platform.platform(),
            "python": platform.python_version(),
            "cpu_count": os.cpu_count(),
            "batch_size": BATCH_SIZE,
            "max_seq_len": MAX_SEQ_LEN,
            "doc_stride": DOC_STRIDE,
            "timed_runs": TIMED_RUNS,
            "timings": "best of 3 whole-pipeline passes (batch 16, sorted by context length)",
            "load_seconds_includes": "first-time weight download (cold HF cache) plus model load",
            "pipeline": "handle_impossible_answer=True, top_k=1",
        },
        "decision_rule": {
            "best_accuracy": best_accuracy,
            "max_accuracy_gap": 0.03,
            "max_false_positive_rate": 0.15,
            "eligible": [r["id"] for r in eligible],
            "winner": winner["id"] if winner else None,
        },
        "models": results,
    }
    Path(args.out).write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    print("\nmodel                                    acc    em     fp   abst   en     fr    rows/s  load_s  ram_mb")
    for r in results:
        m = r["metrics"]
        print(
            f"{r['id']:<40} {m['accuracy']:.3f}  {m['exact_match']:.3f}  {m['false_positive_rate']:.3f}  "
            f"{m['abstention_rate_answerable']:.3f}  {m['accuracy_en']:.3f}  {m['accuracy_fr']:.3f}  "
            f"{r['rows_per_second']:>6.1f}  {r['load_seconds']:>6.2f}  {r['peak_rss_mb']:>6.0f}"
        )
    print(f"\nwinner: {winner['id'] if winner else 'none (no candidate meets the rule)'}")
    print(f"written: {args.out}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--eval", default="/work/qa-eval.json")
    parser.add_argument("--out", default="/work/qa-bakeoff.json")
    parser.add_argument("--outdir", default="/work/qa-bakeoff.parts")
    parser.add_argument("--models", default="all", help="'all' or a comma-separated list of model ids")
    parser.add_argument("--force", action="store_true", help="re-run models that already have a part file")
    parser.add_argument("--child", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--model", default="", help=argparse.SUPPRESS)
    args = parser.parse_args()
    return child(args) if args.child else driver(args)


if __name__ == "__main__":
    sys.exit(main())
