"""
Shared Docling helpers for the Metal document services (document-parsing, document-table-extraction).

Copied into the model-docling image (/app/docling_common.py). It builds offline DocumentConverters
(layout + TableFormer + RapidOCR weights pre-downloaded into DOCLING_ARTIFACTS_PATH), detects the
input type from magic bytes and turns docling tables into plain rows.
"""

from __future__ import annotations

import base64
import binascii
import logging
import os
import threading
from io import BytesIO
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

ARTIFACTS_PATH = os.getenv("DOCLING_ARTIFACTS_PATH", "/data/models/docling")
# RapidOCR recognizer language (BCP-47 or PP-OCR code). "latin" covers EN/FR/DE/ES/IT/PT... with accents.
OCR_LANG = os.getenv("DOCLING_OCR_LANG", "latin")
OCR_BACKEND = os.getenv("DOCLING_OCR_BACKEND", "onnxruntime")
# Hard upper bounds (protect the CPU container); requests can only lower them.
MAX_PAGES = int(os.getenv("DOCLING_MAX_PAGES", "100"))
MAX_FILE_SIZE = int(os.getenv("DOCLING_MAX_FILE_SIZE", str(50 * 1024 * 1024)))
NUM_THREADS = int(os.getenv("DOCLING_NUM_THREADS", os.getenv("OMP_NUM_THREADS", "4")))

# (magic bytes prefix, docling stream name)
_MAGIC: List[Tuple[bytes, str, str]] = [
    (b"%PDF-", "input.pdf", "pdf"),
    (b"\x89PNG\r\n\x1a\n", "input.png", "png"),
    (b"\xff\xd8\xff", "input.jpg", "jpeg"),
    (b"II*\x00", "input.tiff", "tiff"),
    (b"MM\x00*", "input.tiff", "tiff"),
]

_CONVERTERS: Dict[bool, Any] = {}
_LOCK = threading.Lock()


class InputError(ValueError):
    """Raised for invalid input data / params (mapped to HTTP 422 by the services)."""


def decode_input(input_data: Any) -> Tuple[bytes, str, str]:
    """Decode base64 input and detect its type. Returns (bytes, stream_name, kind)."""
    if not isinstance(input_data, str) or not input_data.strip():
        raise InputError("input_data must be a non-empty base64 string (PDF, PNG, JPEG or TIFF)")
    data = input_data.strip()
    if data.startswith("data:") and "," in data:
        data = data.split(",", 1)[1]
    try:
        raw = base64.b64decode(data, validate=False)
    except (binascii.Error, ValueError) as e:
        raise InputError(f"input_data is not valid base64: {e}") from e
    if not raw:
        raise InputError("input_data decodes to an empty payload")
    if len(raw) > MAX_FILE_SIZE:
        raise InputError(f"input is too large ({len(raw)} bytes > {MAX_FILE_SIZE})")
    # Some PDFs have leading junk before %PDF- (allowed by the spec within the first 1024 bytes)
    head = raw[:1024]
    for magic, name, kind in _MAGIC:
        if raw.startswith(magic) or (kind == "pdf" and magic in head):
            return raw, name, kind
    raise InputError("unsupported input type: expected a PDF, PNG, JPEG or TIFF (detected from magic bytes)")


def parse_bool(value: Any, name: str, default: bool) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, str) and value.strip().lower() in ("true", "false", "1", "0", "yes", "no"):
        return value.strip().lower() in ("true", "1", "yes")
    raise InputError(f"params.{name} must be a boolean")


def parse_max_pages(value: Any) -> int:
    if value is None:
        return MAX_PAGES
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise InputError("params.max_pages must be a positive integer")
    return min(value, MAX_PAGES)


def _build_converter(do_ocr: bool) -> Any:
    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions, RapidOcrOptions
    from docling.document_converter import DocumentConverter, ImageFormatOption, PdfFormatOption

    opts = PdfPipelineOptions(artifacts_path=ARTIFACTS_PATH)
    opts.accelerator_options = AcceleratorOptions(num_threads=NUM_THREADS, device=AcceleratorDevice.CPU)
    opts.do_table_structure = True
    opts.table_structure_options.do_cell_matching = True
    opts.do_ocr = do_ocr
    opts.ocr_options = RapidOcrOptions(backend=OCR_BACKEND, lang=[OCR_LANG])
    return DocumentConverter(
        allowed_formats=[InputFormat.PDF, InputFormat.IMAGE],
        format_options={
            InputFormat.PDF: PdfFormatOption(pipeline_options=opts),
            InputFormat.IMAGE: ImageFormatOption(pipeline_options=opts),
        },
    )


