FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

COPY text/translation-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Download and convert M2M100 to CTranslate2 int8 into /data/models/translation-xx.
# The HF cache goes to a temp dir deleted by bootstrap.sh, so only the converted
# model + tokenizer stay in the mounted /data/models directory.
ARG MODEL_NAME=facebook/m2m100_418M
ARG MODEL_REVISION=55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
ENV MODEL_PATH=/data/models/translation-xx

COPY worker_common.py ./worker_common.py
COPY text/translation-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-translation-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY text/translation-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
RUN /app/model_bootstrap.d/10-download.sh

FROM base AS full

# No Hub access at runtime: a wrong pinned revision must fail loudly at build, not on first request.
ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1
COPY --from=converter /data/models/translation-xx /data/models/translation-xx

FROM base AS slim

# Slim startup downloads and converts the model into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY text/translation-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
