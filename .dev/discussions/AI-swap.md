# AI Engine Swap — Session Record

> Consolidated and de-duplicated from two exports:
>
> - **Claude — "ETL pipeline with Docker-based AI models"** (2026-11-26 → 2026-12-08): design, diagnosis, model audit.
> - **OpenCode — "metal - ai models swap"** (2026-12-04 → 2026-12-08, exported 12-10): implementation, builds, runtime fixes.
>
> A third, later session — **Claude continuity, `Claude_11112026.md`** (2026-12-11) — added the 17-task wave, the `document`/`data` engines and the shared model images. It is recorded as its own snapshot in §6.7 rather than folded into the earlier ones.
>
> This file is the single reference for **what was decided, what was implemented, and what is left**.

## 1. Goal and constraints

Metal runs user-defined ETL plans; a `run` step calls Python AI services in Docker (HuggingFace/FastAPI), managed by dockerode and balanced by caddy-docker-proxy.

- **Target:** fast and reliable AI steps on **CPU**, shipped as an open-source **local install** (users run `docker.sock` and build images themselves). GPU support may come later.
- **Keep:** the plan DSL, the `${{ $result... }}` output shapes, one Node instance, no new infrastructure (no Redis / BullMQ / ZeroMQ).
- **Zero-shot stays on GLiClass**; OCR and "no-swap" models keep their models.
- **Migration rule:** change the engine inside the service, never the HTTP contract.

## 2. Architecture decision: keep HTTP + Caddy

| Option                     | Verdict                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **HTTP + Caddy (current)** | ✅ **Keep.** The bottleneck is inference fan-out, not the transport.                                                                                                       |
| BullMQ + Redis             | ❌ Adds a container + a second retry policy; durable queue buys nothing when a restart replays the plan.                                                                   |
| ZeroMQ + LMDB              | ❌ Viable, but ~200 lines of broker (READY pull, in-flight table, heartbeats, bisect) to replace what exists; only justified by a "no extra container" install constraint. |

Why:

- The plan layer already owns retry / skip / sink (`OnErrorRow`); a queue would duplicate it.
- A restart replays the plan, so queue durability is not required.
- Inference time dwarfs any transport latency gain.
- LMDB can still serve as a **result cache** (`hash(model + version + batch)`), in either design; it is not a queue.

**Optional later (only if needed):** drop Caddy while keeping HTTP — publish each container on an ephemeral host port, keep `{url, inflight}` in Node, dispatch to the least-busy instance. Removes caddy-docker-proxy, its labels, and the `docker.sock` mount (a root-equivalent surface).

## 3. Diagnosed root causes of the slowness

From the code spec (`Run.ts`, `absAiEngine.ts`, `AiDocker.ts`, service `app.py`):

1. `Run()` fans **all rows** out with `Promise.all` — unbounded concurrency, one POST per row.
2. Python returns **429 when average process CPU > `MAX_LOAD`**; inference is CPU work, so a working container rejects the next requests.
3. Caddy marks an upstream unhealthy for 10 s after **one** 429 (`max_fails 1`) → under load no healthy upstream, then 503.
4. `_postData` / `_postOcrData` retry **every 200 ms forever** for 429 *and* every other error → retry storm; `on-error` can never fire.
5. Python `async def` endpoints run blocking inference on the event loop → `/health` and 429 are blocked while inferring.
6. `/health` returns healthy **before the model is loaded** (lazy load on first request); freshly scaled containers get traffic, block on weight load, Caddy times out, Node retries.
7. No `batch_size` passed to HF pipelines (defaults to 1).
8. `Run()` mutates shared `$context.$row` / `$result` while sibling rows run concurrently → data race.
9. `Utils.Wait(IsHealthy)` runs **per row** and its return value is ignored.
10. `on-error.scope = row` is fully sequential — the slowest path.
11. Autoscaling is CPU-sampled every 20 s, one container per tick, reacting after the storm.
12. Possible OOM: `mbart-large-50` ≈ 2.4 GB fp32 vs 2 GB default container memory.

## 4. Agreed fix plan (designed 2026-12-08, implemented in code since; benchmark still owed)

