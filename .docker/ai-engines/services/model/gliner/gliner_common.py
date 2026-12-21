"""
Shared GLiNER helpers for the Metal AI Engine services built FROM metal-ai-engine-model-gliner
(text-pii-detection-xx, text-entity-extraction-xx, data-column-type-detection).

Each service Dockerfile copies this file next to its app.py.
"""

from __future__ import annotations

import ipaddress
import logging
import os
import re
import threading
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

logger = logging.getLogger(__name__)

# Set (and pre-downloaded) by the model-gliner image
MODEL_NAME = os.getenv("MODEL_NAME", "urchade/gliner_multi_pii-v1")
MODEL_REVISION = os.getenv("MODEL_REVISION", "1fcf13e85f4eef5394e1fcd406cf2ca9ea82351d")
# GLiNER truncates inputs at max_len=384 *GLiNER tokens* (words + each punctuation sign), and the
# mDeBERTa encoder sees label prompts + subwords on top of that: chunk at 200 whitespace words.
MAX_CHUNK_WORDS = int(os.getenv("MAX_CHUNK_WORDS", "200"))
# The checkpoint was trained with at most 25 entity types per prompt.
MAX_LABELS = int(os.getenv("MAX_LABELS", "25"))

_MODEL: Any = None
_MODEL_LOCK = threading.Lock()


def load_model() -> Any:
    """Load and cache the GLiNER model (CPU)."""
    global _MODEL
    if _MODEL is None:
        with _MODEL_LOCK:
            if _MODEL is None:
                from gliner import GLiNER

                logger.info("Loading GLiNER model (model=%s)...", MODEL_NAME)
                model = GLiNER.from_pretrained(MODEL_NAME, revision=MODEL_REVISION, map_location="cpu")
                model.eval()
                _MODEL = model
                logger.info("GLiNER model loaded")
    return _MODEL


# ------------------------
# Labels
# ------------------------


def normalize_labels(labels: Optional[Iterable[Any]]) -> List[str]:
    """Strip, drop empty and de-duplicate (case-insensitive) labels, keeping the first spelling."""
    out: List[str] = []
    seen = set()
    for label in labels or []:
        if not isinstance(label, str):
            raise ValueError("labels must be strings")
        text = " ".join(label.split())
        key = text.lower()
        if text and key not in seen:
            seen.add(key)
            out.append(text)
    if len(out) > MAX_LABELS:
        raise ValueError(f"at most {MAX_LABELS} labels are supported (got {len(out)})")
    return out


def label_to_upper_snake(label: str) -> str:
    return re.sub(r"\W+", "_", label).strip("_").upper() or "ENTITY"


def label_to_lower_snake(label: str) -> str:
    return re.sub(r"\W+", "_", label).strip("_").lower() or "entity"


# ------------------------
# Chunking (long texts)
# ------------------------

_WORD_RE = re.compile(r"\S+")
_SENTENCE_END_RE = re.compile(r"[.!?…;:]['\")\]»”]*$")


