#!/usr/bin/env bash
set -euo pipefail

MODEL_PATH="${MODEL_PATH:-${MODEL_DIR:-/models}/${MODEL_FILE:-Llama-3-Groq-8B-Tool-Use-Q4_K_M.gguf}}"

if [ ! -f "${MODEL_PATH}" ]; then
    if [ "${MODEL_VARIANT:-}" = "slim" ] || [ "${HF_HUB_OFFLINE:-}" = "1" ]; then
        echo "Model not found at ${MODEL_PATH}. For slim builds mount the model file at MODEL_PATH (or ${MODEL_DIR:-/models}). For full builds the model must be baked into the image." >&2
        exit 1
    fi

    echo "Model not found locally. Downloading ${MODEL_FILE} from ${MODEL_REPO}..."
    command -v hf >/dev/null 2>&1 || { echo "hf CLI not available to download model." >&2; exit 1; }
    hf download "${MODEL_REPO}" \
        --include "${MODEL_FILE}" \
        --local-dir "${MODEL_DIR:-/models}"
else
    echo "Model already present at ${MODEL_PATH}, skipping download."
fi

echo "Starting llama-server..."
exec /app/bin/llama-server \
    -m "${MODEL_PATH}" \
    -c "${CTX_SIZE:-4096}" \
    -t "${THREADS:-6}" \
    --jinja \
    --host 0.0.0.0 \
    --port "${PORT:-8080}"
