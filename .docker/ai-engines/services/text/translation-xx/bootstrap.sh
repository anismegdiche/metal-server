#!/bin/sh
# Download M2M100 into a temp HF cache and convert it to CTranslate2 int8 in MODEL_PATH.
set -eu
export HF_HOME=/tmp/hf
ok=0
for attempt in 1 2 3 4 5; do
    if python -c "import os; from huggingface_hub import snapshot_download; p=snapshot_download(os.environ['MODEL_NAME'], revision=os.environ['MODEL_REVISION'], local_dir='/tmp/m2m100', local_dir_use_symlinks=False, resume_download=True); print('model cached at', p)"; then
        ok=1
        break
    fi
    echo "snapshot_download failed (attempt $attempt), retrying in 15s..."
    sleep 15
done
test "$ok" = "1"
ct2-transformers-converter --model /tmp/m2m100 --output_dir "${MODEL_PATH}" --quantization int8 --force
python -c "import os; from transformers import M2M100Tokenizer; M2M100Tokenizer.from_pretrained('/tmp/m2m100').save_pretrained(os.environ['MODEL_PATH']); print('tokenizer saved')"
rm -rf /tmp/hf /tmp/m2m100
