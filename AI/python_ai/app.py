"""FastAPI service for the local file-reading AI.

Run from the ``AI/python_ai`` folder:
    python -m uvicorn app:app --host 127.0.0.1 --port 8090
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from local_ai.logging_utils import get_logger, setup_logging
from local_ai.pipeline import FileReader, UnknownHashError

_LOG = get_logger()
app = FastAPI(title="PashuSahay Local File AI", version="1.0.0")
_reader: FileReader | None = None


def get_reader() -> FileReader:
    global _reader
    if _reader is None:
        _reader = FileReader()
        setup_logging(_reader.config.log_level)
        _LOG.info("FileReader ready | model=%s", _reader.config.model.path)
    return _reader


@app.on_event("shutdown")
def shutdown() -> None:
    global _reader
    if _reader is not None:
        _reader.close()
        _reader = None


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1)
    hashes: list[str] = Field(default_factory=list)
    paths: list[str] = Field(default_factory=list)
    stream: bool = False


def _save_upload(upload: UploadFile, reader: FileReader) -> tuple[str, Path]:
    data = upload.file.read()
    if not data:
        raise HTTPException(status_code=400, detail=f"Empty upload: {upload.filename}")
    limit = int(reader.config.processing.max_upload_bytes)
    if len(data) > limit:
        raise HTTPException(
            status_code=413,
            detail=f"Upload too large: {upload.filename} ({len(data)} bytes > {limit} bytes)",
        )
    suffix = Path(upload.filename or "").suffix[:20] or ".bin"
    file_hash = reader.cache.hash_bytes(data)
    destination = Path(reader.config.cache.upload_dir) / f"{file_hash}{suffix}"
    if not destination.exists():
        destination.write_bytes(data)
    return file_hash, destination


@app.get("/health")
def health() -> dict[str, Any]:
    reader = get_reader()
    payload = reader.status()
    payload["ok"] = Path(reader.config.model.path).exists()
    return payload


@app.get("/status")
def status() -> dict[str, Any]:
    return get_reader().status()


@app.post("/upload")
async def upload(files: list[UploadFile] = File(...)) -> dict[str, Any]:
    reader = get_reader()
    saved: list[tuple[str, Path]] = [_save_upload(item, reader) for item in files]
    results = reader.ingest([path for _, path in saved])
    if len(results) != len(saved):
        raise HTTPException(status_code=500, detail="Extraction result count mismatch")
    return {
        "files": [
            {
                "hash": file_hash,
                "name": path.name,
                "kind": result.kind,
                "text_chars": len(result.text),
                "images": len(result.images),
                "warnings": result.warnings,
            }
            for (file_hash, path), result in zip(saved, results)
        ]
    }


def _resolve_request(req: AskRequest, reader: FileReader) -> Any:
    try:
        results = reader.results_for_hashes(req.hashes)
    except UnknownHashError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    if req.paths:
        extra = reader.ingest([Path(p) for p in req.paths])
        results.extend(extra)
    return results


def _answer(reader: FileReader, question: str, results: Any, stream: bool = False) -> Any:
    try:
        return reader.ask(question, results=results, stream=stream)
    except (ImportError, FileNotFoundError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/ask")
def ask(req: AskRequest) -> dict[str, Any]:
    reader = get_reader()
    results = _resolve_request(req, reader)
    answer = _answer(reader, req.question, results, req.stream)
    return answer.to_dict()


@app.post("/ask/files")
async def ask_files(
    question: str = Form(...), files: list[UploadFile] = File(...)
) -> dict[str, Any]:
    reader = get_reader()
    saved = [_save_upload(item, reader) for item in files]
    results = reader.ingest([path for _, path in saved])
    if len(results) != len(saved):
        raise HTTPException(status_code=500, detail="Extraction result count mismatch")
    answer = _answer(reader, question, results)
    payload = answer.to_dict()
    payload["files"] = [
        {"hash": file_hash, "name": path.name, "kind": result.kind}
        for (file_hash, path), result in zip(saved, results)
    ]
    return payload


@app.post("/ask/stream")
def ask_stream(req: AskRequest) -> StreamingResponse:
    reader = get_reader()
    results = _resolve_request(req, reader)
    answer = _answer(reader, req.question, results, stream=True)

    def generate() -> Any:
        if isinstance(answer.answer, str):
            yield answer.answer
        else:
            yield from answer.answer

    return StreamingResponse(generate(), media_type="text/plain; charset=utf-8")


if __name__ == "__main__":  # pragma: no cover
    uvicorn.run(app, host="127.0.0.1", port=8090)
