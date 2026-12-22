#!/bin/sh
# Download GLiNER weights + mDeBERTa backbone config/tokenizer into /data/models.
set -eu
python /app/download_model.py
