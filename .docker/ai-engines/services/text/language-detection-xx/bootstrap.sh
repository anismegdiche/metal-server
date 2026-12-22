#!/bin/sh
# Download the fastText lid.176 model (pinned by digest).
set -eu
mkdir -p "$(dirname "${MODEL_PATH}")"
wget -q -O "${MODEL_PATH}" https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.bin
echo "${LID_SHA256}  ${MODEL_PATH}" | sha256sum -c -
