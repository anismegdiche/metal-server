# ETL pipeline with Docker-based AI models

**Created:** 11/26/2026 15:30:18  
**Updated:** 11/26/2026 15:49:30  
**Exported:** 11/29/2026 11:22:57  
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

Powered by Claude Exporter (https://www.ai-chat-exporter.net)