| Phase                     | Change                                                                                                                                                                                                                                                                                                                  | Why                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **0. Baseline**           | Benchmark 2000 rows (sentiment + translation): total time, rows/s, 429s, retries, avg CPU, containers. Re-run after each phase.                                                                                                                                                                                         | Without a baseline the gains can't be proven.                          |
| **1. Correctness**        | Per-row evaluation context (clone `$context`, own `$row`/`$result`). Test with concurrent rows.                                                                                                                                                                                                                         | Real data bug; batching needs per-row eval.                            |
| **2. Python worker**      | Shared `worker_common.py`: load model in `lifespan` before healthy (503 until ready); drop CPU-based 429; `Semaphore(1)` + bounded `MAX_QUEUE` (429 = queue full); inference via `asyncio.to_thread`; accept `str \| list[str]` with real `batch_size`; sort by length / restore order; `TORCH_THREADS` from CPU limit. | Removes retry storm and "healthy but not loaded"; makes batching real. |
| **3. Node batching**      | Evaluate `ai/task/params/input` per row; group by stable hash of `{ai, task, params}`; chunk text 32–64, media 4–8; limiter = `instances × maxInflightPerInstance`; map back by `__idx__`; batch failure → per-row fallback so row-scope `on-error` still works. OCR stays per-row but limited.                         | Main throughput win; caps fan-out at the source.                       |
| **4. Retry + health**     | `postWithRetry`: max attempts, exponential backoff + jitter, honor `Retry-After`, timeout; retry only 429/503/network/timeout, fail fast on other 4xx; health-wait once per step and respect the result.                                                                                                                | Stops infinite hangs; makes failures visible.                          |
| **5. Row-scope on-error** | Run `on-error.scope = row` through the same bounded dispatcher, keeping skip/retry/sink semantics.                                                                                                                                                                                                                      | Removes the slowest path.                                              |
| **6. Scaling**            | Scale on **pending batches per instance** + pre-scale at step start; keep CPU scale-down + grace. Caddy: `least_conn`, relax 429 `max_fails`/`fail_duration`.                                                                                                                                                           | Scale on real load, not post-storm CPU samples.                        |

Planned config keys (optional, backward compatible): `batch-size: 32`, `max-inflight-per-instance: 1`, `retry-max-attempts: 5`, `retry-base-ms: 200`, `retry-max-ms: 5000`, `request-timeout: 120000`.

**Acceptance:** ≥5× faster on the 2000-row benchmark, <1 retry per 100 requests, 400/dead route reaches `on-error`, no cross-row context bleed, health 503 until loaded.

Status re-checked 2026-12-11: phases 1–6 are in the code — `_cloneContextForRow` + `BoundedDispatcher` + group/chunk dispatch in `Run.ts`, queue gate in `worker_common.py`, bounded backoff in `aiHttpRetry.ts` (`AI_PERF_DEFAULTS` hold the six keys above), and `AiDocker.PendingBatchesByService` feeding the scaler. **Phase 0 and the acceptance measurement are still missing**, so the ≥5× claim is unproven.

## 5. Model audit and swap plan

### 5.1 Verdict per task

