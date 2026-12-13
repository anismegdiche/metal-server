# AI Tasks in Plans — Implementation Spec

**Status:** Descriptive (what the code does today), not a proposal.
**Date:** 2026-12-01
**Scope:** `apps/server/src/modules/ai-engine/**`, `apps/server/src/modules/plan/steps/Run.ts`, `apps/server/src/modules/plan/Step.ts`, `apps/server/src/modules/core/ServerInitializer.ts`, `apps/server/src/index.ts`, `apps/server/src/utils/{Utils,Semaphore,Mutex}.ts`, `apps/server/config/config.yml`, `.docker/ai-engines/**`.

> The referenced `plan-ai-tasks.md` under `.cache/gem/specs` was not present. This spec is reconstructed from the code and Docker assets in the two scanned folders, plus the four nutshell points supplied by the principal.

---

## 1. The nutshell, checked against the code

| #   | Statement                                                                              | Verdict        | What actually happens                                                                                                                                                                                                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | dockerode builds containers from used tasks                                            | ✅ with nuance | At runtime, `AiEngine.BuildAiEnginesList()` scans configured plans for `run` steps, deduplicates `{ai, task}` pairs, and only those images/containers are prepared. A separate build mode (`--build-all-images`) builds **all** images. Images are built once (skipped if the tag exists); containers are started from the used-task service definitions.              |
| 2   | When a step processes an AI task, it calls an HTTP endpoint and waits until return     | ✅             | `Run._runRow()` resolves `ai-task` to a cloned `IAiEngine` instance, calls `engine.Run()`, which validates, waits for health, then `axios.post()` to `<engines-url>/<instance>/...` and awaits the response before writing output fields back into the row.                                                                                                            |
| 3   | The step does row-by-row; if a container is busy dockerode scales, Caddy load-balances | ⚠️ partially | Rows are processed per-row, but the default path fans **all** rows out with `Promise.all` (unbounded concurrency, updates keyed by `__idx__`). Busy is signalled by HTTP **429** from the Python service, retried by Node; scaling is **not** triggered by that signal — it is a periodic CPU-based autoscaler. Caddy does round-robin with passive 429 health checks. |
| 4   | If the scaling limit is reached, the node waits until a container is freed             | ✅             | `ScaleUp()` returns early at `max-instance`; the Node request loop keeps retrying the POST every 200 ms on 429/any error until an upstream accepts it. Caddy simultaneously marks the 429 upstream unhealthy for 10 s and retries other upstreams.                                                                                                                     |

---

## 2. Big picture

```mermaid
flowchart LR
    CFG["config.yml<br/>plans + server.ai-engines"] --> SCAN["AiEngine.BuildAiEnginesList<br/>dedupe {ai, task}"]
    SCAN --> IMG["AiDocker.BuildServiceImage<br/>dockerode build (once/tag)"]
    IMG --> SVC["StartService → ScaleUp × min-instance<br/>dockerode createContainer + start"]
    SVC --> NET["network metal-ai-net"]
    NET --> CADDY["Caddy :5000<br/>docker-proxy labels, round_robin"]
    PLAN["Plan step: run"] --> ROW["Run._runRow<br/>one AI call per row"]
    ROW --> HTTP["axios POST /<instance>/run<br/>(OCR: binary /ocr/image-to-string)"]
    HTTP --> CADDY
    CADDY --> W1["container instance #1"]
    CADDY --> W2["container instance #2"]
    CADDY --> Wn["container instance #n"]
    SCALER["AutoScale timer<br/>every scale-interval"] -->|"avg CPU > cpu-scale-up"| SVC
    SCALER -->|"avg CPU < cpu-scale-down<br/>after grace period"| DOWN["ScaleDown: stop+remove oldest"]
    HTTP -->|"429 busy"| RETRY["await 200 ms, retry forever"]
    RETRY --> HTTP
```

---

## 3. Startup: from plan config to running containers

