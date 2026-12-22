#!/bin/sh
# Populate the mounted /data/models/tessdata with the tesseract language data
# shipped by the OS package (tesseract-ocr-all), unless the volume already has data.
set -eu
mkdir -p "${TESSDATA_PREFIX}"
if [ -z "$(ls -A "${TESSDATA_PREFIX}")" ]; then
    cp -a /usr/share/tesseract-ocr/5/tessdata/. "${TESSDATA_PREFIX}/"
fi
