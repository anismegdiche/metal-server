FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY model/gliner/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

# Used by text-pii-detection, text-entity-extraction and data-column-type-detection: the
# weights are pre-downloaded here into HF_HOME (/data/models, from the base image) so the
# service images reuse this layer and run offline.
# urchade/gliner_multi_pii-v1 (Apache-2.0, mDeBERTa-v3-base backbone, ~1.16 GB) only ships
# gliner_config.json + pytorch_model.bin; GLiNER builds the encoder from the backbone config
# and loads its tokenizer, so only config.json + spm.model + tokenizer_config.json of
# microsoft/mdeberta-v3-base are fetched (its own ~3.4 GB of PyTorch/TF/generator weights are never loaded).
ARG MODEL_NAME=urchade/gliner_multi_pii-v1
ARG BACKBONE_NAME=microsoft/mdeberta-v3-base
ENV MODEL_NAME=${MODEL_NAME}
COPY model/gliner/download_model.py /tmp/download_model.py
RUN BACKBONE_NAME=${BACKBONE_NAME} python /tmp/download_model.py && rm /tmp/download_model.py

# The mDeBERTa tokenizer is converted from spm.model at load time through sentencepiece's
# bundled sentencepiece_model_pb2, which (sentencepiece<0.2, base-text pin) only works with protobuf 3.20.x.
RUN pip install --no-cache-dir "protobuf>=3.20.0,<3.21.0"

# Images run offline: fail the build now if loading needs anything that was not cached above.
RUN HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 python -c "import os; from gliner import GLiNER; m=GLiNER.from_pretrained(os.environ['MODEL_NAME'], map_location='cpu'); print(m.predict_entities('Jean Dupont habite à Paris.', ['person', 'city']))" && \
    du -sh /data/models

ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1
