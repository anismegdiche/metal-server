FROM metal-ai-engine-base-image:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Install Python dependencies
COPY image/anonymization/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Pre-download the YuNet face detector (opencv_zoo, MIT licence) into /data/models.
# Commit-pinned LFS URL + digest: `raw/main` could silently swap the weights.
ARG YUNET_URL=https://media.githubusercontent.com/media/opencv/opencv_zoo/f12e12798e8314f7c074a6656816c048dcc95b7a/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
ARG YUNET_SHA256=8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4
ENV YUNET_URL=${YUNET_URL}
ENV YUNET_SHA256=${YUNET_SHA256}
ENV MODEL_PATH=/data/models/yunet/face_detection_yunet_2023mar.onnx

# Copy application code
COPY worker_common.py ./worker_common.py
COPY image/anonymization/app.py .

HEALTHCHECK --interval=10s --timeout=10s --start-period=15s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/image-anonymization/health || exit 1

# Start the application
EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY image/anonymization/bootstrap.sh /app/model_bootstrap.d/10-download.sh
RUN /app/model_bootstrap.d/10-download.sh
# Fail the build early if the model cannot be loaded
RUN python app.py --load-pipe

FROM base AS full

COPY --from=converter /data/models/yunet /data/models/yunet

FROM base AS slim

# Slim startup downloads the model into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY image/anonymization/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
