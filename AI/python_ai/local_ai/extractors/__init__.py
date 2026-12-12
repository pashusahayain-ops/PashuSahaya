"""Extractor registry.

Add a new file type by writing a class with ``extract(path, ctx) -> ExtractResult``
and adding one line to ``_REGISTRY``. Modules are imported lazily, so starting
the CLI or API never imports pydicom / nibabel / mne / matplotlib.
"""

from __future__ import annotations

import importlib
from typing import Any

from ..router import Kind, detect
from .base import ExtractContext, ExtractResult

# kind -> (module path, class name)
_REGISTRY: dict[str, tuple[str, str]] = {
    Kind.TEXT.value: ("local_ai.extractors.text", "TextExtractor"),
    Kind.PDF.value: ("local_ai.extractors.pdf", "PDFExtractor"),
    Kind.IMAGE.value: ("local_ai.extractors.image", "ImageExtractor"),
    Kind.OFFICE_DOCX.value: ("local_ai.extractors.office", "DocxExtractor"),
    Kind.OFFICE_XLSX.value: ("local_ai.extractors.office", "XlsxExtractor"),
    Kind.OFFICE_PPTX.value: ("local_ai.extractors.office", "PptxExtractor"),
    Kind.DICOM.value: ("local_ai.extractors.dicom", "DicomExtractor"),
    Kind.NIFTI.value: ("local_ai.extractors.nifti", "NiftiExtractor"),
    Kind.HL7.value: ("local_ai.extractors.medical_msgs", "HL7Extractor"),
    Kind.FHIR.value: ("local_ai.extractors.medical_msgs", "FHIRExtractor"),
    Kind.ECG.value: ("local_ai.extractors.ecg", "ECGExtractor"),
    Kind.GENOMICSVCF.value: ("local_ai.extractors.genomics", "VCFExtractor"),
    Kind.GENOMICSFASTA.value: ("local_ai.extractors.genomics", "FASTAExtractor"),
}


def register(kind: str, module_path: str, class_name: str) -> None:
    """Register (or replace) an extractor at runtime."""
    _REGISTRY[str(kind)] = (module_path, class_name)


def supported_kinds() -> list[str]:
    return sorted(_REGISTRY)


def get_extractor(kind: str | Kind) -> Any:
    """Import and instantiate the extractor registered for ``kind``."""
    key = kind.value if isinstance(kind, Kind) else str(kind)
    if key not in _REGISTRY:
        raise ValueError(f"No extractor registered for {key!r}")
    module_path, class_name = _REGISTRY[key]
    module = importlib.import_module(module_path)
    return getattr(module, class_name)()


def extract_one(path: str, ctx: ExtractContext) -> ExtractResult:
    """Route + extract a single file, converting any failure into a warning.

    One corrupt file must never abort the rest of a batch, so all exceptions
    are caught here and surfaced through ``ExtractResult.warnings``.
    """
    from pathlib import Path

    try:
        kind = detect(path)
    except Exception as exc:
        return ExtractResult(kind=Kind.UNKNOWN.value, warnings=[f"routing failed: {exc}"])

    if kind == Kind.UNKNOWN:
        return ExtractResult(
            kind=kind.value,
            warnings=[f"unsupported file type: {Path(path).name}"],
        )

    try:
        result = get_extractor(kind).extract(path, ctx)
        result.kind = kind.value
        result.text = result.text[: ctx.max_chars]
        return result
    except ImportError as exc:
        return ExtractResult(
            kind=kind.value,
            warnings=[f"optional dependency missing for {kind.value}: {exc}"],
        )
    except Exception as exc:  # noqa: BLE001 - deliberate batch isolation
        return ExtractResult(
            kind=kind.value,
            warnings=[f"{type(exc).__name__}: {exc}"],
        )
