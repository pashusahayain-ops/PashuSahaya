"""Images: normalise to PNG for the optional vision model."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageOps

from ..router import Kind
from .base import ExtractContext, ExtractResult


class ImageExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        source = Path(path)
        out = ctx.work_dir / f"{source.stem}_normalised.png"
        out.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(source) as raw:
            image = ImageOps.exif_transpose(raw).convert("RGB")
            image.save(out, format="PNG")
            size = image.size

        return ExtractResult(
            kind=Kind.IMAGE.value,
            text="",
            images=[out],
            metadata={"width": size[0], "height": size[1]},
        )
