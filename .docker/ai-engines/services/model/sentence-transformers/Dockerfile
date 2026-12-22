FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY model/sentence-transformers/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

# Used by text-similarity-xx (and any future sentence-transformers service).
# Only model.safetensors + config/tokenizer files are needed: the repo also ships ONNX,
# OpenVINO, TensorFlow and a duplicate pytorch_model.bin (~3.6 GB that is never loaded).
ARG MODEL_NAME=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
ARG MODEL_REVISION=e8f8c211226b894fcb81acc59f3b34ba3efd5f42
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
ENV MODEL_PATH=/data/models

ENV HF_DOWNLOAD_IGNORE_PATTERNS=onnx/*|openvino/*|*.h5|*.msgpack|*.ot|pytorch_model.bin

FROM base AS converter

COPY download_hf_model.py /app/download_hf_model.py
RUN python /app/download_hf_model.py
ENV HF_HUB_OFFLINE=1
RUN python -c "import os; from sentence_transformers import SentenceTransformer; SentenceTransformer(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model ready offline')"

FROM base AS full

ENV HF_HUB_OFFLINE=1
COPY --from=converter /data/models /data/models

FROM base AS slim

# Slim startup downloads the model into the mounted HF_HOME / MODEL_PATH (/data/models).
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY download_hf_model.py /app/download_hf_model.py
ENV MODEL_BOOTSTRAP_HF=1
ENTRYPOINT ["/app/model_bootstrap.sh"]
VOLUME ["/data/models"]
