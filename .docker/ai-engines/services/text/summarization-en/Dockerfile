FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

COPY text/summarization-en/requirements.txt ./

RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download model weights at build time so the image is ready offline.
ARG MODEL_NAME=sshleifer/distilbart-cnn-12-6
ARG MODEL_REVISION=a4f8f3ea906ed274767e9906dbaede7531d660ff
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_REVISION=${MODEL_REVISION}
RUN python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION']); print('model cached at', p)"

COPY worker_common.py ./worker_common.py
COPY text/summarization-en/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-summarization-en/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

