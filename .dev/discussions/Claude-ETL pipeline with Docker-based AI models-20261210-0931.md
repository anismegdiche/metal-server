# ETL pipeline with Docker-based AI models

**Created:** 11/26/2026 15:30:18  
**Updated:** 12/8/2026 9:25:10  
**Exported:** 12/10/2026 9:31:55  
**Link:** [https://claude.ai/chat/90b8feac-9da0-497d-aa80-8384f65e5f95](https://claude.ai/chat/90b8feac-9da0-497d-aa80-8384f65e5f95)  

## User:

> 11/26/2026 15:32:29

we need to talk.
i developped an etl based on node , with user configuration, user can have steps to do ai task like entiment, zero-shot and so on.
the fact that it is an etl to handle many data i imagined this scalable feature:

* the core use dockerode to start containers of python starting hugging face models, create images
* scale if overloaded, backed with caddy for http balancing

i find it :
* a little bit slow so first proposition is to batch requests
* akward using http on python so maybe i want to switch to node front express

## Assistant:

> 11/26/2026 15:32:53

> Saving a new memory file in French.
>
> - Saving a new memory file in French.
> - **Done**

Batching is the right first move. Express in front of Python is the wrong one.

**Why it's slow (likely root cause):** you're sending one item per HTTP request to a model that is most efficient on batches. Each call pays for the network hop, JSON serialization, tokenization setup, and a forward pass with batch size 1. HTTP itself is rarely the bottleneck. Inference is.

**1. Batch, and do it in two places**
- In the Node core, group N rows per request (start with 32 to 64, then tune). For an ETL this is natural, because you already process data in chunks.
- In the Python service, use dynamic micro-batching: collect requests for about 10 to 20 ms or until the batch is full, then run a single `pipeline(list_of_texts, batch_size=...)`. This helps when several pipeline steps hit the same container concurrently.
- Sort inputs by length before batching, so padding doesn't waste compute.

**2. Express in front of Python won't fix the awkwardness**
If Express only proxies to a Python server, you have added a hop and kept the HTTP. Python still has to run the model. Don't do it.

**3. What I'd do instead of HTTP + Caddy: a job queue**
Your use case is ETL, which is async batch work, not request/response latency. So:
- Node pushes batches to Redis, using BullMQ on the Node side. Python workers (one per model container) consume them and write results back.
- Scaling becomes simple: dockerode adds a worker when queue depth is high and removes one when it's low. This is a better signal than "overloaded".
- Caddy goes away. The queue does the load balancing, with backpressure, retries, and no dropped requests when a container restarts.

**4. If you want to drop Python for some steps**
Sentiment and zero-shot classification can run in Node with `transformers.js` or `onnxruntime-node` using ONNX-exported models. You'd get no containers and no network for those steps. The trade-off is that large models and GPU support are weaker than in Python, so keep Python containers for the heavy models.

**Order:** measure one request versus a batch of 32 first (10 minutes of work, and it will likely show the biggest gain). Then move to the queue. Only consider the Node-native ONNX path for the lightweight models.

Are your containers running on CPU or GPU? That changes the batch sizes I'd suggest, and how much the ONNX route is worth it.

> Used tool
>
> - Mise à jour de la mémoire
> - **Done**

Batching is the right first move. Express in front of Python is the wrong one.

**Why it's slow (likely root cause):** you're sending one item per HTTP request to a model that is most efficient on batches. Each call pays for the network hop, JSON serialization, tokenization setup, and a forward pass with batch size 1. HTTP itself is rarely the bottleneck. Inference is.

**1. Batch, and do it in two places**
- In the Node core, group N rows per request (start with 32 to 64, then tune). For an ETL this is natural, because you already process data in chunks.
- In the Python service, use dynamic micro-batching: collect requests for about 10 to 20 ms or until the batch is full, then run a single `pipeline(list_of_texts, batch_size=...)`. This helps when several pipeline steps hit the same container concurrently.
- Sort inputs by length before batching, so padding doesn't waste compute.

**2. Express in front of Python won't fix the awkwardness**
If Express only proxies to a Python server, you have added a hop and kept the HTTP. Python still has to run the model. Don't do it.

**3. What I'd do instead of HTTP + Caddy: a job queue**
Your use case is ETL, which is async batch work, not request/response latency. So:
- Node pushes batches to Redis, using BullMQ on the Node side. Python workers (one per model container) consume them and write results back.
- Scaling becomes simple: dockerode adds a worker when queue depth is high and removes one when it's low. This is a better signal than "overloaded".
- Caddy goes away. The queue does the load balancing, with backpressure, retries, and no dropped requests when a container restarts.

**4. If you want to drop Python for some steps**
Sentiment and zero-shot classification can run in Node with `transformers.js` or `onnxruntime-node` using ONNX-exported models. You'd get no containers and no network for those steps. The trade-off is that large models and GPU support are weaker than in Python, so keep Python containers for the heavy models.

**Order:** measure one request versus a batch of 32 first (10 minutes of work, and it will likely show the biggest gain). Then move to the queue. Only consider the Node-native ONNX path for the lightweight models.

Are your containers running on CPU or GPU? That changes the batch sizes I'd suggest, and how much the ONNX route is worth it.

## User:

> 11/26/2026 15:48:49

i like this , give mermaid architecture :
3. What I'd do instead of HTTP + Caddy: a job queue
Your use case is ETL, which is async batch work, not request/response latency. So:

* Node pushes batches to Redis, using BullMQ on the Node side. Python workers (one per model container) consume them and write results back.
* Scaling becomes simple: dockerode adds a worker when queue depth is high and removes one when it's low. This is a better signal than "overloaded".
* Caddy goes away. The queue does the load balancing, with backpressure, retries, and no dropped requests when a container restarts

## Assistant:

> 11/26/2026 15:49:04

> Choosing a code block format for the diagram.
>
> - Choosing a code block format for the diagram.
> - Ajout à la mémoire
> - **Done**

```mermaid
flowchart LR
    subgraph NODE["Node core"]
        ETL["ETL pipeline<br/>(user-configured steps)"]
        PROD["BullMQ producer<br/>batches of N rows"]
        COLL["Result collector<br/>(QueueEvents)"]
        SCALER["Autoscaler<br/>(dockerode)"]
    end

    subgraph REDIS["Redis"]
        QS[("queue: sentiment")]
        QZ[("queue: zero-shot")]
        FAIL[("failed / retry / DLQ")]
    end

    subgraph WORKERS["Python worker containers"]
        W1["worker sentiment #1<br/>HF model"]
        W2["worker sentiment #2<br/>HF model"]
        W3["worker zero-shot #1<br/>HF model"]
    end

    DOCKER["Docker daemon"]

    ETL -->|"step = AI task"| PROD
    PROD -->|"add batch job"| QS
    PROD -->|"add batch job"| QZ

    QS -->|"pull job"| W1
    QS -->|"pull job"| W2
    QZ -->|"pull job"| W3

    W1 -->|"result"| COLL
    W2 -->|"result"| COLL
    W3 -->|"result"| COLL
    W1 -. "error, retry with backoff" .-> FAIL
    FAIL -. "re-enqueue" .-> QS

    COLL -->|"merge into rows"| ETL

    SCALER -->|"poll queue depth<br/>(waiting + active)"| QS
    SCALER -->|"poll queue depth"| QZ
    SCALER -->|"create / remove container"| DOCKER
    DOCKER -.->|"starts / stops"| WORKERS
```

Design points that matter:

- **One queue per model.** Workers only pull jobs for the model they have loaded, so no routing logic is needed and each model scales independently.
- **Autoscaler rule:** if waiting jobs per worker is above a threshold for X seconds, add a container. If the queue is empty for Y seconds, remove one (never below 1 if you want to avoid cold starts).
- **Python side:** BullMQ has an official Python worker (`pip install bullmq`), so you keep the same queue library on both ends.
- **Results:** return them as the job's return value and collect them via `QueueEvents` or `job.waitUntilFinished()`. Keep payloads small (IDs and labels). For big payloads, write to storage and pass a reference.
- **Container restart:** an unacknowledged job returns to the queue after its lock expires, so nothing is lost. This is the main reliability gain over HTTP + Caddy.

## User:

> 11/26/2026 15:49:22

number steps

## Assistant:

> 11/26/2026 15:49:30

> Tracing the job through its steps and error path.
>
> - Tracing the job through its steps and error path.
> - **Done**

```mermaid
flowchart LR
    subgraph NODE["Node core"]
        ETL["ETL pipeline<br/>(user-configured steps)"]
        PROD["BullMQ producer<br/>batches of N rows"]
        COLL["Result collector<br/>(QueueEvents)"]
        SCALER["Autoscaler<br/>(dockerode)"]
    end

    subgraph REDIS["Redis"]
        QS[("queue: sentiment")]
        QZ[("queue: zero-shot")]
        FAIL[("failed / retry / DLQ")]
    end

    subgraph WORKERS["Python worker containers"]
        W1["worker sentiment #1<br/>HF model"]
        W2["worker sentiment #2<br/>HF model"]
        W3["worker zero-shot #1<br/>HF model"]
    end

    DOCKER["Docker daemon"]

    ETL -->|"1. AI step reached"| PROD
    PROD -->|"2. enqueue batch job"| QS
    PROD -->|"2. enqueue batch job"| QZ

    QS -->|"3. pull job"| W1
    QS -->|"3. pull job"| W2
    QZ -->|"3. pull job"| W3

    W1 -->|"4. batch inference,<br/>5. return result"| COLL
    W2 -->|"4. batch inference,<br/>5. return result"| COLL
    W3 -->|"4. batch inference,<br/>5. return result"| COLL

    COLL -->|"6. merge into rows,<br/>next ETL step"| ETL

    W1 -. "4b. error: retry with backoff" .-> FAIL
    FAIL -. "4c. re-enqueue" .-> QS

    SCALER -->|"7. poll queue depth"| QS
    SCALER -->|"7. poll queue depth"| QZ
    SCALER -->|"8. create / remove container"| DOCKER
    DOCKER -.->|"9. starts / stops workers"| WORKERS
```

**Main flow (1 to 6):**
1. The ETL reaches a step configured as an AI task.
2. The producer splits the rows into batches and enqueues one job per batch, in the queue of the matching model.
3. A free worker pulls a job.
4. The worker runs inference on the whole batch.
5. The worker returns the result as the job's return value.
6. The collector merges the labels back into the rows and the ETL moves to the next step.

**Failure path (4b, 4c):** if a worker errors or its container dies, the job is retried with backoff and goes back to the queue. After N failures it lands in the DLQ.

**Scaling loop (7 to 9):**
7. The autoscaler polls the queue depth (waiting jobs per worker).
8. If the depth stays above the threshold, it asks Docker (via dockerode) to start a container. If the queue stays empty, it removes one.
9. New workers start pulling jobs on their own, with no registration and no load balancer.

## User:

> 11/30/2026 23:39:12

Ok what if i use zeromq to get rid of redis and allons pythons to connect to it for works

## Assistant:

> 11/30/2026 23:39:22

> Comparing ZeroMQ with a broker-based design.
>
> - Comparing ZeroMQ with a broker-based design.
> - **Done**

No, keep Redis. It's the wrong trade.

**Root cause of the temptation:** Redis feels like one more thing to run. But ZeroMQ is a socket library, not a broker, so it doesn't replace Redis. It replaces it with code you have to write.

**What you lose with ZeroMQ:**
- **No persistence.** If the Node core crashes, every queued batch is gone.
- **No acks or retries.** If a worker dies mid-batch, the message is lost unless you build the tracking yourself.
- **No queue depth.** The autoscaler signal I recommended disappears. You'd count in-memory jobs in Node, which is lost on restart.
- **No DLQ, no backoff, no job states.** BullMQ gives you all of these today.

Reliability on restart was the main gain over HTTP + Caddy. ZeroMQ gives it back to you as homework.

**If you still want it** (hard constraint: no extra service), the pattern is:
1. Node binds a `ROUTER` socket. Python workers connect with `DEALER`, one per model container.
2. Each worker sends `READY` when free, and Node sends a batch only to ready workers. This gives load balancing and backpressure.
3. Workers send heartbeats. If one goes silent, Node re-dispatches its in-flight batch.
4. Node keeps pending and in-flight jobs in its own store (SQLite works) so a crash doesn't lose them.

That is a small broker you maintain forever. For an ETL, that's a bad use of your time.

**Better options if the goal is fewer dependencies:**
- **You already have a database (Postgres):** use `pg-boss` on the Node side. Python workers pull with `SELECT ... FOR UPDATE SKIP LOCKED`. You get persistence, retries, and queue depth with no Redis.
- **You have neither:** Redis is one 30 MB container with zero tuning needed for this load. Keep it.

My pick: Redis + BullMQ. Is there a constraint behind the question (deployment target, no extra containers, licensing)? If so, tell me and I'll pick between ZeroMQ and the Postgres route.

## User:

> 12/1/2026 0:10:57

I have librairies like lmdb for persistance kn case of node répond, knowing that actually if server répond it redo again the plan nk recovery.  So my question is to dimulate bullmq with zeromq and lmdb to reduce components

## Assistant:

> 12/1/2026 0:11:21

> Weighing replay-based recovery against ZeroMQ's design.
>
> - Weighing replay-based recovery against ZeroMQ's design.
> - Ajout à la mémoire
> - Ajout à la mémoire
> - **Done**

Yes, do it. Your recovery model removes my main objection.

**Why it now works:** I said ZeroMQ loses jobs on a crash. If a Node restart simply replays the plan, you don't need a durable queue. You need idempotent steps and a way to avoid recomputing finished work. The queue can live in Node's memory.

**Role of LMDB: a result cache, not a queue.**
- Key: `hash(model + model_version + batch_content)`. Value: the labels.
- Before dispatching a batch, check LMDB. After a crash, the replay skips every batch already done, so recovery costs seconds instead of the full run.
- Write only from Node (LMDB allows a single writer). Python workers never touch it.

**What you must build (about 150 to 250 lines):**
1. **Broker in the Node core:** a `ROUTER` socket (`zeromq` v6). Python workers use `DEALER` (`pyzmq`), one per container.
2. **Pull model:** a worker sends `READY` when free. Node sends it a batch only then. This gives load balancing and backpressure with no extra logic.
3. **In-flight table:** `job_id → {worker, sentAt, attempts}`. A timer re-queues any job past its timeout and increments `attempts`. After N attempts, the job goes to a failed list.
4. **Heartbeats:** workers ping every few seconds. If a worker goes silent, its in-flight jobs are re-queued right away.
5. **Queue depth for the autoscaler:** `pending.length` per model. It's free, since the queue is in your process.

**Skeleton (Node side):**
```js
import { Router } from "zeromq";
const sock = new Router(); await sock.bind("tcp://*:5555");
const ready = [];                 // idle worker ids
const pending = new Map();        // model -> job[]
const inflight = new Map();       // jobId -> {worker, sentAt, attempts, job}

for await (const [id, ...frames] of sock) {
  const msg = JSON.parse(frames.at(-1));
  if (msg.type === "READY") ready.push({ id, model: msg.model });
  if (msg.type === "RESULT") { cache.put(msg.key, msg.labels); inflight.delete(msg.jobId); resolve(msg); }
  dispatch();                     // pair ready workers with pending jobs
}
```

**Python side:** `DEALER` loop: send `READY`, receive a batch, run `pipeline(batch)`, send `RESULT`, send `READY` again.

**Conditions where this breaks down:**
- **Steps with side effects** (writes to an external system mid-plan) must be idempotent, or replay will duplicate them.
- **Node becomes a single point of failure.** That's fine if the ETL is one process anyway.
- **Several Node instances** would force you to shard work between them, and that's where BullMQ earns its keep.

If you have one Node process and idempotent steps, ZeroMQ + LMDB is the right call. If you plan multiple Node instances, stay on Redis.

## User:

> 12/1/2026 0:13:59

For non i use single node instance si basicly if i scale locally they will use same lmdb. Schlingue accrocs server is not planned for now

## Assistant:

> 12/1/2026 0:14:13

> Checking whether LMDB locking suits multiple local workers.
>
> - Checking whether LMDB locking suits multiple local workers.
> - Ajout à la mémoire
> - **Done**

Then ZeroMQ + LMDB is the right call. One Node process and single-host scaling are exactly the case where Redis adds a component without adding value.

Since everything stays on one machine, three decisions:

**1. Transport: IPC or TCP on localhost**
- **Linux host:** use `ipc:///run/etl/broker.sock`, with `/run/etl` bind-mounted into every worker container. It's faster than TCP and not exposed on any port.
- **Docker Desktop (Mac/Windows):** unix sockets across the VM boundary are unreliable. Use `tcp://host.docker.internal:5555` or a user-defined Docker network.

**2. LMDB: write only from Node, even though workers could access it**
LMDB does support multiple processes on the same machine, but there is a single writer lock across all of them. Letting Python workers write means contention, and a worker that crashes mid-write transaction stalls the others until the lock clears. The clean rule:
- Workers send results over ZeroMQ.
- Node alone writes to LMDB.
- Workers may open LMDB **read-only** if you want them to check the cache. Even that isn't needed, because Node checks the cache before dispatching.

If you keep a bind-mounted LMDB directory shared with containers, it must be a local filesystem, never NFS or a network volume (mmap locking breaks).

**3. Replay recovery: make it cheap and correct**
- Make the cache key include the model version, so upgrading a model doesn't serve stale labels.
- Write each batch result to LMDB **before** marking it done in memory. A crash between the two then costs one recomputed batch, never a lost one.
- Keep side effects (writes to external systems) in the final load step, and make that step idempotent. This is the one place replay can hurt you.

**What you drop:** Redis, BullMQ, Caddy. **What you own:** a ~200-line dispatcher (READY pull, in-flight table with timeouts, heartbeats). Build it as one small module with its own tests, since that's the part BullMQ was giving you.

Want me to write the full Node dispatcher and the Python worker loop?

## User:

> 12/1/2026 0:16:31

I can also simulate job remplaçant in case of failure

## Assistant:

> 12/1/2026 0:16:43

> Conception de la table des tâches en cours.
>
> - Conception de la table des tâches en cours.
> - **Done**

Yes, and it's the part that replaces BullMQ's retry. The in-flight table I described already supports it. Here's the exact behavior to implement.

**Three failure cases, three responses**

| Failure | Detection | Action |
|---|---|---|
| Worker dies or hangs | No heartbeat for X s, or job timeout | Re-queue as a replacement job |
| Worker returns an error | Explicit `ERROR` message | Re-queue, excluding that worker |
| Poison batch (one bad row) | Fails on every attempt | Bisect, then isolate the row |

**Replacement job rules**
1. **Same `jobId`, `attempt + 1`.** Keep the original payload and cache key.
2. **First result wins.** If the "dead" worker was only slow and answers late, drop any result whose `attempt` is lower than the current one, or whose job is already marked done. Since the LMDB write is keyed by content hash, a duplicate write is harmless anyway.
3. **Exclude the failing worker** for that job when the failure was an explicit error. For a timeout, don't exclude it, since the node may just have been busy.
4. **Timeout scales with batch size:** `timeout = base + perItemP95 * batchSize`. A fixed timeout either kills big batches or waits too long on small ones.
5. **Short backoff** (for example 1 s, 5 s, 15 s) so a crash-looping model doesn't spin.

**Poison batch: bisect instead of retrying the whole thing**
After 2 failed attempts on a batch of N rows, split it into two batches of N/2 and enqueue both as child jobs. Repeat until a single row fails, then send that row to the failed list with its error. This way one corrupt row doesn't block 63 good ones, and the rest of the ETL continues.

**Sketch**
```js
function onFailure(job, reason) {
  inflight.delete(job.id);
  if (job.attempt >= MAX) return fail(job, reason);
  if (job.attempt >= 2 && job.rows.length > 1) return bisect(job);   // isolate bad row
  pending.get(job.model).unshift({ ...job, attempt: job.attempt + 1,
    exclude: reason === "error" ? job.worker : null });
}
```
Use `unshift` so replacement jobs run before new work.

**Container level:** if a worker's container is gone, have the autoscaler start a new one. Don't wait for queue pressure. Compare the expected worker count with what Docker reports on each tick.

Want the full dispatcher module with this logic and tests for the three failure cases?

## User:

> 12/1/2026 0:17:53

Now compare my version with préviens using bullmq and tell me which is the best

## Assistant:

> 12/1/2026 0:18:09

> Revérification de la cohérence avec la recommandation précédente.
>
> - Revérification de la cohérence avec la recommandation précédente.
> - **Done**

**Verdict: BullMQ + Redis is the better choice.** ZeroMQ + LMDB is viable, but viable isn't best. Last turn I said it was the right call because your constraints remove the blockers, which is true, but it doesn't make it the better engineering option.

| Criteria | BullMQ + Redis | ZeroMQ + LMDB (yours) |
|---|---|---|
| Components | +1 container (Redis) | 0 extra |
| Code you own | ~20 lines of glue | ~200+ lines of broker (dispatcher, heartbeats, in-flight table, bisect) |
| Retries, backoff, stalled-job recovery | Built in, battle-tested | You write and test it |
| Queue depth for autoscaler | One call | Free (in-process) |
| Crash recovery | Queue survives, no replay | Replay the plan, cache skips finished batches |
| Observability | bull-board dashboard, job states | You build logs and metrics |
| Race conditions (late results, double dispatch) | Handled | Yours to get right |
| Latency | ~1 ms overhead | Lower, but irrelevant next to model inference |
| Python side | Official `bullmq` package, but fewer features than the Node one | `pyzmq`, very mature |
| Failure mode if buggy | Rare, well-known | Lost or duplicated batches that are hard to reproduce |

**Root cause of my position:** the whole difference is one container versus a custom broker. A container costs you one line in `docker-compose`. The broker costs you the bugs you haven't found yet, and they appear in the least testable code: timeouts, late results, a worker dying mid-batch. Inference time dwarfs any latency gain from ZeroMQ, so you gain nothing in speed.

**What flips the verdict:** if "fewer components" is a real requirement, such as shipping the ETL as a single install to customers who won't run Redis, then ZeroMQ + LMDB wins and the 200 lines are the price.

**Best of both:** keep LMDB as the result cache in either design. It makes replay cheap even with BullMQ, and you already have it.

**My pick:** BullMQ for the queue, LMDB for the cache. Switch to ZeroMQ only if the single-install constraint is real.

## User:

> 12/1/2026 11:38:33

````text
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
| `text`            | `emotion-detection`, `fill-mask`, `keyword-extraction`, `language-detection`, `ner`, `paraphrase-detection`, `question-answering`, `sentence-similarity`, `sentiment-analysis`, `summarization`, `text-generation`, `toxicity-detection`, `translation`, `zero-shot-classification` (14) | `/text-<task>`               | `TEXT_TASK` also declares `feature-extraction` and `summarize`, but they have no `AiDockerService`/`RunTask` entry in `Text.Prepare()`.          |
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
10. **`TEXT_TASK.FEATURE_EXTRACTION` / `SUMMARIZE`** are declared but not wired in `Text.Prepare()`; using them yields "Invalid text task" at runtime.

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
````

here my actual implementation to understand more :

## Assistant:

> 12/1/2026 11:39:29

> Weighing a pull-based transport against the current push setup.
>
> - Weighing a pull-based transport against the current push setup.
> - Ajout à la mémoire
> - **Done**

Your spec changes my analysis. HTTP isn't your bottleneck, and part of my last verdict needs correcting.

**Root cause of the slowness: a retry storm**
1. `Promise.all` puts every row in flight at once. 10k rows means 10k concurrent POSTs (§5.1).
2. Python returns 429 when average CPU exceeds 70%. But inference is CPU work, so a container doing its job rejects the next requests (§5.3).
3. Caddy marks an upstream unhealthy for 10 s after a single 429 (`max_fails 1`). Under load, all upstreams can go unhealthy together and Caddy starts answering 503 (§4).
4. Every row then retries every 200 ms, forever. Node spends its time on rejected requests while containers sit partly idle.
5. Scaling is driven by CPU sampling every 20 s, one container per tick, plus model load time. It reacts after the storm has started.

Batching alone would keep the storm going with bigger payloads. Concurrency has to be bounded too.

**Fixes, in order (independent of transport)**
1. **Fix the shared `$context` race first** (obs. 3). Use a per-row context. This is a correctness bug, and batching needs per-row evaluated params anyway.
2. **Group, then batch.** Group rows by identical evaluated `{ai, task, params}` (zero-shot labels must match inside a batch), then chunk into 32 to 64. Python `/run` accepts `input_data: string[]` and calls `pipeline(list, batch_size=...)`. OCR stays per-row, since it's a binary body.
3. **Bound concurrency** with your existing `Semaphore`: limit = instances × 1 or 2.
4. **Remove the CPU-based 429 gate in Python.** One inference at a time per container. The queue lives in Node, not in rejections.
5. **Cap retries:** max attempts, exponential backoff with jitter, then reject. Today `on-error` can never fire on a 500 or a missing route (obs. 5).
6. **Scale from Node-side signals.** Use pending batches per instance. Pre-scale at step start, since you already know the row count.
7. **`on-error.scope = row` is fully sequential** (§5.1), so it's your slowest path. Route it through the same bounded batch path.

Most of the gain comes from steps 1 to 4, before you touch the transport.

**Revised verdict on transport**
I said BullMQ. With this spec I now say pull-based ZeroMQ + LMDB cache, done after the fixes above. What changed my mind:
- **Caddy exists only because Node pushes to containers.** Caddy-docker-proxy, the `docker.sock` mount, the per-service labels, and the passive health checks all exist for that reason. With pull, workers connect out to Node, and all of it goes (§3.3, §4).
- **Retry/skip/sink semantics already live in your plan layer** (`OnErrorRow`). BullMQ would add a second retry policy. A thin dispatcher handles only infrastructure failure (dead worker, timeout) and surfaces everything else to `on-error`.
- **One process awaiting in-process.** A durable queue buys nothing here, and replay plus the LMDB cache covers crashes.
- **Redis would be one more container** for your `CleanStack` and lifecycle code to manage.

The broker is still about 200 lines, but it replaces the Caddy label generation and the infinite retry loops you maintain today, so the net code isn't much bigger.

**Order:** steps 1 to 5 first (days of work, biggest win), then the dispatcher and Caddy removal. Do you want me to start with a patch for steps 1 to 4 against `Run.ts` and `absAiEngine.ts`?

## User:

> 12/1/2026 11:42:26

i am not stick to ZeroMQ + LMDB cache, my concern is more if i should keep http and optimize it or change to bullmq

## Assistant:

> 12/1/2026 11:42:43

> Weighing whether BullMQ's backpressure would fix the fan-out.
>
> - Weighing whether BullMQ's backpressure would fix the fan-out.
> - **Done**

**Keep HTTP and optimize it.** BullMQ doesn't earn its place in your setup.

**Why not BullMQ**
- **It doesn't fix your root cause.** The slowness comes from unbounded fan-out and the 429/200 ms retry storm. Bounded concurrency plus batching fixes that on HTTP just as well as a queue does.
- **Your plan layer already owns retry, skip and sink** (`OnErrorRow`). BullMQ would add a second, competing retry policy.
- **It adds real cost:** a Redis container in your `AiDocker` lifecycle, and a Python `bullmq` worker that is less mature than the Node side. Large payloads (OCR images in base64, long texts) also get serialized through Redis in both directions.
- **Its main benefit is crash survival of queued jobs**, which you don't need, since a restart replays the plan.

**What BullMQ would give you that HTTP can't:** durable jobs across restarts, multi-instance Node, and a dashboard. None of those is in your requirements today.

**The HTTP plan**
1. Fix the shared `$context` race.
2. Group rows by identical `{ai, task, params}`, then batch 32 to 64 (Python `/run` accepts a list).
3. Cap in-flight batches with your `Semaphore` at instances × 1 or 2.
4. Remove the CPU-based 429 from Python (one inference at a time per container).
5. Cap retries with backoff and jitter, then reject so `on-error` works.
6. Scale from Node signals (pending batches per instance), and pre-scale at step start.

With concurrency bounded at the source, Caddy's round-robin works fine and the 429 storm can't happen.

**Optional later step: drop Caddy while keeping HTTP.** Publish each container on an ephemeral host port (dockerode returns it on inspect). Node keeps a `{url, inflight}` list and sends each batch to the least-busy instance. That gives exact backpressure and removes caddy-docker-proxy, the labels, and the `docker.sock` mount.

**Decision rule:** after steps 1 to 5, measure rows/s and container CPU. If containers sit near full CPU, the transport is irrelevant and you're done. Switch to BullMQ only if you need multiple Node instances or multi-server scaling.

## User:

> 12/1/2026 11:46:17

```text
"""
HuggingFace Translation Service

This module provides a FastAPI-based service for running HuggingFace translation.
"""

from fastapi import FastAPI, HTTPException, status, APIRouter
from fastapi.responses import PlainTextResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Dict, Any, Union, List, Optional
import logging
import os
import psutil
from transformers import pipeline, AutoModelForSeq2SeqLM, AutoTokenizer

# CPU monitoring history
CPU_HISTORY: List[float] = []
MAX_HISTORY = int(os.getenv("MAX_HISTORY", 5))
MAX_LOAD = float(os.getenv("MAX_LOAD", 70))

# Initialize psutil to get accurate readings later
# Using Process().cpu_percent() provides usage relative to one CPU core (100% = 1 core)
# which is consistent with Docker monitoring and container limits.
process = psutil.Process()
process.cpu_percent(interval=None)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
    force=True,
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="HuggingFace Translation Service",
    description="API for HuggingFace translation",
    version="1.0.0"
)
# CORS configuration - restrict origins for better security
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

router = APIRouter(prefix="/text-translation")
TASK_CACHE: Dict[str, Any] = {}

# Model configuration
model_name = "facebook/mbart-large-50-many-to-many-mmt"
model = None
tokenizer = None

class TranslationParams(BaseModel):
    src_lang: str = Field(..., description="Source language code (e.g., 'en_XX')")
    tgt_lang: str = Field(..., description="Target language code (e.g., 'ar_AR')")

class TranslationRequest(BaseModel):
    input_data: Union[str, List[str]] = Field(..., description="Input text or list of texts to translate")
    params: TranslationParams = Field(..., description="Translation parameters")

class TranslationResponse(BaseModel):
    result: Any = Field(..., description="The translation result")

def process_item(item: Any) -> Any:
    if isinstance(item, dict):
        return {str(k): process_item(v) for k, v in item.items()}
    if isinstance(item, list):
        return [process_item(i) for i in item]
    return item

def initialize_model() -> None:
    """Initialize the global model and tokenizer if they haven't been loaded yet."""
    global model, tokenizer
    if model is None or tokenizer is None:
        logger.info("Initializing model and tokenizer...")
        model = AutoModelForSeq2SeqLM.from_pretrained(model_name)
        tokenizer = AutoTokenizer.from_pretrained(model_name)
        logger.info("Model and tokenizer initialized successfully.")

def load_translation_pipeline() -> Any:
    """Load the translation pipeline using the global model and tokenizer."""
    global model, tokenizer
    cache_key = "translation"
    
    if cache_key not in TASK_CACHE:
        # Ensure model and tokenizer are initialized
        if model is None or tokenizer is None:
            initialize_model()
            
        logger.info("Creating translation pipeline...")
        TASK_CACHE[cache_key] = pipeline(
            task="translation",
            model=model,
            tokenizer=tokenizer,
            src_lang=None,  # Will be set per-request
            tgt_lang=None   # Will be set per-request
        )
        logger.info("Translation pipeline loaded successfully.")
    return TASK_CACHE[cache_key]

@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    return "healthy"

@router.post("/run", response_model=TranslationResponse)
async def run_translation(request: Union[TranslationRequest, Dict[str, Any]]) -> TranslationResponse:
    # Update CPU history with a new snapshot (per-process usage)
    current_cpu = process.cpu_percent(interval=None)
    CPU_HISTORY.append(current_cpu)
    if len(CPU_HISTORY) > MAX_HISTORY:
        CPU_HISTORY.pop(0)
    
    # Calculate average
    avg_cpu = sum(CPU_HISTORY) / len(CPU_HISTORY)

    logger.info(f"ℹ️ Average CPU usage: {avg_cpu:.2f}%")
    
    if avg_cpu > MAX_LOAD:
        logger.warning(f"⚠️ Average CPU usage too high: {avg_cpu:.2f}%")
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Server is overloaded. Please try again later.",
            headers={"Retry-After": "15"}
        )

    if isinstance(request, dict):
        request = TranslationRequest(**request)
    input_data = request.input_data
    params = request.params
    src_lang = params.src_lang
    tgt_lang = params.tgt_lang
    
    if not input_data or not params or not src_lang or not tgt_lang:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Input data, src_lang, and tgt_lang are required"
        )
    if isinstance(input_data, str):
        input_data = [input_data]
    try:
        model = load_translation_pipeline()
        # mbart requires forced_bos_token_id for target language
        # Set the source and target languages for the model
        model.model.config.forced_bos_token_id = model.tokenizer.lang_code_to_id[tgt_lang]
        model.tokenizer.src_lang = src_lang
        
        # Perform the translation
        result = model(
            input_data,
            src_lang=src_lang,
            tgt_lang=tgt_lang,
            max_length=400  # Add reasonable max length
        )
        processed_result = process_item(result)
        # Add language information to the result
        if isinstance(processed_result, dict):
            processed_result['src_lang'] = src_lang
            processed_result['tgt_lang'] = tgt_lang
        elif isinstance(processed_result, list):
            processed_result = [
                {**item, 'src_lang': src_lang, 'tgt_lang': tgt_lang}
                if isinstance(item, dict) else item
                for item in processed_result
            ]
        return TranslationResponse(result=processed_result)
    except Exception as e:
        logger.error(f"Error processing translation: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred"
        )

app.include_router(router)

# ------------------------
# CLI Entry Point
# ------------------------

if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Translation service utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the translation pipeline and exit")
    args = parser.parse_args()
    initialize_model()

    if args.load_pipe:
        print("Pipeline loaded successfully.")
        sys.exit(0)
```

here also an example of python worker, maybe it enhance your decision:

## Assistant:

> 12/1/2026 11:47:10

> Reviewing the memory estimate and the batching defaults.
>
> - Reviewing the memory estimate and the batching defaults.
> - **Done**

This confirms the verdict: keep HTTP. The worker explains most of your slowness, and none of it is transport.

**Problems in the worker, by impact**

1. **Blocking inference inside `async def`.** `model(...)` runs on the event loop. While it runs, the container can't answer `/health`, can't return a 429, and incoming requests queue invisibly on the socket. You have concurrency of 1 with no visible queue.
2. **`/health` says "healthy" before the model is loaded.** Under uvicorn the `__main__` block doesn't run (I can't see your entrypoint, so check it), so the model loads lazily on the first request. A freshly scaled container gets traffic, blocks for the whole model load, Caddy gives up after 5 s, and Node retries. Scaling up helps only after that delay, which is why it feels useless.
3. **No `batch_size` on the pipeline call.** HF defaults to 1, so a list of 64 texts is 64 sequential forward passes. Even if Node sent lists today, you'd see no speedup.
4. **The CPU gate measures the wrong thing.** `process.cpu_percent()` is relative to one core and covers the time since the previous call. A multi-threaded torch inference reads 200 to 400%, so any request right after a busy one gets a 429 above 70. It reflects the previous request, not current load.
5. **Torch threads vs the container quota.** Without `torch.set_num_threads(<cpu limit>)` or `OMP_NUM_THREADS`, torch usually spawns host-core threads that the CPU quota throttles, and containers fight each other.
6. **Memory.** mbart-large-50 weights are about 2.4 GB in fp32, and your default config gives 2 GB. Check this, since an OOM loop under `unless-stopped` would look exactly like a slow service. For CPU, CTranslate2 with int8 supports mBART-50 and is often several times faster.
7. **Global state per request** (`forced_bos_token_id`, `tokenizer.src_lang`) is safe only because inference is serialized. Keep it that way, and group by `{src_lang, tgt_lang}` in Node.