1. **Bootstrap.** `ServerInitializer.Init()` calls `AiEngine.Init()`. A separate one-off CLI path (`src/index.ts`, `_buildAllImages()`) calls `AiDocker.Init(true)` then `AiBuilder.PrepareImages()` to prebuild every image.
2. **Task discovery** — `AiEngine.BuildAiEnginesList()`:
   - Flattens `PlansManager.Config` plans, keeps steps containing `STEP.RUN`, extracts `{ai, task}`.
   - Deduplicates with `uniqWith(isEqual)` and returns keys of the form `` `${ai}-${task}` ``, each `{ engine: `${ai}-${task}` }`.
   - If there are no `run` steps, `AiEngine.Init()` returns immediately — **no Docker work at all**.
3. **Docker bootstrap** — `AiDocker.Init()`:
   - Reads `server.ai-engines`, resolves optional TLS `ca`/`cert`/`key` file paths to buffers, creates the dockerode client and `ping()`s the daemon.
   - On normal start (not build mode): `CleanStack()` stops/removes all containers named `metal-ai-engine_*` and removes the `metal-ai-net` network, then `CreateNetwork()`, `StartCaddy()`, `StartScaler()`.
   - `StartCaddy()` pulls `lucaslorentz/caddy-docker-proxy:ci-alpine`, creates `metal-ai-engine-caddy`, binds `/var/run/docker.sock` read-only, publishes host port **5000**, and connects it to `metal-ai-net` with `CADDY_INGRESS_NETWORKS` and a 5 s docker scan interval.
4. **Base images.** In runtime init only the **text** and **image** base images are built (`BaseTextDockerService`, `BaseImageDockerService`); `BaseAudioDockerService` exists and is built only by `AiBuilder.PrepareImages()` in build mode.
5. **Engine instances.** `AiEngine.CreateAll()` runs with a `Semaphore(build-batch-size)` (default 5) over the discovered tasks. For each: `GetProvider(engine)` lazily imports the engine class by prefix (`ocr`/`text`/`image`/`audio`), registers it, clones it, stores it in `AiEnginesInstance` under the `ai-task` key, then `provider.Init(aiName, config)`. Any failure aborts init with `HttpErrorInternalServerError`.
6. **Per-service start** — each engine's `Init()` calls `Prepare()` (populates `AiDockerService` and `RunTask` maps), then `AiDocker.StartService({InstanceName: aiName, ...serviceDef})`:
   - Creates a `Mutex` for the service, registers it in `AiDocker.Instances` by `InstanceName ?? Name`.
   - Builds the service image if absent, lists active containers, and calls `ScaleUp()` until `min-instance` is reached.
   - `CreateServiceContainer()` creates the container, runs `python app.py --load-pipe` once under the service lock (sets `PipeLoaded = true`), and marks the service as `scaled: true`.

### Task → image → route mapping

`TAiDockerService` fields: `Name`, `InstanceName`, `Port`, `ImageName`, `ImageContext` (`.docker/ai-engines/services/...`), `DockerVolume`, `InternalUrl`, `Lock`, `PipeLoaded`, `IdleSince`.

