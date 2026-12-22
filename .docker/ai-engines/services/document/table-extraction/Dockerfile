ARG VARIANT=slim
FROM metal-ai-engine-model-docling:1.0.0-${VARIANT} AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Libraries, docling_common.py and the layout / TableFormer / RapidOCR weights
# (DOCLING_ARTIFACTS_PATH) come from the model-docling image.

COPY worker_common.py ./worker_common.py
COPY document/table-extraction/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=120s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/document-table-extraction/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

FROM base AS full

ENV HF_HUB_OFFLINE=1
ENTRYPOINT []
COPY --from=metal-ai-engine-model-docling:1.0.0-full /data/models/docling /data/models/docling

FROM base AS slim

# Parent slim startup entrypoint downloads the shared model into /data/models.
