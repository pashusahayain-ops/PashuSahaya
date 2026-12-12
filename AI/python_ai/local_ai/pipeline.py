"""End-to-end orchestration: route → extract → cache → chunk → RAG → GGUF."""

from __future__ import annotations

import os
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable, Iterable, Iterator, Sequence

from .cache import ResultCache
from .chunker import Chunker
from .config import Config
from .extractors import extract_one
from .extractors.base import ExtractContext, ExtractResult
from .logging_utils import get_logger, setup_logging, stage
from .models import Answer
from .prompt import build_prompt, finalise_answer
from .rag import LocalIndex
from .runtime import LlamaRuntime
from .safety import HUMAN_SCOPE_REPLY, anonymize_text, is_human_health, medical_disclaimer
from .vision import describe_images

_LOG = get_logger()
ProgressCallback = Callable[[str, int, int, str], None]


class UnknownHashError(ValueError):
    """Raised when /ask references an upload hash the server cannot resolve."""


def _extract_worker(path: str, config_dict: dict[str, Any], work_dir: str) -> ExtractResult:
    """Picklable ProcessPoolExecutor entry point."""
    ctx = ExtractContext(
        config_dict=config_dict,
        work_dir=Path(work_dir),
        anonymize=bool(config_dict.get("safety", {}).get("anonymize", True)),
    )
    return extract_one(path, ctx)