| Engine key prefix | Tasks wired in `Prepare()`                                                                                                                                                                                                                                                               | Docker service `InternalUrl` | Notes                                                                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ocr`             | `image-to-string`                                                                                                                                                                                                                                                                        | `/ocr`                       | `Init()` deliberately fixes `InstanceName = "ocr"`; the plan lookup key is still `ocr-image-to-string`. Payload is a base64-decoded binary body. |
| `text`            | `emotion-detection`, `fill-mask`, `keyword-extraction`, `language-detection`, `ner`, `paraphrase-detection`, `question-answering`, `sentence-similarity`, `sentiment-analysis`, `summarization`, `text-generation`, `toxicity-detection`, `translation`, `zero-shot-classification-xx` (14) | `/text-<task>`               | `TEXT_TASK` also declares and `summarize`, but they have no `AiDockerService`/`RunTask` entry in `Text.Prepare()`.          |
| `image`           | `image-classification`, `image-segmentation`, `image-to-text`, `object-detection`, `visual-question-answering`                                                                                                                                                                           | `/image-<task>`              | Base image built at runtime.                                                                                                                     |
| `audio`           | `audio-classification`, `automatic-speech-recognition`                                                                                                                                                                                                                                   | `/audio-<task>`              | No base image built at runtime init (see above).                                                                                                 |

Container names are `metal-ai-engine_<instance>_<Date.now()>` on network `metal-ai-net`, with labels `service=<instance>`, `scaled=true`, and the Caddy labels below. Resource limits come from `server.ai-engines`: `NanoCpus = cpu × 1e9`, `Memory = memory × 1e9`, `MemoryReservation = memory × 1e8`, swap disabled, restart `unless-stopped`. Model caches are bind-mounted from `Env.server.aiModels.path/<engine>:/data` (computed by `AiEngine.modelsPath`).

---

## 4. Container routing and load balancing (Caddy)

Each service container carries docker-proxy labels generated in `AiDocker.CreateServiceContainer()`:

| Label                                                                 | Value / purpose                                                                                                 |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `caddy_ingress_network`                                               | `metal-ai-net`                                                                                                  |
| `caddy`                                                               | `:5000` — Caddy site                                                                                            |
| `caddy.<i>_route`                                                     | `/<instance>*` — matches the URL the Node engine calls                                                          |
| `caddy.<i>_route.0_uri`                                               | `replace ^/<instance> <service.InternalUrl>` — strip the instance prefix, hand off to the FastAPI router prefix |
| `caddy.<i>_route.1_reverse_proxy`                                     | `{{upstreams 5000}}` — every container labelled `service=<instance>` becomes an upstream                        |
| `...unhealthy_status` / `max_fails` / `fail_duration`                 | `429` / `1` / `10s` — passive health check                                                                      |
| `...lb_policy` / `lb_retries` / `lb_try_duration` / `lb_try_interval` | `round_robin` / `3` / `5s` / `250ms`                                                                            |

`<i>` is the index of the service in `AiDocker.Instances`, which avoids label collisions between services. The Node side reaches Caddy through `server.ai-engines.engines-url` (default `http://127.0.0.1:5000`) plus the instance name, e.g. `http://127.0.0.1:5000/text-translation/run`.

---

## 5. Runtime: one `run` step, one row at a time

### 5.1 Step wiring

`Step.ExecuteCaseMap[STEP.RUN] = Step.WrapStepWithSignal(fnStep = Run, fnRow = _runRow)`. The wrapper emits `PLAN_METRICS.STEP_START`/`STEP_END` and routes through `Step.OnError()` when the step has an `on-error` block:

- **Default (`on-error` absent, or step scope):** `Run()` is called.
- **`on-error.scope = row`:** `Step.OnErrorRow()` uses `planData.RowsMap(_runRow, ...)` with skip/retry/sink strategies — the genuinely sequential path.

`Run()` validates params with `z_U__plans_plan_run_Params`, resets `$row`/`$result`, reads `planData` from `$context.$plan.data`, then, for every row returned by `planData.Rows({includeIndex: true})`, starts an async task that calls `_runRow()` and writes the result back with `planData.RowUpdateByIndex(__idx__, row)`. It awaits `Promise.all(...)` and finally calls `planData.FieldsSet()`. There is no batching and no concurrency cap: all rows of the DataTable are in flight at once.

### 5.2 `_runRow()` — params, lookup, output

1. Validates the row has `__idx__` and `content`.
2. Sets `$context.$row = row`, `$context.$result = undefined`.
3. Resolves `input` (a field name or a `${{ ... }}` JS expression) against the row / sandbox.
4. Evaluates all step params through `PlaceHolder.EvaluateJsCode(..., new Sandbox($context))` — `ai`, `task`, `params`, `output` may be dynamic.
5. Computes `aiTask = `${ai}-${task}`` and looks it up in `AiEngine.AiEnginesInstance`; missing engine → `Assert` failure.
6. Calls `aiEngine.Run({ data: $__fieldValue, ...stepParams })` and awaits the result.
7. Writes the result back:
   - `output` is a string → `row[output] = aiResult`.
   - `output` is an object `{ outField: inField }` → each value is taken from `aiResult[inField]` or evaluated as a `${{ }}` expression with `$context.$result = aiResult`.
   - `output` is `null`/absent → `row[aiTask] = JsonUtils.SafeCopy(aiResult)`.
   - Empty result → row is returned unchanged.

