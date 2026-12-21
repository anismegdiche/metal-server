# Question-answering bake-off (Phase 0)

**Decision: `deepset/xlm-roberta-base-squad2`, pinned at revision `a5fab9908c8d856e8c583fd41ba6d92444e46477` (cc-by-4.0, 1110 MB safetensors).**

It is the only candidate that both reaches the best answerable accuracy and stays under the 15% false-positive ceiling, and it is the only one that holds up in French. The current model (`distilbert-base-cased-distilled-squad`) answers **every** unanswerable row (15/15), which is exactly the silent-wrong-data failure this phase had to measure.

- Eval set: [`qa-eval.json`](./qa-eval.json) — 50 rows (25 EN / 25 FR), 35 answerable (70%), 15 unanswerable (30%), 19 email / 17 ticket / 14 OCR-noise.
- Raw results: [`qa-bakeoff.json`](./qa-bakeoff.json) — per-row predictions, metrics, `min_score` sweep.
- Harness: [`qa_bakeoff.py`](./qa_bakeoff.py) — runs inside the existing QA image, pins each revision, `handle_impossible_answer=True`.

## Method

- **Hardware:** Intel i5-1145G7, 4 cores / 8 threads, CPU only (no GPU).
- **Runtime:** `ai-engines-text-question-answering-xx` image — transformers 4.57.6, torch 2.15.0+cpu.
- **Pipeline settings:** `handle_impossible_answer=True`, `top_k=1`, `max_seq_len=384`, `doc_stride=128`, batch 16; inputs sorted by context length then restored to eval order.
- **Throughput:** best of 3 whole-pipeline passes over the 50 rows (tokenizer + forward + post-process), model already loaded.
- **Scoring:** predicted span must contain the expected span after case/accent/quote/whitespace normalisation; exact match reported separately. Every expected span was verified to appear literally in its context.
- **Revisions pinned:** `564e9b5` (distilbert), `12b287c` (tinyroberta), `adc3b06` (roberta-base), `a5fab99` (xlm-roberta).

## Results

| Model | Acc | EM | FP (unans.) | Abstain (ans.) | EN acc | FR acc | EN FP | FR FP | rows/s | RAM MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `distilbert-base-cased-distilled-squad` (current) | 57.1% | 37.1% | **100.0%** | 0.0% | 72.2% | 41.2% | 7/7 | 8/8 | 14.9 | 748 |
| `deepset/tinyroberta-squad2` | 65.7% | 48.6% | 40.0% | 17.1% | 83.3% | 47.1% | 0/7 | 6/8 | 13.0 | 734 |
| `deepset/roberta-base-squad2` | 57.1% | 42.9% | 6.7% | 34.3% | 77.8% | 35.3% | 0/7 | 1/8 | 4.8 | 966 |
| **`deepset/xlm-roberta-base-squad2`** | **77.1%** | **62.9%** | **13.3%** | 14.3% | 77.8% | **76.5%** | 0/7 | 2/8 | 7.8 | 1287 |

Decision rule: best accuracy 77.1%, so the accuracy floor is 74.1% and the false-positive ceiling is 15%. Only xlm-roberta is eligible.

**What the numbers say:**

- The baseline never abstains (0% abstention, 100% FP). It always returns a span, so an ETL cannot tell a real answer from a guess — this is the bug, quantified.
- `roberta-base-squad2` looks trustworthy on unanswerable rows (6.7% FP) but only because it abstains on 59% of **answerable** French rows. In French it turns "no wrong data" into "no data" (35% accuracy) — a different failure, not a fix.
- `tinyroberta-squad2` is excellent on English (83.3% accuracy, 0/7 FP) and unusable in French (75% FP on French unanswerable rows). English-only, as its card states.
- `xlm-roberta-base-squad2` is the only candidate whose English and French accuracy stay within 2 points of each other (77.8% / 76.5%). The model card only evidences German for non-English (MLQA/XQuAD); the French result here is new evidence.

**The two remaining false positives are semantic near-misses, not random spans:**

| Row | Question | Returned | Score |
| --- | --- | --- | --- |
| `fr-20` | "Quelle est la date de livraison prévue ?" (delivery date) | `19/06/2025` — the *expédition* date | 0.74 |
| `fr-23` | "Quand le contrat expire-t-il ?" (when does it expire) | `30 avril 2025` — the *signature deadline* | 0.36 |

