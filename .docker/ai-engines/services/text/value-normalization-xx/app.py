"""
Value Normalization Service

FastAPI service turning messy text values into typed values (no neural model):
  - date     : dateparser (BSD-3)   - multilingual absolute + relative dates ("next tuesday", "il y a 3 jours")
  - amount   : price-parser (BSD-3) - amount + currency, mapped to ISO 4217
  - number   : text2num (MIT) for numbers in words (FR/EN/ES/DE/IT/PT/NL) + locale-aware separators/suffixes
  - quantity : quantulum3 (MIT)     - value + unit (English unit names; common FR/DE/ES/IT/PT unit words are
                                      translated before parsing)

Request:  {"input_data": str | list[str], "params": {"type": "date"|"amount"|"number"|"quantity", "lang"?, "date_order"?,
           "currency"?, "timezone"?}}
Response: {"result": [object | null, ...]}  (aligned with the input order)
"""

from __future__ import annotations

import asyncio
import datetime as dt
import logging
import math
import os
import re
import warnings
from contextlib import asynccontextmanager
from typing import Any, Callable, Dict, List, Optional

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
warnings.filterwarnings("ignore")

TASK_CACHE: Dict[str, Any] = {}
MAX_INPUT_CHARS = int(os.getenv("MAX_INPUT_CHARS", "500"))

VALUE_TYPES = ("date", "amount", "number", "quantity")
DATE_ORDERS = ("DMY", "MDY", "YMD")
_LANG_RE = re.compile(r"^[a-z]{2}$")
_CURRENCY_RE = re.compile(r"^[A-Za-z]{3}$")

# Languages writing the decimal separator as a comma ("12,5")
COMMA_DECIMAL_LANGS = {
    "fr", "de", "es", "it", "pt", "nl", "ru", "pl", "sv", "da", "nb", "no", "fi", "cs", "sk", "tr", "ro", "hu",
    "el", "bg", "uk", "hr", "sl", "sr", "lt", "lv", "et", "id", "vi", "ca", "eu", "gl", "be", "kk", "az",
}
# Languages supported by text2num (numbers in words)
WORD_NUMBER_LANGS = ["en", "fr", "es", "de", "it", "pt", "nl"]

MULTIPLIERS = {
    "k": 1e3, "thousand": 1e3, "thousands": 1e3, "mille": 1e3, "milliers": 1e3, "millier": 1e3, "tausend": 1e3,
    "mil": 1e3,
    "m": 1e6, "mn": 1e6, "mm": 1e6, "mio": 1e6, "million": 1e6, "millions": 1e6, "millionen": 1e6, "millón": 1e6,
    "millones": 1e6, "milione": 1e6, "milioni": 1e6, "milhão": 1e6, "milhões": 1e6,
    "b": 1e9, "bn": 1e9, "md": 1e9, "mds": 1e9, "mrd": 1e9, "mrds": 1e9, "billion": 1e9, "billions": 1e9,
    "milliard": 1e9, "milliards": 1e9, "milliarde": 1e9, "milliarden": 1e9,
}
_MULTIPLIER_RE = re.compile(
    r"^\s*(" + "|".join(sorted((re.escape(k) for k in MULTIPLIERS), key=len, reverse=True)) + r")\.?(?![^\W\d_])",
    re.IGNORECASE,
)
# Digits with "." / "," separators; space/apostrophe grouping only before groups of exactly 3 digits ("1 234 567")
_NUMBER_RE = re.compile(r"[-+−]?\s?\d+(?:[.,]\d+|['’    ]\d{3}(?!\d))*")