class FileReader:
    """Main entry point for both the CLI and the FastAPI app."""

    def __init__(self, config_path: str | Path | None = None, config: Config | None = None) -> None:
        self.config = config or Config.load(config_path)
        setup_logging(self.config.log_level)
        for directory in (
            self.config.cache.image_dir,
            self.config.cache.upload_dir,
            self.config.cache.embed_dir,
        ):
            Path(directory).mkdir(parents=True, exist_ok=True)

        self.cache = ResultCache(
            self.config.cache.db_path,
            self.config.cache.image_dir,
            self.config.cache.enabled,
        )
        self.runtime = LlamaRuntime(self.config)
        self.rag = LocalIndex(
            self.config.rag.to_dict() if hasattr(self.config.rag, "to_dict") else vars(self.config.rag),
            self.config.cache.embed_dir,
            self.config.rag.enabled,
        )
        self._results: dict[str, ExtractResult] = {}
        self._hashes: dict[str, str] = {}
        self._executor: ProcessPoolExecutor | None = None
        workers = self.config.processing.workers or os.cpu_count() or 1
        self.workers = max(1, int(workers))

    # -------------------------------------------------------------- ingest ---
    def ingest(
        self, paths: Iterable[str | Path], progress: ProgressCallback | None = None
    ) -> list[ExtractResult]:
        """Extract a batch of files; one bad file never aborts the others."""
        file_paths = [Path(p) for p in paths]
        total = len(file_paths)
        if not total:
            return []

        with stage("ingest", f"{total} file(s)"):
            pending: list[tuple[Path, str]] = []
            ordered_hashes: list[str] = []
            for index, path in enumerate(file_paths, 1):
                if not path.exists():
                    _LOG.warning("Missing file: %s", path)
                    if progress:
                        progress("missing", index, total, path.name)
                    continue
                file_hash = self.cache.hash_file(path)
                ordered_hashes.append(file_hash)
                cached = self.cache.get(file_hash)
                if cached is not None:
                    cached.metadata["source_name"] = path.name
                    self._results[file_hash] = cached
                    self._hashes[file_hash] = str(path)
                    if progress:
                        progress("cache_hit", index, total, path.name)
                    continue
                pending.append((path, file_hash))
                if progress:
                    progress("queued", index, total, path.name)

            if pending:
                config_dict = self.config.to_dict()
                work_dir = str(self.config.cache.image_dir)
                if len(pending) > 1 and self.workers > 1:
                    if self._executor is None:
                        self._executor = ProcessPoolExecutor(max_workers=min(self.workers, len(pending)))
                    futures = {
                        self._executor.submit(
                            _extract_worker, str(path), config_dict, work_dir
                        ): (path, file_hash)
                        for path, file_hash in pending
                    }
                    for index, future in enumerate(as_completed(futures), 1):
                        path, file_hash = futures[future]
                        try:
                            result = future.result()
                        except Exception as exc:  # noqa: BLE001
                            result = ExtractResult(warnings=[f"{type(exc).__name__}: {exc}"])
                        self._store(path, file_hash, result)
                        if progress:
                            progress("extracted", index, len(pending), path.name)
                else:
                    for path, file_hash in pending:
                        ctx = ExtractContext(
                            config_dict=config_dict,
                            work_dir=Path(work_dir),
                            anonymize=self.config.safety.anonymize,
                        )
                        result = extract_one(str(path), ctx)
                        self._store(path, file_hash, result)
                        if progress:
                            progress("extracted", 1, len(pending), path.name)

        # Always return one result per input file, in the original order.
        # Mixing cache hits with fresh extractions used to collapse this into a
        # shorter list, which misaligned hashes/kinds in the HTTP API.
        return [self._results[h] for h in ordered_hashes if h in self._results]

    def _store(self, path: Path, file_hash: str, result: ExtractResult) -> None:
        result.metadata["source_name"] = path.name
        if result.warnings:
            _LOG.warning("%s: %s", path.name, "; ".join(result.warnings))
        self.cache.put(file_hash, result)
        self._results[file_hash] = result
        self._hashes[file_hash] = str(path)

    def results_for_hashes(self, hashes: Sequence[str]) -> list[ExtractResult]:
        """Load results for hashes returned by /upload, re-ingesting if needed."""
        output: list[ExtractResult] = []
        for file_hash in hashes:
            result = self._results.get(file_hash)
            if result is None:
                matches = sorted(Path(self.config.cache.upload_dir).glob(f"{file_hash}.*"))
                if matches:
                    self.ingest([matches[0]])
                    result = self._results.get(file_hash)
            if result is not None:
                output.append(result)
            else:
                _LOG.warning("No extraction found for hash %s", file_hash)
                raise UnknownHashError(f"Unknown file hash: {file_hash}")
        return output

    # ----------------------------------------------------------------- ask ---
    def ask(
        self,
        question: str,
        files: Iterable[str | Path] | None = None,
        results: Sequence[ExtractResult] | None = None,
        stream: bool = False,
        progress: ProgressCallback | None = None,
    ) -> Answer:
        timings: dict[str, float] = {}
        started = time.perf_counter()

        if is_human_health(question):
            return Answer(
                answer=HUMAN_SCOPE_REPLY,
                sources=[],
                timings_ms={"total": (time.perf_counter() - started) * 1000},
                scope_guard=True,
            )

        # Pre-warm the model while files are being extracted (both happen once).
        with ThreadPoolExecutor(max_workers=1) as warmup:
            warm = warmup.submit(self.runtime.load)
            if results is None:
                results = self.ingest(files or [], progress) if files else []
            warm.result()
            runtime = self.runtime
        timings["ingest_and_load"] = (time.perf_counter() - started) * 1000

        chunk_started = time.perf_counter()
        encode, decode = runtime.tokenizer()
        chunker = Chunker(
            chunk_tokens=self.config.rag.chunk_tokens,
            overlap=self.config.rag.chunk_overlap,
            encode=encode,
            decode=decode,
        )
        chunks: list[Any] = []
        kinds: set[str] = set()
        sources: list[dict[str, Any]] = []
        images: list[Path] = []
        for result in results:
            if result.warnings and not result.text:
                continue
            kinds.add(result.kind)
            source = str(result.metadata.get("source_name", "attachment"))
            text = result.text
            if self.config.safety.anonymize:
                text = anonymize_text(text)
            chunks.extend(chunker.split(text, source))
            images.extend(result.images)
            sources.append(
                {
                    "source": source,
                    "kind": result.kind,
                    "text_chars": len(result.text),
                    "images": len(result.images),
                    "warnings": result.warnings,
                }
            )

        vision_text = describe_images(runtime, images, question)
        if vision_text:
            chunks.extend(chunker.split(f"[Vision description]\n{vision_text}", "vision"))
            kinds.add("image")
        timings["chunk"] = (time.perf_counter() - chunk_started) * 1000

        rag_started = time.perf_counter()
        self.rag.build(chunks)
        evidence = self.rag.query(question, self.config.rag.top_k) if chunks else []
        timings["rag"] = (time.perf_counter() - rag_started) * 1000

        is_medical = bool(kinds & {"dicom", "nifti", "hl7", "fhir", "ecg", "image", "pdf"})
        prompt = build_prompt(question, evidence, kinds)

        gen_started = time.perf_counter()
        raw = runtime.complete(prompt, stream=stream)
        if stream:
            answer: str | Iterator[str] = self._stream_with_disclaimer(raw, is_medical)
        else:
            answer = finalise_answer(str(raw), self.config.safety.disclaimer, is_medical)
        timings["generate"] = (time.perf_counter() - gen_started) * 1000
        timings["total"] = (time.perf_counter() - started) * 1000

        return Answer(
            answer=answer,
            sources=sources,
            timings_ms=timings,
            rag=self.rag.stats(),
            medical=is_medical,
        )

    def _stream_with_disclaimer(self, tokens: Iterator[str], is_medical: bool) -> Iterator[str]:
        for token in tokens:
            yield token
        if is_medical:
            yield f"\n\n{medical_disclaimer(self.config.safety.disclaimer)}"

    # --------------------------------------------------------------- status --
    def status(self) -> dict[str, Any]:
        return {
            "model": self.config.model.path,
            "model_loaded": self.runtime.loaded,
            "device": self.runtime.device,
            "has_vision": self.runtime.has_vision,
            "cache": self.cache.stats(),
            "rag": self.rag.stats(),
            "workers": self.workers,
        }

    def close(self) -> None:
        if self._executor is not None:
            self._executor.shutdown(wait=True)
            self._executor = None
        self.runtime.close()
        self.cache.close()
