#!/bin/sh
# Download the YuNet face detector (opencv_zoo, MIT licence), pinned by commit + digest.
set -eu
mkdir -p "$(dirname "${MODEL_PATH}")"
curl --fail --location --retry 3 -o "${MODEL_PATH}" "${YUNET_URL}"
echo "${YUNET_SHA256}  ${MODEL_PATH}" | sha256sum -c -
test "$(stat -c %s "${MODEL_PATH}")" -gt 100000
