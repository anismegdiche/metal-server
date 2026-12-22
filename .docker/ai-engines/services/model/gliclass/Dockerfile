FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
# Disable Xet during build/runtime; it can stall silently on some networks and the
# standard HTTP download resumes cleanly.
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

# Base image has curl

# Build context is .docker/ai-engines/services (docker-compose and the server build).
COPY model/gliclass/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

# No external model weights: dependencies and code are identical in both variants.
FROM base AS converter

FROM base AS full

ENV HF_HUB_OFFLINE=1

FROM base AS slim

COPY model_bootstrap.sh /app/model_bootstrap.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
