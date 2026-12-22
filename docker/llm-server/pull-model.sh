#!/bin/sh
set -eu

MODEL_PATH="${MODEL_PATH:-/root/.ollama}"
MODEL_NAME="${OLLAMA_MODEL:-llama3-groq-tool-use:8b}"

ollama serve &
OLLAMA_PID=$!

echo "Waiting for Ollama..."
until ollama list > /dev/null 2>&1; do
    sleep 1
done

MODEL_PRESENT=0
if ollama list 2>/dev/null | grep -q "${MODEL_NAME}"; then
    MODEL_PRESENT=1
fi

if [ "$MODEL_PRESENT" -eq 0 ]; then
    if [ "${MODEL_VARIANT:-}" = "slim" ]; then
        echo "Model '${MODEL_NAME}' not found in the mounted Ollama store at ${MODEL_PATH}. Mount a populated model store (or use VARIANT=full to bake it into the image)." >&2
        kill "$OLLAMA_PID" 2>/dev/null || true
        exit 1
    fi

    if [ "${HF_HUB_OFFLINE:-}" = "1" ]; then
        echo "Model '${MODEL_NAME}' is not available locally and HF_HUB_OFFLINE=1. Full images must include the pulled model at build time." >&2
        kill "$OLLAMA_PID" 2>/dev/null || true
        exit 1
    fi

    echo "Pulling ${MODEL_NAME}..."
    ollama pull "${MODEL_NAME}"
    echo "Done."
fi

wait "$OLLAMA_PID"
