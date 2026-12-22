FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY data/forecasting/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

# amazon/chronos-2 (Apache-2.0, ~120M params) pre-downloaded into HF_HOME (/data/models).
ARG MODEL_NAME=amazon/chronos-2
ARG MODEL_REVISION=29ec3766d36d6f73f0696f85560a422f50e8498c
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}

# `full` bakes the weights into the image and never reaches the Hub at runtime.

COPY worker_common.py ./worker_common.py
COPY data/forecasting/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/data-forecasting/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

ENV HF_DOWNLOAD_IGNORE_PATTERNS=*.onnx|onnx/*|*.h5|*.msgpack|*.ot|*.bin
COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models /data/models

FROM base AS slim

ENV HF_DOWNLOAD_IGNORE_PATTERNS=*.onnx|onnx/*|*.h5|*.msgpack|*.ot|*.bin

COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