That is the expected behaviour of an extractive reader: it returns the span that best answers the question, and a near-synonym date is a plausible answer. It means `found: true` is not a correctness proof; the ETL still needs field-level validation.

## `min_score` does not clean up the false positives

| `min_score` | xlm acc | xlm FP | xlm abstain | tiny acc | tiny FP |
| --- | --- | --- | --- | --- | --- |
| 0 (default) | 77.1% | 13.3% | 14.3% | 65.7% | 40.0% |
| 0.20 | 77.1% | 13.3% | 20.0% | 51.4% | 0.0% |
| 0.30 | 71.4% | 13.3% | 25.7% | 48.6% | 0.0% |
| 0.50 | 65.7% | 6.7% | 34.3% | 42.9% | 0.0% |

On the winning model, the false-positive scores overlap the correct-answer scores: raising the threshold only converts correct answers into nulls until 0.5, where one false positive survives and accuracy has already lost 11.4 points. Keep `min_score` at `0` by default, expose it as a precision knob, and never present it as a safety gate.

## Why not the faster models

- `tinyroberta-squad2` is 1.7× faster and better on English alone, but the plan set is bilingual and its French false-positive rate is 75%. Speed is not worth poisoning French fields.
- `roberta-base-squad2` is slower than the multilingual model here (4.8 vs 7.8 rows/s) and covers one language. It is dominated on both axes.
- A two-model setup (English default + multilingual opt-in) is unnecessary: one model is within 1.3 points EN→FR and removes a second image, a second cache, and a routing branch.

## Phase 1 requirements this bake-off established

- **`protobuf==3.20.3` must be added to the image.** XLM-R's fast tokenizer converts the sentencepiece model at load time, and `sentencepiece` 0.1.99's generated `pb2` module raises `Descriptors cannot be created directly` against protobuf ≥ 4. Without the pin, `pipeline()` silently falls through to a `TypeError: ... missing 1 required positional argument: 'tokenizer'`.
- **`sentencepiece` must stay installed** (XLM-R tokenizer).
- **Pre-download at build time with the pinned revision:** `snapshot_download("deepset/xlm-roberta-base-squad2", revision="a5fab99...")` (~1.1 GB).
- **Image cost:** ~+850 MB of weights versus the current baseline, and 1287 MB peak RSS during inference (748 MB for distilbert). On this 8-thread CPU: 7.8 rows/s at batch 16 versus 14.9 — about 1.9× slower per row. Batch 16 is the right setting; throughput scales with instance count.
- **`found` comes from the pipeline's null answer** (`handle_impossible_answer=True`), which is well behaved on this model: it refuses 14.3% of answerable rows (5 of 35) instead of guessing, and still emits a span on 13.3% of truly unanswerable rows.

## Limitations

- **n = 35 answerable rows**, 18 EN / 17 FR: one row is 2.9 points overall and 5.6 points per language, so the 3-point decision band is roughly one row. The ranking (xlm vs the rest) is far outside that noise; the tiny differences between the English-only models are not.
- Single CPU, single run, CPU-only torch. Absolute rows/s will differ on production hardware; the ratio is what matters.
- The set is synthetic but realistic (emails, tickets, OCR-like noise). It should grow with real failing rows once Phase 3 ships, and every production miss should become a row here.
- Extractive only, as specified: the answer must appear literally in the context. Questions that need inference (e.g. "was the deadline respected?") are out of scope.

## Reproduce

```bash
# weights are cached in ./qa-cache; the first run downloads ~2.2 GB
docker run --rm \
  -v "$PWD/docs/perf:/work" -v "$PWD/qa-cache:/hf-cache" \
  -e HF_HOME=/hf-cache -e HF_HUB_DISABLE_XET=1 \
  ai-engines-text-question-answering-xx:latest \
  sh -c "pip install -q 'protobuf==3.20.3' && python /work/qa_bakeoff.py --eval /work/qa-eval.json --out /work/qa-bakeoff.json"

# re-run a single candidate
docker run --rm ... python /work/qa_bakeoff.py --models deepset/xlm-roberta-base-squad2 --force
```
