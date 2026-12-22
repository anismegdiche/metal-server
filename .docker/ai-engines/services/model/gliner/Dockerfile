FROM metal-ai-engine-base-text:1.0.0 AS base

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

# Used by text-pii-detection-xx, text-entity-extraction-xx and data-column-type-detection.
# urchade/gliner_multi_pii-v1 (Apache-2.0, mDeBERTa-v3-base backbone, ~1.16 GB) only ships
# gliner_config.json + pytorch_model.bin; GLiNER builds the encoder from the backbone config
# and loads its tokenizer, so only config.json + spm.model + tokenizer_config.json of
# microsoft/mdeberta-v3-base are fetched.
ARG MODEL_NAME=urchade/gliner_multi_pii-v1
ARG MODEL_REVISION=1fcf13e85f4eef5394e1fcd406cf2ca9ea82351d
ARG BACKBONE_NAME=microsoft/mdeberta-v3-base
ARG BACKBONE_REVISION=a0484667b22365f84929a935b5e50a51f71f159d
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
ENV BACKBONE_NAME=${BACKBONE_NAME}
ENV BACKBONE_REVISION=${BACKBONE_REVISION}
ENV MODEL_PATH=/data/models

COPY model/gliner/download_model.py /app/download_model.py

# The mDeBERTa tokenizer is converted from spm.model at load time through sentencepiece's
# bundled sentencepiece_model_pb2, which (sentencepiece<0.2, base-text pin) only works with protobuf 3.20.x.
RUN pip install --no-cache-dir "protobuf>=3.20.0,<3.21.0"

# transformers 4.57.x uses @torch.jit.script in deberta_v2, but the base CPU torch build may not
# expose torch.jit.script; remove the decorator (no-op for eager inference) before the offline probe.
RUN python -c "p='/usr/local/lib/python3.11/site-packages/transformers/models/deberta_v2/modeling_deberta_v2.py'; s=open(p).read(); s2=s.replace('@torch.jit.script\n',''); open(p,'w').write(s2); print('patched', s.count('@torch.jit.script'))"

FROM base AS converter

RUN /app/download_model.py

# Images run offline: fail the build now if loading needs anything that was not cached above.
RUN HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 python -c "import os; from gliner import GLiNER; m=GLiNER.from_pretrained(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION'], map_location='cpu'); print(m.predict_entities('Jean Dupont habite à Paris.', ['person', 'city']))" && \
    du -sh /data/models

FROM base AS full

ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1
COPY --from=converter /data/models /data/models

FROM base AS slim

# Slim startup downloads the model into the mounted HF_HOME / MODEL_PATH (/data/models).
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY model/gliner/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
VOLUME ["/data/models"]
