#!/bin/sh
# Download Docling layout / TableFormer / RapidOCR weights into DOCLING_ARTIFACTS_PATH.
set -eu
mkdir -p "${DOCLING_ARTIFACTS_PATH}"
docling-tools models download layout tableformer rapidocr \
    --rapidocr-backend-lang "onnxruntime:${DOCLING_OCR_LANG:-latin}" \
    -o "${DOCLING_ARTIFACTS_PATH}"
