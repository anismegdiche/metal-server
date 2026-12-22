FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Base image has curl/wget available in most variants; install wget fallback.
RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/*

COPY text/language-detection-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download fastText lid.176 model into /data/models so the image is ready offline.
# The URL has no version segment, so pin the bytes by digest.
ARG LID_SHA256=7e69ec5451bc261cc7844e49e4792a85d7f09c06789ec800fc4a44aec362764e
ENV LID_SHA256=${LID_SHA256}
ENV MODEL_PATH=/data/models/language-detection-xx/lid.176.bin

COPY worker_common.py ./worker_common.py
COPY text/language-detection-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-language-detection-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY text/language-detection-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
RUN /app/model_bootstrap.d/10-download.sh

FROM base AS full

COPY --from=converter /data/models/language-detection-xx /data/models/language-detection-xx

FROM base AS slim

# Slim startup downloads the model into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY text/language-detection-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