# Currency symbols / words → ISO 4217
CURRENCY_MAP = {
    "€": "EUR", "eur": "EUR", "euro": "EUR", "euros": "EUR", "eu": "EUR",
    "$": "USD", "us$": "USD", "usd": "USD", "dollar": "USD", "dollars": "USD", "u$s": "USD", "$us": "USD",
    "us dollar": "USD", "us dollars": "USD",
    "£": "GBP", "gbp": "GBP", "pound": "GBP", "pounds": "GBP", "livre": "GBP", "livres": "GBP",
    "¥": "JPY", "jp¥": "JPY", "yen": "JPY", "円": "JPY", "cn¥": "CNY", "元": "CNY", "rmb": "CNY", "yuan": "CNY",
    "₹": "INR", "rs": "INR", "rs.": "INR", "rupee": "INR", "rupees": "INR",
    "chf": "CHF", "fr.": "CHF", "sfr": "CHF", "sfr.": "CHF", "franc suisse": "CHF", "francs suisses": "CHF",
    "c$": "CAD", "ca$": "CAD", "can$": "CAD", "a$": "AUD", "au$": "AUD", "nz$": "NZD", "hk$": "HKD", "s$": "SGD",
    "r$": "BRL", "₽": "RUB", "руб": "RUB", "руб.": "RUB", "₺": "TRY", "tl": "TRY", "₩": "KRW", "₪": "ILS",
    "zł": "PLN", "zl": "PLN", "kč": "CZK", "kr": "SEK", "kr.": "DKK", "₴": "UAH", "₫": "VND", "฿": "THB",
    "₱": "PHP", "₦": "NGN", "r": "ZAR", "mad": "MAD", "dh": "MAD", "dhs": "MAD", "د.م.": "MAD", "dt": "TND",
    "fcfa": "XOF", "cfa": "XOF",
}

