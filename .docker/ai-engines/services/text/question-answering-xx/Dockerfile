FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

COPY text/question-answering-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt


# Pinned weights are downloaded by `converter` (full) or at startup (slim) into /data/models.
ARG MODEL_NAME=deepset/xlm-roberta-base-squad2
ARG MODEL_REVISION=a5fab9908c8d856e8c583fd41ba6d92444e46477
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
# Downloads retry with resume (see download_hf_model.py).

COPY worker_common.py ./worker_common.py
COPY text/question-answering-xx/app.py ./

# `full` never reaches the Hub at runtime: a wrong model or revision fails loudly.
# The `full` stage loads the pinned pipeline offline as a build-time check.

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-question-answering-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models /data/models

RUN python app.py --load-pipe

FROM base AS slim

COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