**Patch (same shape for every service)**
```python
gate, waiting, MAX_QUEUE = asyncio.Semaphore(1), 0, int(os.getenv("MAX_QUEUE", 2))
app.state.ready = False

@asynccontextmanager
async def lifespan(app):
    await asyncio.to_thread(load_translation_pipeline)  # load BEFORE reporting healthy
    app.state.ready = True
    yield
# FastAPI(..., lifespan=lifespan)

@router.get("/health")
async def health():
    if not app.state.ready: raise HTTPException(503)
    return PlainTextResponse("healthy")

@router.post("/run")
async def run(req: TranslationRequest):
    global waiting
    if waiting >= MAX_QUEUE:                      # 429 now means "queue full", not "CPU high"
        raise HTTPException(429, headers={"Retry-After": "1"})
    waiting += 1
    try:
        async with gate:
            return await asyncio.to_thread(translate, req)
    finally:
        waiting -= 1
```
In `translate()`: sort texts by length, call `pipe(sorted_texts, ..., batch_size=16)`, then restore the original order.

**Node side:** `Utils.Wait(IsHealthy)` runs before every row, so it adds a request per row. Do it once per step or batch.

With this patch the 429 rarely fires, since Node's semaphore caps in-flight work at instances × 1 or 2. The storm disappears, and Caddy's round-robin works as intended.