def chunk_text(text: str, max_words: int = MAX_CHUNK_WORDS) -> List[Tuple[int, str]]:
    """Split `text` into (char_offset, chunk) pieces of at most `max_words` whitespace words.

    Chunks end on a sentence boundary (word ending with . ! ? ... ; : or followed by a newline)
    when one exists in the window, otherwise on a word boundary.
    """
    words = [(m.start(), m.end()) for m in _WORD_RE.finditer(text)]
    if not words:
        return []
    if len(words) <= max_words:
        start, end = words[0][0], words[-1][1]
        return [(start, text[start:end])]

    chunks: List[Tuple[int, str]] = []
    i = 0
    n = len(words)
    while i < n:
        j_max = min(i + max_words, n)
        cut = j_max
        if j_max < n:
            # last sentence boundary within the window (keep at least half a window)
            for j in range(j_max - 1, i + max_words // 2 - 1, -1):
                w_start, w_end = words[j]
                if _SENTENCE_END_RE.search(text[w_start:w_end]) or "\n" in text[w_end : words[j + 1][0]]:
                    cut = j + 1
                    break
        start, end = words[i][0], words[cut - 1][1]
        chunks.append((start, text[start:end]))
        i = cut
    return chunks


# ------------------------
# GLiNER inference
# ------------------------


def predict(
    texts: Sequence[str],
    labels: List[str],
    threshold: float,
    batch_size: int = 8,
) -> List[List[Dict[str, Any]]]:
    """Run GLiNER on every text (chunked), returning entities with offsets in the original text."""
    pieces: List[Tuple[int, int, str]] = []  # (text index, char offset, chunk)
    for idx, text in enumerate(texts):
        for offset, chunk in chunk_text(text or ""):
            pieces.append((idx, offset, chunk))

    results: List[List[Dict[str, Any]]] = [[] for _ in texts]
    if not pieces or not labels:
        return results

    # Sort by length to reduce padding inside each batch
    order = sorted(range(len(pieces)), key=lambda k: len(pieces[k][2]))
    model = load_model()
    raw = model.inference(
        [pieces[k][2] for k in order],
        labels,
        flat_ner=True,
        threshold=threshold,
        multi_label=False,
        batch_size=max(1, batch_size),
    )
    for k, entities in zip(order, raw):
        idx, offset, _ = pieces[k]
        text = texts[idx]
        for ent in entities:
            start = int(ent["start"]) + offset
            end = int(ent["end"]) + offset
            results[idx].append(
                {
                    "label": str(ent["label"]),
                    "text": text[start:end],
                    "start": start,
                    "end": end,
                    "score": round(float(ent["score"]), 4),
                    "source": "model",
                }
            )
    return results


# ------------------------
# Deterministic validators
# ------------------------

EMAIL_RE = re.compile(r"(?<![\w.%+-])[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}(?![\w-])")
URL_RE = re.compile(r"^(?:(?:https?|ftp)://[^\s/$.?#][^\s]*|www\.[^\s.]+\.[^\s]{2,})$", re.IGNORECASE)
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE)
IBAN_RE = re.compile(r"(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?(?![A-Za-z0-9])")
CARD_RE = re.compile(r"(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])")
IPV4_RE = re.compile(r"(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\.?\d)")
IPV6_RE = re.compile(r"(?<![\w:])(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}(?![\w:])")
PHONE_RES = [
    # international: +33 6 12 34 56 78, 0033 6..., +1 (555) 123-4567, +44 (0)20 7946 0958
    re.compile(r"(?<![\w+])(?:\+|00)[1-9]\d{0,2}[ .-]?(?:\(0\)[ .-]?)?\(?\d{1,4}\)?(?:[ .-]?\d{2,4}){2,5}(?!\d)"),
    # French national: 06 12 34 56 78, 01.23.45.67.89, 0612345678
    re.compile(r"(?<![\w+])0[1-9](?:[ .-]?\d{2}){4}(?!\d)"),
    # North American national: (555) 123-4567, 555-123-4567, 555.123.4567
    re.compile(r"(?<![\w+])(?:\(\d{3}\)[ .-]?|\d{3}[.-])\d{3}[.-]\d{4}(?!\d)"),
]

# IIN prefixes of the main card networks (Visa, Mastercard, Amex, Discover, JCB, Diners, UnionPay, Maestro)
_CARD_PREFIX_RE = re.compile(r"^(?:4|5[1-5]|2[2-7]|3[47]|6011|64[4-9]|65|35|30[0-5]|36|38|62|5[06-9]|6[37])")


def luhn_ok(digits: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(digits)):
        d = ord(ch) - 48
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def is_credit_card(value: str) -> bool:
    if not re.fullmatch(r"\d(?:[ -]?\d){12,18}", value):
        return False
    digits = re.sub(r"\D", "", value)
    return 13 <= len(digits) <= 19 and bool(_CARD_PREFIX_RE.match(digits)) and luhn_ok(digits)


def iban_ok(value: str) -> bool:
    iban = value.replace(" ", "").upper()
    if not re.fullmatch(r"[A-Z]{2}\d{2}[A-Z0-9]{11,30}", iban):
        return False
    rearranged = iban[4:] + iban[:4]
    numeric = "".join(str(int(ch, 36)) for ch in rearranged)
    return int(numeric) % 97 == 1


def is_email(value: str) -> bool:
    return EMAIL_RE.fullmatch(value) is not None


def is_url(value: str) -> bool:
    return URL_RE.match(value) is not None


def is_uuid(value: str) -> bool:
    return UUID_RE.match(value) is not None


def is_ipv4(value: str) -> bool:
    try:
        return isinstance(ipaddress.ip_address(value), ipaddress.IPv4Address) and value.count(".") == 3
    except ValueError:
        return False


