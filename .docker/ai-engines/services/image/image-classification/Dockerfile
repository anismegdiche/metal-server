FROM metal-ai-engine-base-image:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY image/image-classification/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY image/image-classification/app.py .

# Model weights are downloaded by `converter` (full) or at startup (slim) into /data/models.
ARG MODEL_NAME=google/vit-base-patch16-224
ARG MODEL_REVISION=3f49326eb077187dfe1c2a2bb15fbd74e6ab91e3
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}

COPY worker_common.py ./worker_common.py

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/image-image-classification/health || exit 1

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