Do you want me to write this as a shared base module used by all your services (text, image, audio, OCR), so the fix applies everywhere at once?

## User:

> 12/1/2026 11:48:44

no prepare me a prompt for a plan for an ai agent to fix , you can detail if some code portion are needed

## Assistant:

> 12/1/2026 11:49:26

> Writing code for the batching and retry sections.
>
> - Writing code for the batching and retry sections.
> - **Done**

Here is the prompt, ready to paste into your coding agent.

````markdown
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
````

Run Phase 0 before anything else. Without a baseline you can't prove the fix worked, and the agent will tend to skip it unless the prompt makes it the first deliverable, as above.

## User:

> 12/2/2026 11:53:36

```text
# AI Models Reference

List of the AI models served by the Docker-based AI engine in `.docker/ai-engines/services/`, each defined in its `app.py`. All services expose a FastAPI `${PREFIX}/run` endpoint (except OCR) and accept batched input. Unless noted, models are HuggingFace `pipeline()` tasks loaded at startup and cached.

## Text models

| Task / Service | Route prefix | Model | Usage |
| --- | --- | --- | --- |
| Sentiment Analysis | `/text-sentiment-analysis` | `tabularisai/multilingual-sentiment-analysis` (`text-classification`) | Classify text sentiment (positive/negative/neutral) across multiple languages. |
| Emotion Detection | `/text-emotion-detection` | `j-hartmann/emotion-english-distilroberta-base` (`text-classification`) | Detect emotions (joy, anger, sadness, fear, surprise, disgust, neutral) in English text. |
| Toxicity Detection | `/text-toxicity-detection` | `unitary/toxic-bert` (`text-classification`) | Score text for toxic/harmful content (multi-label, `top_k`). |
| Language Detection | `/text-language-detection` | `papluca/xlm-roberta-base-language-detection` (`text-classification`) | Identify the language of the input text (multilingual). |
| Zero-Shot Classification | `/text-zero-shot-classification` | `facebook/bart-large-mnli` (`zero-shot-classification`) | Classify text into user-provided candidate labels without task-specific training; supports `hypothesis_template`. |
| Summarization | `/text-summarization` | `google-t5/t5-base` (`summarization`) | Produce abstractive summaries of long text. |
| Text Generation | `/text-text-generation` | `gpt2` (`text-generation`) | Continue/generate text from an input prompt. |
| Text2Text Generation | `/text-text2text-generation` | `Qwen/Qwen2-1.5B-Instruct` (`AutoModelForCausalLM` + tokenizer) | Instruction-following text transformation using a system `role` and `max_new_tokens`. Runs on CUDA (fp16) when available, else CPU. |
| Translation | `/text-translation` | `facebook/mbart-large-50-many-to-many-mmt` (`translation`, `AutoModelForSeq2SeqLM`) | Translate text between 50 languages via `src_lang`/`tgt_lang` codes (e.g. `en_XX`, `ar_AR`). |
| Question Answering | `/text-question-answering` | `distilbert-base-cased-distilled-squad` (`question-answering`) | Extract an answer span from a provided `context` given a `question`. |
| Named Entity Recognition | `/text-ner` | `Babelscape/wikineural-multilingual-ner` (`token-classification`) | Extract named entities (persons, orgs, locations, etc.) from multilingual text; supports `aggregation_strategy`. |
| Keyword Extraction | `/text-keyword-extraction` | `transformer3/H2-keywordextractor` (`summarization`) | Extract the top `k` keywords from text (returns the highest-scoring summary-like keyphrases). |
| Fill Mask | `/text-fill-mask` | `bert-base-uncased` (`fill-mask`) | Predict the token(s) that fill a `[MASK]` position in English text. |
| Feature Extraction | `/text-feature-extraction` | `sentence-transformers/all-MiniLM-L6-v2` (`feature-extraction`) | Produce sentence embeddings/vectors for semantic tasks. |
| Sentence Similarity | `/text-sentence-similarity` | `sentence-transformers/all-MiniLM-L6-v2` (`SentenceTransformer`) | Compare a source sentence against a list of sentences and return cosine similarity scores. |
| Paraphrase Detection | `/text-paraphrase-detection` | `all-MiniLM-L6-v2` (`SentenceTransformer`) | Compare two sentences (`source_sentence`/`target_sentence`) to detect paraphrase similarity. |

## Image models

| Task / Service | Route prefix | Model | Usage |
| --- | --- | --- | --- |
| Image Classification | `/image-image-classification` | `google/vit-base-patch16-224` (`image-classification`) | Classify an image into ImageNet-style labels. |
| Image Segmentation | `/image-image-segmentation` | `nvidia/segformer-b0-finetuned-ade-512-512` (`SegformerForSemanticSegmentation`) | Semantic segmentation of images into ADE20K categories; runs on CUDA when available, else CPU. |
| Image To Text | `/image-image-to-text` | `nlpconnect/vit-gpt2-image-captioning` (`image-to-text`) | Generate a natural-language caption describing an image. |
| Object Detection | `/image-object-detection` | `facebook/detr-resnet-50` (`object-detection`) | Detect and localize objects with bounding boxes and labels. |
| Visual Question Answering | `/image-visual-question-answering` | `dandelin/vilt-b32-finetuned-vqa` (`visual-question-answering`) | Answer a natural-language question about an image; question passed via `params`. |

## Audio models

| Task / Service | Route prefix | Model | Usage |
| --- | --- | --- | --- |
| Audio Classification | `/audio-audio-classification` | `superb/hubert-large-superb-er` (default, overridable via `model` param) (`audio-classification`) | Classify audio clips (e.g. speech emotion/intent) from base64-encoded audio. |
| Automatic Speech Recognition | `/audio-automatic-speech-recognition` | `openai/whisper-base` (`automatic-speech-recognition`) | Transcribe speech in base64-encoded audio to text. |

## OCR

| Service | Route prefix | Engine | Usage |
| --- | --- | --- | --- |
| OCR | `/ocr` (`/ocr/image-to-string`, `/ocr/languages`, `/ocr/health`) | Tesseract OCR (`pytesseract`, not HuggingFace) | Extract text from images via file upload or raw binary body. Supports language selection (`eng`, `fra`, `spa`, `deu`, `ita`, `por`, `ara`, `chi_sim`, `chi_tra`, `jpn`, `kor`, `rus`), auto-downloading language data on demand. |

## Document models

| Task / Service | Route prefix | Model | Usage |
| --- | --- | --- | --- |
| Document Question Answering | `/huggingface/document` | `impira/layoutlm-document-qa` (`document-question-answering`) | Answer questions about document images/scans (PDFs, forms). Model may be overridden per request via the `model` param. |
```

