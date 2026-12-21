FROM metal-ai-engine-base-text:1.0.0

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

# Used by text-similarity-xx (and any future sentence-transformers service): the weights are
# pre-downloaded here into HF_HOME (/data/models, from the base image) so service
# images reuse this layer and run without a runtime download.
# Only model.safetensors + config/tokenizer files are needed: the repo also ships ONNX,
# OpenVINO, TensorFlow and a duplicate pytorch_model.bin (~3.6 GB that is never loaded).
ARG MODEL_NAME=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
ARG MODEL_REVISION=e8f8c211226b894fcb81acc59f3b34ba3efd5f42
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION'], ignore_patterns=['onnx/*', 'openvino/*', '*.h5', '*.msgpack', '*.ot', 'pytorch_model.bin']); print('model cached at', p)"
ENV HF_HUB_OFFLINE=1
RUN python -c "import os; from sentence_transformers import SentenceTransformer; SentenceTransformer(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model ready offline')"
