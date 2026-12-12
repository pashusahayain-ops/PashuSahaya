"""HL7 v2 and FHIR resources, with identifier redaction."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..router import Kind
from ..safety import Redactions, anonymize_text
from .base import ExtractContext, ExtractResult

_SEGMENT_LABELS = {
    "MSH": "Message header",
    "PID": "Patient",
    "OBR": "Observation request",
    "OBX": "Observation result",
    "ORC": "Order",
    "PV1": "Visit",
}


def _parse_hl7(text: str) -> tuple[list[str], Redactions]:
    separator = "|"
    first = text.splitlines()[0] if text.splitlines() else ""
    if len(first) > 3:
        separator = first[3]
    redactions = Redactions()
    lines: list[str] = []
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        fields = line.split(separator)
        segment = fields[0]
        label = _SEGMENT_LABELS.get(segment, segment)
        parts: list[str] = []
        for index, value in enumerate(fields[1:], 1):
            value = value.strip()
            if not value:
                continue
            if segment == "PID" and index == 5:
                redactions.add("NAME", value.replace("^", " ").strip())
                value = "[REDACTED NAME]"
            elif segment == "PID" and index == 3:
                redactions.add("ID", value)
                value = "[REDACTED ID]"
            elif segment == "PID" and index == 7:
                redactions.add("DOB", value)
                value = "[REDACTED DOB]"
            parts.append(f"{segment}-{index}: {value}")
        lines.append(f"[{label}] " + "; ".join(parts))
    return lines, redactions


class HL7Extractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        raw = Path(path).read_bytes()
        text = raw.decode("utf-8", errors="replace")
        lines, redactions = _parse_hl7(text)
        should_anonymize = bool(ctx.config_dict.get("safety", {}).get("anonymize", True))
        output = anonymize_text("\n".join(lines), redactions if should_anonymize else Redactions())
        return ExtractResult(
            kind=Kind.HL7.value,
            text=output,
            metadata={"segments": len(lines), "separator": text[:4]},
        )


_SKIP_KEYS = {"resourceType", "id", "meta", "text"}


def _flatten(resource: Any, prefix: str = "") -> list[str]:
    lines: list[str] = []
    if isinstance(resource, dict):
        for key, value in resource.items():
            if key in _SKIP_KEYS:
                continue
            path = f"{prefix}.{key}" if prefix else key
            if isinstance(value, (dict, list)):
                lines.extend(_flatten(value, path))
            elif value not in (None, ""):
                lines.append(f"{path}: {value}")
    elif isinstance(resource, list):
        for index, value in enumerate(resource):
            lines.extend(_flatten(value, f"{prefix}[{index}]"))
    return lines


def _fhir_redactions(resource: dict[str, Any]) -> Redactions:
    redactions = Redactions()
    for key in ("name", "identifier", "birthDate", "patient"):
        value = resource.get(key)
        if isinstance(value, str):
            redactions.add("DOB" if key == "birthDate" else key.upper(), value)
        elif isinstance(value, list):
            for item in value:
                if isinstance(item, dict):
                    for field in ("text", "family", "given", "value", "reference"):
                        redactions.add("DOB" if key == "birthDate" else key.upper(), item.get(field))
    return redactions


class FHIRExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        data = json.loads(Path(path).read_text(encoding="utf-8", errors="replace"))
        if not isinstance(data, dict):
            raise ValueError("FHIR resource must be a JSON object")
        lines = [f"resourceType: {data.get('resourceType', 'unknown')}"]
        lines.extend(_flatten(data))
        redactions = _fhir_redactions(data)
        should_anonymize = bool(ctx.config_dict.get("safety", {}).get("anonymize", True))
        text = anonymize_text("\n".join(lines), redactions if should_anonymize else Redactions())
        return ExtractResult(
            kind=Kind.FHIR.value,
            text=text,
            metadata={"resource_type": data.get("resourceType"), "fields": len(lines)},
        )
