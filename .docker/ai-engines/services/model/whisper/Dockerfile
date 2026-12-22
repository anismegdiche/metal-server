FROM metal-ai-engine-base-audio:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl, ffmpeg, libsndfile, torch/torchaudio CPU.

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY model/whisper/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

ARG MODEL_ID=Systran/faster-whisper-small
ARG MODEL_REVISION=536b0662742c02347bc0e980a01041f333bce120
ENV MODEL_ID=${MODEL_ID}
ENV MODEL_REVISION=${MODEL_REVISION}
ENV MODEL_NAME=${MODEL_ID}
ENV MODEL_PATH=/data/models/whisper
ENV HF_DOWNLOAD_LOCAL_DIR=/data/models/whisper
ENV HF_DOWNLOAD_ALLOW_PATTERNS=config.json|preprocessor_config.json|model.bin|tokenizer.json|vocabulary.*
ENV COMPUTE_TYPE=int8

FROM base AS converter

COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py
RUN python -c "import os; from faster_whisper import WhisperModel; WhisperModel(os.environ['MODEL_PATH'], device='cpu', compute_type=os.environ['COMPUTE_TYPE']); print('model ready offline')"

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models/whisper /data/models/whisper

FROM base AS slim

# Slim startup downloads the faster-whisper weights into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
VOLUME ["/data/models"]
