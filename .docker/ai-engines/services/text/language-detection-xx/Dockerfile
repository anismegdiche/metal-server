FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Base image has curl/wget available in most variants; install wget fallback.
RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/*

COPY text/language-detection-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download fastText lid.176 model at build time so the image is ready offline.
# The URL has no version segment, so pin the bytes by digest.
ARG LID_SHA256=7e69ec5451bc261cc7844e49e4792a85d7f09c06789ec800fc4a44aec362764e
RUN mkdir -p /app/models && \
    wget -q -O /app/models/lid.176.bin https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.bin && \
    echo "${LID_SHA256}  /app/models/lid.176.bin" | sha256sum -c -

COPY worker_common.py ./worker_common.py
COPY text/language-detection-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-language-detection-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