`run` params (`z_U__plans_plan_run_Params`) = `{ ai, input, output?, ...AI-specific params } & on-error`. The AI-specific union is OCR / text / image / audio; each carries `task` and optional `params`.

### 5.3 Engine `Run()` and the HTTP call

Every engine's `Run(args)` follows the same shape:

```text
merge(DEFAULT, args) → validate task ∈ engine task enum
  → Utils.Wait(IsHealthy, sleep=5000, timeout=60000)
  → RunTask[task](args)
```

`IsHealthy()` is a synchronized `GET <InstanceApiUrl>/health` (200 → true).

- **Text / image / audio** use `absAiEngine._postData()`: `POST <InstanceApiUrl>/run` with JSON `{ input_data: data, params }` and `Content-Type: application/json`.
- **OCR** overrides with `_postOcrData()`: `POST <InstanceApiUrl>/<task>?lang=<mapped>` with `Buffer.from(data, "base64")` and `Content-Type: application/octet-stream`.

The Python services (e.g. `.docker/ai-engines/services/text/translation/app.py`) expose `/<service>/health` and `/<service>/run`, keep a rolling 3-sample CPU history, and return **429** with `Retry-After: 15` when average CPU exceeds `MAX_LOAD`. `MAX_LOAD` is injected into the container from `cpu-scale-up` (default 70), `MAX_HISTORY = 3`. Each service also supports `python app.py --load-pipe` to preload the HF pipeline before serving.

**Backpressure loop:** `_postData` / `_postOcrData` wrap the POST in `while (true)`:

- success → return the `AxiosResponse`;
- HTTP 429 → log "processing is busy, retrying";
- any other error → log a warning;
- then `await Utils.Sleep(200)` and retry. **No attempt cap, no timeout, no rejection.** This is the literal "node waits until a container is freed" behaviour. It also means a persistent 500 or a dead route can hang the row forever and never reach `on-error`.

Health gating has a similar caveat: `Utils.Wait()` resolves `false` on timeout/error, but the engines ignore its return value and proceed to the task anyway.

---

## 6. Autoscaling

`AiDocker.StartScaler()` sets `setInterval(AutoScale, scale-interval)` (default 20 s; `StopScaler()` clears it). Each pass, for every registered service:

1. `ListActiveContainers()` — `docker.listContainers` filtered by `label=service=<instance>`.
2. `GetAverageCpuUsage()` — for each container, 5 `stats({stream:false})` snapshots 1.25 s apart (≈5 s), CPU % = `cpuDelta/systemDelta × onlineCpus × 100`, averaged over the 4 intervals and then over containers. Failures contribute `0`.
3. Decision:
   - `avgCpu > cpu-scale-up` **and** `containers.length < max-instance` → `ScaleUp()` (one container per tick), clear `IdleSince`.
   - `avgCpu < cpu-scale-down` **and** `containers.length > min-instance` → start/respect `IdleSince`; after `scale-down-grace-period` (default 300 s) → `ScaleDown()`.
   - otherwise → clear `IdleSince`.
4. `ScaleUp()` re-checks `max-instance` and no-ops when reached. `ScaleDown()` re-checks `min-instance` and stops/removes the first container returned by docker (oldest in list).

Configured values (`config/config.yml`, schema `z_U__server_ai_engines`):

| Key                                          | Default / repo value                        | Role                                     |
| -------------------------------------------- | ------------------------------------------- | ---------------------------------------- |
| `engines-url`                                | `http://127.0.0.1:5000`                     | Caddy entry point                        |
| `timeout` / `sleep`                          | `60000` / `5000` ms                         | health-wait budget / poll interval       |
| `build-batch-size`                           | `5`                                         | image/engine init semaphore              |
| `min-instance` / `max-instance`              | `1` / `5`                                   | per-service container bounds             |
| `cpu-scale-up` / `cpu-scale-down`            | `70` / `10`                                 | %, also injected as `MAX_LOAD` in Python |
| `scale-interval` / `scale-down-grace-period` | `20000` / `300000` ms                       | autoscale cadence / idle grace           |
| `cpu` / `memory`                             | `4` / `2`                                   | per-container nano-CPUs / GB             |
| `cors`                                       | `*` / `GET,POST,OPTIONS` / standard headers | injected into containers                 |

