FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Base image has curl

COPY text/keyword-extraction-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download the compressed fastText language-ID model (~1 MB) into /data/models, used to
# pick YAKE stopwords per text when lang="auto". The URL has no version segment, so pin
# the bytes by digest.
ENV LID_MODEL_PATH=/data/models/keyword-extraction-xx/lid.176.ftz
ARG LID_SHA256=8f3472cfe8738a7b6099e8e999c3cbfae0dcd15696aac7d7738a8039db603e83
ENV LID_SHA256=${LID_SHA256}

COPY worker_common.py ./worker_common.py
COPY text/keyword-extraction-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-keyword-extraction-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY text/keyword-extraction-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
RUN /app/model_bootstrap.d/10-download.sh

FROM base AS full

COPY --from=converter /data/models/keyword-extraction-xx /data/models/keyword-extraction-xx

FROM base AS slim

# Slim startup downloads the model into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY text/keyword-extraction-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
