FROM ollama/ollama:latest AS base

ENV OLLAMA_HOST=0.0.0.0
ENV OLLAMA_MODEL=llama3-groq-tool-use:8b
ENV MODEL_PATH=/root/.ollama

EXPOSE 11434

FROM base AS converter

ARG OLLAMA_MODEL=llama3-groq-tool-use:8b
ENV OLLAMA_MODEL=${OLLAMA_MODEL}

RUN /bin/ollama serve & \
    pid=$! && \
    until /bin/ollama list > /dev/null 2>&1; do sleep 1; done && \
    /bin/ollama pull "${OLLAMA_MODEL}" && \
    kill "$pid" && \
    wait "$pid"

FROM base AS full

ARG OLLAMA_MODEL=llama3-groq-tool-use:8b
ENV OLLAMA_MODEL=${OLLAMA_MODEL}
ENV HF_HUB_OFFLINE=1

COPY --from=converter /root/.ollama /root/.ollama

COPY pull-model.sh /pull-model.sh
RUN chmod +x /pull-model.sh

ENTRYPOINT ["/pull-model.sh"]

FROM base AS slim

ARG OLLAMA_MODEL=llama3-groq-tool-use:8b
ENV OLLAMA_MODEL=${OLLAMA_MODEL}
ENV MODEL_VARIANT=slim

COPY pull-model.sh /pull-model.sh
RUN chmod +x /pull-model.sh

ENTRYPOINT ["/pull-model.sh"]
