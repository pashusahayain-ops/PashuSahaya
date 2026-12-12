"""Small, fully local RAG.

Embeddings come from fastembed (ONNX, local files only) when available. If the
model is not cached, a deterministic hashing embedder keeps the system usable
with zero downloads. FAISS is optional; numpy cosine is the default.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from typing import Any, Sequence

import numpy as np

from .chunker import Chunk
from .logging_utils import get_logger

_LOG = get_logger()
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")


class HashingEmbedder:
    """Character+word hashing fallback — deterministic and offline."""

    dimension = 512

    def embed(self, texts: Sequence[str]) -> np.ndarray:
        vectors = np.zeros((len(texts), self.dimension), dtype=np.float32)
        for row, text in enumerate(texts):
            lowered = text.lower()
            for token in lowered.split():
                digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
                vectors[row, int.from_bytes(digest, "little") % self.dimension] += 1.0
            for index in range(len(lowered) - 2):
                digest = hashlib.blake2b(lowered[index : index + 3].encode("utf-8"), digest_size=8).digest()
                vectors[row, int.from_bytes(digest, "little") % self.dimension] += 0.25
        return _normalise(vectors)


def _normalise(vectors: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.maximum(norms, 1e-9)


class LocalIndex:
    def __init__(self, config: dict[str, Any], embed_dir: str | Path, enabled: bool = True) -> None:
        self.config = config
        self.enabled = enabled
        self.embed_dir = Path(embed_dir)
        self.embed_dir.mkdir(parents=True, exist_ok=True)
        self.chunks: list[Chunk] = []
        self.vectors: np.ndarray | None = None
        self.embedder: Any = None
        self.backend = "hashing"
        self._faiss_index: Any = None

    # ------------------------------------------------------------ embedder ---
    def _get_embedder(self) -> Any:
        if self.embedder is not None:
            return self.embedder
        model_name = self.config.get("embed_model", "BAAI/bge-small-en-v1.5")
        try:
            from fastembed import TextEmbedding  # type: ignore

            self.embedder = TextEmbedding(model_name=model_name, local_files_only=True)
            self.backend = f"fastembed:{model_name}"
            _LOG.info("Embedding backend: %s", self.backend)
        except Exception as exc:  # noqa: BLE001 - offline fallback is intentional
            _LOG.info("fastembed unavailable (%s); using offline hashing embeddings", exc)
            self.embedder = HashingEmbedder()
            self.backend = "hashing"
        return self.embedder

    def _embed(self, texts: Sequence[str]) -> np.ndarray:
        embedder = self._get_embedder()
        if isinstance(embedder, HashingEmbedder):
            return embedder.embed(texts)
        try:
            vectors = np.asarray(list(embedder.embed(list(texts))), dtype=np.float32)
            if vectors.shape[0] != len(texts):
                raise ValueError("embedder returned wrong shape")
            return _normalise(vectors)
        except Exception as exc:  # noqa: BLE001
            _LOG.warning("Embedding failed (%s); falling back to hashing", exc)
            self.embedder = HashingEmbedder()
            self.backend = "hashing"
            return self.embedder.embed(texts)

    # --------------------------------------------------------------- index ---
    def build(self, chunks: Sequence[Chunk]) -> None:
        if not self.enabled or not chunks:
            self.chunks = []
            self.vectors = None
            return
        self.chunks = list(chunks)
        cache_key = hashlib.sha1(
            "\n".join(f"{c.source}:{c.index}:{c.text}" for c in self.chunks).encode("utf-8")
        ).hexdigest()[:16]
        cache_file = self.embed_dir / f"{cache_key}.npz"
        if cache_file.exists():
            try:
                with np.load(str(cache_file)) as payload:
                    self.vectors = payload["vectors"].astype(np.float32)
                if self.vectors.shape[0] == len(self.chunks):
                    _LOG.info("Loaded %d cached embeddings", len(self.chunks))
                    return
            except Exception:  # noqa: BLE001
                pass
        self.vectors = self._embed([c.text for c in self.chunks])
        np.savez_compressed(str(cache_file), vectors=self.vectors)
        (self.embed_dir / f"{cache_key}.json").write_text(
            json.dumps({"backend": self.backend, "chunks": len(self.chunks)}),
            encoding="utf-8",
        )

        if self.config.get("use_faiss"):
            try:
                import faiss  # type: ignore

                self._faiss_index = faiss.IndexFlatIP(self.vectors.shape[1])
                self._faiss_index.add(self.vectors)
                _LOG.info("FAISS index built with %d vectors", len(self.chunks))
            except Exception as exc:  # noqa: BLE001
                _LOG.info("FAISS unavailable (%s); using numpy cosine", exc)
                self._faiss_index = None

    def query(self, question: str, top_k: int = 4) -> list[tuple[Chunk, float]]:
        if not self.chunks or self.vectors is None:
            return []
        query_vector = self._embed([question])[0]
        if self._faiss_index is not None:
            scores, indices = self._faiss_index.search(query_vector.reshape(1, -1), min(top_k, len(self.chunks)))
            ranked = [(int(i), float(s)) for i, s in zip(indices[0], scores[0]) if i >= 0]
        else:
            similarities = self.vectors @ query_vector
            ranked_indices = np.argsort(-similarities)[: min(top_k, len(self.chunks))]
            ranked = [(int(i), float(similarities[i])) for i in ranked_indices]
        return [(self.chunks[index], score) for index, score in ranked]

    def stats(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "backend": self.backend,
            "chunks": len(self.chunks),
            "use_faiss": self._faiss_index is not None,
        }
