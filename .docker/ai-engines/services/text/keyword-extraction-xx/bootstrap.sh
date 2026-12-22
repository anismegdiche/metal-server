#!/bin/sh
# Download the compressed fastText language-ID model (pinned by digest).
set -eu
mkdir -p "$(dirname "${LID_MODEL_PATH}")"
curl -fsSL -o "${LID_MODEL_PATH}" https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.ftz
echo "${LID_SHA256}  ${LID_MODEL_PATH}" | sha256sum -c -
