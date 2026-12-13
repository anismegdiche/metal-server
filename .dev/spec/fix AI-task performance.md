# Task: fix AI-task performance in the plan `run` step (HTTP kept, no transport change)

## Context
Monorepo, Node server executing user-defined ETL "plans". A `run` step calls Python AI services (HuggingFace, FastAPI) in Docker containers, managed with dockerode, load-balanced by caddy-docker-proxy. Read first, in this order:
- `apps/server/src/modules/plan/steps/Run.ts` (`Run`, `_runRow`)
- `apps/server/src/modules/plan/Step.ts` (`OnErrorRow`)
- `apps/server/src/modules/ai-engine/base/absAiEngine.ts` (`_postData`, `_postOcrData`, `Wait`/`IsHealthy`)
- `apps/server/src/modules/ai-engine/engine/{Text,Image,Audio,Ocr}.ts`
- `apps/server/src/modules/ai-engine/AiDocker.ts` (`AutoScale`, `CreateServiceContainer`, Caddy labels)
- `apps/server/src/utils/{Semaphore,Mutex,Utils}.ts`, `apps/server/config/config.yml`
- `.docker/ai-engines/services/**/app.py` (example: `text/translation/app.py`)

## Decision already taken
KEEP HTTP + Caddy. Do NOT introduce BullMQ, ZeroMQ, Redis, or any new infrastructure. The problem is not the transport.

## Diagnosed root causes
1. `Run()` fans out ALL rows with `Promise.all`: unbounded concurrency, one POST per row.
2. Python services return 429 when average process CPU > `MAX_LOAD`. Inference itself is CPU work, so containers reject requests because they are working.
3. Caddy marks an upstream unhealthy for 10 s after one 429 (`max_fails 1`), so under load there may be no healthy upstream.
4. Node retries every 200 ms forever (`while(true)` in `_postData`/`_postOcrData`) for every row: retry storm. Non-429 errors are retried forever too, so `on-error` can never fire.
5. Python `async def` endpoints run blocking inference on the event loop: `/health` and 429s are blocked while inferring.
6. `/health` returns "healthy" before the model is loaded (lazy load on first request).
7. No `batch_size` is passed to the HF pipeline (defaults to 1).
8. `_runRow` mutates shared `$context.$row/$result` while sibling rows run concurrently (data race).
9. `Utils.Wait(IsHealthy)` runs before every row and its return value is ignored.
10. `on-error.scope = row` goes through `OnErrorRow`, which is fully sequential (slowest path).
11. Autoscaling is CPU-sampled only (every 20 s, one container per tick).
12. Possible OOM: mbart-large-50 needs about 2.4 GB in fp32, default container memory is 2 GB. Verify.

## Working rules
- FIRST produce a written plan (files to change, order, risks, test strategy) and wait for my approval before editing code.
- Then implement phase by phase, one commit per phase, tests passing before moving on.
- Do not change plan config semantics or the public plan schema, except for the new optional config keys listed below.
- Keep all new config keys optional with the defaults given.

## Phase 0: baseline
Create a benchmark script (not part of production code) that runs a plan with N=2000 rows through `text-sentiment-analysis` and `text-translation`. Record: total time, rows/s, number of 429s, number of retries, avg container CPU, container count. Save results in `docs/perf/baseline.md`. Re-run after every phase and append results.

## Phase 1: correctness, shared context race
In `Run.ts`, give each row its own evaluation context (clone of `$context` with its own `$row`/`$result`) so concurrent rows cannot observe each other. Add a test with 2 rows whose `${{ }}` expressions depend on `$row` and are evaluated concurrently with an artificial `await` in between.

## Phase 2: Python worker (apply to ALL services via a shared module in the base images)
Create a shared module (for example `.docker/ai-engines/base/worker_common.py`) imported by each `app.py`. Requirements:
- Load the model in a FastAPI `lifespan` BEFORE reporting healthy. `/health` returns 503 until `app.state.ready` is true.
- Remove the CPU-based 429 gate and `psutil` history logic.
- One inference at a time per container (`asyncio.Semaphore(1)`) with a bounded wait queue (`MAX_QUEUE`, default 2). 429 means "queue full" only, with `Retry-After: 1`.
- Run inference with `asyncio.to_thread` so the event loop stays responsive (health, 429).
- Accept `input_data: str | list[str]`. When a list, run the pipeline with `batch_size=int(os.getenv("BATCH_SIZE", 16))`, sort inputs by length before inference and restore the original order. The response `result` must be a list of the same length and order as the input.
- Set `torch.set_num_threads(int(os.getenv("TORCH_THREADS", 1)))`; inject `TORCH_THREADS` from the configured CPU limit in `AiDocker.CreateServiceContainer()`.
- Keep `--load-pipe` CLI behavior.

