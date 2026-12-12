"""File routing by extension AND magic bytes.

Extension alone is unreliable (a DICOM file may be named ``image``), so we peek
at the first bytes and, for ZIP containers, at the member names. The router is
pure I/O-light Python and safe to call inside worker processes.
"""

from __future__ import annotations

import json
import zipfile
from enum import Enum
from pathlib import Path
from typing import Any

try:  # tiny pure-python library; fall back to our own sniffing if missing
    import filetype as _filetype
except ImportError:  # pragma: no cover
    _filetype = None


class Kind(str, Enum):
    TEXT = "text"
    PDF = "pdf"
    IMAGE = "image"
    OFFICE_DOCX = "docx"
    OFFICE_XLSX = "xlsx"
    OFFICE_PPTX = "pptx"
    DICOM = "dicom"
    NIFTI = "nifti"
    HL7 = "hl7"
    FHIR = "fhir"
    ECG = "ecg"
    GENOMICSVCF = "vcf"
    GENOMICSFASTA = "fasta"
    UNKNOWN = "unknown"


EXT_MAP: dict[str, Kind] = {
    ".txt": Kind.TEXT, ".md": Kind.TEXT, ".markdown": Kind.TEXT,
    ".csv": Kind.TEXT, ".tsv": Kind.TEXT, ".json": Kind.TEXT,
    ".xml": Kind.TEXT, ".html": Kind.TEXT, ".htm": Kind.TEXT,
    ".log": Kind.TEXT, ".yaml": Kind.TEXT, ".yml": Kind.TEXT,
    ".pdf": Kind.PDF,
    ".png": Kind.IMAGE, ".jpg": Kind.IMAGE, ".jpeg": Kind.IMAGE,
    ".webp": Kind.IMAGE, ".bmp": Kind.IMAGE, ".tif": Kind.IMAGE,
    ".tiff": Kind.IMAGE,
    ".docx": Kind.OFFICE_DOCX, ".xlsx": Kind.OFFICE_XLSX,
    ".pptx": Kind.OFFICE_PPTX,
    ".dcm": Kind.DICOM, ".dicom": Kind.DICOM,
    ".nii": Kind.NIFTI, ".nii.gz": Kind.NIFTI, ".hdr": Kind.NIFTI,
    ".img": Kind.NIFTI,
    ".hl7": Kind.HL7,
    ".edf": Kind.ECG, ".hea": Kind.ECG, ".rec": Kind.ECG,
    ".vcf": Kind.GENOMICSVCF,
    ".fa": Kind.GENOMICSFASTA, ".fasta": Kind.GENOMICSFASTA,
    ".fna": Kind.GENOMICSFASTA, ".ffn": Kind.GENOMICSFASTA,
}


def _suffixes(path: Path) -> list[str]:
    """Return suffixes longest-first so ``.nii.gz`` wins over ``.gz``."""
    names = path.name.lower()
    parts = names.split(".")
    return ["." + ".".join(parts[i:]) for i in range(1, len(parts))][::-1]


def _by_extension(path: Path) -> Kind:
    for suffix in _suffixes(path):
        if suffix in EXT_MAP:
            return EXT_MAP[suffix]
    return Kind.UNKNOWN


def _read_peek(path: Path, size: int = 8192) -> bytes:
    try:
        with path.open("rb") as handle:
            return handle.read(size)
    except OSError:
        return b""


def _zip_kind(path: Path) -> Kind | None:
    try:
        with zipfile.ZipFile(path) as archive:
            names = set(archive.namelist())
    except (OSError, zipfile.BadZipFile):
        return None
    if "word/document.xml" in names:
        return Kind.OFFICE_DOCX
    if "xl/workbook.xml" in names:
        return Kind.OFFICE_XLSX
    if "ppt/presentation.xml" in names:
        return Kind.OFFICE_PPTX
    return None


def detect(path: str | Path) -> Kind:
    """Detect a file's kind using extension + magic bytes + light content hints."""
    p = Path(path)
    ext_kind = _by_extension(p)
    peek = _read_peek(p)

    # Strong magic signatures override a wrong extension.
    if peek.startswith(b"%PDF-"):
        return Kind.PDF
    if len(peek) > 132 and peek[128:132] == b"DICM":
        return Kind.DICOM
    if peek.startswith(b"\x1f\x8b") and ext_kind == Kind.NIFTI:
        return Kind.NIFTI
    if peek.lstrip()[:3] in (b"MSH", b"MSH|") or peek.startswith(b"MSH|"):
        return Kind.HL7
    if ext_kind in (Kind.OFFICE_DOCX, Kind.OFFICE_XLSX, Kind.OFFICE_PPTX):
        return _zip_kind(p) or ext_kind

    if _filetype is not None and ext_kind == Kind.UNKNOWN:
        guess = _filetype.guess(peek)
        if guess:
            mime = (guess.mime or "").lower()
            if "pdf" in mime:
                return Kind.PDF
            if mime.startswith("image/"):
                return Kind.IMAGE
            if "zip" in mime:
                return _zip_kind(p) or Kind.UNKNOWN

    # JSON may be a FHIR resource; HL7 may be hiding in a .txt file.
    if ext_kind == Kind.TEXT and peek.lstrip().startswith(b"{"):
        try:
            data: Any = json.loads(peek.decode("utf-8", errors="ignore"))
            if isinstance(data, dict) and "resourceType" in data:
                return Kind.FHIR
        except (ValueError, UnicodeDecodeError):
            pass
    if ext_kind in (Kind.TEXT, Kind.UNKNOWN) and peek.startswith((b"MSH|", b"MSH\\")):
        return Kind.HL7

    if ext_kind != Kind.UNKNOWN:
        return ext_kind

    if peek.startswith(b"\x89PNG") or peek.startswith(b"\xff\xd8\xff") or peek.startswith(b"GIF8"):
        return Kind.IMAGE
    return Kind.UNKNOWN
