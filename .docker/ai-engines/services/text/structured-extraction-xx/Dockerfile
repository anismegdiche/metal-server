FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies (already satisfied by the base image)
COPY text/structured-extraction-xx/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download model weights at build time so the image is ready offline.
ARG MODEL_NAME=numind/NuExtract-1.5-tiny
ARG MODEL_REVISION=63e2e80c804d9c97f3f19a4aa25613e7beca83c9
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
# Retries resume partially downloaded files (slow / flaky links).
ENV HF_HUB_DOWNLOAD_TIMEOUT=60
RUN for i in 1 2 3 4 5; do \
      python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION'], ignore_patterns=['*.onnx', '*.gguf', 'onnx/*', 'openvino/*', '*.h5', '*.msgpack', '*.bin', '*.pt', '*.pdf', '*.png']); print('model cached at', p)" && break; \
      echo "download attempt $i failed, retrying..."; sleep 5; \
      [ "$i" = "5" ] && exit 1; \
    done

# Copy application code
COPY worker_common.py ./worker_common.py
COPY text/structured-extraction-xx/app.py .

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/text-structured-extraction-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
