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
# small: knowledgator/gliclass-small-v1.0
# base:  knowledgator/gliclass-base-v1.0
# large: knowledgator/gliclass-large-v1.0

ARG MODEL_NAME=knowledgator/gliclass-base-v1.0
ARG MODEL_REVISION=aa3ac24a77860a033c9e9a3aa90d5872722cb7bf
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"

COPY worker_common.py ./worker_common.py
COPY text/zero-shot-classification-en/app.py ./

# The GLiClass multilingual model is large; allow a long first-load (weights into RAM) window.
HEALTHCHECK --interval=10s --timeout=10s --start-period=300s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-zero-shot-classification-en/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
