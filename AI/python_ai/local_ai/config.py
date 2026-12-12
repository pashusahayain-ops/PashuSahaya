"""Configuration loading for the local AI reader.

YAML is merged over built-in defaults; a few environment variables can override
the most important paths without editing the file. Heavy libraries are never
imported here, so config loading is fast and safe from any worker process.
"""

from __future__ import annotations

import copy
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import yaml


def deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    """Recursively merge ``override`` into ``base`` (dicts are merged, not replaced)."""
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(base.get(key), dict):
            deep_merge(base[key], value)
        else:
            base[key] = value
    return base


@dataclass
class ModelConfig:
    path: str = "../models/anaya.gguf"
    mmproj_path: str | None = None
    n_ctx: int = 4096
    n_gpu_layers: int = -1
    temperature: float = 0.2
    top_p: float = 0.9
    repeat_penalty: float = 1.1
    max_tokens: int = 512
    threads: int | None = None


@dataclass
class RAGConfig:
    enabled: bool = True
    embed_model: str = "BAAI/bge-small-en-v1.5"
    chunk_tokens: int = 800
    chunk_overlap: int = 100
    top_k: int = 4
    use_faiss: bool = False


@dataclass
class CacheConfig:
    enabled: bool = True
    db_path: str = ".cache/extractions.sqlite3"
    image_dir: str = ".cache/images"
    upload_dir: str = ".cache/uploads"
    embed_dir: str = ".cache/embeddings"


@dataclass
class ProcessingConfig:
    workers: int | None = None
    page_parallel: bool = True
    page_dpi: int = 200
    max_text_chars: int = 60000
    max_upload_bytes: int = 20971520


@dataclass
class SafetyConfig:
    anonymize: bool = True
    disclaimer: str = (
        "This is an AI-assisted summary for animal-health awareness only. "
        "Please confirm findings with a qualified veterinarian."
    )


@dataclass
class Config:
    """Top-level configuration. Resolve every relative path against ``base_dir``."""

    model: ModelConfig = field(default_factory=ModelConfig)
    rag: RAGConfig = field(default_factory=RAGConfig)
    cache: CacheConfig = field(default_factory=CacheConfig)
    processing: ProcessingConfig = field(default_factory=ProcessingConfig)
    safety: SafetyConfig = field(default_factory=SafetyConfig)
    log_level: str = "INFO"
    base_dir: str = ""

    # ---------------------------------------------------------------- load ---
    @classmethod
    def load(cls, path: str | Path | None = None) -> "Config":
        """Load defaults, merge YAML, apply env overrides, resolve paths."""
        config_path = Path(path).resolve() if path else Path(__file__).resolve().parents[1] / "config.yaml"
        raw: dict[str, Any] = {
            "model": asdict(ModelConfig()),
            "rag": asdict(RAGConfig()),
            "cache": asdict(CacheConfig()),
            "processing": asdict(ProcessingConfig()),
            "safety": asdict(SafetyConfig()),
            "logging": {"level": "INFO"},
        }
        if config_path.exists():
            loaded = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
            if not isinstance(loaded, dict):
                raise ValueError(f"Config root must be a mapping: {config_path}")
            deep_merge(raw, loaded)

        # Environment overrides are deliberately limited to the paths people
        # change most often when switching between laptop / workstation.
        env_map = {
            "LAI_MODEL_PATH": ("model", "path"),
            "LAI_MMPROJ_PATH": ("model", "mmproj_path"),
            "LAI_CACHE_DB": ("cache", "db_path"),
        }
        for env_name, (section, key) in env_map.items():
            value = os.environ.get(env_name)
            if value:
                raw[section][key] = value
        if os.environ.get("LAI_NO_ANONYMIZE") == "1":
            raw["safety"]["anonymize"] = False

        base = config_path.parent
        cfg = cls(
            model=ModelConfig(**raw["model"]),
            rag=RAGConfig(**raw["rag"]),
            cache=CacheConfig(**raw["cache"]),
            processing=ProcessingConfig(**raw["processing"]),
            safety=SafetyConfig(**raw["safety"]),
            log_level=str(raw.get("logging", {}).get("level", "INFO")).upper(),
            base_dir=str(base),
        )
        cfg.resolve_paths(base)
        return cfg

    def resolve_paths(self, base: Path) -> None:
        """Turn configured relative paths into absolute ones."""
        def resolve(value: str | None) -> str | None:
            if not value:
                return value
            p = Path(value).expanduser()
            return str((base / p).resolve() if not p.is_absolute() else p.resolve())

        self.model.path = resolve(self.model.path) or ""
        self.model.mmproj_path = resolve(self.model.mmproj_path)
        self.cache.db_path = resolve(self.cache.db_path) or ""
        self.cache.image_dir = resolve(self.cache.image_dir) or ""
        self.cache.upload_dir = resolve(self.cache.upload_dir) or ""
        self.cache.embed_dir = resolve(self.cache.embed_dir) or ""

    def to_dict(self) -> dict[str, Any]:
        """Plain dict for shipping config into worker processes."""
        return asdict(self)