Reference skeleton:
```python
gate = asyncio.Semaphore(1)
waiting = 0
MAX_QUEUE = int(os.getenv("MAX_QUEUE", 2))

@asynccontextmanager
async def lifespan(app):
    await asyncio.to_thread(load_pipeline)
    app.state.ready = True
    yield

@router.get("/health")
async def health():
    if not getattr(app.state, "ready", False):
        raise HTTPException(503, "loading")
    return PlainTextResponse("healthy")

@router.post("/run")
async def run(req: Request):
    global waiting
    if waiting >= MAX_QUEUE:
        raise HTTPException(429, "queue full", headers={"Retry-After": "1"})
    waiting += 1
    try:
        async with gate:
            return await asyncio.to_thread(infer, req)   # infer sorts by length, batches, restores order
    finally:
        waiting -= 1
```
Verify memory: if a model does not fit the configured `memory`, report it and propose a config change (do not silently change defaults).

## Phase 3: Node batching + bounded concurrency
Contract change (backward compatible): add `RunBatch(args): Promise<TAiOutput[]>` on text/image/audio engines, sending `input_data: string[]`. The returned array length MUST equal the input length, else throw. OCR stays per-row (binary body) but goes through the same concurrency limiter.

In `Run.ts`:
1. Evaluate `ai`, `task`, `params`, `input` per row (using the per-row context from Phase 1).
2. Group rows by a stable hash of `{ai, task, params}` (so zero-shot labels, `src_lang`/`tgt_lang` are identical inside a batch).
3. Chunk each group by `batch-size` (default 32).
4. Dispatch chunks through a limiter whose limit is `current instance count of that service * max-inflight-per-instance` (default 1), re-read on each dispatch. Reuse `Semaphore` if it can be resized or wrapped; otherwise write a small dispatcher (pending queue + in-flight counter).
5. Map results back by `__idx__` and write output fields exactly as `_runRow` does today (string / object / null output modes).
6. If a batch fails after retries, fall back to per-row calls for that batch so row-level `on-error` strategies (skip/retry/sink) still get exact rows.

Sketch:
```ts
const groups = groupBy(rows, r => stableHash({ ai: r.ai, task: r.task, params: r.params }));
const jobs = Object.values(groups).flatMap(g => chunk(g, cfg.batchSize).map(c => () => runChunk(c)));
await runBounded(jobs, () => instanceCount(service) * cfg.maxInflightPerInstance);
```

New optional config keys under `server.ai-engines` (update schema `z_U__server_ai_engines` and `config.yml`): `batch-size: 32`, `max-inflight-per-instance: 1`, `retry-max-attempts: 5`, `retry-base-ms: 200`, `retry-max-ms: 5000`, `request-timeout: 120000`.

## Phase 4: retry policy and health
- Replace the `while(true)` loops in `_postData`/`_postOcrData` with a shared `postWithRetry`: max attempts, exponential backoff with jitter, honor `Retry-After`, per-request timeout.
- Retry only: 429, 503, network errors, timeouts. Fail fast on other 4xx. After the last attempt, THROW so `on-error` strategies can catch it.
- Call `Wait(IsHealthy)` once per engine per step (not per row/batch) and throw a clear error if it returns false.

```ts
async function postWithRetry<T>(fn: () => Promise<T>, o: RetryOpts): Promise<T> {
  for (let a = 1; ; a++) {
    try { return await fn(); }
    catch (e) {
      if (!isRetryable(e) || a >= o.maxAttempts) throw e;
      const ra = retryAfterMs(e);
      await Utils.Sleep(ra ?? Math.min(o.maxMs, o.baseMs * 2 ** a) * (0.5 + Math.random() / 2));
    }
  }
}
```

## Phase 5: `on-error.scope = row`
Make `OnErrorRow` use the same bounded dispatcher (rows concurrent up to the limit) while keeping its skip/retry/sink semantics and error attribution per row.

## Phase 6: autoscaling and Caddy
- Add a request-driven signal: pending batches per instance. If it stays above 1 for `scale-interval`, scale up (allow up to 2 containers per tick).
- Pre-scale when a `run` step starts: estimate needed instances from row count / batch size, capped by `max-instance`.
- Keep CPU-based scale-down with the existing grace period.
- Caddy labels: change `lb_policy` to `least_conn`; since 429 now means "queue full", set `max_fails` to 3 and `fail_duration` to 2s.

## Acceptance criteria
- 2000-row benchmark: at least 5x faster than baseline for sentiment and translation (report actual numbers).
- Zero retry storm: fewer than 1 retry per 100 requests during the benchmark.
- A bad request (400) and a dead route fail fast and reach `on-error`.
- Two concurrent rows never see each other's `$context`.
- `/health` is 503 until the model is loaded; a freshly scaled container receives no traffic before that.
- Existing plan configs run unchanged (backward compatible).
- Unit tests for: row context isolation, grouping/chunking/order restoration, `postWithRetry`, the Python gate (queue full, ordering), and the batch-failure fallback to per-row.

## Out of scope
New queue/broker, rewriting models in another language, multi-server scaling, changing the plan DSL.