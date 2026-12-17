FROM metal-ai-engine-base-image:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY image/image-to-text/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code

# Pre-download model weights at build time so the image is ready offline.
ARG MODEL_NAME=Salesforce/blip-image-captioning-base
ARG MODEL_REVISION=82a37760796d32b1411fe092ab5d4e227313294b
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"

COPY worker_common.py ./worker_common.py
COPY image/image-to-text/app.py .



HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/image-image-to-text/health || exit 1

# Start the application
EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
