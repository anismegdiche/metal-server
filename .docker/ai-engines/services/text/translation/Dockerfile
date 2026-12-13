FROM metal-ai-engine-base-text:1.0.0

ENV PYTHONUNBUFFERED=1
ENV HF_HUB_DISABLE_XET=1

WORKDIR /app

COPY text/translation/requirements.txt ./
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Download and convert NLLB to CTranslate2 int8 at build time. The HF cache goes to a
# temp dir deleted in the same RUN, so only the converted model + tokenizer stay in /app/model.
ARG MODEL_NAME=facebook/nllb-200-distilled-600M
ENV MODEL_NAME=${MODEL_NAME}
ENV MODEL_PATH=/app/model
RUN export HF_HOME=/tmp/hf && \
    ct2-transformers-converter --model ${MODEL_NAME} --output_dir ${MODEL_PATH} --quantization int8 --force && \
    python -c "import os; from transformers import AutoTokenizer; AutoTokenizer.from_pretrained(os.environ['MODEL_NAME']).save_pretrained(os.environ['MODEL_PATH']); print('tokenizer saved')" && \
    rm -rf /tmp/hf

# No Hub access at runtime: a wrong path fails loudly instead of downloading
ENV HF_HUB_OFFLINE=1

COPY text/translation/app.py ./
COPY worker_common.py ./worker_common.py

HEALTHCHECK --interval=10s --timeout=10s --start-period=30s --retries=3 \
  CMD curl -f http://127.0.0.1:5000/text-translation/health || exit 1

EXPOSE 5000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]