#!/bin/sh
# Slim variant entrypoint: download the required model(s) into the mounted
# /data/models directory, then run the service command.
# Full images bake the models into the image and never run this script.
set -eu

if [ "${MODEL_BOOTSTRAP_HF:-0}" = "1" ]; then
    echo "[model-bootstrap] downloading ${MODEL_NAME:-model} into ${HF_HOME:-/data/models}"
    python /app/download_hf_model.py
fi

if [ -d /app/model_bootstrap.d ]; then
    for script in /app/model_bootstrap.d/*.sh; do
        [ -f "$script" ] || continue
        echo "[model-bootstrap] running $(basename "$script")"
        /bin/sh "$script"
    done
fi

exec "$@"
