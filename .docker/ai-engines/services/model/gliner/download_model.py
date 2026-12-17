"""Build-time download of the GLiNER weights + mDeBERTa backbone config/tokenizer into HF_HOME (with retries)."""

import os
import sys
import time

from huggingface_hub import snapshot_download

MODEL_NAME = os.environ["MODEL_NAME"]
MODEL_REVISION = os.environ["MODEL_REVISION"]
BACKBONE_NAME = os.environ.get("BACKBONE_NAME", "microsoft/mdeberta-v3-base")
BACKBONE_REVISION = os.environ["BACKBONE_REVISION"]

DOWNLOADS = [
    # GLiNER checkpoint: gliner_config.json + pytorch_model.bin (skip any ONNX/OpenVINO/TF/Flax exports)
    (
        MODEL_NAME,
        {
            "revision": MODEL_REVISION,
            "ignore_patterns": ["onnx/*", "openvino/*", "*.onnx", "*.h5", "*.msgpack", "*.ot"],
        },
    ),
    # Backbone: only the config and the tokenizer (its own PyTorch/TF/generator weights are never loaded)
    (
        BACKBONE_NAME,
        {
            "revision": BACKBONE_REVISION,
            "allow_patterns": [
                "config.json",
                "spm.model",
                "tokenizer_config.json",
                "special_tokens_map.json",
                "added_tokens.json",
                "tokenizer.json",
            ]
        },
    ),
]

for repo_id, kwargs in DOWNLOADS:
    for attempt in range(1, 9):
        try:
            path = snapshot_download(repo_id, **kwargs)
            print(f"{repo_id} cached at {path}")
            break
        except Exception as e:  # network hiccups: partial files are resumed on the next attempt
            print(f"download of {repo_id} failed (attempt {attempt}): {e}", file=sys.stderr)
            time.sleep(min(30, 5 * attempt))
    else:
        sys.exit(f"could not download {repo_id}")
