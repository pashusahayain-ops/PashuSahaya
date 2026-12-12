"""Optional multimodal helper.

Only used when an mmproj GGUF is configured. Without it, extracted images are
only listed as attachments; no text is inferred from them.
"""

from __future__ import annotations

from pathlib import Path
from typing import Sequence

from .logging_utils import get_logger
from .runtime import LlamaRuntime

_LOG = get_logger()


def describe_images(runtime: LlamaRuntime, images: Sequence[Path], question: str) -> str:
    if not images:
        return ""
    if not runtime.has_vision:
        _LOG.debug("No mmproj configured; skipping vision description (%d image(s))", len(images))
        return ""
    description = runtime.describe_images(images, question)
    if description:
        _LOG.info("Vision description added (%d chars)", len(description))
    return description
