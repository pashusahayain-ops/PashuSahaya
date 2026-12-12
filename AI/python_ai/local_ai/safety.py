"""Deterministic safety helpers.

Two jobs:
1. Redact patient identifiers before they can reach the model or logs.
2. Refuse clearly human-health questions with a fixed, offline reply.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from .logging_utils import get_logger

_LOG = get_logger()

_NAME_RE = re.compile(r"(?im)^\s*(patient\s*name|name)\s*[:=]\s*(.+)$")
_ID_RE = re.compile(r"(?im)^\s*(patient\s*(id|no|number)|mrn|accession\s*(no|number))\s*[:=]\s*(.+)$")
_DOB_RE = re.compile(
    r"(?im)^\s*(date\s*of\s*birth|dob|birth\s*date)\s*[:=]\s*([0-9]{4}[-/][0-9]{1,2}[-/][0-9]{1,2}|[0-9]{1,2}[-/][0-9]{1,2}[-/][0-9]{4})$"
)


@dataclass
class Redactions:
    values: dict[str, str] = field(default_factory=dict)

    def add(self, label: str, value: Any) -> None:
        text = str(value).strip() if value is not None else ""
        if not text or text.lower() in {"unknown", "none", "n/a", "na", "-"}:
            return
        self.values[label] = text

    def apply(self, text: str) -> str:
        for label, value in self.values.items():
            text = re.sub(re.escape(value), f"[REDACTED {label}]", text, flags=re.IGNORECASE)
        # Label-led patterns catch values we did not learn from metadata.
        text = _NAME_RE.sub(lambda m: f"{m.group(1)}: [REDACTED NAME]", text)
        text = _ID_RE.sub(lambda m: f"{m.group(1)}: [REDACTED ID]", text)
        text = _DOB_RE.sub(lambda m: f"{m.group(1)}: [REDACTED DOB]", text)
        return text


def anonymize_text(text: str, redactions: Redactions | None = None) -> str:
    """Redact known identifiers plus label-led name/ID/DOB patterns."""
    helper = redactions or Redactions()
    result = helper.apply(text)
    if result != text:
        _LOG.info("Anonymised patient identifiers before prompting")
    return result


def anonymize_metadata(metadata: dict[str, Any], redactions: Redactions) -> dict[str, Any]:
    """Remove raw identifier keys from metadata shown to the user."""
    blocked = {"patient_name", "patient_id", "dob", "date_of_birth", "patient_dob", "mrn"}
    output: dict[str, Any] = {}
    for key, value in metadata.items():
        if key.lower() in blocked:
            continue
        if isinstance(value, str):
            value = redactions.apply(value)
        output[key] = value
    return output


_HUMAN_TERMS = (
    "my fever", "i have a fever", "i have fever", "my temperature",
    "my cough", "i have a cough", "my headache", "i have a headache",
    "my blood pressure", "human doctor", "for humans", "human", "for people",
    "my chest pain", "i have chest pain", "human patient", "my urine",
    "my throat", "my sore throat",
)
_ANIMAL_TERMS = (
    "dog", "cat", "cow", "buffalo", "bull", "goat", "sheep", "pig", "puppy", "kitten",
    "calf", "pet", "animal", "cattle", "veterinary", "vet", "pashu", "horse", "chicken",
)


def is_human_health(question: str) -> bool:
    """True only when the question is clearly about a human and not an animal."""
    lowered = question.lower()
    return any(term in lowered for term in _HUMAN_TERMS) and not any(
        term in lowered for term in _ANIMAL_TERMS
    )


HUMAN_SCOPE_REPLY = (
    "This assistant is limited to animal health and rescue. For human health concerns, "
    "please contact a qualified doctor or call 112/108. If you have an animal case, "
    "share the animal details and I will help with that."
)


def medical_disclaimer(disclaimer: str) -> str:
    """Return a disclaimer whose final words are exactly ``not a medical diagnosis``."""
    phrase = "not a medical diagnosis"
    text = disclaimer.strip()
    text = re.sub(r"\s*it is\s+" + re.escape(phrase) + r"\.?", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*this is\s+" + re.escape(phrase) + r"\.?", "", text, flags=re.IGNORECASE)
    text = text.strip().rstrip(".")
    return f"{text}. This is {phrase}" if text else f"This is {phrase}"
