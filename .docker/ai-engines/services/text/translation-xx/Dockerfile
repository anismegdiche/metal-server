FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

COPY text/translation-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Download and convert M2M100 to CTranslate2 int8 at build time. The HF cache goes to a
# temp dir deleted in the same RUN, so only the converted model + tokenizer stay in /app/model.
ARG MODEL_NAME=facebook/m2m100_418M
ARG MODEL_REVISION=55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
ENV MODEL_PATH=/app/model
RUN export HF_HOME=/tmp/hf && \
    ok=0; for attempt in 1 2 3 4 5; do \
      python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION'], local_dir='/tmp/m2m100', local_dir_use_symlinks=False, resume_download=True); print('model cached at', p)" && ok=1 && break; \
      echo "snapshot_download failed (attempt $attempt), retrying in 15s..."; \
      sleep 15; \
    done && \
    test "$ok" = "1" && \
    ct2-transformers-converter --model /tmp/m2m100 --output_dir ${MODEL_PATH} --quantization int8 --force && \
    python -c "from transformers import M2M100Tokenizer; M2M100Tokenizer.from_pretrained('/tmp/m2m100').save_pretrained('/app/model'); print('tokenizer saved')" && \
    rm -rf /tmp/hf /tmp/m2m100

# No Hub access at runtime: a wrong pinned revision must fail loudly at build, not on first request.
ENV HF_HUB_OFFLINE=1
ENV TRANSFORMERS_OFFLINE=1

COPY worker_common.py ./worker_common.py
COPY text/translation-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-translation-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]