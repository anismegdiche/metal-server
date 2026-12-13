FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Base image has curl/wget available in most variants; install wget fallback.
RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/*

COPY text/language-detection/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download fastText lid.176 model at build time so the image is ready offline.
RUN mkdir -p /app/models && \
    wget -q -O /app/models/lid.176.bin https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.bin

COPY worker_common.py ./worker_common.py
COPY text/language-detection/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-language-detection/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
