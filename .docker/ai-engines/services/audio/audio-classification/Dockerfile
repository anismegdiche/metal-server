FROM metal-ai-engine-base-audio:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

COPY audio/audio-classification/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

COPY audio/audio-classification/app.py ./

# Pre-download model weights at build time so the image is ready offline.
ARG MODEL_NAME=superb/wav2vec2-base-superb-er
ARG MODEL_REVISION=441a7599c3b22107314dcbd9166621c5c83f2cc5
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"

COPY worker_common.py ./worker_common.py

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
  CMD curl -f http://127.0.0.1:5000/audio-audio-classification/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
