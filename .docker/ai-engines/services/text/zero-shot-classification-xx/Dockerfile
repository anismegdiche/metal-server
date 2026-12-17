FROM metal-ai-engine-model-gliclass:1.0.0

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Pre-download model weights into HF_HOME (/data/models, from the base image) so the
# image is ready to run without a runtime download. The named volume mounted at
# /data/models in docker-compose is initialized from this image content on first use.

# Variants
# small: knowledgator/gliclass-multilang-edge
# base:  knowledgator/gliclass-multilang-mini
# large: knowledgator/gliclass-multilang-ultra

ARG MODEL_NAME=knowledgator/gliclass-multilang-mini
ARG MODEL_REVISION=0bd888b6c3ef9fca5f0a9d407bddfbbc7623486b
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"

COPY worker_common.py ./worker_common.py
COPY text/zero-shot-classification-xx/app.py ./

# The GLiClass multilingual model is large; allow a long first-load (weights into RAM) window.
HEALTHCHECK --interval=10s --timeout=10s --start-period=300s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-zero-shot-classification-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