| Task                                 | Model                                                | Verdict                                                                                   |
| ------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Sentiment                            | `tabularisai/multilingual-sentiment-analysis` (135M) | ✅ Keep — multilingual, fast, 5 labels match docs.                                         |
| NER                                  | `Babelscape/wikineural-multilingual-ner` (177M)      | ✅ Keep — 9 languages match docs.                                                          |
| QA / fill-mask                       | distilbert-squad (66M) / bert-base (110M)            | ✅ Keep — English only.                                                                    |
| Similarity / embeddings / paraphrase | MiniLM-L6 (22M)                                      | ✅ Speed is ideal; merge the 3 services (same model); multilingual upgrade only if needed. |
| Image classification / segmentation  | ViT-base (86M) / SegFormer-b0 (4M)                   | ✅ Keep.                                                                                   |
| VQA                                  | ViLT (113M)                                          | ✅ Fine (fixed answer vocabulary).                                                         |
| OCR                                  | Tesseract                                            | ✅ Right for clean documents; weak on photos/handwriting.                                  |
| Emotion                              | `j-hartmann/...distilroberta` (82M)                  | ⚠️ English only — document it.                                                             |
| Toxicity                             | `unitary/toxic-bert` (110M)                          | ⚠️ English only — document it.                                                             |
| Translation                          | `mbart-large-50` (610M)                              | ⚠️ Heaviest text model, dated → CTranslate2 int8.                                          |
| Summarization                        | `t5-base` (220M)                                     | ⚠️ Mediocre, English-oriented.                                                             |
| Captioning                           | `vit-gpt2`                                           | ⚠️ Weak captions.                                                                          |
| Object detection                     | DETR-R50                                             | ⚠️ Accurate but slow on CPU.                                                               |
| Audio emotion                        | HuBERT-large (316M)                                  | ⚠️ Heavy.                                                                                  |
| ASR                                  | whisper-base (74M)                                   | ⚠️ Weak outside English.                                                                   |
| Language detection                   | `xlm-roberta-base` (278M)                            | 🔁 Overkill → fastText/lingua.                                                             |
| Zero-shot                            | `bart-large-mnli` (407M)                             | 🔁 Costliest per row, English-centric → GLiClass.                                          |
| Keyword extraction                   | `transformer3/H2-keywordextractor`                   | 🔁 Obscure/unpinned → KeyBERT or YAKE.                                                     |
| Text generation                      | `gpt2`                                               | 🔁 Poor output — demo only.                                                                |

Cross-cutting: document per-task language coverage (several are English-only), and **pin every model revision** (`revision=`) + package versions.

### 5.2 Swap shortlist (as executed)

| Priority | Task                                                                  | From                                          | To                                                     |
| -------- | --------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------ |
| P1       | Zero-shot                                                             | `facebook/bart-large-mnli`                    | `knowledgator/gliclass-multilang-ultra` (kept)         |
| P1       | Language detection                                                    | `papluca/xlm-roberta-base-language-detection` | fastText `lid.176`                                     |
| P1       | Translation                                                           | `facebook/mbart-large-50-many-to-many-mmt`    | `facebook/nllb-200-distilled-600M` (CTranslate2 int8)  |
| P1       | Speech to text                                                        | `openai/whisper-base`                         | `Systran/faster-whisper-small` (int8)                  |
| P2       | Keyword extraction                                                    | `transformer3/H2-keywordextractor`            | YAKE (no model)                                        |
| P2       | Summarization                                                         | `google-t5/t5-base`                           | `sshleifer/distilbart-cnn-12-6`                        |
| P2       | Object detection                                                      | `facebook/detr-resnet-50`                     | `PekingU/rtdetr_r18vd` (RT-DETR)                       |
| P2       | Text generation                                                       | `gpt2`                                        | `Qwen/Qwen2.5-0.5B-Instruct`                           |
| P3       | Similarity / embeddings / paraphrase                                  | MiniLM-L6                                     | `paraphrase-multilingual-MiniLM-L12-v2` (or Model2Vec) |
| P3       | Toxicity                                                              | `unitary/toxic-bert`                          | `unitary/multilingual-toxic-xlm-roberta`               |
| P3       | Emotion                                                               | distilroberta                                 | Multilingual option (validate accuracy)                |
| P3       | Captioning                                                            | `vit-gpt2`                                    | BLIP / Florence-2                                      |
| P3       | Audio emotion                                                         | HuBERT-large                                  | wav2vec2-base                                          |
| P3       | OCR (photos only)                                                     | Tesseract                                     | PaddleOCR / docTR                                      |
| Keep     | Sentiment, NER, QA, fill-mask, image classification/segmentation, VQA | —                                             | No swap                                                |

### 5.3 Zero-shot: GLiClass

Decisions from the model comparison:

