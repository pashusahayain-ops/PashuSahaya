"""NIfTI volumes: header summary + one middle-slice PNG."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

from ..router import Kind
from .base import ExtractContext, ExtractResult


class NiftiExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        try:
            import nibabel as nib
        except ImportError as exc:  # pragma: no cover
            raise ImportError("NIfTI support needs nibabel") from exc

        image = nib.load(path)
        data = np.asanyarray(image.dataobj)
        shape = tuple(int(value) for value in data.shape)
        affine = [[round(float(v), 4) for v in row] for row in image.affine]

        lines = [
            "[NIfTI volume]",
            f"shape: {shape}",
            f"data type: {data.dtype}",
            f"affine: {affine}",
        ]
        images: list[Path] = []
        if len(shape) >= 2:
            volume = np.asarray(data)
            while volume.ndim > 3:
                volume = volume[..., 0]
            if volume.ndim == 3:
                slice_index = volume.shape[2] // 2
                plane = volume[:, :, slice_index]
                lines.append(f"middle axial slice: {slice_index}")
            else:
                plane = volume
            plane = np.asarray(plane, dtype=np.float32)
            if np.isnan(plane).any():
                plane = np.nan_to_num(plane)
            low, high = float(np.percentile(plane, 1)), float(np.percentile(plane, 99))
            if high <= low:
                high = low + 1
            scaled = np.clip((plane - low) * 255.0 / (high - low), 0, 255).astype(np.uint8)
            rendered = Image.fromarray(scaled, mode="L").convert("RGB")
            out = ctx.work_dir / f"{Path(path).name.replace('.gz', '').replace('.nii', '')}_slice.png"
            out.parent.mkdir(parents=True, exist_ok=True)
            rendered.save(out, format="PNG")
            images.append(out)
            lines.append(f"Rendered slice available: {out.name}")

        return ExtractResult(
            kind=Kind.NIFTI.value,
            text="\n".join(lines),
            images=images,
            metadata={"shape": shape, "affine": affine},
        )