what if i change from python worker image to vllm or llama.cpp, do i gain something ?
here list of used ai models :

## Assistant:

> 12/2/2026 11:54:10

> Weighing the cost of zero-shot classification per label.
>
> - Weighing the cost of zero-shot classification per label.
> - Ajout à la mémoire
> - **Done**

**For most of your models, no.** vLLM and llama.cpp are serving engines for decoder-only LLMs (autoregressive text generation). Your list is mostly BERT-style encoders, a few seq2seq models, and vision/audio models, which they don't serve. They help for exactly one of your models.

**Verdict per model group**

| Models | vLLM / llama.cpp? | Better swap | Typical gain |
|---|---|---|---|
| Sentiment, emotion, toxicity, NER, QA, fill-mask (BERT/RoBERTa-style) | No | Keep PyTorch with batching, or ONNX Runtime int8 later | Batching gives the big win. ONNX int8 adds about 2 to 3x on CPU |
| Language detection (xlm-roberta) | No | fastText `lid.176` or `lingua-py` | Orders of magnitude faster, small accuracy trade-off |
| Zero-shot (bart-large-mnli) | No | Keep, but see the note below | None from a runtime swap |
| MiniLM (feature extraction, sentence similarity, paraphrase) | No | Merge the 3 into one service, since they share the model | Fewer containers and less RAM |
| Translation (mbart-50), summarization (t5-base) | No | **CTranslate2** (int8) | Often 3 to 5x faster on CPU, about 4x less memory |
| Whisper-base | No | **faster-whisper** (CTranslate2 based) | Often about 4x faster on CPU |
| Qwen2-1.5B-Instruct | **Yes** | llama.cpp (GGUF Q4/Q5) on CPU, vLLM on GPU | Large on CPU. On GPU, vLLM's continuous batching wins with concurrent requests |
| GPT-2 | Marginal | Drop it and route to Qwen. GPT-2's quality is poor anyway | Fewer containers |
| Vision (ViT, DETR, SegFormer, ViLT, captioning), HuBERT, LayoutLM, Tesseract | No | Keep | None |

**Zero-shot is probably your costliest model per row.** NLI zero-shot runs one forward pass per `text × candidate label`. 10 labels means 10 passes per row, so the real batch is rows × labels. Check that your `batch_size` counts pairs, and consider a smaller NLI model or embedding-based classification if the labels are fixed.

**Design rule: keep your HTTP contract, change the engine inside.** Node keeps calling `POST /run` with `input_data[]` and getting a list back. Inside the FastAPI wrapper you swap the runtime per service (CTranslate2, faster-whisper, `llama-cpp-python`). Nothing changes in Node, Caddy, or the plan layer. Running `llama-server` as its own API would force a different adapter (OpenAI-style routes) and isn't worth it for one model.

**Order of work**
1. Finish the fix plan (batching, bounded concurrency, health, retries). It applies to all 25-ish services and is the bulk of the gain. A faster runtime behind a retry storm still storms.
2. Re-benchmark per service.
3. Swap runtimes only where the benchmark shows the model is the bottleneck. My expected order: translation and summarization (CTranslate2), Whisper (faster-whisper), Qwen (llama.cpp or vLLM), language detection (fastText).

**vLLM specifically:** it needs a GPU to pay off (its CPU backend is limited) and a workload of many concurrent LLM requests. With one 1.5B model used by occasional ETL steps, it's overkill.

Does production run on CPU only, or is there a GPU? That decides the Qwen choice (llama.cpp vs vLLM). Your code supports both with "CUDA if available".

## User:

> 12/2/2026 11:59:54

i mean for now it runs over CPU but the idea is to open it in future

## Assistant:

> 12/2/2026 12:00:07

> Choix des bibliothèques pour exécution sur CPU.
>
> - Choix des bibliothèques pour exécution sur CPU.
> - Ajout à la mémoire
> - **Done**

**CPU now, GPU later: pick the CPU-optimal runtimes today. They carry over to GPU, and vLLM waits.**

**Do now (CPU)**
- **Qwen2-1.5B:** llama.cpp via `llama-cpp-python` with a GGUF Q4_K_M or Q5 model. This is also a memory fix. In fp32 on CPU, 1.5B parameters weigh about 6 GB, far above your 2 GB container default, while Q4 is about 1 GB. If it currently loads on CPU, check whether it's swapping or getting OOM-killed.
- **Translation (mbart) and summarization (t5):** CTranslate2 int8.
- **Whisper:** faster-whisper (CTranslate2 based).
- **Language detection:** fastText or lingua.

**Why these survive the GPU move:** CTranslate2, faster-whisper and llama.cpp all run on CUDA too (`device="cuda"`, `n_gpu_layers`). Only the Qwen service would be worth revisiting.

**vLLM: not now.** On CPU it's the wrong tool. Revisit it when two conditions are both true:
1. A GPU is available.
2. You have many concurrent LLM requests. vLLM's continuous batching and PagedAttention pay off there, and not for occasional ETL calls to a 1.5B model.

If you reach that point, the switch stays inside one service, because your HTTP contract (`POST /run`, list in, list out) doesn't change. Node, Caddy and the plan layer never see it.

**What to prepare for the GPU, cheaply**
- Keep model loading in one function per service, with `device` and `compute_type` read from env vars (`DEVICE=cpu|cuda`). Switching later is then a config change.
- In `AiDocker.CreateServiceContainer()`, add an optional `gpu: true` per-service setting (dockerode `DeviceRequests` with the nvidia driver). Don't build it until you have hardware.
- Keep the per-service `max-inflight-per-instance` configurable. A GPU container handles more concurrent batches than a CPU one.

**What not to do:** building a dual CPU/GPU image matrix or abstracting runtimes behind an interface now. You'd maintain two paths with no way to test one of them.

The order stays the same: fix plan phases 1 to 6 first, benchmark, then swap runtimes service by service where the numbers justify it.

## User:

> 12/2/2026 12:20:05

what do you think about this :
https://huggingface.co/blog/smollm

## Assistant:

> 12/2/2026 12:20:27

