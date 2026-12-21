# Use shared base image
FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# (Optional) Updates if needed, but base should have curl
# RUN apt-get update && ...

# Copy requirements and install dependencies
# Base image already has torch/transformers on CPU
COPY text/emotion-detection-en/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code

# Pre-download model weights at build time so the image is ready offline.
ARG MODEL_NAME=bhadresh-savani/distilbert-base-uncased-emotion
ARG MODEL_REVISION=98864ce5bb9cb58a41e882e62f1d8e55173b5ac6
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"

COPY worker_common.py ./worker_common.py
COPY text/emotion-detection-en/app.py ./

# Health check endpoint (uses curl)
HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-emotion-detection-en/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
