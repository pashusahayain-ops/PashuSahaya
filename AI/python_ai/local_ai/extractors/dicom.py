"""DICOM: metadata text + an optional rendered image for the vision model."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from ..router import Kind
from ..safety import Redactions, anonymize_metadata
from .base import ExtractContext, ExtractResult


def _pixel_image(dataset: Any) -> Image.Image | None:  # type: ignore[name-defined]
    try:
        pixels = dataset.pixel_array.astype(np.float32)
    except Exception:
        return None
    if pixels.ndim == 3:
        pixels = pixels[pixels.shape[0] // 2]
    if pixels.ndim != 2:
        return None
    low, high = float(np.percentile(pixels, 1)), float(np.percentile(pixels, 99))
    if high <= low:
        high = low + 1.0
    scaled = np.clip((pixels - low) * 255.0 / (high - low), 0, 255).astype(np.uint8)
    return Image.fromarray(scaled, mode="L").convert("RGB")


class DicomExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        try:
            import pydicom
        except ImportError as exc:  # pragma: no cover
            raise ImportError("DICOM support needs pydicom") from exc

        dataset = pydicom.dcmread(path, stop_before_pixels=False)
        redactions = Redactions()
        for label, keyword in (
            ("NAME", "PatientName"),
            ("ID", "PatientID"),
            ("DOB", "PatientBirthDate"),
        ):
            redactions.add(label, getattr(dataset, keyword, None))

        interesting = {
            "Modality": "modality",
            "StudyDescription": "study",
            "SeriesDescription": "series",
            "BodyPartExamined": "body_part",
            "StudyDate": "study_date",
            "InstitutionName": "institution",
        }
        metadata: dict[str, object] = {"slices": 1}
        lines: list[str] = ["[DICOM metadata]"]
        for keyword, label in interesting.items():
            value = getattr(dataset, keyword, None)
            if value is not None:
                text = str(value).strip()
                if text:
                    metadata[label] = text
                    lines.append(f"{label}: {text}")

        images: list[Path] = []
        image = _pixel_image(dataset)
        if image is not None:
            out = ctx.work_dir / f"{Path(path).stem}_dicom.png"
            out.parent.mkdir(parents=True, exist_ok=True)
            image.save(out, format="PNG")
            images.append(out)
            lines.append(f"Rendered DICOM image available: {out.name}")
        else:
            metadata["pixel_render"] = "unavailable"

        text = anonymize_metadata({"text": "\n".join(lines)}, redactions)["text"]
        should_anonymize = bool(ctx.config_dict.get("safety", {}).get("anonymize", True))
        if not should_anonymize:
            # Explicit opt-out: keep only the label-led defaults off.
            text = "\n".join(lines)
            metadata = {
                key: value
                for key, value in metadata.items()
                if key not in {"patient_name", "patient_id", "dob"}
            }

        return ExtractResult(
            kind=Kind.DICOM.value,
            text=text,
            images=images,
            metadata=metadata,
        )