- **English, throughput:** `gliclass-base-v1.0-lw` (186M) — best accuracy/size ratio in the user's benchmark table; `-lw` beats the non-`lw` twin at every size.
- **English, accuracy:** `gliclass-large-v1.0-lw` only if the user's labeled test justifies ~2.4× the compute.
- **Multilingual:** `gliclass-multilang-mini` (288M) is the sweet spot; `ultra` (1.7B) adds ~0.02 F1 for ~6× the size.
- **Kept in the repo:** `gliclass-multilang-ultra`, as requested — 3.4 GB bfloat16, needs ~4 GB **free RAM** to load. Health reaches 200 on the dev host, but a live `/run` there is borderline.
- One forward pass for all labels instead of one per label (bart-large-mnli) — the main speedup.
- `prompt` is **not** supported by v1.0 models (it belongs to Multilang/Instruct); verify with the same text with/without prompt. Steer with label wording, not prompts.
- Few-shot examples add ~0.2 average F1 (0 → 8 examples) — bigger gain than any model swap; expose `examples` later.
- **Model2Vec:** parked. It is an embedding model, not an out-of-the-box classifier; the zero-shot path is weaker on subtle labels, and the trained path needs user labels (breaks the zero-shot promise).
- **fastText:** only `language-detection` is worth taking (`lid.176`); the rest needs labeled training data.
- **Colibri / MoE streamers:** no fit — every model in the stack is dense, small, or non-LLM.

## 6. Implemented during these sessions (snapshot)

> Paths below are as recorded **at the time of the sessions**. The tree has moved since — see §6.6.

### 6.1 Zero-shot service

`​.docker/ai-engines/services/text/zero-shot-classification/`:

- `app.py` — `GLiClassModel` + `ZeroShotClassificationPipeline`; `single-label` (softmax) default; optional `classification_type: multi-label`, `threshold`, `prompt`; batching + queue gate + `TORCH_THREADS`; `MODEL_DTYPE` override (CPU default `bfloat16`).
- `requirements.txt` — `gliclass`, `transformers>=5`, `numpy>=2`, `torch>=2.6`.
- `Dockerfile` — CPU torch index; `ARG MODEL_NAME`; `snapshot_download` at build into `HF_HOME=/data/models`; `HF_HUB_DISABLE_XET=1`; healthcheck `start-period` 300 s.
- `__rest__/ai-docker-text.rest` — corrected list response + multilingual/multi-label examples.
- `.dev/spec/ai-models.md` — model row updated.
- **No `Text.ts` change:** output stays `{ sequence, labels[], scores[] }`, which the wrapper already consumes.

### 6.2 P1/P2 service swaps

| Service                              | Change                                                                                                   | Node impact                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `text/language-detection`            | fastText `lid.176` downloaded at build; output normalized to `{label, score}`                            | None (labels mapped to `LANG_ISO`) |
| `text/translation`                   | NLLB-200-distilled-600M via CTranslate2 int8; `ct2-transformers-converter` at build; `--load-pipe` fixed | **Yes:** NLLB codes in `TEXT.ts`   |
| `audio/automatic-speech-recognition` | `faster-whisper small` int8; pre-downloaded at build; resample to 16 kHz mono; same `{result:{text}}`    | None                               |
| `text/keyword-extraction`            | YAKE (statistical, no model); `lang` param defaults to `en`                                              | None (`keywords[]` preserved)      |
| `text/summarization`                 | `distilbart-cnn-12-6`; preloaded                                                                         | None (`summary_text` preserved)    |
| `image/object-detection`             | `rtdetr_r18vd`; preloaded; same `label/score/box`                                                        | None                               |
| `text/text-generation`               | `Qwen2.5-0.5B-Instruct`; preloaded; output normalized                                                    | None (param names confirmed)       |

### 6.3 Build-time preload

- Added model preload + `HF_HUB_DISABLE_XET=1` to **all kept HuggingFace services** (sentiment, NER, QA, fill-mask, emotion, toxicity, similarity, paraphrase, text2text, image classification/segmentation/image-to-text/VQA, audio classification).
- **Not preloaded (intentional):** OCR (system Tesseract packages), keyword-extraction (YAKE has no weights).

### 6.4 Node changes