---

## 7. Sequence for a single row

```mermaid
sequenceDiagram
    participant P as Plan run step
    participant R as Run._runRow
    participant E as IAiEngine (clone)
    participant C as Caddy :5000
    participant W as Python container
    participant D as dockerode AutoScale

    P->>R: row + stepParams
    R->>R: evaluate ${{ }} placeholders → ai-task key
    R->>E: Run({data, ai, task, params})
    E->>E: Utils.Wait(IsHealthy, 5s / 60s)
    E->>C: POST /<instance>/run {input_data, params}
    alt upstream available
        C->>W: round-robin proxy (rewritten path)
        W-->>C: 200 {result}
        C-->>E: 200
    else upstream busy (CPU > MAX_LOAD)
        W-->>C: 429
        C->>C: mark upstream unhealthy 10s, retry 3×
        C-->>E: 429
        E->>E: sleep 200ms, retry loop
        D->>D: periodic stats check: avg CPU > 70%?
        D->>D: createContainer until max-instance
    end
    E-->>R: TAiOutput
    R->>P: row[output] = result (by __idx__)
```

---

## 8. Notable observations / mismatches to resolve later

1. **Scaling is not request-driven.** A 429 triggers Node retry and Caddy failover; a new container appears only on the next `AutoScale` tick if average container CPU crosses `cpu-scale-up`. At `max-instance`, no container is created and the retry loop can run indefinitely.
2. **No batching.** One HTTP POST per row, all rows in flight via `Promise.all`. This matches the historical concern recorded in `.dev/spec/Docker-based AI models-20261129-1122.md` (batch 32–64 rows or move to a queue).
3. **Shared mutable `$context`.** `_runRow` assigns `$context.$row` / `$context.$result` while sibling row promises run concurrently, so `${{ }}` expressions in one row can observe another row's context.
4. **`Utils.Wait()` result ignored** by all engines; a service that never becomes healthy is still called.
5. **Retry loops never fail.** Non-429 errors are also retried forever, so `on-error` strategies cannot catch a bad request, 500, or missing route.
6. **`ocr` instance naming.** `BuildAiEnginesList` uses `ocr-image-to-string`, but `Ocr.Init()` overrides `InstanceName` with `"ocr"`, so the Caddy route is `/ocr*` and health/POST URLs use `/ocr/...`. This is intentional but easy to misread.
7. **Audio base image** is only built in build mode, not in `AiEngine.Init()`.
8. **`AiDocker.WaitForService()`** exists (in-container `curl /health` polling) but has no callers.
9. **`MemoryReservation`** is `memory × 1e8` (≈200 MB at `memory: 2`) while the comment says 4 GB soft limit; hard limit is `memory × 1e9`.
10. **`TEXT_TASK.SUMMARIZE`** are declared but not wired in `Text.Prepare()`; using them yields "Invalid text task" at runtime.

---

## 9. Source map

| Concern                              | File(s)                                                                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Plan discovery, engine factory, init | `apps/server/src/modules/ai-engine/AiEngine.ts`, `ServerInitializer.ts`                                                                      |
| Dockerode build/start/scale/Caddy    | `apps/server/src/modules/ai-engine/AiDocker.ts`, `docker-services/*.ts`, `consts/DOCKER.ts`                                                  |
| HTTP calls, health, 429 retry        | `apps/server/src/modules/ai-engine/base/absAiEngine.ts`, `engine/Ocr.ts`, `engine/{Text,Image,Audio}.ts`                                     |
| Step execution and output mapping    | `apps/server/src/modules/plan/steps/Run.ts`, `apps/server/src/modules/plan/Step.ts`, `apps/server/src/modules/plan/types/U__plans_params.ts` |
| Config / schema                      | `config/config.yml`, `apps/server/src/modules/core/types/U__server.ts`                                                                       |
| Python services                      | `.docker/ai-engines/services/**/app.py`, `Dockerfile`, `docker-compose.yml`                                                                  |
| Helpers                              | `apps/server/src/utils/{Utils,Semaphore,Mutex}.ts`                                                                                           |
