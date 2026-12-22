#!/bin/sh
# Download the libpostal parser data sets into LIBPOSTAL_DATA (/data/models/libpostal-data).
set -eu
mkdir -p "${LIBPOSTAL_DATA}"
libpostal_data download all "${LIBPOSTAL_DATA}"
test -d "${LIBPOSTAL_DATA}/libpostal/address_parser"