- `apps/server/src/modules/ai-engine/consts/TEXT.ts`
  - `TEXT_LANGUAGE_DETECTION`: all **176** fastText `lid.176` codes.
  - `TEXT_LANGUAGE_DETECTION_ISO`: every code maps to a `LANG_ISO.*` value (no raw fallbacks).
  - Translation mapping now uses NLLB codes (`eng_Latn`, `fra_Latn`, …) while **plan-facing codes stay unchanged** (`en_EN`, `fr_FR`).
- `apps/server/src/modules/ai-engine/consts/LANG.ts` — added missing fastText locales in `language_REGION` format (`am_ET`, `als_XX`, `yue_HK`, `sh_HR`, …), using `_XX` when no country applies.
- `Text.ts` / `LangUtils` path unchanged; output contract preserved.

### 6.5 Docs

- `docs/docs/documentation/ai-engines.md` — swapped-model notes, translation language-code note, full 176-language list for language detection.
- `docs/docs/documentation/ai-models-accuracy.md` — **new**: per-task model/quality/CPU/swap-status table + "measured vs vendor-reported" disclaimer.
- `docs/docs/.vitepress/config.js` — sidebar entry for the new page.

### 6.6 Drift of the first two waves — current repo state (checked 2026-12-11)

| Item              | Session state                                             | Current state                                                                                                                                                                                                                                   |
| ----------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zero-shot service | `text/zero-shot-classification/`, model baked per service | Split into `text/zero-shot-classification-en` (default `gliclass-base-v1.0`) and `text/zero-shot-classification-xx` (default `gliclass-multilang-mini`), both `FROM metal-ai-engine-model-gliclass:1.0.0` built from `services/model/gliclass/` |
| Zero-shot default | `gliclass-multilang-ultra` (open decision)                | `ultra` kept only as a documented override in the `-xx` Dockerfile comment; the shipped default is `multilang-mini`                                                                                                                             |
| Accuracy doc      | `docs/docs/documentation/ai-models-accuracy.md`           | Renamed to `docs/docs/documentation/ai-models.md` (sidebar: "AI Models")                                                                                                                                                                        |
| Model images      | Built per task from `base-text`/`base-image`/`base-audio` | Shared model images extracted: `model/gliclass`, `model/gliner`, `model/docling`, `model/sentence-transformers`, `model/whisper`                                                                                                                |

Still true today: the P1 Node changes — `TEXT.ts` keeps NLLB codes (`en_XX = "eng_Latn"`) behind unchanged plan-facing codes, plus the 176 fastText detection codes.

### 6.7 Third wave — 17 tasks, `document` and `data` engines (2026-12-11)

The continuity session picked up the task-proposal list at the top of `Claude_11112026.md` and answered it in full: **nothing removed, 17 tasks added, two new engines, shared model images**, docs / studio / sample configs updated. Service implementation was split across six subagents; only two reported back before the account hit its spend limit (see the state table at the end).

**Decisions**

- **Nothing removed** — `image-segmentation` and the optional removals stay ("at this stage do not remove unless i say you so").
- **Converge what shares a model**, the way GLiClass already worked: one model image, several thin service images `FROM` it.
- **Take the better model where the proposal listed an older one**: SigLIP instead of CLIP for image zero-shot; Docling instead of Donut/LayoutLMv3; `amazon/chronos-2` (with `chronos-bolt-small` as the documented alternative); faster-whisper + SpeechBrain ECAPA instead of pyannote; `dateparser`/`price-parser`/`text2num`/`quantulum3` instead of the stale Duckling; `urchade/gliner_multi_pii-v1` serves PII, entity extraction and column-type detection.

**Tasks added (17)**

