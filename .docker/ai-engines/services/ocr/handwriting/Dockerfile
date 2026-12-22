FROM metal-ai-engine-base-image:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY ocr/handwriting/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download model weights at build time so the image is ready offline (safetensors only).
ARG MODEL_NAME=microsoft/trocr-base-handwritten
ARG MODEL_REVISION=eaacaf452b06415df8f10bb6fad3a4c11e609406
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
# Downloads retry with resume (see download_hf_model.py).

# Copy application code
COPY worker_common.py ./worker_common.py
COPY ocr/handwriting/app.py .

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/ocr-handwriting/health || exit 1

# Start the application
EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

ENV HF_DOWNLOAD_IGNORE_PATTERNS=pytorch_model.bin|*.onnx|*.h5|*.msgpack|*.ot|onnx/*|openvino/*|*.md
COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models /data/models

FROM base AS slim

ENV HF_DOWNLOAD_IGNORE_PATTERNS=pytorch_model.bin|*.onnx|*.h5|*.msgpack|*.ot|onnx/*|openvino/*|*.md

COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