# Unit words (FR/DE/ES/IT/PT) → English, applied before quantulum3 (English only)
UNIT_TRANSLATIONS = {
    r"kilom[eè]tres?|kilometros?|kilómetros?|quil[oô]metros?|chilometri|chilometro": "kilometres",
    r"centim[eè]tres?|zentimeter|cent[ií]metros?|centimetri|centimetro": "centimetres",
    r"millim[eè]tres?|millimeter|mil[ií]metros?|millimetri|millimetro": "millimetres",
    r"m[eè]tres?|metros?|metri|metro": "metres",
    r"kilogrammes?|kilogramm|kilogramos?|kilogrammi|kilogrammo|quilogramas?|quilos?|kilos": "kilograms",
    r"grammes?|gramm|gramos?|grammi|grammo|gramas?": "grams",
    r"tonnes?|toneladas?|tonnellate|tonnellata": "tonnes",
    r"millilitres?|milliliter|mililitros?|millilitri": "millilitres",
    r"centilitres?|centilitros?": "centilitres",
    r"litres?|liter|litros?|litri|litro": "litres",
    r"heures?|stunden?|horas?|ore|ora": "hours",
    r"secondes?|sekunden?|segundos?|secondi|secondo": "seconds",
    r"minuten|minutos?|minuti": "minutes",
    r"jours?|tage?|d[ií]as?|giorni|giorno": "days",
    r"semaines?|wochen?|semanas?|settimane|settimana": "weeks",
    r"mois|monate?|meses|mes|mesi|mese": "months",
    r"ann[ée]es?|ans?|jahre?|años?|anni|anno|anos?": "years",
    r"degr[ée]s?\s+celsius|grad\s+celsius|grados?\s+celsius|gradi\s+celsius|graus?\s+celsius": "degrees Celsius",
    r"pour\s?cents?|prozent|por\s?ciento|per\s?cento|por\s?cento": "percent",
}
# Only translated right after a number ("5 mètres", "3 ans") so English words ("an hour") are left untouched
_UNIT_TRANSLATION_RES = [
    (re.compile(rf"(\d\s*)(?:{p})(?![^\W\d_])", re.IGNORECASE), rf"\g<1>{en}") for p, en in UNIT_TRANSLATIONS.items()
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.to_thread(load_pipeline)
    except Exception:
        logger.exception("Failed to load value-normalization-xx libraries")
    else:
        app.state.ready = True
    yield


app = FastAPI(
    title="Value Normalization Service",
    description="API normalizing messy dates, amounts, numbers and quantities into typed values",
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

router = APIRouter(prefix="/text-value-normalization-xx")


class NormalizationRequest(BaseModel):
    input_data: Any = Field(..., description="Value or list of values")
    params: Optional[Dict[str, Any]] = None


class NormalizationResponse(BaseModel):
    result: Any


def load_pipeline() -> Any:
    """Import the libraries and warm them up (dateparser locale data, quantulum3 unit tables)."""
    if "libs" not in TASK_CACHE:
        logger.info("Loading value-normalization-xx libraries...")
        import dateparser  # noqa: F401
        from dateparser.date import DateDataParser
        from dateparser.search import search_dates
        from price_parser import Price
        from quantulum3 import parser as quantulum_parser
        from text_to_num import alpha2digit

        TASK_CACHE["libs"] = {
            "DateDataParser": DateDataParser,
            "search_dates": search_dates,
            "Price": Price,
            "quantulum": quantulum_parser,
            "alpha2digit": alpha2digit,
        }
        DateDataParser(languages=["en", "fr"]).get_date_data("3 mars 2025")
        quantulum_parser.parse("5 kg")
        alpha2digit("trois mille", "fr")
        Price.fromstring("12,50 €")
        logger.info("Value-normalization libraries loaded successfully.")
    return TASK_CACHE["libs"]


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


# --------------------------------------------------------------------------------------------------
# Numbers
# --------------------------------------------------------------------------------------------------


def _words_to_digits(text: str, lang: Optional[str]) -> str:
    """Replace numbers written in words by digits (text2num) when the text has no digits at all
    ("trois mille" → "3000"; "2,5 millions" keeps its digits and is handled by the multipliers).
    Without lang, try the supported languages."""
    if re.search(r"\d", text) or not re.search(r"[^\W\d_]", text):
        return text
    alpha2digit = load_pipeline()["alpha2digit"]
    langs = [lang] if lang in WORD_NUMBER_LANGS else ([] if lang else WORD_NUMBER_LANGS)
    for candidate in langs:
        try:
            converted = alpha2digit(text, candidate)
        except Exception:
            continue
        if converted != text and re.search(r"\d", converted):
            return converted
    return text


def _token_to_float(token: str, lang: Optional[str]) -> Optional[float]:
    """Convert a numeric token with grouping/decimal separators ("1 234,56", "1,234.56", "1.234") to float."""
    sign = -1.0 if token.strip().startswith(("-", "−")) else 1.0
    tok = re.sub(r"[-+−\s   '’]", "", token)
    if not tok:
        return None
    comma_decimal = lang in COMMA_DECIMAL_LANGS
    if "." in tok and "," in tok:
        dec = "." if tok.rfind(".") > tok.rfind(",") else ","
        grp = "," if dec == "." else "."
        tok = tok.replace(grp, "").replace(dec, ".")
    elif "," in tok or "." in tok:
        sep = "," if "," in tok else "."
        parts = tok.split(sep)
        if len(parts) > 2:
            tok = tok.replace(sep, "")  # several separators → grouping
        else:
            grouping = len(parts[1]) == 3 and parts[0] not in ("", "0")
            # "1,234": thousands unless the language uses a decimal comma; "1.234": decimal unless it does.
            is_grouping = grouping and ((sep == "," and not comma_decimal) or (sep == "." and comma_decimal))
            tok = tok.replace(sep, "") if is_grouping else tok.replace(sep, ".")
    try:
        value = float(tok) * sign
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def parse_number(text: str, lang: Optional[str]) -> Optional[float]:
    """First number in the text, with word numbers and k/M/bn/million… multipliers."""
    converted = _words_to_digits(text, lang)
    match = _NUMBER_RE.search(converted)
    if not match:
        return None
    value = _token_to_float(match.group(0), lang)
    if value is None:
        return None
    multiplier = _MULTIPLIER_RE.match(converted[match.end() :])
    if multiplier:
        value *= MULTIPLIERS[multiplier.group(1).lower()]
    return value


def normalize_number(text: str, ctx: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    value = parse_number(text, ctx["lang"])
    return None if value is None else {"type": "number", "value": value, "text": text}


# --------------------------------------------------------------------------------------------------
# Amounts
# --------------------------------------------------------------------------------------------------


def _currency_to_iso(currency: Optional[str]) -> Optional[str]:
    if not currency:
        return None
    key = currency.strip().lower()
    if key in CURRENCY_MAP:
        return CURRENCY_MAP[key]
    if _CURRENCY_RE.match(currency.strip()):
        return currency.strip().upper()
    return None


def normalize_amount(text: str, ctx: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    Price = load_pipeline()["Price"]
    lang = ctx["lang"]
    converted = _words_to_digits(text, lang)
    price = Price.fromstring(converted)
    if price.amount is None:
        return None
    value: Optional[float] = None
    amount_text = price.amount_text or ""
    position = converted.find(amount_text) if amount_text else -1
    if position != -1:
        # Re-parse from the amount position: locale-aware separators + "3k€" / "2,5 M€" multipliers
        value = parse_number(converted[position:], lang)
    if value is None:
        value = float(price.amount)
    currency = _currency_to_iso(price.currency) or ctx["currency"]
    return {"type": "amount", "value": value, "currency": currency, "text": text}


# --------------------------------------------------------------------------------------------------
# Quantities
# --------------------------------------------------------------------------------------------------


def _prepare_quantity_text(text: str, lang: Optional[str]) -> str:
    out = _words_to_digits(text, lang)
    out = re.sub(r"(?<=\d)[    ](?=\d{3}\b)", "", out)  # "1 000 kg" → "1000 kg"
    comma_decimal = lang in COMMA_DECIMAL_LANGS

    def _comma(m: re.Match) -> str:
        decimals = m.group(2)
        if len(decimals) == 3 and not comma_decimal:
            return m.group(1) + decimals  # "1,000 kg" (thousands)
        return f"{m.group(1)}.{decimals}"

    out = re.sub(r"(\d),(\d+)", _comma, out)
    for pattern, english in _UNIT_TRANSLATION_RES:
        out = pattern.sub(english, out)
    return out


def normalize_quantity(text: str, ctx: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    quantulum = load_pipeline()["quantulum"]
    prepared = _prepare_quantity_text(text, ctx["lang"])
    for quantity in quantulum.parse(prepared):
        unit = quantity.unit
        if unit is None or (unit.name == "dimensionless" and unit.entity.name == "dimensionless"):
            continue
        value = float(quantity.value)
        if not math.isfinite(value):
            continue
        return {"type": "quantity", "value": value, "unit": unit.name, "text": text}
    return None


# --------------------------------------------------------------------------------------------------
# Dates
# --------------------------------------------------------------------------------------------------


def _date_parser(ctx: Dict[str, Any]) -> Any:
    """One DateDataParser per request (the relative base is "now")."""
    import pytz

    libs = load_pipeline()
    tz_name = ctx["timezone"] or "UTC"
    now = dt.datetime.now(pytz.timezone(tz_name)).replace(tzinfo=None)
    settings: Dict[str, Any] = {
        "RETURN_TIME_AS_PERIOD": True,
        "RELATIVE_BASE": now,
        "PREFER_DAY_OF_MONTH": "first",
        "TIMEZONE": tz_name,
    }
    if ctx["timezone"]:
        settings["TO_TIMEZONE"] = tz_name
        settings["RETURN_AS_TIMEZONE_AWARE"] = True
    if ctx["date_order"]:
        settings["DATE_ORDER"] = ctx["date_order"]
    languages = [ctx["lang"]] if ctx["lang"] else None
    parser = libs["DateDataParser"](languages=languages, settings=settings)
    parser.get_date_data("2020-01-01")  # raises ValueError for languages unknown to dateparser
    return parser, languages, settings


def normalize_date(text: str, ctx: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    parser, languages, settings = ctx["date_parser"]
    data = parser.get_date_data(text)
    if data is None or data.date_obj is None:
        # Fallback: date embedded in a longer text ("Livraison prévue le 3 mars")
        found = load_pipeline()["search_dates"](text, languages=languages, settings=settings)
        if not found:
            return None
        data = parser.get_date_data(found[0][0])
        if data is None or data.date_obj is None:
            return None
    value = data.date_obj
    if data.period == "time":
        iso = value.isoformat(timespec="seconds")
    else:
        iso = value.date().isoformat()
    return {"type": "date", "value": iso, "text": text}


NORMALIZERS: Dict[str, Callable[[str, Dict[str, Any]], Optional[Dict[str, Any]]]] = {
    "date": normalize_date,
    "amount": normalize_amount,
    "number": normalize_number,
    "quantity": normalize_quantity,
}


# --------------------------------------------------------------------------------------------------
# API
# --------------------------------------------------------------------------------------------------


def validate_request(request: NormalizationRequest) -> tuple[List[str], str, Dict[str, Any]]:
    data = request.input_data
    if isinstance(data, str):
        texts = [data]
    elif isinstance(data, list) and data and all(isinstance(t, str) for t in data):
        texts = data
    else:
        raise _unprocessable("'input_data' must be a string or a non-empty list of strings")

    params = request.params or {}
    value_type = params.get("type")
    if value_type not in VALUE_TYPES:
        raise _unprocessable(f"'params.type' is required and must be one of {list(VALUE_TYPES)}")

    lang = params.get("lang")
    if lang is not None:
        if not isinstance(lang, str) or not _LANG_RE.match(lang.strip().lower()):
            raise _unprocessable("'params.lang' must be an ISO 639-1 code (e.g. 'fr')")
        lang = lang.strip().lower()

    date_order = params.get("date_order")
    if date_order is not None:
        if not isinstance(date_order, str) or date_order.strip().upper() not in DATE_ORDERS:
            raise _unprocessable(f"'params.date_order' must be one of {list(DATE_ORDERS)}")
        date_order = date_order.strip().upper()

    currency = params.get("currency")
    if currency is not None:
        if not isinstance(currency, str) or not _CURRENCY_RE.match(currency.strip()):
            raise _unprocessable("'params.currency' must be an ISO 4217 code (e.g. 'EUR')")
        currency = currency.strip().upper()

    timezone = params.get("timezone")
    if timezone is not None:
        import pytz

        try:
            if not isinstance(timezone, str):
                raise ValueError
            timezone = pytz.timezone(timezone.strip()).zone
        except Exception:
            raise _unprocessable("'params.timezone' must be an IANA timezone name (e.g. 'Europe/Paris')")

    ctx: Dict[str, Any] = {"lang": lang, "date_order": date_order, "currency": currency, "timezone": timezone}
    if value_type == "date":
        try:
            ctx["date_parser"] = _date_parser(ctx)
        except ValueError as e:
            raise _unprocessable(f"Unsupported date parameters: {e}")
    return texts, value_type, ctx


def normalize_batch(texts: List[str], value_type: str, ctx: Dict[str, Any]) -> List[Optional[Dict[str, Any]]]:
    fn = NORMALIZERS[value_type]
    results: List[Optional[Dict[str, Any]]] = []
    for text in texts:
        cleaned = text.strip()[:MAX_INPUT_CHARS]
        if not cleaned:
            results.append(None)
            continue
        try:
            item = fn(cleaned, ctx)
            if item is not None:
                item["text"] = text
            results.append(item)
        except Exception:
            logger.warning("Could not normalize %r as %s", cleaned[:80], value_type, exc_info=True)
            results.append(None)
    return results


@router.get("/health", response_class=PlainTextResponse)
async def health() -> str:
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")
    return "healthy"


@router.post("/run", response_model=NormalizationResponse)
async def run(request: NormalizationRequest) -> NormalizationResponse:
    """Normalize each value into the requested type (null when it can't be parsed)."""
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="loading")

    texts, value_type, ctx = validate_request(request)

    max_queue, _ = worker_common.get_gate_limits()
    await worker_common.acquire_inference_slot(max_queue)
    try:
        async with worker_common._gate:
            try:
                result = await asyncio.to_thread(normalize_batch, texts, value_type, ctx)
                return NormalizationResponse(result=result)
            except HTTPException:
                raise
            except Exception as e:
                logger.error("Error processing value normalization: %s", str(e), exc_info=True)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error processing value normalization",
                )
    finally:
        worker_common.release_waiting_slot()


app.include_router(router)


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Value normalization utility")
    parser.add_argument("--load-pipe", action="store_true", help="Load the libraries and exit")
    args = parser.parse_args()

    if args.load_pipe:
        try:
            load_pipeline()
            print("Pipeline loaded successfully.")
            sys.exit(0)
        except Exception as e:
            print(f"Failed to load pipeline: {str(e)}")
            sys.exit(1)
