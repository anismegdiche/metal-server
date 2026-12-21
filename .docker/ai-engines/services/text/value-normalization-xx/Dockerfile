FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies (no model weights: rule/statistics-based libraries only)
COPY text/value-normalization-xx/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY worker_common.py ./worker_common.py
COPY text/value-normalization-xx/app.py .

# Fail the build if a library can't be imported / warmed up
RUN python app.py --load-pipe

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/text-value-normalization-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
