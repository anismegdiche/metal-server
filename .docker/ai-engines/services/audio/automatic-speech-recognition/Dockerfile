ARG VARIANT=slim
FROM metal-ai-engine-model-whisper:1.0.0-${VARIANT} AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Libraries (faster-whisper, soundfile, numpy) and the model weights (MODEL_ID / MODEL_PATH /
# COMPUTE_TYPE, pre-downloaded into /app/model) come from the model-whisper image.

# The weights are baked into the image: never reach the Hub at runtime (WhisperModel(MODEL_ID,
# download_root=...) otherwise queries the Hub on every start and can hang without network).

COPY worker_common.py ./worker_common.py
COPY audio/automatic-speech-recognition/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/audio-automatic-speech-recognition/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

FROM base AS full

ENV HF_HUB_OFFLINE=1
ENTRYPOINT []
COPY --from=metal-ai-engine-model-whisper:1.0.0-full /data/models/whisper /data/models/whisper

FROM base AS slim

# Parent slim startup entrypoint downloads the shared model into /data/models.
