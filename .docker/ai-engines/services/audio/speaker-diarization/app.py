"""
Speaker Diarization Service

FastAPI service answering "who spoke when, and what was said" WITHOUT gated models (no pyannote / HF token):

1. faster-whisper (model-whisper image, `small` int8) transcribes the audio with segment timestamps (+ Silero VAD).
2. A speaker embedding is computed for every segment with SpeechBrain ECAPA-TDNN
   (`speechbrain/spkrec-ecapa-voxceleb`, Apache-2.0); segments shorter than MIN_EMBED_SECONDS are widened
   around their centre so the embedding is not computed on a few hundred milliseconds of audio.
3. Agglomerative clustering (cosine distance, average linkage): exactly `speakers` clusters when given, otherwise
   a distance threshold (CLUSTER_THRESHOLD) capped by `max_speakers`.
4. Consecutive segments of the same speaker are merged. Speakers are named SPEAKER_1..N by first appearance.

input_data: base64 audio (wav / flac / ogg / mp3 via libsndfile like the ASR service, anything else FFmpeg/PyAV
can decode as a fallback). params: {speakers?: int, max_speakers?: int (default 8), language?: ISO 639-1}.
result: {"segments": [{"speaker", "start", "end", "text"}], "speakers": int, "language": str}
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import io
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import soundfile as sf
from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

import worker_common

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    force=True,
)
logger = logging.getLogger(__name__)

TASK_CACHE: Dict[str, Any] = {}

# Set (and pre-downloaded) by the model-whisper image
MODEL_ID = os.getenv("MODEL_ID", "Systran/faster-whisper-small")
MODEL_PATH = os.getenv("MODEL_PATH", "/app/model")
COMPUTE_TYPE = os.getenv("COMPUTE_TYPE", "int8")
# Set (and pre-downloaded) by this image
SPEAKER_MODEL_NAME = os.getenv("SPEAKER_MODEL_NAME", "speechbrain/spkrec-ecapa-voxceleb")
SPEAKER_MODEL_REVISION = os.getenv("SPEAKER_MODEL_REVISION", "0f99f2d0ebe89ac095bcc5903c4dd8f72b367286")
SPEAKER_MODEL_PATH = os.getenv("SPEAKER_MODEL_PATH", "/app/pretrained/spkrec-ecapa-voxceleb")

SAMPLE_RATE = 16000
# Cosine distance under which two clusters are the same speaker (average linkage), when `speakers` is not given.
CLUSTER_THRESHOLD = float(os.getenv("CLUSTER_THRESHOLD", "0.7"))
MIN_EMBED_SECONDS = float(os.getenv("MIN_EMBED_SECONDS", "1.5"))
MAX_AUDIO_SECONDS = float(os.getenv("MAX_AUDIO_SECONDS", "3600"))
MAX_SPEAKERS_LIMIT = int(os.getenv("MAX_SPEAKERS_LIMIT", "32"))
DEFAULT_MAX_SPEAKERS = 8


class DiarizationRequest(BaseModel):
    input_data: Any = Field(..., description="Base64-encoded audio (wav, flac, ogg, mp3, ...)")
    params: Optional[Dict[str, Any]] = None
    # Accepted for symmetry with the older audio services; `params` wins when both are sent.
    parameters: Optional[Dict[str, Any]] = None


class DiarizationResponse(BaseModel):
    result: Any


def load_pipeline() -> Tuple[Any, Any]:
    """Load and cache the faster-whisper model and the ECAPA speaker encoder."""
    cache_key = "speaker-diarization"
    if cache_key not in TASK_CACHE:
        from faster_whisper import WhisperModel
        from speechbrain.inference.speaker import EncoderClassifier
        from speechbrain.utils.fetching import FetchConfig

        logger.info(
            "Loading faster-whisper model (model=%s, path=%s, compute_type=%s)...", MODEL_ID, MODEL_PATH, COMPUTE_TYPE
        )
        if os.path.isfile(os.path.join(MODEL_PATH, "model.bin")):
            whisper = WhisperModel(MODEL_PATH, device="cpu", compute_type=COMPUTE_TYPE)
        else:
            whisper = WhisperModel(MODEL_ID, device="cpu", compute_type=COMPUTE_TYPE, download_root=MODEL_PATH)
        logger.info("Loading speaker encoder (model=%s, path=%s)...", SPEAKER_MODEL_NAME, SPEAKER_MODEL_PATH)
        encoder = EncoderClassifier.from_hparams(
            source=SPEAKER_MODEL_NAME,
            savedir=SPEAKER_MODEL_PATH,
            run_opts={"device": "cpu"},
            fetch_config=FetchConfig(revision=SPEAKER_MODEL_REVISION),
        )
        encoder.eval()
        TASK_CACHE[cache_key] = (whisper, encoder)
        logger.info("Speaker diarization models loaded successfully.")
    return TASK_CACHE[cache_key]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_common.apply_torch_threads()
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load speaker-diarization models")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Speaker Diarization Service",
    description="API for speaker diarization + transcription (faster-whisper + SpeechBrain ECAPA)",
    version="1.0.0",
    lifespan=lifespan,
)

ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "*").split(",")
ALLOWED_ORIGINS = [origin.strip() for origin in ALLOWED_ORIGINS if origin.strip()]
ALLOWED_METHODS = os.getenv("ALLOWED_METHODS", "*").split(",")
ALLOWED_METHODS = [method.strip() for method in ALLOWED_METHODS if method.strip()]
ALLOWED_HEADERS = os.getenv("ALLOWED_HEADERS", "*").split(",")
ALLOWED_HEADERS = [header.strip() for header in ALLOWED_HEADERS if header.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=ALLOWED_METHODS,
    allow_headers=ALLOWED_HEADERS,
)

router = APIRouter(prefix="/audio-speaker-diarization")


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


def _optional_int(params: Dict[str, Any], key: str, default: Optional[int]) -> Optional[int]:
    value = params.get(key)
    if value is None:
        return default
    if isinstance(value, bool) or not isinstance(value, int) or not (1 <= value <= MAX_SPEAKERS_LIMIT):
        raise _bad_request(f"params.{key} must be an integer between 1 and {MAX_SPEAKERS_LIMIT}")
    return value


def parse_params(params: Optional[Dict[str, Any]]) -> Tuple[Optional[int], int, Optional[str]]:
    """Return (speakers, max_speakers, language)."""
    if params is None:
        params = {}
    if not isinstance(params, dict):
        raise _bad_request("params must be an object")
    speakers = _optional_int(params, "speakers", None)
    max_speakers = _optional_int(params, "max_speakers", DEFAULT_MAX_SPEAKERS)
    assert max_speakers is not None
    language = params.get("language")
    if language is None or (isinstance(language, str) and language.strip().lower() in ("", "auto")):
        return speakers, max_speakers, None
    if not isinstance(language, str):
        raise _bad_request("params.language must be an ISO 639-1 code (e.g. \"en\", \"fr\") or \"auto\"")
    from faster_whisper.tokenizer import _LANGUAGE_CODES

    language = language.strip().lower()
    if language not in _LANGUAGE_CODES:
        raise _bad_request(f"params.language '{language}' is not supported by Whisper")
    return speakers, max_speakers, language


def decode_audio(input_data: Any) -> np.ndarray:
    """Base64 audio -> 16 kHz mono float32 (libsndfile like the ASR service, PyAV/FFmpeg fallback)."""
    if not isinstance(input_data, str) or not input_data.strip():
        raise _bad_request("input_data must be a non-empty base64-encoded audio string")
    data = input_data.strip()
    if data.startswith("data:") and "," in data:  # tolerate data URLs
        data = data.split(",", 1)[1]
    try:
        raw = base64.b64decode(data, validate=False)
    except (binascii.Error, ValueError):
        raise _bad_request("input_data is not valid base64")
    if not raw:
        raise _bad_request("input_data is empty")

    try:
        with io.BytesIO(raw) as audio_file:
            audio, sample_rate = sf.read(audio_file, dtype="float32", always_2d=False)
        if audio.ndim > 1:
            audio = np.mean(audio, axis=1)
        if sample_rate != SAMPLE_RATE:
            import librosa

            audio = librosa.resample(audio, orig_sr=sample_rate, target_sr=SAMPLE_RATE)
    except Exception:
        try:
            from faster_whisper.audio import decode_audio as av_decode

            audio = av_decode(io.BytesIO(raw), sampling_rate=SAMPLE_RATE)
        except Exception:
            raise _bad_request("input_data could not be decoded as audio (wav, flac, ogg, mp3, ...)")

    audio = np.asarray(audio, dtype=np.float32)
    if audio.size == 0:
        raise _bad_request("input_data contains no audio samples")
    duration = audio.shape[0] / SAMPLE_RATE
    if duration > MAX_AUDIO_SECONDS:
        raise _bad_request(f"audio is {duration:.0f} s long, the maximum is {MAX_AUDIO_SECONDS:.0f} s")
    return audio


def _embed_segments(encoder: Any, audio: np.ndarray, segments: List[Dict[str, Any]]) -> np.ndarray:
    import torch

    total = audio.shape[0]
    min_len = int(MIN_EMBED_SECONDS * SAMPLE_RATE)
    embeddings = []
    with torch.no_grad():
        for seg in segments:
            start = max(0, int(seg["start"] * SAMPLE_RATE))
            end = min(total, max(start + 1, int(seg["end"] * SAMPLE_RATE)))
            if end - start < min_len:
                centre = (start + end) // 2
                start = max(0, centre - min_len // 2)
                end = min(total, start + min_len)
                start = max(0, end - min_len)
            wav = torch.from_numpy(np.ascontiguousarray(audio[start:end])).unsqueeze(0)
            emb = encoder.encode_batch(wav).reshape(-1).cpu().numpy().astype(np.float64)
            norm = np.linalg.norm(emb)
            embeddings.append(emb / norm if norm > 0 else emb)
    return np.vstack(embeddings)


def _cluster(embeddings: np.ndarray, speakers: Optional[int], max_speakers: int) -> List[int]:
    from sklearn.cluster import AgglomerativeClustering

    n = embeddings.shape[0]
    if n == 1:
        return [0]
    if speakers is not None:
        k = min(speakers, n)
        if k == 1:
            return [0] * n
        return AgglomerativeClustering(n_clusters=k, metric="cosine", linkage="average").fit_predict(embeddings).tolist()
    labels = AgglomerativeClustering(
        n_clusters=None, distance_threshold=CLUSTER_THRESHOLD, metric="cosine", linkage="average"
    ).fit_predict(embeddings)
    if len(set(labels.tolist())) > max_speakers:
        if max_speakers == 1:
            return [0] * n
        labels = AgglomerativeClustering(n_clusters=max_speakers, metric="cosine", linkage="average").fit_predict(
            embeddings
        )
    return labels.tolist()


def diarize(audio: np.ndarray, speakers: Optional[int], max_speakers: int, language: Optional[str]) -> Dict[str, Any]:
    whisper, encoder = load_pipeline()
    segments_iter, info = whisper.transcribe(
        audio,
        language=language,
        beam_size=1,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
        condition_on_previous_text=False,
    )
    segments = [
        {"start": float(s.start), "end": float(s.end), "text": s.text.strip()}
        for s in segments_iter
        if s.text and s.text.strip() and s.end > s.start
    ]
    detected = language or info.language
    if not segments:
        return {"segments": [], "speakers": 0, "language": detected}

    labels = _cluster(_embed_segments(encoder, audio, segments), speakers, max_speakers)

    # SPEAKER_1..N by order of first appearance
    names: Dict[int, str] = {}
    for label in labels:
        if label not in names:
            names[label] = f"SPEAKER_{len(names) + 1}"

    merged: List[Dict[str, Any]] = []
    for seg, label in zip(segments, labels):
        speaker = names[label]
        if merged and merged[-1]["speaker"] == speaker:
            merged[-1]["end"] = seg["end"]
            merged[-1]["text"] = f"{merged[-1]['text']} {seg['text']}".strip()
        else:
            merged.append({"speaker": speaker, "start": seg["start"], "end": seg["end"], "text": seg["text"]})
    for seg in merged:
        seg["start"] = round(seg["start"], 3)
        seg["end"] = round(seg["end"], 3)
    return {"segments": merged, "speakers": len(names), "language": detected}


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=DiarizationResponse)
async def run(request: DiarizationRequest) -> DiarizationResponse:
    """Diarize + transcribe the provided audio."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    params = request.params if request.params is not None else request.parameters
    speakers, max_speakers, language = parse_params(params)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                audio = await asyncio.to_thread(decode_audio, request.input_data)
                result = await asyncio.to_thread(diarize, audio, speakers, max_speakers, language)
                return DiarizationResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing speaker diarization: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing speaker diarization",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Speaker Diarization utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the models and exit")
    args = parser.parse_args()
    worker_common.apply_torch_threads()

    if args.load_pipe:
        try:
            load_pipeline()
            print("Models loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load models: {str(e)}")
            sys.exit(1)
