"""Tokenizer-based chunking (~800 tokens with 100-token overlap)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Sequence

_DEFAULT_ENCODE: Callable[[str], Sequence[object]] = lambda text: text.split()
_DEFAULT_DECODE: Callable[[Sequence[object]], str] = lambda tokens: " ".join(str(t) for t in tokens)


@dataclass
class Chunk:
    text: str
    source: str
    index: int
    tokens: int


class Chunker:
    def __init__(
        self,
        chunk_tokens: int = 800,
        overlap: int = 100,
        encode: Callable[[str], Sequence[object]] | None = None,
        decode: Callable[[Sequence[object]], str] | None = None,
    ) -> None:
        self.chunk_tokens = max(64, int(chunk_tokens))
        self.overlap = max(0, min(int(overlap), self.chunk_tokens - 1))
        self.encode = encode or _DEFAULT_ENCODE
        self.decode = decode or _DEFAULT_DECODE

    def split(self, text: str, source: str) -> list[Chunk]:
        text = text.strip()
        if not text:
            return []
        tokens = list(self.encode(text))
        if not tokens:
            return []
        step = self.chunk_tokens - self.overlap
        chunks: list[Chunk] = []
        for start in range(0, len(tokens), step):
            window = tokens[start : start + self.chunk_tokens]
            chunk_text = str(self.decode(window)).strip()
            if chunk_text:
                chunks.append(
                    Chunk(text=chunk_text, source=source, index=len(chunks), tokens=len(window))
                )
            if start + self.chunk_tokens >= len(tokens):
                break
        return chunks