def get_converter(do_ocr: bool = True) -> Any:
    """Return a cached converter (one per OCR flag) with its models initialized."""
    with _LOCK:
        conv = _CONVERTERS.get(do_ocr)
        if conv is None:
            from docling.datamodel.base_models import InputFormat

            logger.info("Initializing docling converter (ocr=%s, artifacts=%s)...", do_ocr, ARTIFACTS_PATH)
            conv = _build_converter(do_ocr)
            # Load the layout/table/OCR models now instead of on the first request.
            conv.initialize_pipeline(InputFormat.PDF)
            conv.initialize_pipeline(InputFormat.IMAGE)
            _CONVERTERS[do_ocr] = conv
            logger.info("Docling converter ready (ocr=%s).", do_ocr)
        return conv


def load_all() -> None:
    """Load both converters (with and without OCR)."""
    get_converter(True)
    get_converter(False)


def warmup() -> None:
    """Run one tiny conversion so lazy model initialization does not hit the first real request."""
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (400, 120), "white")
    ImageDraw.Draw(img).text((10, 40), "Warmup 123", fill="black")
    buf = BytesIO()
    img.save(buf, format="PNG")
    convert(buf.getvalue(), "warmup.png", do_ocr=True, max_pages=1)


def convert(raw: bytes, name: str, do_ocr: bool, max_pages: int) -> Any:
    """Convert a document and return the DoclingDocument (only the first max_pages pages)."""
    from docling.datamodel.base_models import ConversionStatus, DocumentStream

    conv = get_converter(do_ocr)
    res = conv.convert(
        DocumentStream(name=name, stream=BytesIO(raw)),
        raises_on_error=False,
        page_range=(1, max_pages),
    )
    if res.status not in (ConversionStatus.SUCCESS, ConversionStatus.PARTIAL_SUCCESS):
        msgs = "; ".join(str(getattr(e, "error_message", e)) for e in (res.errors or [])) or str(res.status)
        raise InputError(f"document could not be converted: {msgs}")
    return res.document


def page_count(doc: Any) -> int:
    return len(getattr(doc, "pages", {}) or {})


def _dedupe_columns(names: List[Any]) -> List[str]:
    out: List[str] = []
    seen: set = set()
    for i, n in enumerate(names, 1):
        name = "" if n is None else str(n).strip()
        if not name or name in seen:
            name = f"col_{i}"
            while name in seen:
                name = f"{name}_"
        seen.add(name)
        out.append(name)
    return out


def _cell(value: Any) -> Any:
    if value is None:
        return None
    if hasattr(value, "item"):
        try:
            value = value.item()
        except Exception:
            pass
    if isinstance(value, str):
        return value.strip()
    return value


def table_to_dict(table: Any, doc: Any) -> Optional[Dict[str, Any]]:
    """TableItem -> {page, columns, rows}. The detected header row(s) become the columns;
    when docling found no header, the first row is used."""
    df = table.export_to_dataframe(doc=doc)
    if df is None or df.shape[1] == 0:
        return None
    values = [[_cell(v) for v in row] for row in df.itertuples(index=False, name=None)]
    header = list(df.columns)
    has_header = any(isinstance(c, str) and c.strip() for c in header)
    if not has_header:
        if not values:
            return None
        header, values = values[0], values[1:]
    columns = _dedupe_columns(header)
    rows = [dict(zip(columns, r)) for r in values]
    page = table.prov[0].page_no if getattr(table, "prov", None) else None
    return {"page": page, "columns": columns, "rows": rows}


def extract_tables(doc: Any) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for table in getattr(doc, "tables", []) or []:
        t = table_to_dict(table, doc)
        if t is not None:
            out.append(t)
    return out
