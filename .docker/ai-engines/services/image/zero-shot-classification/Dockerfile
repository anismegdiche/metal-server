FROM metal-ai-engine-base-image:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY image/zero-shot-classification/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download model weights at build time so the image is ready offline.
ARG MODEL_NAME=google/siglip-base-patch16-256-multilingual
ARG MODEL_REVISION=8952a4eafcde3cb7ab46b1dd629b33f8784ca9c6
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
# Retry: large downloads can be cut mid-stream (snapshot_download resumes partial files).
RUN ok=0; for i in 1 2 3 4 5; do \
      if python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION'], ignore_patterns=['*.onnx', '*.h5', '*.msgpack', '*.ot', 'onnx/*', 'openvino/*', '*.md']); print('model cached at', p)"; \
      then ok=1; break; fi; echo "download failed (attempt $i), retrying..."; sleep 15; \
    done; [ "$ok" = 1 ]

# Copy application code
COPY worker_common.py ./worker_common.py
COPY image/zero-shot-classification/app.py .

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/image-zero-shot-classification/health || exit 1

# Start the application
EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
