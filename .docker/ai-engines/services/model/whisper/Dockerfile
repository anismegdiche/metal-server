FROM metal-ai-engine-base-audio:1.0.0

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

# Used by audio-automatic-speech-recognition and audio-speaker-diarization: the faster-whisper
# (CTranslate2) weights are pre-downloaded here into MODEL_PATH so service images reuse this
# layer and run without a runtime download. int8 quantization is applied at load time.
ARG MODEL_ID=Systran/faster-whisper-small
ARG MODEL_REVISION=536b0662742c02347bc0e980a01041f333bce120
ENV MODEL_ID=${MODEL_ID}
ENV MODEL_REVISION=${MODEL_REVISION}
ENV MODEL_PATH=/app/model
ENV COMPUTE_TYPE=int8
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_ID'], revision=os.environ['MODEL_REVISION'], allow_patterns=['config.json', 'preprocessor_config.json', 'model.bin', 'tokenizer.json', 'vocabulary.*'], local_dir=os.environ['MODEL_PATH']); print('model cached at', p)"
ENV HF_HUB_OFFLINE=1
RUN python -c "import os; from faster_whisper import WhisperModel; WhisperModel(os.environ['MODEL_PATH'], device='cpu', compute_type=os.environ['COMPUTE_TYPE']); print('model ready offline')"
