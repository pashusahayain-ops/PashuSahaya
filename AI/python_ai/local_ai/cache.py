"""Content-addressed cache for extraction results.

Files are hashed with xxhash (very fast). Results and generated PNGs live on
disk, so re-uploading the same report never repeats PDF parsing.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

try:  # preferred: very fast non-crypto hash
    import xxhash
except ImportError:  # pragma: no cover - keeps bootstrapping offline-friendly
    xxhash = None

from .extractors.base import ExtractResult


class ResultCache:
    """Small SQLite-backed key/value store with a single shared connection."""

    def __init__(self, db_path: str | Path, image_dir: str | Path, enabled: bool = True):
        self.enabled = enabled
        self.root = Path(image_dir).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.db_path = Path(db_path).resolve()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS extractions (
                    file_hash TEXT PRIMARY KEY,
                    payload   TEXT NOT NULL,
                    created_at REAL NOT NULL
                )
                """
            )
            self._conn.commit()

    # --------------------------------------------------------------- keys ---
    @staticmethod
    def _new_digest() -> Any:
        return xxhash.xxh64() if xxhash is not None else hashlib.blake2b(digest_size=8)

    @staticmethod
    def hash_bytes(data: bytes) -> str:
        """Hash raw bytes with the same algorithm used for on-disk files."""
        digest = ResultCache._new_digest()
        digest.update(data)
        return digest.hexdigest()

    @staticmethod
    def hash_file(path: str | Path, chunk_size: int = 1024 * 1024) -> str:
        """xxhash64 of file contents; identical bytes always give the same key."""
        digest = ResultCache._new_digest()
        with Path(path).open("rb") as handle:
            for block in iter(lambda: handle.read(chunk_size), b""):
                digest.update(block)
        return digest.hexdigest()

    # -------------------------------------------------------------- store ---
    def get(self, key: str) -> ExtractResult | None:
        if not self.enabled:
            return None
        with self._lock:
            row = self._conn.execute(
                "SELECT payload FROM extractions WHERE file_hash = ?", (key,)
            ).fetchone()
        if not row:
            return None
        try:
            result = ExtractResult.from_dict(json.loads(row[0]), self.root)
        except (ValueError, TypeError, json.JSONDecodeError):
            return None
        if not all(p.exists() for p in result.images):
            return None  # generated images were removed → force re-extraction
        return result

    def put(self, key: str, result: ExtractResult) -> None:
        if not self.enabled:
            return
        payload = json.dumps(result.to_dict(self.root), ensure_ascii=False)
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO extractions (file_hash, payload, created_at) VALUES (?, ?, ?)",
                (key, payload, time.time()),
            )
            self._conn.commit()

    def stats(self) -> dict[str, int]:
        with self._lock:
            count = self._conn.execute("SELECT COUNT(*) FROM extractions").fetchone()[0]
        return {"entries": int(count)}

    def close(self) -> None:
        with self._lock:
            self._conn.close()