> Weighing SmolLM against the current Qwen model for their pipeline.
>
> - [SmolLM - blazingly fast and remarkably powerful (huggingface.co)](https://huggingface.co/blog/smollm)
> - Checking which model versions came after the post.
> - SmolLM3 Hugging Face latest SmolLM release GGUF
> - Weighing SmolLM against the current Qwen model for their pipeline.
> - **Done**

**Short take: it's a good read, but it's old news, and it doesn't change your plan.**

**What it is:** the July 2024 launch post of SmolLM v1 (135M, 360M, 1.7B parameters). Its real value is the data work: educational-quality filtering (FineWeb-Edu) and synthetic textbooks (Cosmopedia). The models themselves have been superseded. SmolLM3, a fully open 3B-parameter model, was released by Hugging Face as a compact, transparent alternative. As far as I know, SmolLM2 sits in between.

**Does it help your stack? Barely, for three reasons:**
1. **The post's own IFEval table shows Qwen2-1.5B-Instruct scoring highest**, ahead of the SmolLM-Instruct models. Replacing your current text2text model with SmolLM v1 would not improve quality. The post pitches SmolLM as a size/quality balance, not a win.
2. **Language:** the training corpora it describes are educational English web and synthetic text. Your sentiment and language-detection services are multilingual, and your user base is partly French. If the LLM step ever sees non-English text, test that explicitly.
3. **It's an LLM again.** For sentiment, emotion, toxicity, NER and zero-shot, a small encoder beats any small LLM on speed and accuracy. An LLM only makes sense for your one free-form instruction step.

**Where small models could matter:** the 135M and 360M sizes are tiny and very fast on CPU. If some of your instruction steps are simple (extract a field, rewrite a sentence), a sub-500M model could cut the Qwen service's cost a lot. That's a hypothesis to test, not an assumption.

**SmolLM3 on your CPU:** it's bigger than your current model, so it's slower. A Q4_K_M GGUF weighs about 1.8 GB and is Apache 2.0 licensed, versus roughly 1 GB for Qwen2-1.5B at Q4.

**What I'd do:** nothing because of this post. When you reach the runtime swap (llama.cpp), run a short bake-off on your real prompts. Candidates in GGUF Q4_K_M: Qwen2-1.5B (baseline), SmolLM2-1.7B, SmolLM3-3B, and one newer small Qwen. Measure answer quality on 30 to 50 real rows and tokens/s on your CPU. Switch only if a candidate beats Qwen on quality at similar speed, or matches it at clearly lower memory.

---

**Sources:**

- [SmolLM3 3B Instruct GGUF](https://huggingface.co/jc-builds/SmolLM3-3B-Instruct-GGUF)
- [HuggingFaceTB SmolLM3 3B GGUF](https://huggingface.co/bartowski/HuggingFaceTB_SmolLM3-3B-GGUF)
- [SmolLM3 3B GGUF](https://huggingface.co/Dhptl/SmolLM3-3B-GGUF)
- [Text Generation](https://huggingface.co/smarttasks/SmolLM3-3B-GGUF/discussions)
- [SmolLM3 3B GGUF](https://www.modelscope.cn/models/unsloth/SmolLM3-3B-GGUF.md)
- [HuggingFace s new LLM SmolLM3  VmlldzoxMzUxODEzMg](https://wandb.ai/byyoung3/ml-news/reports/HuggingFace-s-new-LLM-SmolLM3--VmlldzoxMzUxODEzMg)
- [Text Generation](https://huggingface.co/DhruvalLabs/SmolLM3-3B-GGUF/discussions)

## User:

> 12/2/2026 12:22:12

````text
---
description: "Metal:Middleware, ETL & AI in One Place. Empower your projects with a free open-source data transformation solution"
---

# AI Engines Configurations

This section outlines the AI engines and their supported tasks in the Metal platform. The AI module provides a unified interface for various AI tasks across different domains including OCR, text processing, image analysis, and audio processing.

## Server Configuration

To enable AI capabilities in your Metal server, configure the following in your server configuration file:

**Exmaple:**

```yaml
server:
  # ... other server configurations ...
  ai-engines:
    docker-url: unix:///var/run/docker.sock
    engines-url: http://127.0.0.1:5000
```

::: tip ℹ️ NOTE
For complete configuration, please see [AI Engines Server Configuration](config-yml#ai-engines)
:::

## Engine Images build

Upon initialization, Metal validates the availability of AI Engine images and automatically provisions any missing image.

To manually pre-build these images before starting the server, execute the following command; this process will generate the required images and exit upon completion.

```bash
npm run prod:build-ai-images
```

## Engines

Metal supports multiple AI engines (text, image, audio, ocr) that can be run as separate services.
When using `run` command in plans, you can specify the AI engine using `ai` parameter.

Available AI engines:

| Value   | Description      |
| ------- | ---------------- |
| `text`  | Text Processing  |
| `image` | Image Processing |
| `audio` | Audio Processing |
| `ocr`   | OCR Processing   |

**Example Service Configuration**

Each AI service follows this basic configuration structure:

```yaml
version: "0.5"

server:
  ...
  ai-engines:
    engines-url: http://127.0.0.1:5000
```

## Tasks Configuration

Each AI Engine comes with a set of tasks that can be configured in `task` within the `run` command in plan.

### `ocr` (Optical Character Recognition)

OCR (Optical Character Recognition) is an AI Engine that can be used to extract text from images.

**Tasks**:
| Task Name         | Description              |
| ----------------- | ------------------------ |
| `image-to-string` | Extract text from images |

#### `image-to-string`

Extract text from images with support for multiple languages.

**Supported Languages:** Arabic (`ar_AR`), Chinese (Simplified) (`zh_CN`), Chinese (Traditional) (`zh_TW`), German (`de_DE`), English (`en_EN`), French (`fr_FR`), Italian (`it_IT`), Japanese (`ja_JP`), Korean (`ko_KR`), Portuguese (`pt_PT`), Russian (`ru_RU`), Spanish (`es_ES`)

**Parameters**:

| Parameter | Type   | Required | Description                        | Default Value |
| --------- | ------ | -------- | ---------------------------------- | ------------- |
| `lang`    | string | Y        | Language to use for OCR processing | `en_EN`       |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: ocr
>           task: image-to-string
>           params:
>             lang: en_EN
>           input: content
>           output:
>             text: ${{ $result.ocr.text }}
> ```

**Output:**

```json
{
  "ocr": {
    "text": "This is a sample text extracted from the image using OCR technology.",
    "lang": "en_EN"
  }
}
```

`ocr` object contains the following properties:

| Property | Type   | Description                                   |
| -------- | ------ | --------------------------------------------- |
| `text`   | string | The extracted text from the image             |
| `lang`   | string | The language ISO code used for OCR processing |

### `text` (Text Processing)

Text Processing is an AI Engine that provides various natural language processing capabilities.

::: tip ℹ️ NOTE
In the plan, `run.input` is expected to be a string.
:::

**Tasks**:

| Task Name                  | Description                       |
| -------------------------- | --------------------------------- |
| `emotion-detection`        | Detect emotions in text           |
| `feature-extraction`       | Extract features from text        |
| `fill-mask`                | Predict masked words in text      |
| `keyword-extraction`       | Extract important keywords        |
| `language-detection`       | Detect the language of the text   |
| `paraphrase-detection`     | Detect paraphrased text           |
| `question-answering`       | Answer questions based on context |
| `sentence-similarity`      | Compare sentence similarity       |
| `sentiment-analysis`       | Analyze sentiment in text         |
| `summarization`            | Generate text summaries           |
| `text-generation`          | Generate new text                 |
| `token-classification`     | Classify tokens (e.g., NER)       |
| `toxicity-detection`       | Detect toxic content              |
| `translation`              | Text translation                  |
| `zero-shot-classification` | Zero-shot classification          |

#### `emotion-detection`

Detect emotions in text.

**Parameters**

| Parameter | Type         | Default value | Required | Description                      |
| --------- | ------------ | ------------- | -------- | -------------------------------- |
| `top`     | number (1-7) | `7`           | N        | Number of top emotions to return |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: emotion-detection
>           params:
>             top: 7
>           input: content # "I'm not confident with this project!"
>           output:
>             positive: ${{ $result.emotion.joy ?? 0 }}
>             negative: ${{ $result.emotion.anger ?? 0 }}
> ```

**Output**

```json
{
  "emotion": {
    "joy": 0.9658,
    "surprise": 0.0231,
    "neutral": 0.0065,
    "anger": 0.0017,
    "sadness": 0.0013,
    "fear": 0.0011,
    "disgust": 0.0005
  }
}
```

`emotion` object contains the following properties:

| Property   | Type   | Description                    |
| ---------- | ------ | ------------------------------ |
| `joy`      | number | Probability score for joy      |
| `surprise` | number | Probability score for surprise |
| `neutral`  | number | Probability score for neutral  |
| `anger`    | number | Probability score for anger    |
| `sadness`  | number | Probability score for sadness  |
| `fear`     | number | Probability score for fear     |
| `disgust`  | number | Probability score for disgust  |

#### `fill-mask`

Predict words in text using a placeholder `[MASK]`.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: fill-mask
>           input: "${{ $row.content }} [MASK]." # "The capital of France is [MASK]."
>           output:
>             word: ${{ $result.fillmask[0].word }}
>             text: ${{ $result.fillmask[0].text }}
> ```

**Output**

```json
{
  "fillmask": [
    {
      "score": 0.9,
      "word": "paris",
      "text": "the capital of france is paris."
    },
    {
      "score": 0.3,
      "word": "nice",
      "text": "the capital of france is nice."
    }
  ]
}
```

`fillmask` is an array of JSON with the following properties:

| Property | Type   | Description                        |
| -------- | ------ | ---------------------------------- |
| `score`  | number | Confidence score of the prediction |
| `word`   | string | The predicted word                 |
| `text`   | string | The complete text with prediction  |

#### `keyword-extraction`

Extract important keywords from text.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: keyword-extraction
>           input: content # The Importance of Testing in the Medical Field and Product Development
>           output:
>             keywords: ${{ $result.keywords.join(',') }}
> ```

**Output**

```json
{
  "keywords": ["testing", "medical field", "product development"]
}
```

| Property   | Type  | Description                                             |
| ---------- | ----- | ------------------------------------------------------- |
| `keywords` | array | an array of strings representing the extracted keywords |

#### `language-detection`

Detect the language of the text.

**Supported Languages**: Arabic (`ar_AR`), Bulgarian (`bg_BG`), Chinese (Simplified) (`zh_CN`), German (`de_DE`), English (`en_EN`), French (`fr_FR`), Italian (`it_IT`), Japanese (`ja_JP`), Portuguese (`pt_PT`), Russian (`ru_RU`), Spanish (`es_ES`), Greek (`el_GR`), Hindi (`hi_IN`), Dutch (`nl_NL`), Polish (`pl_PL`), Swahili (`sw_KE`), Thai (`th_TH`), Turkish (`tr_TR`), Urdu (`ur_PK`), Vietnamese (`vi_VN`)

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: language-detection
>           input: content # "Hallo, wie geht es dir?"
>           output:
>             lang_code: ${{ result.language.code }}
> ```

**Output**

```json
{
  "language": {
    "code": "de_DE",
    "score": 0.9953
  }
}
```

`language` object contains the following properties:

| Property | Type   | Description                       |
| -------- | ------ | --------------------------------- |
| `code`   | string | ISO language code (e.g., 'de_DE') |
| `score`  | number | Confidence score of the detection |

#### `paraphrase-detection`

Detect if two texts are paraphrases.

**Parameters**

| Parameter | Type   | Description                 |
| --------- | ------ | --------------------------- |
| `target`  | string | The text to compare against |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: paraphrase-detection
>           input: content # "The quick brown fox jumps over the lazy dog"
>           params:
>             target: "A fast brown fox leaps over a sleepy dog"
>           output:
>             score: ${{ result.paraphrase.score }}
> ```

**Output**

```json
{
  "paraphrase": {
    "source": "The quick brown fox jumps over the lazy dog",
    "target": "A fast brown fox leaps over a sleepy dog",
    "score": 0.8477
  }
}
```

`paraphrase` object contains the following properties:

| Property | Type   | Description                                 |
| -------- | ------ | ------------------------------------------- |
| `source` | string | The original input text                     |
| `target` | string | The text being compared against             |
| `score`  | number | Numerical score of similarity between texts |

#### `question-answering`

Answer questions based on a given context.

**Parameters**

| Parameter  | Type   | Description            |
| ---------- | ------ | ---------------------- |
| `question` | string | The question to answer |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: question-answering
>           input: question # Paris is the capital of France. It is known for its beautiful architecture and rich history.
>           params:
>             question: What is the capital of France?
>           output:
>             answer: ${{ $result.answer.text }}
>             score: ${{ $result.answer.score }}
> ```

**Output**

```json
{
  "answer": {
    "text": "Paris",
    "score": 0.9995,
    "start": 0,
    "end": 5
  }
}
```

`answer` object contains the following properties:

| Property | Type   | Description                                 |
| -------- | ------ | ------------------------------------------- |
| `text`   | string | The extracted answer from the context       |
| `score`  | number | Confidence score of the answer (0.0 to 1.0) |
| `start`  | number | Start position of the answer in the context |
| `end`    | number | End position of the answer in the context   |

#### `sentence-similarity`

Compare the similarity between a source sentence and a list of target sentences.

**Parameters**

| Parameter   | Type     | Description                                |
| ----------- | -------- | ------------------------------------------ |
| `sentences` | string[] | Array of sentences to compare against      |
| `top`       | number   | (Optional) Number of top results to return |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: sentence-similarity
>           input: source_sentence # "That is a happy person"
>           params:
>             sentences:
>               - That is a happy dog
>               - That is a very happy person
>               - Today is a sunny day
>           output:
>             score1: ${{ $result.similarity[0].score }}
>             score2: ${{ $result.similarity[1].score }}
> ```

**Output**

```json
{
  "similarity": [
    {
      "sentence": "That is a very happy person",
      "score": 0.9429,
      "rank": 1
    },
    {
      "sentence": "That is a happy dog",
      "score": 0.6946,
      "rank": 2
    }
  ]
}
```

The `similarity` output is an array of JSON with the following properties:

| Property   | Type   | Description                                      |
| ---------- | ------ | ------------------------------------------------ |
| `sentence` | string | The target sentence being compared against       |
| `score`    | number | Similarity score between sentences (0.0 to 1.0)  |
| `rank`     | number | Rank of the similarity compared to other matches |

#### `sentiment-analysis`

Analyze sentiment in text.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: sentiment-analysis
>           input: content  # I love using this service!
>           output:
>             sentiment_label: ${{ $result.sentiment.label }}
>             sentiment_score: ${{ $result.sentiment.score }}
> ```

**Output**

```json
{
  "sentiment": {
    "label": "positive",
    "score": 0.6533908843994141
  }
}
```

**Output Data**

`sentiment` object contains the following properties:

| Key     | Type   | Description                                                                           |
| ------- | ------ | ------------------------------------------------------------------------------------- |
| `label` | string | The sentiment label (`very negative`,`negative`,`neutral`,`positive`,`very positive`) |
| `score` | number | Confidence score of the sentiment                                                     |

#### `summarization`

Generate text summaries.

**Parameters**

| Parameter    | Type   | Description                   |
| ------------ | ------ | ----------------------------- |
| `min-length` | number | Minimum length of the summary |
| `max-length` | number | Maximum length of the summary |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: summarization
>           params:
>             min-length: 10
>             max-length: 20
>           input: long_text_content # "Artificial intelligence is intelligence demonstrated by machines, as opposed to natural intelligence displayed by animals including humans. AI research has been defined as the field of study of intelligent agents, which refers to any system that perceives its environment and takes actions that maximize its chance of achieving its goals."
>           output:
>             summary: ${{ $result.summary.text }}
> ```

**Output**

```json
{
  "summary": {
    "text": "AI is intelligence demonstrated by machines, as opposed to natural intelligence displayed by animals including humans."
  }
}
```

**Output Data**

`summary` object contains the following properties:

| Key    | Type   | Description                |
| ------ | ------ | -------------------------- |
| `text` | string | The generated summary text |

#### `text-generation`

Generate new text.

**Parameters**

| Parameter     | Type    | Description                                               |
| ------------- | ------- | --------------------------------------------------------- |
| `max-length`  | number  | Maximum length of generated text (in tokens)              |
| `do-sample`   | boolean | Whether to use sampling (true) or greedy decoding (false) |
| `temperature` | float   | Controls randomness in generation (> 0.0 to 2.0)          |

**Typical guidelines for `temperature`:**

- **Low temperature (e.g., 0.2–0.5):** very focused, predictable, and fact‑like outputs; good for code, summaries, or technical content.
- **Medium temperature (e.g., 0.5–0.9):** good balance between coherence and creativity; usually “best” for general writing and chat.
- **High temperature (≥1.0-2.0):** much more random and creative, but also more likely to be incoherent, off‑topic, or nonsensical.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: text-generation
>           params:
>             max-length: 50
>             do-sample: true
>             temperature: 0.9
>           input: content # "The capital of France is"
>           output:
>             generated: text
> ```

**Output**

```json
{
  "generated": {
    "text": "The capital of France is Paris, a beautiful city known for its iconic Eiffel Tower and rich cultural heritage."
  }
}
```

**Output Data**

| Key    | Type   | Description        |
| ------ | ------ | ------------------ |
| `text` | string | The generated text |

#### `ner`

Multilingual Named Entity Recognition (NER) identifies and classifies specific entities within text.

**Supported languages**: German, English, Spanish, French, Italian, Dutch, Polish, Portuguese, Russian.

**Parameters**

| Parameter | Type    | Description                                               |
| --------- | ------- | --------------------------------------------------------- |
| `grouped` | boolean | Whether to group entities that are part of the same token |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: ner
>           params:
>             grouped: true
>           input: content # "My name is John and I work at Google in New York."
>           output:
>             entities: entities
> ```

**Output**

```json
[
  {
    "group": "PER",
    "score": 0.998,
    "word": "John",
    "start": 11,
    "end": 15
  },
  {
    "group": "ORG",
    "score": 0.995,
    "word": "Google",
    "start": 30,
    "end": 36
  },
  {
    "group": "LOC",
    "score": 0.999,
    "word": "New York",
    "start": 40,
    "end": 48
  }
]
```

**Output Data**

| Key     | Type   | Description                           |
| ------- | ------ | ------------------------------------- |
| `group` | string | The entity type (e.g., PER, ORG, LOC) |
| `score` | number | Confidence score of the prediction    |
| `word`  | string | The extracted entity text             |
| `start` | number | Start position in the original text   |
| `end`   | number | End position in the original text     |

`group` tags can be :

- if `grouped` = `true`
  - `PER`: Person
  - `ORG`: Organization
  - `LOC`: Geographical location
  - `MISC`: Miscellaneous

- if `grouped` = `false`
  - `B-PER`: Beginning of a person name
  - `I-PER`: Inside (continuation) of a person name
  - `B-ORG`: Beginning of an organization name
  - `I-ORG`: Inside an organization name
  - `B-LOC`: Beginning of a location name
  - `I-LOC`: Inside a location name
  - `B-MISC`: Beginning of a miscellaneous entity
  - `I-MISC`: Inside a miscellaneous entity
  - `O`: Outside any named entity

#### `toxicity-detection`

Detect toxic content in text with the following types of toxicity:

- `toxic`: Content that is generally rude, disrespectful, or unreasonable, likely to make someone leave a discussion
- `severe_toxic`: Extremely hostile or hateful language that goes beyond general toxicity, often involving intense aggression or dehumanization
- `obscene`: Use of profanity, curse words, or vulgar language that may be offensive in formal or public contexts
- `threat`: Statements that convey intent to cause harm or danger to an individual or group, whether direct or indirect
- `insult`: Personal attacks, mockery, or derogatory remarks aimed at belittling someone
- `identity_hate`: Hostile content targeting individuals or groups based on attributes such as race, religion, gender, sexual orientation, or other protected characteristics

**Parameters**

| Parameter | Type   | Description                                  |
| --------- | ------ | -------------------------------------------- |
| `top`     | number | Number of top toxicity predictions to return |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: toxicity-detection
>           params:
>             top: 3
>           input: content
>           output:
>             toxicity: toxicity
> ```

**Output**

```json
{
  "toxicity": {
    "toxic": 0.9961523413658142,
    "insult": 0.9055920839309692,
    "obscene": 0.9740362763404846,
    "identity_hate": 0.7695426940917969,
    "threat": 0.7240217924118042,
    "severe_toxic": 0.6533908843994141
  }
}
```

**Output Data**

`toxicity` object contains the following properties:

| Key             | Type   | Description             |
| --------------- | ------ | ----------------------- |
| `toxic`         | number | The toxicity score      |
| `insult`        | number | The insult score        |
| `obscene`       | number | The obscene score       |
| `identity_hate` | number | The identity hate score |
| `threat`        | number | The threat score        |
| `severe_toxic`  | number | The severe toxic score  |

#### `translation`

Translate text between languages.

**Supported Languages**: Arabic (`ar_AR`), Bulgarian (`bg_BG`), Chinese (Simplified) (`zh_CN`), Chinese (Traditional) (`zh_TW`), German (`de_DE`), English (`en_EN`), French (`fr_FR`), Japanese (`ja_JP`), Korean (`ko_KR`), Portuguese (`pt_PT`), Russian (`ru_RU`), Spanish (`es_ES`)

**Parameters**

| Parameter | Type   | Description                          |
| --------- | ------ | ------------------------------------ |
| `source`  | string | Source language code (e.g., 'en_EN') |
| `target`  | string | Target language code (e.g., 'fr_FR') |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: translation
>           params:
>             source: en_EN
>             target: ar_AR
>           input: content # "Hello, how are you?"
>           output:
>             translated: ${{ $result.translation.text }}
> ```

**Output**

```json
{
  "translation": {
    "text": "مرحبا كيف حالك؟",
    "source": "en_EN",
    "target": "ar_AR"
  }
}
```

**Output Data**

`translation` object contains the following properties:

| Key      | Type   | Description              |
| -------- | ------ | ------------------------ |
| `text`   | string | The translated text      |
| `source` | string | The source language code |
| `target` | string | The target language code |

#### `zero-shot-classification`

Zero-shot text classification.

**Parameters**

| Parameter | Type     | Description                                         |
| --------- | -------- | --------------------------------------------------- |
| `labels`  | string[] | Array of possible class labels to classify the text |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: zero-shot-classification
>           params:
>             labels: ["refund", "technical support", "billing"]
>           input: content # "I have a problem with my order"
>           output:
>             category: text_category
> ```

**Output**

```json
{
  "zeroshot": {
    "billing": 0.8,
    "refund": 0.15,
    "technical support": 0.05
  }
}
```

**Output Data**

`zeroshot` object contains the labels and the scores sorted by score:

| Key       | Type   | Description           |
| --------- | ------ | --------------------- |
| `<label>` | number | The probability score |

### `image` (Image Processing)

Analyze and process images using computer vision models.

::: tip ℹ️ NOTE
In the plan, `run.input` is expected to be a Base 64 string.
:::

**Tasks**:

| Task Name                   | Description                          |
| --------------------------- | ------------------------------------ |
| `image-classification`      | Classify images into categories      |
| `image-segmentation`        | Segment images into regions          |
| `image-to-text`             | Generate text descriptions of images |
| `object-detection`          | Detect objects in images             |
| `visual-question-answering` | Answer questions about images        |

#### `image-classification`

Classify images into various categories.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: image-classification
>           input: image_data # Base64-encoded image
>           output:
>             objects: ${{ $result.objects }}
> ```

**Output**

```json
{
  "objects": [
    {
      "label": "reflex camera",
      "score": 0.2049
    },
    {
      "label": "notebook, notebook computer",
      "score": 0.1218
    }
  ]
}
```

`objects` is an array of objects with the following properties:

| Property | Type   | Description                        |
| -------- | ------ | ---------------------------------- |
| `label`  | string | The predicted object               |
| `score`  | number | Confidence score of the prediction |

#### `image-segmentation`

Perform semantic segmentation on images.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: image-segmentation
>           input: image_data # Base64-encoded image
>           output:
>             masks: ${{ $result.masks }}
> ```

**Output**

```json
{
  "masks": [
    {
      "score": null,
      "label": "wall",
      "mask": "<base64>"
    },
    {
      "score": null,
      "label": "chair",
      "mask": "<base64>"
    }
  ],
  "model": "nvidia/segformer-b0-finetuned-ade-512-512"
}
```

`masks` is an array of objects with the following properties:

| Property | Type   | Description                                      |
| -------- | ------ | ------------------------------------------------ |
| `score`  | number | Confidence score (if available)                  |
| `label`  | string | The label of the segmented region                |
| `mask`   | string | Base64-encoded binary mask of the segmented area |

#### `image-to-text`

Generate text descriptions of images.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: image-to-text
>           input: image_data # Base64-encoded image
>           output:
>             description: ${{ $result.result[0].generated_text }}
> ```

**Output**

```json
{
  "result": [
    {
      "generated_text": "a person is holding a laptop computer and a camera"
    }
  ]
}
```

`result` is an array of objects with the following properties:

| Property         | Type   | Description                    |
| ---------------- | ------ | ------------------------------ |
| `generated_text` | string | The generated text description |

#### `object-detection`

Detect and locate objects in images.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: object-detection
>           input: image_data # Base64-encoded image
>           output:
>             objects: ${{ $result.result }}
> ```

**Output**

```json
{
  "result": [
    {
      "score": 0.9759,
      "label": "person",
      "box": {
        "xmin": 849,
        "ymin": 298,
        "xmax": 1343,
        "ymax": 998
      }
    },
    {
      "score": 0.9997,
      "label": "laptop",
      "box": {
        "xmin": 312,
        "ymin": 118,
        "xmax": 1223,
        "ymax": 857
      }
    }
  ]
}
```

`result` is an array of detected objects with the following properties:

| Property | Type   | Description                                                             |
| -------- | ------ | ----------------------------------------------------------------------- |
| `score`  | number | Confidence score of the detection                                       |
| `label`  | string | The detected object category                                            |
| `box`    | object | Bounding box coordinates with `xmin`, `ymin`, `xmax`, `ymax` properties |

#### `visual-question-answering`

Answer questions about image content.

**Parameters**

| Parameter  | Type   | Required | Description                  |
| ---------- | ------ | -------- | ---------------------------- |
| `question` | string | Yes      | The question about the image |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: visual-question-answering
>           params:
>             question: "How many people are in the image?"
>           input: image_data # Base64-encoded image
>           output:
>             answer: ${{ $result.result[0].answer }}
>             confidence: ${{ $result.result[0].score }}
> ```

**Output**

```json
{
  "result": [
    {
      "score": 0.5855,
      "answer": "4"
    },
    {
      "score": 0.4102,
      "answer": "3"
    }
  ]
}
```

`result` is an array of possible answers with the following properties:

| Property | Type   | Description                    |
| -------- | ------ | ------------------------------ |
| `answer` | string | The predicted answer           |
| `score`  | number | Confidence score of the answer |

## Audio Processing

Process and analyze audio data using machine learning models.

::: tip ℹ️ NOTE
In the plan, `run.input` is expected to be a Base 64 string.
:::

**Tasks**:

| Task Name                      | Description                     |
| ------------------------------ | ------------------------------- |
| `audio-classification`         | Classify audio clips by emotion |
| `automatic-speech-recognition` | Transcribe speech to text       |

#### `audio-classification`

Classify audio clips by emotion.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: audio
>           task: audio-classification
>           input: audio_data # Base64-encoded audio
>           output:
>             happy: ${{ $result.emotion.happy ?? 0 }}
>             sad: ${{ $result.emotion.sad ?? 0 }}
>             neutral: ${{ $result.emotion.neutral ?? 0 }}
>             angry: ${{ $result.emotion.angry ?? 0 }}
> ```

**Output**

```json
{
  "emotion": {
    "neutral": 0.5449906587600708,
    "happy": 0.24226616322994232,
    "angry": 0.17592576146125793,
    "sad": 0.03681737929582596
  }
}
```

`emotion` object contains emotion probabilities:

| Property  | Type   | Description                     |
| --------- | ------ | ------------------------------- |
| `happy`   | number | Probability score for happiness |
| `sad`     | number | Probability score for sadness   |
| `neutral` | number | Probability score for neutral   |
| `angry`   | number | Probability score for anger     |

#### `automatic-speech-recognition`

Transcribe speech to text.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: audio
>           task: automatic-speech-recognition
>           input: audio_data # Base64-encoded audio
>           output:
>             transcription: ${{ $result.text }}
> ```

**Output**

```json
{
  "text": "Hello, how are you today?"
}
```

The output contains the transcribed text from the audio in a `text` property.
````

ok, here the overview of my features and what are my goals in etl :

## Assistant:

> 12/2/2026 12:22:43

> Checking text2text wiring against the documented task list.
>
> - Checking text2text wiring against the documented task list.
> - Ajout à la mémoire
> - **Done**

This overview confirms the direction and corrects part of my earlier advice.

**1. Open source, local install: keep HTTP, no Redis**
Your users run `docker.sock` locally and build images with one npm command. Every added component (Redis, a broker) is friction for them, so this settles the BullMQ question for good. It also gives a second reason to drop Caddy later: the Caddy container mounts `docker.sock`, which is root-equivalent access. Publishing worker ports on `127.0.0.1` and balancing in Node reduces that surface.

**2. I over-weighted Qwen**
Your docs expose `text-generation` (GPT-2), and your spec says `text2text-generation` isn't wired in `Text.Prepare()`. So the Qwen service isn't reachable from plans today. The llama.cpp swap is therefore not a priority unless you decide to ship an LLM step. That would be a feature decision (a prompt-driven extraction or classification step is useful in an ETL), not a performance fix. Priority goes to the services plans actually use: sentiment, emotion, toxicity, language detection, NER, zero-shot, translation, summarization, OCR.

**3. Batching differs by task class**
- **Single-input, shared params** (sentiment, emotion, toxicity, language detection, NER, translation, summarization, zero-shot with fixed `labels`): group by `{task, params}` and batch 32 to 64.
- **Pair or row-specific params** (question-answering, paraphrase, sentence-similarity, VQA): params usually differ per row, so grouping collapses to batches of 1. Make the Python endpoint accept a list of `{input, params}` items, so the call still batches.
- **Media** (image, audio, OCR): input is base64 inside JSON, about 33% heavier. Use small batches (4 to 8) or per-row calls with bounded concurrency.

**4. Your output schemas are a public API**
Users write `${{ $result.sentiment.label }}` in plans. Batching must return the exact same per-row shapes. Add this to Phase 0 of the agent prompt: golden-output tests built from the examples in this doc (before and after each phase).

**5. Doc and code mismatches to clean up**
- The task table says `token-classification`, the section and spec say `ner`.
- `feature-extraction` is listed but not wired (spec obs. 10).
- The language-detection and paraphrase examples write `result.…` without `$`.

**What would tell me where to stop:** what volume do you target per run (thousands of rows, or millions), and is it throughput (overnight batch) or latency (users waiting)? That decides whether the HTTP fixes are enough or whether the later steps (Caddy removal, runtime swaps) are worth doing.

## User:

> 12/2/2026 12:24:39

so if you combine what i want as ai engines and corresponding ai models, you can tell me if i use the correct model for each case and especially that model is fast enough/optimized

## Assistant:

> 12/2/2026 12:25:42

> Reviewing the model audit's cost and licensing trade-offs.
>
> - Weighing image-captioning and detection models for speed and quality.
> - GLiClass zero-shot text classification single forward pass multilingual
> - Reviewing the model audit's cost and licensing trade-offs.
> - **Done**

Short answer: your models are mostly sensible for correctness, but about five of them are your real speed problems. Parameter counts are approximate. Gain estimates are typical, not measured on your hardware, so benchmark before and after.

| Task | Current model (≈ size) | Verdict | Action |
|---|---|---|---|
| Sentiment | tabularisai multilingual (135M) | ✅ | Keep. Multilingual, fast, and its 5 labels match your docs. |
| Emotion | j-hartmann distilroberta (82M) | ⚠️ | Fast, but English only. Say so in the docs. |
| Toxicity | unitary/toxic-bert (110M) | ⚠️ | Fast, English only. Same note. |
| Language detection | xlm-roberta-base (278M) | 🔁 | Overkill for this job. Use fastText `lid.176` or `lingua`. They're typically orders of magnitude faster. Short strings are weaker, so test on your data. |
| Zero-shot | bart-large-mnli (407M) | 🔁 | Your costliest model per row, and English-centric. See GLiClass below. |
| Translation | mbart-large-50 (610M) | ⚠️ | Covers your 12 languages but is your heaviest text model and dated. CTranslate2 int8 first. NLLB-200-distilled-600M is a quality candidate. |
| Summarization | t5-base (220M) | ⚠️ | Mediocre and English-oriented. Try distilbart-cnn for English. |
| Keywords | transformer3/H2-keywordextractor | 🔁 | Obscure single-author model. Replace with KeyBERT (reuses MiniLM) or YAKE (no model). |
| NER | wikineural mBERT (177M) | ✅ | Keep. Its 9 languages match your docs. |
| QA, fill-mask | distilbert-squad (66M), bert-base (110M) | ✅ | Keep. English only. |
| Similarity, embeddings, paraphrase | MiniLM-L6 (22M) | ✅ | Ideal speed. English-centric: use `paraphrase-multilingual-MiniLM-L12` if users send French. Merge the 3 services into one container. |
| Text generation | gpt2 (124M) | 🔁 | Fast but poor output. Treat it as a demo, or replace it with a small instruct model. |
| Image classification, segmentation | ViT-base (86M), SegFormer-b0 (4M) | ✅ | Keep. |
| Captioning | vit-gpt2 (2022) | ⚠️ | Weak captions. BLIP or Florence-2 are upgrade candidates. |
| Object detection | DETR-R50 (41M) | ⚠️ | Accurate but slow on CPU. RT-DETR small variants are faster. |
| VQA | ViLT (113M) | ✅ | Fine. It picks from a fixed answer vocabulary. |
| Audio emotion | HuBERT-large (316M) | ⚠️ | Heavy. A base-size model is faster at some accuracy cost. |
| Speech to text | whisper-base (74M) | ⚠️ | Fast but weak, especially outside English. `faster-whisper` with `small` int8 is a better trade. |
| OCR | Tesseract | ✅ | Right for clean documents, weak on photos and handwriting. Keep the language data in a cached volume. |

**Zero-shot is the one to fix first.** NLI zero-shot runs one pass per label. GLiClass classifies against all labels in a single forward pass, roughly 10 times faster than comparable cross-encoders. On the model card's zero-shot benchmarks, gliclass-small (144M) is roughly on par with bart-large-mnli (407M): slightly lower on IMDB and AG News, higher on Emotions. Knowledgator also advertises newer multilingual models where labels and text can be in different languages. Check each model's license before adopting it.

**Priority order (gain per effort):**
1. Zero-shot to GLiClass.
2. Language detection to fastText or lingua.
3. Translation, summarization and Whisper to CTranslate2 and faster-whisper.
4. Keyword extraction to KeyBERT or YAKE.
5. DETR to RT-DETR, only if object detection is actually used.

**Two cross-cutting fixes:**
- **Document language coverage per task.** Emotion, toxicity, QA, fill-mask, summarization and similarity are effectively English-only, but your docs don't say so. A French user will hit it before they hit a speed problem.
- **Pin every model to a commit hash** (`from_pretrained(..., revision=...)`). For an open-source tool, an unpinned obscure model like the keyword extractor is a reproducibility and supply-chain risk.

After the HTTP and batching fixes, I'd run a small bake-off per service: quality on about 50 labeled rows plus rows/s on your CPU. I can write that harness if you want it.

---

**Sources:**

- [🌍 Meet SoTA Multilingual Classification Models at 140k tokens/s](https://hr.linkedin.com/in/darije-juraj)
- [www.arxiv.org](https://www.arxiv.org/pdf/2508.07662)
- [pypi.org](https://pypi.org/project/gliclass/)
- [github.com](https://github.com/Knowledgator/GLiClass)
- [pypi.org](https://pypi.org/project/gliclass/0.1.0)
- [GLiClass Multilang Ultra · FP8 W8A8](https://huggingface.co/badbat4560/gliclass-multilang-ultra-fp8w8a8)
- [pypi.org](https://pypi.org/project/gliclass/0.1.15/)
- [pypi.org](https://pypi.org/project/gliclass/0.1.14/)
- [gliclass large v1.0](https://huggingface.co/knowledgator/gliclass-large-v1.0)
- [pypi.org](https://pypi.org/project/gliclass/0.1.17/)

## User:

> 12/4/2026 12:22:46

what alternative ai model do i change in my tasks ? make just table

## Assistant:

> 12/4/2026 12:23:11

> Listing model names for each task.
>
> - Listing model names for each task.
> - **Done**

| Priority | Task | Current model | Alternative model | Gain |
|---|---|---|---|---|
| P1 | Zero-shot classification | `facebook/bart-large-mnli` | `knowledgator/gliclass-small-v1.0` (English), `knowledgator/gliclass-multilang-ultra` (multilingual) | One pass for all labels, multilingual option |
| P1 | Language detection | `papluca/xlm-roberta-base-language-detection` | fastText `lid.176` or `lingua-py` (no transformer) | Orders of magnitude faster |
| P1 | Translation | `facebook/mbart-large-50-many-to-many-mmt` | `facebook/nllb-200-distilled-600M` converted to CTranslate2 int8 | Faster, less memory, better quality |
| P1 | Speech to text | `openai/whisper-base` | `Systran/faster-whisper-small` (int8) | Better accuracy, similar or better speed |
| P2 | Keyword extraction | `transformer3/H2-keywordextractor` | KeyBERT with `paraphrase-multilingual-MiniLM-L12-v2`, or YAKE (no model) | Maintained, multilingual, faster |
| P2 | Summarization | `google-t5/t5-base` | `sshleifer/distilbart-cnn-12-6` (English), CTranslate2 int8 | Better quality, similar cost |
| P2 | Object detection | `facebook/detr-resnet-50` | `PekingU/rtdetr_r18vd` | Faster on CPU |
| P2 | Text generation | `gpt2` | `Qwen/Qwen2.5-0.5B-Instruct` or `HuggingFaceTB/SmolLM2-360M-Instruct` (GGUF via llama.cpp) | Usable output, small footprint |
| P3 | Sentence similarity, embeddings, paraphrase | `all-MiniLM-L6-v2` | `paraphrase-multilingual-MiniLM-L12-v2` | Multilingual (slower, 118M vs 22M) |
| P3 | Toxicity | `unitary/toxic-bert` | `unitary/multilingual-toxic-xlm-roberta` (test quality and license) | Multilingual (slower, 278M) |
| P3 | Emotion (text) | `j-hartmann/emotion-english-distilroberta-base` | `knowledgator/gliclass-multilang-ultra` with emotion labels | Multilingual, but test accuracy |
| P3 | Image captioning | `nlpconnect/vit-gpt2-image-captioning` | `Salesforce/blip-image-captioning-base` or `microsoft/Florence-2-base` | Better captions |
| P3 | Audio emotion | `superb/hubert-large-superb-er` | `superb/wav2vec2-base-superb-er` | Lighter, some accuracy loss |
| P3 | OCR (photos, handwriting only) | Tesseract | PaddleOCR or docTR | Better on non-document images |
| Keep | Sentiment, NER, QA, fill-mask, image classification, segmentation, VQA | current models | none | Already appropriate |

## User:

> 12/6/2026 10:56:39

for zero shot , does this model  `knowledgator/gliclass-multilang-mini` help

## Assistant:

> 12/6/2026 10:57:02

> Comparing the candidate model against the current English-only baseline.
>
> - knowledgator gliclass-multilang-mini Hugging Face
> - Comparing the candidate model against the current English-only baseline.
> - **Done**

**Yes, it fits your case, and it's the right size in the family.** It replaces `bart-large-mnli` for both speed and language coverage, but I'd validate it on your own labels first.

**Why it helps**
- **Single pass for all labels**, where bart-large-mnli runs one pass per label. The GLiClass line is described as about 10 times faster than cross-encoders, with comparable performance.
- **Multilingual:** it is natively trained on 20 languages, and the labels and the text can be in different languages. Your current model is English-centric.
- **License:** Apache 2.0.
- **Size:** at about 288M parameters it is lighter than bart-large-mnli (407M), and the card's table shows the mini scores 0.6827 English and 0.5378 multilingual average F1 at about 513 samples/s, against 0.7212 and 0.5599 at about 200 samples/s for the 1.7B ultra. Ultra gains about 0.02 for roughly 6x the size, so mini is the sweet spot. Avoid `edge`: its multilingual F1 drops to about 0.40.

**Caveats**
1. **The throughput figure's hardware isn't stated**, probably a GPU. Expect much lower numbers on your CPU. Measure rows/s yourself.
2. **Accuracy drops outside English** (0.54 vs 0.68 average F1). French should land between the two, but check on your data.
3. **No direct comparison with bart-large-mnli** on that card, so you can't assume it wins on your labels.
4. **Skip the community ONNX int8 build.** It's only about 1.2x faster on CPU with significantly worse accuracy, and it's an unofficial export. Use the original in PyTorch with batching.

**Integration notes**
- Your output sums to 1 across labels (single-label behavior). GLiClass supports `classification_type='single-label'` or `'multi-label'`, so use single-label by default to keep your output schema unchanged. You could expose multi-label as an optional param later.
- The pipeline returns one result list per input text, so it accepts a list. That fits the batching plan (group rows by `labels`, then batch).
- Pin the model revision and the `gliclass` package version. It's a young library with frequent releases.
- Write label names as short descriptive phrases ("billing question" rather than "billing"). They are part of the model input.

**Acceptance test (about an hour):** take 50 to 100 real rows with known labels in your actual languages, and run both models on your CPU. Adopt it if its accuracy is within about 3 points of bart-large-mnli (or better on French) and it's at least 3x faster in rows/s. I can write the comparison script if you want it.

---

**Sources:**

- [GLiClass Multilang Mini (ONNX)](https://huggingface.co/RooTender/gliclass-multilang-mini-onnx)
- [Hugging Face](https://huggingface.co/knowledgator/gliclass-multilang-mini/discussions/1)
- [publica lightgbm gliclass](https://huggingface.co/labp2/publica-lightgbm-gliclass)
- [GLiClass Multilang: Efficient multilingual zero-shot and few-shot multi-task model via sequence classification](https://hugface-5b9.pages.dev/knowledgator/gliclass-multilang-mini)
- [Mohammad Haris's picture](https://huggingface.co/cybowolf/activity/upvotes)
- [GLiClass Multilang Ultra · FP8 W8A8](https://huggingface.co/badbat4560/gliclass-multilang-ultra-fp8w8a8)
- [Hugging Face's logo Hugging Face](https://huggingface.co/collections/knowledgator/gliclass-instruct)

## User:

> 12/7/2026 14:18:39

what is more accurate using cpu ?
[gliclass-large-v1.0 (438 M)](https://huggingface.co/knowledgator/gliclass-large-v1.0)	
[gliclass-base-v1.0 (186 M)](https://huggingface.co/knowledgator/gliclass-base-v1.0)	
[gliclass-small-v1.0 (144 M)](https://huggingface.co/knowledgator/gliclass-small-v1.0)

## Assistant:

> 12/7/2026 14:18:54

> Deciding whether to re-run the search or reuse the stored results.
>
> - Deciding whether to re-run the search or reuse the stored results.
> - **Done**

**Most accurate: `gliclass-large-v1.0`.** Here are the zero-shot F1 scores from the model card, with bart-large-mnli for reference. Large scores 0.9404 on IMDB, 0.7516 on AG News and 0.4874 on Emotions. Base scores 0.8650, 0.6837 and 0.4749. Small scores 0.8650, 0.6805 and 0.4664. Bart-large-mnli scores 0.89, 0.6887 and 0.3765.

| Model | Params | IMDB | AG News | Emotions |
|---|---|---|---|---|
| large-v1.0 | 438M | 0.9404 | 0.7516 | 0.4874 |
| base-v1.0 | 186M | 0.8650 | 0.6837 | 0.4749 |
| small-v1.0 | 144M | 0.8650 | 0.6805 | 0.4664 |
| bart-large-mnli (current) | 407M | 0.89 | 0.6887 | 0.3765 |

**Reading it:**
- **Large is the only one that beats bart-large-mnli on all three benchmarks**, and it is clearly ahead (+5 points on IMDB, +6 on AG News, +11 on Emotions).
- **Base and small are almost identical** (differences of 0.4 to 1.2 points). Base isn't worth the extra size, so the real choice is binary: large for accuracy, small for speed.
- **CPU cost:** large is about 3x the parameters of small, so expect roughly 3x the compute per text (rough estimate, since I have no CPU benchmark). It is the same size as your current bart-large-mnli, but a single pass instead of one pass per label, so it should still be much faster than what you run today.

**Two caveats:**
1. **These v1.0 models are English.** For French or other languages, use `gliclass-multilang-mini` instead. The two families aren't directly comparable, because the cards use different benchmarks.
2. **Benchmark scores aren't your data.** Run the 50 to 100 labeled-row test on your CPU. Take large if your labels are hard or subtle, and small if throughput matters more than a few points of accuracy.

**My pick:** English only, accuracy first: `large-v1.0`. English only, throughput first: `small-v1.0`. Any other language: `multilang-mini`.

## User:

> 12/7/2026 14:22:53

which model is fast/accurcy ratio to peak from this list  for english only ?
Model	Num Examples	sst5	spam	massive	banking	ag news	dair emotion	capsotu	Average
gliclass-small-v1.0-lw	0	0.2865	0.5118	0.318	0.1768	0.7252	0.4012	0.3794	0.3998428571
gliclass-base-v1.0-lw	0	0.3779	0.5126	0.4635	0.4396	0.6985	0.3516	0.4643	0.4725714286
gliclass-large-v1.0-lw	0	0.2891	0.3642	0.5606	0.3317	0.7559	0.3951	0.4749	0.4530714286
gliclass-small-v1.0	0	0.2424	0.4089	0.2546	0.1374	0.7242	0.345	0.3432	0.3508142857
gliclass-base-v1.0	0	0.2789	0.4938	0.1893	0.2077	0.6848	0.2357	0.4375	0.3611
gliclass-large-v1.0	0	0.39	0.3661	0.4376	0.2847	0.7503	0.4013	0.4644	0.4420571429
gliclass-small-v1.0-lw	8	0.2709	0.84026	0.62	0.6883	0.7786	0.449	0.4918	0.5912657143
gliclass-base-v1.0-lw	8	0.4275	0.8836	0.729	0.7667	0.7968	0.3866	0.4858	0.6394285714
gliclass-large-v1.0-lw	8	0.3345	0.8997	0.7658	0.848	0.84843	0.5219	0.508	0.67519
gliclass-small-v1.0	8	0.3042	0.5683	0.6332	0.7072	0.759	0.4509	0.4434	0.5523142857
gliclass-base-v1.0	8	0.3387	0.7361	0.7059	0.7456	0.7896	0.4323	0.4802	0.6040571429
gliclass-large-v1.0	8	0.4365	0.9018	0.77	0.8533	0.8509	0.5061	0.4935	0.6874428571

## Assistant:

> 12/7/2026 14:23:19

> Weighing accuracy against model size across variants.
>
> - Weighing accuracy against model size across variants.
> - **Done**

**Best ratio for English: `gliclass-base-v1.0-lw`.** The data is yours, so these are my computations from your table.

**Zero-shot (0 examples), which is how your step runs today**

| Model | Params | Avg F1 | % of peak |
|---|---|---|---|
| base-lw | 186M | 0.4726 | 100% (peak) |
| large-lw | 438M | 0.4531 | 96% |
| large | 438M | 0.4421 | 94% |
| small-lw | 144M | 0.3998 | 85% |
| base | 186M | 0.3611 | 76% |
| small | 144M | 0.3508 | 74% |

**With 8 examples (few-shot)**

| Model | Avg F1 | % of peak |
|---|---|---|
| large (peak) | 0.6874 | 100% |
| large-lw | 0.6752 | 98% |
| base-lw | 0.6394 | 93% |
| base | 0.6041 | 88% |
| small-lw | 0.5913 | 86% |
| small | 0.5523 | 80% |

**Why base-lw wins**
- **Zero-shot:** it has the highest average of all six, at 42% of large's size.
- **Few-shot:** it reaches 93% of peak at about 2.4x less compute than large, estimating by parameter count (the table has no CPU timings).
- **Small-lw is dominated:** it is only 1.3x cheaper than base-lw but 8 points lower zero-shot and 5 points lower few-shot. Skip it.
- **The `-lw` variants beat their non-`-lw` twins** at every size in both settings. I can't confirm from the table what `lw` denotes, so check its model card for the license, the architecture, and that the `gliclass` library loads it.

**Caveats**
1. **Don't over-read small gaps.** Base-lw beating large-lw at 0 examples on 7 datasets is likely noise in part. Treat base-lw and large-lw as roughly tied zero-shot, and prefer the cheaper one.
2. **Absolute zero-shot scores are low** (0.35 to 0.47) because the benchmark is hard (77-intent banking, fine-grained SST-5). Your 3 to 5 label problems should score much higher. Validate on your own labels.
3. **The model choice matters less than the examples.** Going from 0 to 8 examples adds about 0.2 to the average F1 for every model. GLiClass supports few-shot examples in the pipeline (an `examples` argument with texts and their labels). I'd add an optional `examples` param to your `zero-shot-classification` task. Plans with a few labeled rows would get a bigger gain than any model swap.

**Decision:** `gliclass-base-v1.0-lw` as the default for English. Use `large-lw` only if your labels are subtle and your own test shows a gain worth about 2.4x the compute.

## User:

> 12/7/2026 14:58:31

i think prompt is useless, it do not changes the guidance of model:

```http
{
    "input_data": [
        "The government has announced new economic measures to support small businesses.",
        "The new technology will revolutionize the way we communicate.",
        "The football team won the championship after a thrilling match.",
        "The political debate focused on healthcare and education policies.",
        "The economy is showing signs of recovery after the recent downturn."
        ],
    "params": {
        "prompt": "Who performs the action?",
        "candidate_labels": ["economy", "politics", "sports", "technology", "education", "healthcare"],
        "threshold": 0.2,
        "classification_type": "single-label"
    }
}
```

## Assistant:

> 12/7/2026 14:59:11

> Weighing which model versions accept prompts.
>
> - Weighing which model versions accept prompts.
> - **Done**

**You're probably right, but your example can't prove it.** Two separate problems.

**1. The test prompt doesn't match the task.** "Who performs the action?" asks for an actor, while your labels are topics. A prompt only helps when it describes the classification you want. The documented usage is of this kind: a prompt such as "Classify the sentiment of this product review:" passed with sentiment labels. A better test prompt for your labels would be "Classify the topic of this sentence."

**2. v1.0 models likely weren't trained for prompts.** Task prompts are advertised as a feature of the GLiClass Multilang line, which lets you prepend a custom prompt to guide classification. There's also a separate family, GLiClass-Instruct, described as multi-task zero-shot classification models (large, base and edge). Your table's v1.0 and `-lw` models are neither. So for them I'd treat `prompt` as unsupported, and my earlier suggestion to rely on it was too generous.

**Also check your wrapper:** in the library's examples, `classification_type` is set when the pipeline is constructed, not per call. If your service passes it per request, it is likely ignored, and `prompt` may be swallowed the same way. Verify that both reach the library.

**30-second test:** run the same text twice, with and without the prompt, and compare the raw scores.
```python
a = pipe(text, labels)[0]
b = pipe(text, labels, prompt="Classify the topic of this sentence.")[0]
print(a, b)   # identical to the last decimal = not wired; small change = wired but weak
```

**What to do:**
- **Drop `prompt` from your public API** unless you move to an Instruct or Multilang model and the test shows an effect.
- **Steer with label wording.** The labels are the real prompt. "economy and business policy" beats "economy".
- **Use few-shot examples.** Your own table shows 0 to 8 examples adds about 0.2 average F1, far more than any prompt would.

## User:

> 12/8/2026 7:24:37

this seems very fast for zero shot :
https://github.com/MinishLab/model2vec

## Assistant:

> 12/8/2026 7:24:59

> Weighing a cascade design for batch labeling.
>
> - Fetching the page to review its contents.
> - [GitHub - MinishLab/model2vec: Fast State-of-the-Art Static Embeddings (github.com)](https://github.com/MinishLab/model2vec)
> - Weighing a cascade design for batch labeling.
> - **Done**

**Yes, it is very fast, but Model2Vec isn't a zero-shot classifier.** It's an embedding model, and the README documents embeddings plus a classifier you train on labeled data. Zero-shot with it means embedding the text and the label names, then picking the closest label by cosine similarity. That works, but it's a different, weaker approach than GLiClass.

**Why it's fast:** it turns a sentence transformer into a static lookup table, with no attention layers at inference. The README claims it's up to 500 times faster on CPU than the original model, and up to 50 times smaller, with a small drop in performance. Models: `potion-base-8M` (7.5M params, English), `potion-base-32M` (32M, English), `potion-multilingual-128M` (128M). MIT license, and the only major dependency is numpy.

**Where it fits and where it doesn't**
- **Good fit:** topic-style labels with distinct meanings (economy, sports, technology, like your example). The meaning is mostly in the words.
- **Weak fit:** subtle labels (sentiment, intent, "refund request" vs "billing question"), negation, or word-order-dependent meaning. Static embeddings average word vectors, so "not good" and "good" sit close together. A cross-encoder style model like GLiClass reads the text and labels jointly.
- **Scores aren't probabilities.** Cosine similarities need a softmax with a temperature you tune, and thresholds for multi-label use need calibration.
- **Label wording matters even more** ("a text about sports", not "sports").

I haven't seen any zero-shot classification benchmark for it (the README links MTEB-style results), so quality on your labels is unknown until tested.

**Best design: a cascade**
```python
from model2vec import StaticModel
m = StaticModel.from_pretrained("minishlab/potion-multilingual-128M")  # or potion-base-32M for English
L = m.encode(label_phrases); L /= np.linalg.norm(L, axis=1, keepdims=True)
X = m.encode(texts);          X /= np.linalg.norm(X, axis=1, keepdims=True)
S = X @ L.T
top2 = np.sort(S, axis=1)[:, -2:]
margin = top2[:, 1] - top2[:, 0]
confident = margin > MARGIN       # tune on your data
# rows with confident=True: keep the embedding answer
# rows with confident=False: send to GLiClass (base-lw or multilang-mini)
```
Easy rows (usually most of a dataset) cost microseconds, and only ambiguous rows pay for GLiClass. Your plan layer sees one `zero-shot-classification` task and can expose the cascade as an optional param.

**Bonus: it can replace other services**
- **MiniLM** (similarity, feature extraction, paraphrase): `potion-base-8M` or `potion-multilingual-128M` would be a drop-in embedding backend. Compare similarity scores against current ones first, since they will differ.
- **Keyword extraction:** KeyBERT-style extraction with static embeddings runs instantly.
- **With labeled rows**, `StaticModelForClassification` can train a classifier on top of the embeddings, which would be a useful new plan task.

**Next step:** add model2vec to the 50 to 100 labeled-row bake-off alongside `gliclass-base-v1.0-lw` and `multilang-mini`. Record accuracy and rows/s for each. Then tune the cascade margin so you keep most of GLiClass's accuracy while skipping it on most rows.

## User:

> 12/8/2026 7:26:35

so i should stick to gliclass as i understand ?

## Assistant:

> 12/8/2026 7:26:39

**Yes. Use GLiClass as your zero-shot engine.**

- **English:** `gliclass-base-v1.0-lw`
- **Other languages:** `gliclass-multilang-mini`
- **Subtle labels:** `gliclass-large-v1.0-lw` only if your own test shows a gain worth about 2.4x the compute.

**Why GLiClass first:** it reads the text and the labels together, so it handles subtle labels and negation. Embedding similarity is the weaker approach. Switching from bart-large-mnli to GLiClass already gives you the big speedup (single pass for all labels), so you probably won't need more.

**Model2Vec:** park it. Revisit it only if, after the batching fixes and GLiClass, a step is still too slow on your real volumes. The cascade (embedding first, GLiClass only on ambiguous rows) would then be the next optimization.

**Next step:** the 50 to 100 labeled-row test on your CPU, comparing GLiClass with your current bart-large-mnli. Don't spend more time comparing models on paper.

## User:

> 12/8/2026 7:27:58

if Model2Vec is not out of the box/plug and play so i do not think changing is important as i should train it before with sentences and labels

## Assistant:

> 12/8/2026 7:28:03

> Checking whether the user's premise about training is right.
>
> - Checking whether the user's premise about training is right.
> - **Done**

Your conclusion is right: don't switch. But the premise is slightly off.

**No training needed for the zero-shot variant.** The `potion` models are pretrained and load directly (`StaticModel.from_pretrained(...)`). You embed the texts and the label names, then compare them. That's what my sketch did. Training is only needed for the other path, `StaticModelForClassification`, which learns from labeled sentences and labels.

**Why not switching is still right:**
- The no-training version is the weaker one on subtle labels (negation, intent, sentiment), as I said earlier.
- The trained version would need labeled data from every user of your tool. That breaks the zero-shot promise of your step.
- GLiClass already gives you the main speedup over bart-large-mnli, so the gain from adding Model2Vec is small compared with its cost: a second code path to maintain.

**When it becomes worth revisiting:** if a user has labeled rows and wants a very fast custom classifier, a trained Model2Vec task could be a good optional feature later. Not for the zero-shot step.

**Next step:** the labeled-row test with GLiClass versus bart-large-mnli on your CPU.

## User:

> 12/8/2026 9:24:45

what other text ai tasks can i use from models from  https://fasttext.cc/   ?

## Assistant:

> 12/8/2026 9:25:10

> Tallying which fastText tasks fit the project.
>
> - [fastText (fasttext.cc)](https://fasttext.cc/)
> - Tallying which fastText tasks fit the project.
> - **Done**

**Short answer: for your ETL, only language detection is worth taking from fastText.** The site mostly offers two things: pretrained word vectors, and a library to train your own classifiers.

| Task | fastText resource | Out of the box? | Fit for your ETL |
|---|---|---|---|
| **Language detection** | `lid.176` language ID model (176 languages; a compressed `.ftz` version is tiny) | Yes | **Yes.** Replaces `xlm-roberta-base-language-detection`. Map fastText's codes (`__label__fr`) to your `fr_FR` style. |
| Word similarity, nearest words, synonym lookup | Pretrained word vectors, 157 languages | Yes, but files are large (several GB for the full `.bin`) | A possible new task. Subword vectors tolerate typos. Niche. |
| Sentence embeddings | Same vectors, averaged | Yes | Skip. MiniLM or `potion` are better and smaller. |
| Custom text classification (topic, intent, spam, domain sentiment) | Train your own supervised model | **No, needs labeled rows** | Training is very fast and inference is extremely fast. It could be an optional future feature for users with labeled data, not a zero-shot task. |
| Old pretrained classifiers (fixed datasets such as news or reviews) | Possibly listed in the docs (I couldn't confirm on the page I fetched) | Yes | Skip. Fixed labels and dated. |

**Why not more:**
- The pretrained word vectors are static, like Model2Vec, but older and weaker.
- Training a classifier has the same problem as Model2Vec: your users would need labels, which breaks the zero-shot promise of your steps.

**Cautions for language detection**
1. **Check the license** of the exact model file you ship (the standard `lid.176` and newer 200+ language variants don't necessarily share a license, and some variants are non-commercial). This matters for an open-source tool.
2. **Very short strings** (one or two words) are unreliable for any language detector. Test on your data.
3. **Maintenance:** the site shows a 2022 copyright and the project looks dormant. It's stable, but don't expect updates. For installation, check the pip package for your Python version, since the official package is known to be painful to build. A prebuilt inference-only wheel such as `fasttext-predict` may avoid that.
4. **`lingua-py`** is the alternative if you want a pure-Python package with no model file to download, at a higher memory cost.

**Decision:** adopt fastText `lid.176` (or `lingua`) for `language-detection`. Don't pursue the rest of fastText for now.

Powered by Claude Exporter (https://www.ai-chat-exporter.net)
