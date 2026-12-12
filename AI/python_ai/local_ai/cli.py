"""Command-line interface: ``python -m local_ai ask ...`` / ``serve``."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Sequence


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="local_ai", description="Offline GGUF file-reading AI")
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--config", help="Path to config.yaml")
    common.add_argument("--json", action="store_true", help="Machine-readable output")
    sub = parser.add_subparsers(dest="command", required=True)

    ask = sub.add_parser("ask", parents=[common], help="Ask a question with optional files")
    ask.add_argument("question")
    ask.add_argument("--file", action="append", default=[], dest="files", help="Repeatable")
    ask.add_argument("--no-rag", action="store_true")
    ask.add_argument("--stream", action="store_true")

    serve = sub.add_parser("serve", parents=[common], help="Start the FastAPI server")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8090)
    serve.add_argument("--reload", action="store_true")

    bench = sub.add_parser("benchmark", parents=[common], help="Measure extraction time per file")
    bench.add_argument("--dir", help="Folder containing sample files")
    bench.add_argument("--files", nargs="*", default=[])
    bench.add_argument("--no-cache", action="store_true")
    return parser


def _emit(payload: dict[str, Any], as_json: bool) -> None:
    if as_json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print(payload.get("answer", ""))
        timings = payload.get("timings_ms")
        if timings:
            print("\nTimings (ms): " + ", ".join(f"{k}={v}" for k, v in timings.items()), file=sys.stderr)
        for source in payload.get("sources", []):
            if source.get("warnings"):
                print(f"[warn] {source['source']}: {'; '.join(source['warnings'])}", file=sys.stderr)


def main(argv: Sequence[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    config_path = args.config

    if args.command == "ask":
        from .config import Config
        from .pipeline import FileReader

        config = Config.load(config_path)
        if args.no_rag:
            config.rag.enabled = False
        reader = FileReader(config=config)
        try:
            answer = reader.ask(args.question, files=[Path(p) for p in args.files], stream=args.stream)
            _emit(answer.to_dict(), args.json)
        finally:
            reader.close()
        return 0

    if args.command == "serve":
        import uvicorn

        uvicorn.run("app:app", host=args.host, port=args.port, reload=args.reload)
        return 0

    if args.command == "benchmark":
        from benchmark import main as benchmark_main

        return benchmark_main(
            [
                *(["--config", config_path] if config_path else []),
                *(["--dir", args.dir] if args.dir else []),
                *(["--files", *args.files] if args.files else []),
                *(["--no-cache"] if args.no_cache else []),
            ]
        )
    return 1


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