| Engine   | Task                       | Model / library                                            | Note                                            |
| -------- | -------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| text     | `pii-detection`            | `urchade/gliner_multi_pii-v1`                              | returns `{ pii: { entities, masked } }`         |
| text     | `entity-extraction`        | same GLiNER image                                          | caller-supplied labels                          |
| text     | `structured-extraction`    | `numind/NuExtract-1.5-tiny` (0.5B)                         | slowest text task on CPU                        |
| text     | `embedding`                | multilingual MiniLM-L12-v2                                 | 384 floats per row                              |
| text     | `few-shot-classification`  | same MiniLM image                                          | examples encoded once, then cached              |
| text     | `address-parsing`          | `libpostal` (~2 GB data)                                   |                                                 |
| text     | `value-normalization`      | `dateparser`, `price-parser`, `text2num`, `quantulum3`     | typed `date` / `amount` / `number` / `quantity` |
| image    | `zero-shot-classification` | `google/siglip-base-patch16-256-multilingual`              | makes `image-classification` optional           |
| image    | `barcode-reading`          | `zxing-cpp`                                                | QR / EAN / DataMatrix                           |
| image    | `anonymization`            | OpenCV YuNet                                               | blur / pixelate / fill                          |
| audio    | `speaker-diarization`      | faster-whisper + SpeechBrain ECAPA `spkrec-ecapa-voxceleb` | transcript + speaker turns                      |
| ocr      | `handwriting-to-string`    | `microsoft/trocr-base-handwritten`                         | page is line-segmented first                    |
| document | `parsing`                  | Docling (MIT)                                              | Markdown / text / HTML / JSON                   |
| document | `table-extraction`         | Docling TableFormer                                        |                                                 |
| data     | `anomaly-detection`        | scikit-learn `IsolationForest`                             | table-level                                     |
| data     | `forecasting`              | `amazon/chronos-2`                                         | one series per row (stays row-level)            |
| data     | `column-type-detection`    | GLiNER over sample values                                  | table-level                                     |

**Engines and shared images**

- `AI_ENGINE` gains `DOCUMENT` and `DATA`; `DOCUMENT_TASK` = `parsing`, `table-extraction`; `DATA_TASK` = `anomaly-detection`, `forecasting`, `column-type-detection`.
- New `engine/Document.ts` and `engine/Data.ts`, new `DocumentDockerService` / `DataDockerService`, new plan param types `U__plans_plan_run_ai_{document,data}_Params`.
- Shared `worker_common.py` at the services root (queue gate, `MAX_QUEUE` / `BATCH_SIZE`, `TORCH_THREADS`) is `COPY`'d by the service images through `ImageContext` instead of being duplicated per service.
- Model images: `model/gliclass`, `model/sentence-transformers` (already present) plus `model/gliner`, `model/docling`, `model/whisper`. Compose now has **45 services**; new host ports **5119–5125** (text), **5202** (handwriting), **5307–5309** (image), **5403** (diarization), **5501–5502** (document), **5601–5603** (data).

**Table-level tasks (a different shape)**

`DATA_TABLE_TASKS` (raw task names: `anomaly-detection`, `column-type-detection` — `forecasting` stays per row, one series per row) and `AI_TABLE_TASKS` (prefixed `${AI_ENGINE.DATA}-<task>`) live in `consts/DATA.ts`. `Run.ts` groups rows by `aiTask:batchKey` and, for these tasks, sends **every row of the step in one `RunBatch`** (`chunkSize = items.length`). A batch failure is re-thrown — no per-row fallback, a score computed on one row is meaningless — and `_runRow` rejects `scope: row`. `Data.Run` rejects them too.

**Bug fixed on the way**

`z_T__ai_engines_ai_engine.engine` was built as `z.literal(`${AI_ENGINE.OCR}-${OCR_TASK}`)`, stringifying the whole enum object: the only value validation accepted was the literal `"ocr-[object Object]"`, and an older test asserted exactly that. Replaced with `ENGINE_TASKS` → `AI_ENGINE_TASKS` (every `<engine>-<task>` key) → `z.enum(AI_ENGINE_TASKS)`. Real `engine:` values in a config were previously rejected.

Also fixed in the sample configs: `top_k` (the schema expects `top`) and `$result.answer.answer` → `$result.answer.text`. Left alone on purpose: `TEXT_TASK.SUMMARIZE = "summarize"` is a dead duplicate of `SUMMARIZATION`, nothing uses it.

**Docs / studio / configs**

