"""Plain-text family: txt/md/csv/json/xml/html/log/yaml (+ FHIR-ish JSON)."""

from __future__ import annotations

import json
from pathlib import Path

from ..router import Kind
from .base import ExtractContext, ExtractResult

_ENCODINGS = ("utf-8-sig", "utf-16", "utf-8", "latin-1")


def _decode(raw: bytes) -> str:
    for encoding in _ENCODINGS:
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


class TextExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        raw = Path(path).read_bytes()
        text = _decode(raw)
        metadata: dict[str, object] = {"bytes": len(raw)}

        # Pretty-print JSON so chunk boundaries land on fields, not one long line.
        stripped = text.lstrip()
        if stripped.startswith(("{", "[")):
            try:
                text = json.dumps(json.loads(text), indent=2, ensure_ascii=False)
                metadata["json"] = True
            except ValueError:
                pass

        return ExtractResult(kind=Kind.TEXT.value, text=text, metadata=metadata)
