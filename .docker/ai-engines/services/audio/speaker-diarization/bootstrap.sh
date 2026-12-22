#!/bin/sh
# Download the SpeechBrain ECAPA speaker-embedding model into /data/models.
set -eu
python -c "import os; from speechbrain.inference.speaker import EncoderClassifier; from speechbrain.utils.fetching import FetchConfig; EncoderClassifier.from_hparams(source=os.environ['SPEAKER_MODEL_NAME'], savedir=os.environ['SPEAKER_MODEL_PATH'], run_opts={'device': 'cpu'}, fetch_config=FetchConfig(revision=os.environ['SPEAKER_MODEL_REVISION'])); print('speaker model cached at', os.environ['SPEAKER_MODEL_PATH'])"
