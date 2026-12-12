"""Shared result type and context passed to every extractor."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class ExtractResult:
    """Uniform output of ``extract(path)``.

    ``images`` holds paths to PNGs that can be handed to a vision model. ``text``
    is what the text-only GGUF sees. ``metadata`` is displayed to the user and
    fed to the prompt builder.
    """

    kind: str = "unknown"
    text: str = ""
    images: list[Path] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self, root: Path) -> dict[str, Any]:
        """Serialisable form; image paths are stored relative to ``root``."""
        try:
            images = [str(p.relative_to(root)) for p in self.images if p.exists()]
        except ValueError:
            images = [str(p) for p in self.images if p.exists()]
        return {
            "kind": self.kind,
            "text": self.text,
            "images": images,
            "metadata": self.metadata,
            "warnings": self.warnings,
        }

    @classmethod
    def from_dict(cls, payload: dict[str, Any], root: Path) -> "ExtractResult":
        images: list[Path] = []
        for value in payload.get("images", []):
            p = Path(value)
            images.append(p if p.is_absolute() else root / p)
        return cls(
            kind=payload.get("kind", "unknown"),
            text=payload.get("text", ""),
            images=images,
            metadata=payload.get("metadata", {}),
            warnings=payload.get("warnings", []),
        )


@dataclass
class ExtractContext:
    """Everything an extractor needs. Kept picklable for ProcessPoolExecutor."""

    config_dict: dict[str, Any]  # Config.to_dict()
    work_dir: Path               # cache.image_dir
    anonymize: bool
    # Heavy helpers (e.g. vision) are resolved lazily by the extractors that
    # need them, using config_dict, so importing this context stays cheap.

    @property
    def max_chars(self) -> int:
        return int(self.config_dict.get("processing", {}).get("max_text_chars", 60000))
