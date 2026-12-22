ARG VARIANT=slim
FROM metal-ai-engine-model-sentence-transformers:1.0.0-${VARIANT} AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Libraries and the model weights (MODEL_NAME, pre-downloaded into HF_HOME) come from
# the model-sentence-transformers image.

COPY worker_common.py ./worker_common.py
COPY text/few-shot-classification-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-few-shot-classification-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

FROM base AS full

ENV HF_HUB_OFFLINE=1
ENTRYPOINT []
COPY --from=metal-ai-engine-model-sentence-transformers:1.0.0-full /data/models /data/models

FROM base AS slim

# Parent slim startup entrypoint downloads the shared model into /data/models.
