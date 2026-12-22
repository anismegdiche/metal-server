# ---------------------------------------------------------------------------
# Stage 1: compile libpostal (MIT) and build the `postal` wheel.
# Build tools stay in this stage only; the data sets are downloaded by the
# converter stage (full) or at container startup (slim) into /data/models.
# ---------------------------------------------------------------------------
FROM python:3.11-slim-bookworm AS builder

ARG LIBPOSTAL_REF=master
ENV LIBPOSTAL_PREFIX=/opt/libpostal
ENV LIBPOSTAL_DATA=/data/models/libpostal-data

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    build-essential autoconf automake libtool pkg-config git curl ca-certificates && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

WORKDIR /build
RUN git clone --depth 1 --branch ${LIBPOSTAL_REF} https://github.com/openvenues/libpostal.git

WORKDIR /build/libpostal
# SSE2 is only available on x86_64; disable it elsewhere (e.g. arm64).
RUN ./bootstrap.sh && \
    if [ "$(uname -m)" = "x86_64" ]; then SSE=""; else SSE="--disable-sse2"; fi && \
    ./configure --prefix=${LIBPOSTAL_PREFIX} --datadir=${LIBPOSTAL_DATA} ${SSE} && \
    make -j"$(nproc)" && \
    make install && \
    find ${LIBPOSTAL_DATA} -name "*.tar.gz" -delete && \
    test -d ${LIBPOSTAL_DATA}/libpostal/address_parser && \
    du -sh ${LIBPOSTAL_DATA} ${LIBPOSTAL_PREFIX}

# Build the Python binding against the freshly installed library
RUN CFLAGS="-I${LIBPOSTAL_PREFIX}/include" LDFLAGS="-L${LIBPOSTAL_PREFIX}/lib" \
    pip wheel --no-cache-dir --no-deps -w /wheels "postal>=1.1.10,<2.0.0"

# ---------------------------------------------------------------------------
# Runtime service
# ---------------------------------------------------------------------------
FROM metal-ai-engine-base-text:1.0.0 AS base

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1
ENV LIBPOSTAL_DATA=/data/models/libpostal-data

WORKDIR /app

# libpostal shared library + download tool (data path compiled into the library)
COPY --from=builder /opt/libpostal/lib/ /opt/libpostal/lib/
COPY --from=builder /opt/libpostal/bin/libpostal_data /usr/local/bin/libpostal_data
RUN rm -f /opt/libpostal/lib/*.a /opt/libpostal/lib/*.la && \
    echo "/opt/libpostal/lib" > /etc/ld.so.conf.d/libpostal.conf && ldconfig

COPY --from=builder /wheels /wheels
COPY text/address-parsing-xx/requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir /wheels/*.whl -r requirements.txt && \
    rm -rf /wheels

# Copy application code
COPY worker_common.py ./worker_common.py
COPY text/address-parsing-xx/app.py .

HEALTHCHECK --interval=10s --timeout=10s --start-period=60s --retries=3 \
    CMD curl --fail http://127.0.0.1:5000/text-address-parsing-xx/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]

FROM base AS converter

COPY text/address-parsing-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
RUN /app/model_bootstrap.d/10-download.sh
# Fail the build if the binding or the data can't be loaded
RUN python app.py --load-pipe

FROM base AS full

COPY --from=converter /data/models/libpostal-data /data/models/libpostal-data

FROM base AS slim

# Slim startup downloads the libpostal data sets into the mounted /data/models volume.
COPY model_bootstrap.sh /app/model_bootstrap.sh
COPY text/address-parsing-xx/bootstrap.sh /app/model_bootstrap.d/10-download.sh
ENTRYPOINT ["/app/model_bootstrap.sh"]
