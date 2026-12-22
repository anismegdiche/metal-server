FROM metal-ai-engine-base-image:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl, the CPU torch wheels and the image stack (timm, pillow).

# onnxruntime (Docling's RapidOCR backend) needs the OpenMP runtime.
RUN apt-get update && \
    apt-get install -y --no-install-recommends libgomp1 && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY model/docling/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

# Shared helpers imported by document-parsing and document-table-extraction (/app/docling_common.py).
COPY model/docling/docling_common.py ./docling_common.py

ENV DOCLING_ARTIFACTS_PATH=/data/models/docling
ENV MODEL_PATH=/data/models/docling

FROM base AS converter

# Docling will not fetch the pipeline models into artifacts_path on its own (it fails fast
# instead), so prefetch them explicitly with the same backend/lang the runtime asks for:
# layout (heron) + TableFormer for PDFs/images, RapidOCR for scanned pages and bitmaps.
COPY model/docling/bootstrap.sh /app/model_bootstrap.d/10-download.sh
RUN /app/model_bootstrap.d/10-download.sh
RUN python -c "import docling_common; docling_common.load_all(); print('docling models cached in', docling_common.ARTIFACTS_PATH)" && \
    du -sh "${DOCLING_ARTIFACTS_PATH}"

# Images run offline: fail the build now if loading needs anything that was not cached above.
ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1
RUN python -c "import docling_common; docling_common.warmup(); print('docling ready offline')"

FROM base AS full

ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1
COPY --from=converter /data/models/docling /data/models/docling

FROM base AS slim

# Slim startup downloads the Docling artifacts into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY model/docling/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
VOLUME ["/data/models/docling"]
