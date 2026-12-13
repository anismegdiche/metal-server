FROM metal-ai-engine-base-image:1.0.0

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

# Used by document-parsing and document-table-extraction: the layout (heron), TableFormer and
# RapidOCR weights are pre-downloaded into DOCLING_ARTIFACTS_PATH so service images reuse this
# layer and run offline. RapidOCR ships its weights inside its wheel; building the real
# converters through docling_common downloads the Docling artifacts exactly where runtime looks.
ENV DOCLING_ARTIFACTS_PATH=/data/models/docling
# Docling will not fetch the pipeline models into artifacts_path on its own (it fails fast
# instead), so prefetch them explicitly with the same backend/lang the runtime asks for:
# layout (heron) + TableFormer for PDFs/images, RapidOCR for scanned pages and bitmaps.
RUN mkdir -p "${DOCLING_ARTIFACTS_PATH}" && \
    docling-tools models download layout tableformer rapidocr \
        --rapidocr-backend-lang "onnxruntime:${DOCLING_OCR_LANG:-latin}" \
        -o "${DOCLING_ARTIFACTS_PATH}"
RUN python -c "import docling_common; docling_common.load_all(); print('docling models cached in', docling_common.ARTIFACTS_PATH)" && \
    du -sh "${DOCLING_ARTIFACTS_PATH}"

# Images run offline: fail the build now if loading needs anything that was not cached above.
ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1
RUN python -c "import docling_common; docling_common.warmup(); print('docling ready offline')"
