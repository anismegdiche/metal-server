"""Build-time download of the GLiNER weights + mDeBERTa backbone config/tokenizer into HF_HOME (with retries)."""

import os
import sys
import time
from pathlib import Path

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


def _has_cached_repo(repo_id: str) -> bool:
    """True when a local HF snapshot already contains files for this repo."""
    cache_root = Path(os.environ.get("HF_HOME", os.path.expanduser("~/.cache/huggingface"))) / "hub"
    repo_dir = cache_root / f"models--{repo_id.replace('/', '--')}"
    if not repo_dir.is_dir():
        return False
    for current, _dirnames, filenames in os.walk(repo_dir):
        if filenames:
            return True
    return False

for repo_id, kwargs in DOWNLOADS:
    for attempt in range(1, 9):
        try:
            path = snapshot_download(repo_id, **kwargs)
            print(f"{repo_id} cached at {path}")
            # Make offline resolution work when a loader resolves by repo id without an explicit
            # revision (GLiNER resolves its backbone tokenizer/config by name).
            repo_dir = Path(path).parents[1]  # .../hub/models--org--repo
            refs = repo_dir / "refs"
            refs.mkdir(parents=True, exist_ok=True)
            rev = kwargs.get("revision") or Path(path).name
            (refs / "main").write_text(rev)
            break
        except Exception as e:  # network hiccups: partial files are resumed on the next attempt
            print(f"download of {repo_id} failed (attempt {attempt}): {e}", file=sys.stderr)
            time.sleep(min(30, 5 * attempt))
    else:
        sys.exit(f"could not download {repo_id}")
