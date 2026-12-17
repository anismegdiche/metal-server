FROM metal-ai-engine-base-image:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY image/anonymization/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download the YuNet face detector (opencv_zoo, MIT licence) at build time so the image runs offline.
# Commit-pinned LFS URL + digest: `raw/main` could silently swap the weights.
ARG YUNET_URL=https://media.githubusercontent.com/media/opencv/opencv_zoo/f12e12798e8314f7c074a6656816c048dcc95b7a/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
ARG YUNET_SHA256=8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4
ENV MODEL_PATH=/data/models/yunet/face_detection_yunet_2023mar.onnx
RUN mkdir -p "$(dirname "$MODEL_PATH")" && \
    curl --fail --location --retry 3 -o "$MODEL_PATH" "$YUNET_URL" && \
    echo "${YUNET_SHA256}  ${MODEL_PATH}" | sha256sum -c - && \
    test "$(stat -c %s "$MODEL_PATH")" -gt 100000

# Copy application code
COPY worker_common.py ./worker_common.py
COPY image/anonymization/app.py .

# Fail the build early if the model cannot be loaded
RUN python app.py --load-pipe

HEALTHCHECK --interval=10s --timeout=10s --start-period=15s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/image-anonymization/health || exit 1

# Start the application
EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
