FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Base image has curl

COPY text/keyword-extraction-xx/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download the compressed fastText language-ID model (~1 MB) at build time, used to
# pick YAKE stopwords per text when lang="auto". The URL has no version segment, so pin
# the bytes by digest.
ENV LID_MODEL_PATH=/app/models/lid.176.ftz
ARG LID_SHA256=8f3472cfe8738a7b6099e8e999c3cbfae0dcd15696aac7d7738a8039db603e83
RUN mkdir -p /app/models && \
    curl -fsSL -o ${LID_MODEL_PATH} https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.ftz && \
    echo "${LID_SHA256}  ${LID_MODEL_PATH}" | sha256sum -c -

COPY worker_common.py ./worker_common.py
COPY text/keyword-extraction-xx/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-keyword-extraction-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

