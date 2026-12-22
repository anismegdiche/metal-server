"""Download the pinned Hugging Face model into HF_HOME (or a local dir) with retries.

Used by both the `converter` build stage (to bake weights into `full`) and the
`slim` startup entrypoint (to populate the mounted /data/models volume).
Configuration comes from the service Dockerfile environment:
  MODEL_NAME                  repo id (required)
  MODEL_REVISION              pinned commit (optional)
  HF_DOWNLOAD_IGNORE_PATTERNS '|'-separated ignore patterns (optional)
  HF_DOWNLOAD_ALLOW_PATTERNS  '|'-separated allow patterns (optional)
  HF_DOWNLOAD_LOCAL_DIR       target directory (optional; defaults to HF_HOME cache)
  HF_DOWNLOAD_RETRIES         attempt count (default 5)
"""

from __future__ import annotations

import os
import time

from huggingface_hub import snapshot_download


def _patterns(name: str) -> list[str]:
    raw = os.getenv(name, "").strip()
    return [p for p in raw.split("|") if p]


def main() -> None:
    repo_id = os.getenv("MODEL_NAME")
    if not repo_id:
        raise RuntimeError("MODEL_NAME is not set")

    kwargs: dict[str, object] = {"repo_id": repo_id}
    revision = os.getenv("MODEL_REVISION")
    if revision:
        kwargs["revision"] = revision
    ignore = _patterns("HF_DOWNLOAD_IGNORE_PATTERNS")
    if ignore:
        kwargs["ignore_patterns"] = ignore
    allow = _patterns("HF_DOWNLOAD_ALLOW_PATTERNS")
    if allow:
        kwargs["allow_patterns"] = allow
    local_dir = os.getenv("HF_DOWNLOAD_LOCAL_DIR")
    if local_dir:
        kwargs["local_dir"] = local_dir

    attempts = int(os.getenv("HF_DOWNLOAD_RETRIES", "5"))
    for attempt in range(1, attempts + 1):
        try:
            path = snapshot_download(**kwargs)
            print(f"model cached at {path}", flush=True)
            return
        except Exception as exc:
            print(f"download of {repo_id} failed (attempt {attempt}/{attempts}): {exc}", flush=True)
            if attempt == attempts:
                raise
            time.sleep(min(30, 5 * attempt))


if __name__ == "__main__":
    main()
