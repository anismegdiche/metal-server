FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies (already satisfied by the base image)
COPY text/structured-extraction-xx/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Model weights are downloaded by `converter` (full) or at startup (slim) into /data/models.
ARG MODEL_NAME=numind/NuExtract-1.5-tiny
ARG MODEL_REVISION=63e2e80c804d9c97f3f19a4aa25613e7beca83c9
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
# Retries resume partially downloaded files (slow / flaky links).
ENV HF_HUB_DOWNLOAD_TIMEOUT=60

# Copy application code
COPY worker_common.py ./worker_common.py
COPY text/structured-extraction-xx/app.py .

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/text-structured-extraction-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

ENV HF_DOWNLOAD_IGNORE_PATTERNS=*.onnx|*.gguf|onnx/*|openvino/*|*.h5|*.msgpack|*.bin|*.pt|*.pdf|*.png
COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models /data/models

FROM base AS slim

ENV HF_DOWNLOAD_IGNORE_PATTERNS=*.onnx|*.gguf|onnx/*|openvino/*|*.h5|*.msgpack|*.bin|*.pt|*.pdf|*.png

COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
