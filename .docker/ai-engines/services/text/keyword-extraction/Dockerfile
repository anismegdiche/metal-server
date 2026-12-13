FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Base image has curl

COPY text/keyword-extraction/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download the compressed fastText language-ID model (~1 MB) at build time, used to
# pick YAKE stopwords per text when lang="auto".
ENV LID_MODEL_PATH=/app/models/lid.176.ftz
RUN mkdir -p /app/models && \
    curl -fsSL -o ${LID_MODEL_PATH} https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.ftz

COPY worker_common.py ./worker_common.py
COPY text/keyword-extraction/app.py ./

HEALTHCHECK --interval=10s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://127.0.0.1:5000/text-keyword-extraction/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