- `docs/docs/documentation/ai-engines.md` — engine table (+`document`, +`data`), 17 new task sections and task tables.
- `docs/docs/documentation/ai-models.md` — model rows for the new tasks.
- `apps/studio/app/utils/plans/stepRegistry.ts` — 37 `run-*` presets, one per live task (the dead `summarize` duplicate has none).
- Tests: `types/__tests__/U__plans_plan_run_ai.test.ts` validates the new task params, `engine/__tests__/NewTasks.test.ts` covers the new engine methods, and `ModelDockerService.test.ts` was extended to the new model images (and is currently failing — see the state table).
- `.rest` files, `config-ai-document.yml`, `config-ai-data.yml`, and the `AGENTS.md` notes on presets and table-level tasks.

**Where it actually stands (re-checked 2026-12-11)**

| Item                                                                                                                                   | State                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Server wiring — consts, enums, `engine/{Document,Data}.ts`, docker-service modules, run param types, task matrix                       | ✅ present                                                                                                                                      |
| 20 new folders (17 services + 3 model images) with their files (`app.py` + `Dockerfile`, or the model `Dockerfile` + download scripts) | ✅ present on disk                                                                                                                              |
| `model/docling/Dockerfile`                                                                                                             | ❌ **missing** — the folder only has `docling_common.py` + `requirements.txt`, so `model-docling` and both document services cannot build       |
| `ModelDockerService.test.ts`                                                                                                           | ❌ 3 failures — missing docling Dockerfile; its `FROM` unreadable; the ASR Dockerfile starts with a UTF-8 BOM, so the `^FROM` regex misses it   |
| Image build / `/health` / `/run` on the new services                                                                                   | ⏳ **not run** — Docker daemon was down at the end of the session; only `embedding` and `few-shot-classification` were exercised by their agent |
| Other five service groups (GLiNER, standalone text, image + handwriting, whisper + diarization + data, docling)                        | ❌ agents died on `HTTP 429 "You've hit your individual spend limit"` (`claude-opus-5-5`) — files exist, behavior unverified                    |

## 7. Operational issues hit and fixed

| Issue                                              | Diagnosis                                                                                         | Fix                                                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Model download stalls at random sizes              | HF Xet path stalls on the network; each restart discards the partial file                         | `HF_HUB_DISABLE_XET=1`; pre-cache with `snapshot_download`; bake into the image                                    |
| First load OOM-killed (`exit 137`)                 | `ultra` needs ~4 GB free **RAM** (3.4 GB weights + overhead); host Docker/WSL2 VM ≈ 7.4 GB        | Raise WSL2 memory via `%USERPROFILE%\.wslconfig` (`memory=10GB`) or use `multilang-mini`; disk was never the limit |
| Build "stuck at 92%"                               | `snapshot_download` counts **files** (11/12); the 12th is the 3.4 GB `model.safetensors`          | Wait; use `--progress=plain` to see bytes                                                                          |
| HF `404 additional_chat_templates`                 | HF probes an optional file the classifier doesn't have                                            | Harmless; the following `pipeline loaded` + `/health 200` are the real signals                                     |
| Baked model ignored on dev host                    | Existing named volume `metal-model-cache:/data/models` shadows image contents                     | Existing volumes win; on a fresh host the image seeds the volume. Recreate the volume for a clean rollout          |
| ASR `Unable to open 'model.bin'`                   | `/app/model` treated as a CT2 dir, but it held the faster-whisper download cache                  | Service accepts both layouts (direct CT2 dir vs cache root via `download_root`); rebuild image                     |
| Audio rejects `input_data: [...]` (422)            | Audio services accept a single string only                                                        | Kept per-file by design; `Audio.RunBatch()` loops `Run()`. Batch later only with size/timeout guards               |
| YAKE `'NoneType' object is not subscriptable`      | `lan=None` → `lan[:2]` inside YAKE                                                                | Default `lang="en"`, optional request field, defensive fallback                                                    |
| Keyword request 422 `json_invalid`                 | Trailing comma after the array in the REST body                                                   | Request fixed; no service bug                                                                                      |
| Zero-shot `transformers` mismatch                  | Base image pins older transformers                                                                | Service requires `transformers>=5` + `torch>=2.6`; base image pins updated per service                             |
| `ModelDockerService` reports `FROM` as `undefined` | A Python write added a UTF-8 BOM (`EF BB BF`) before `FROM`; `/^FROM/m` only matches a line start | Write Dockerfiles without a BOM (`encoding="utf-8"` on a fresh file, not `utf-8-sig`)                              |

