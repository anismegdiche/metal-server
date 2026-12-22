FROM metal-ai-engine-base-image:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY image/image-segmentation/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code

# Model weights are downloaded by `converter` (full) or at startup (slim) into /data/models.
ARG MODEL_NAME=nvidia/segformer-b0-finetuned-ade-512-512
ARG MODEL_REVISION=489d5cd81a0b59fab9b7ea758d3548ebe99677da
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}

COPY worker_common.py ./worker_common.py
COPY image/image-segmentation/app.py .



HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/image-image-segmentation/health || exit 1

# Start the application
EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models /data/models

FROM base AS slim

COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