def is_ipv6(value: str) -> bool:
    if ":" not in value:
        return False
    try:
        return isinstance(ipaddress.ip_address(value), ipaddress.IPv6Address)
    except ValueError:
        return False


def is_phone(value: str) -> bool:
    if not any(r.fullmatch(value) for r in PHONE_RES):
        return False
    return 8 <= len(re.sub(r"\D", "", value)) <= 15


# ------------------------
# Pattern detection inside free text (PII)
# ------------------------

# Requested label (lower case) -> deterministic detector kind
PATTERN_LABEL_ALIASES: Dict[str, str] = {
    "email": "email",
    "email address": "email",
    "e-mail": "email",
    "e-mail address": "email",
    "courriel": "email",
    "adresse email": "email",
    "adresse e-mail": "email",
    "iban": "iban",
    "iban number": "iban",
    "bank account number": "iban",
    "credit card number": "credit_card",
    "credit card": "credit_card",
    "card number": "credit_card",
    "numéro de carte bancaire": "credit_card",
    "ip address": "ip",
    "ip": "ip",
    "adresse ip": "ip",
    "phone number": "phone",
    "phone": "phone",
    "telephone number": "phone",
    "mobile phone number": "phone",
    "numéro de téléphone": "phone",
}

# Score given to validated matches (checksums are near-certain)
PATTERN_SCORES = {"email": 0.99, "iban": 1.0, "credit_card": 1.0, "ip": 0.99, "phone": 0.9}


def _pattern_matches(text: str, kind: str) -> Iterable[Tuple[int, int]]:
    if kind == "email":
        for m in EMAIL_RE.finditer(text):
            yield m.start(), m.end()
    elif kind == "iban":
        for m in IBAN_RE.finditer(text):
            if iban_ok(m.group(0)):
                yield m.start(), m.end()
    elif kind == "credit_card":
        for m in CARD_RE.finditer(text):
            if is_credit_card(m.group(0)):
                yield m.start(), m.end()
    elif kind == "ip":
        for m in IPV4_RE.finditer(text):
            if is_ipv4(m.group(0)):
                yield m.start(), m.end()
        for m in IPV6_RE.finditer(text):
            if is_ipv6(m.group(0)):
                yield m.start(), m.end()
    elif kind == "phone":
        for regex in PHONE_RES:
            for m in regex.finditer(text):
                if 8 <= len(re.sub(r"\D", "", m.group(0))) <= 15:
                    yield m.start(), m.end()


def detect_patterns(text: str, labels: List[str]) -> List[Dict[str, Any]]:
    """Regex + checksum detections for the requested labels that have a deterministic detector.

    The entity label is the caller's own label string (e.g. "email address" if that was requested).
    """
    found: List[Dict[str, Any]] = []
    done = set()
    for label in labels:
        kind = PATTERN_LABEL_ALIASES.get(label.lower())
        if not kind or kind in done:
            continue
        done.add(kind)
        for start, end in _pattern_matches(text, kind):
            found.append(
                {
                    "label": label,
                    "text": text[start:end],
                    "start": start,
                    "end": end,
                    "score": PATTERN_SCORES[kind],
                    "source": "pattern",
                }
            )
    return found


def resolve_overlaps(entities: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Keep non-overlapping spans: higher score first, then longer span. Result sorted by start."""
    ranked = sorted(entities, key=lambda e: (-e["score"], -(e["end"] - e["start"]), e["start"]))
    kept: List[Dict[str, Any]] = []
    for ent in ranked:
        if ent["end"] <= ent["start"]:
            continue
        if all(ent["end"] <= k["start"] or ent["start"] >= k["end"] for k in kept):
            kept.append(ent)
    kept.sort(key=lambda e: (e["start"], e["end"]))
    return kept


def public_entity(ent: Dict[str, Any]) -> Dict[str, Any]:
    return {k: ent[k] for k in ("label", "text", "start", "end", "score")}


def mask_text(text: str, entities: List[Dict[str, Any]]) -> str:
    """Replace each (non-overlapping) entity span with [LABEL_IN_UPPER_SNAKE]."""
    out = text
    for ent in sorted(entities, key=lambda e: e["start"], reverse=True):
        out = out[: ent["start"]] + f"[{label_to_upper_snake(ent['label'])}]" + out[ent["end"] :]
    return out
