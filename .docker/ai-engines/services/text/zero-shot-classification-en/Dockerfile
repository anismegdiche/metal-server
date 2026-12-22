ARG VARIANT=slim
FROM metal-ai-engine-model-gliclass:1.0.0-${VARIANT} AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Model weights are downloaded by `converter` (full) or at startup (slim) into /data/models.

# Variants
# small: knowledgator/gliclass-small-v1.0
# base:  knowledgator/gliclass-base-v1.0
# large: knowledgator/gliclass-large-v1.0

ARG MODEL_NAME=knowledgator/gliclass-base-v1.0
ARG MODEL_REVISION=aa3ac24a77860a033c9e9a3aa90d5872722cb7bf
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}

COPY worker_common.py ./worker_common.py
COPY text/zero-shot-classification-en/app.py ./

# The GLiClass multilingual model is large; allow a long first-load (weights into RAM) window.
HEALTHCHECK --interval=10s --timeout=10s --start-period=300s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-zero-shot-classification-en/health || exit 1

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
