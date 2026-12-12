"""Public response models."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterator


@dataclass
class Answer:
    answer: str | Iterator[str]
    sources: list[dict[str, Any]] = field(default_factory=list)
    timings_ms: dict[str, float] = field(default_factory=dict)
    rag: dict[str, Any] = field(default_factory=dict)
    medical: bool = False
    scope_guard: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "answer": self.answer if isinstance(self.answer, str) else "".join(self.answer),
            "sources": self.sources,
            "timings_ms": {key: round(value, 1) for key, value in self.timings_ms.items()},
            "rag": self.rag,
            "medical": self.medical,
            "scope_guard": self.scope_guard,
        }
