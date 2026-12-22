ARG VARIANT=slim
FROM metal-ai-engine-model-gliclass:1.0.0-${VARIANT} AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Model weights are downloaded by `converter` (full) or at startup (slim) into /data/models.

# Variants
# small: knowledgator/gliclass-multilang-edge
# base:  knowledgator/gliclass-multilang-mini
# large: knowledgator/gliclass-multilang-ultra

ARG MODEL_NAME=knowledgator/gliclass-multilang-mini
ARG MODEL_REVISION=0bd888b6c3ef9fca5f0a9d407bddfbbc7623486b
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}

COPY worker_common.py ./worker_common.py
COPY text/zero-shot-classification-xx/app.py ./

# The GLiClass multilingual model is large; allow a long first-load (weights into RAM) window.
HEALTHCHECK --interval=10s --timeout=10s --start-period=300s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-zero-shot-classification-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py

FROM base AS full

ENV HF_HUB_OFFLINE=1
ENTRYPOINT []
COPY --from=converter /data/models /data/models

FROM base AS slim

COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