## 8. Remaining work and open decisions

**Code / validation**

- Run the §4 phase 0 baseline benchmark and the acceptance measurement. Phases 1–6 are already in code (`BoundedDispatcher`, batch grouping + `RunBatch`, `aiHttpRetry.ts`, `worker_common.py` queue gate, pending-batch scaling); only the ≥5× evidence is missing.
- Add `.docker/ai-engines/services/model/docling/Dockerfile` so `document-parsing` / `document-table-extraction` can build, and strip the UTF-8 BOM from the ASR Dockerfile; then re-run `ModelDockerService.test.ts` (3 failures today).
- Finish and verify the five service batches cut off by the spend limit (§6.7): GLiNER trio, standalone text, image + handwriting, whisper + diarization + data, docling.
- Build and smoke-test every changed image (`/health`, `/run` with the `.rest` payloads); confirm plan expressions `${{ $result... }}` end-to-end. Translation (`en_EN → fr_FR`) is the highest-risk contract.
- P3 swaps not done: toxicity, multilingual emotion, captioning (BLIP/Florence-2), audio emotion, OCR-on-photos. Similarity now runs multilingual MiniLM-L12 through `model-sentence-transformers`, so that row is closed.
- Decide whether `text2text-generation` (`Qwen2-1.5B-Instruct`) should be aligned with the text-generation model. Note it is declared but not wired in plans.
- Pin model revisions/commit SHAs and package versions in Dockerfiles for reproducible builds.

**Decisions**

- Zero-shot default on constrained hosts: `ultra` (raise WSL2 RAM / bigger host) vs `multilang-mini` (same API, ~568 MB). Session kept `ultra` per instruction; the repo later settled on `multilang-mini` as the `-xx` default (§6.6).
- Acceptance target: throughput (overnight batch) vs interactive latency — sets how far past phase 4 to go.
- GPU later, CPU now: CPU-first runtimes (CTranslate2, faster-whisper, llama.cpp) carry over; defer vLLM until a GPU and many concurrent LLM requests exist.
- Merge the three MiniLM services (similarity / paraphrase / feature extraction) into one container — resolved differently: one shared `model-sentence-transformers` image with thin `similarity`, `embedding` and `few-shot-classification` services `FROM` it (§6.7).

## 9. File map

| Concern                        | Files                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Plan step, batching, context   | `apps/server/src/modules/plan/steps/Run.ts`, `plan/Step.ts`, `utils/BoundedDispatcher.ts`                                                      |
| HTTP, health, retry            | `apps/server/src/modules/ai-engine/base/absAiEngine.ts`, `aiHttpRetry.ts`, `aiPerfConfig.ts`, `engine/{Text,Image,Audio,Ocr,Document,Data}.ts` |
| Docker build/start/scale/Caddy | `apps/server/src/modules/ai-engine/AiDocker.ts`, `aiInstanceCounts.ts`, `docker-services/*.ts`                                                 |
| Node constants                 | `apps/server/src/modules/ai-engine/consts/{TEXT,LANG,IMAGE,AUDIO,OCR,DOCUMENT,DATA}.ts`                                                        |
| Run-step param types           | `apps/server/src/modules/ai-engine/types/U__plans_plan_run_ai{,_text,_image,_audio,_ocr,_document,_data}_Params.ts`                            |
| Python services                | `.docker/ai-engines/services/**/app.py`, `Dockerfile`, `requirements.txt`, `worker_common.py`                                                  |
| Shared model images            | `.docker/ai-engines/services/model/{gliclass,sentence-transformers,gliner,docling,whisper}/`                                                   |
| Compose / cache env            | `.docker/ai-engines/docker-compose.yml`                                                                                                        |
| Config / schema                | `config/config.yml`, `config/config-ai-*.yml`, `apps/server/src/modules/core/types/U__server.ts`                                               |
| Docs                           | `docs/docs/documentation/ai-engines.md`, `ai-models.md`, `.vitepress/config.js`                                                                |
