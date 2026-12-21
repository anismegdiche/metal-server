FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

COPY text/question-answering-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt


# Pre-download the pinned weights at build time so the image is ready offline.
ARG MODEL_NAME=deepset/xlm-roberta-base-squad2
ARG MODEL_REVISION=a5fab9908c8d856e8c583fd41ba6d92444e46477
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
# Retry: large downloads can be cut mid-stream (snapshot_download resumes partial files).
RUN ok=0; for i in 1 2 3 4 5; do \
      if python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"; \
      then ok=1; break; fi; echo "download failed (attempt $i), retrying..."; sleep 15; \
    done; [ "$ok" = 1 ]

COPY worker_common.py ./worker_common.py
COPY text/question-answering-xx/app.py ./

# No Hub access at runtime: a wrong model or revision fails loudly instead of downloading.
ENV HF_HUB_OFFLINE=1
# Fail the build now if the pinned pipeline cannot load from the cache.
RUN python app.py --load-pipe

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-question-answering-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
