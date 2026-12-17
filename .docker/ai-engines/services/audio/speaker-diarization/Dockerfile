FROM metal-ai-engine-model-whisper:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# faster-whisper + the Whisper weights (MODEL_ID / MODEL_PATH / COMPUTE_TYPE) come from the
# model-whisper image. This image adds SpeechBrain and the ECAPA speaker-embedding model.

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY audio/speaker-diarization/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Speaker embeddings: speechbrain/spkrec-ecapa-voxceleb (Apache-2.0, not gated, ~90 MB),
# pre-downloaded at build time (HF_HOME cache + SpeechBrain savedir).
ARG SPEAKER_MODEL_NAME=speechbrain/spkrec-ecapa-voxceleb
ARG SPEAKER_MODEL_REVISION=0f99f2d0ebe89ac095bcc5903c4dd8f72b367286
ENV SPEAKER_MODEL_NAME=${SPEAKER_MODEL_NAME}
ENV SPEAKER_MODEL_REVISION=${SPEAKER_MODEL_REVISION}
ENV SPEAKER_MODEL_PATH=/app/pretrained/spkrec-ecapa-voxceleb
RUN python -c "import os; from speechbrain.inference.speaker import EncoderClassifier; from speechbrain.utils.fetching import FetchConfig; EncoderClassifier.from_hparams(source=os.environ['SPEAKER_MODEL_NAME'], savedir=os.environ['SPEAKER_MODEL_PATH'], run_opts={'device': 'cpu'}, fetch_config=FetchConfig(revision=os.environ['SPEAKER_MODEL_REVISION'])); print('speaker model cached at', os.environ['SPEAKER_MODEL_PATH'])"

# Every model is baked into the image: never reach the Hub at runtime.
ENV HF_HUB_OFFLINE=1

COPY worker_common.py ./worker_common.py
COPY audio/speaker-diarization/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/audio-speaker-diarization/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
