"""llama.cpp runtime: load the GGUF exactly once, then stream completions."""

from __future__ import annotations

import base64
import os
import subprocess
from pathlib import Path
from typing import Any, Iterator, Sequence

from .config import Config
from .logging_utils import get_logger, stage

_LOG = get_logger()


def _cuda_available() -> bool:
    """Cheap, dependency-free CUDA check used when n_gpu_layers is -1."""
    try:
        result = subprocess.run(
            ["nvidia-smi", "-L"], capture_output=True, text=True, timeout=5, check=False
        )
        output = result.stdout or ""
        return result.returncode == 0 and ("GPU" in output or "CUDA" in output)
    except (OSError, subprocess.SubprocessError):
        return False


class LlamaRuntime:
    """Thin wrapper over ``llama_cpp.Llama`` with one-time model loading."""

    def __init__(self, config: Config) -> None:
        self.config = config
        self._model: Any = None
        self._llama_module: Any = None
        self.n_gpu_layers = 0
        self.device = "cpu"
        self.has_vision = False

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def _prepare_dll_dirs(self) -> None:
        """On Windows, make the repo's CUDA DLLs discoverable before import."""
        if os.name != "nt":
            return
        base = Path(self.config.base_dir)
        for relative in ("../bin", "../bin/cuda", "../bin/cudart"):
            directory = (base / relative).resolve()
            if not directory.is_dir():
                continue
            os.environ["PATH"] = f"{directory}{os.pathsep}{os.environ.get('PATH', '')}"
            if hasattr(os, "add_dll_directory"):
                try:
                    os.add_dll_directory(str(directory))
                except OSError:
                    pass
            _LOG.debug("Added DLL directory: %s", directory)

    # ---------------------------------------------------------------- load ---
    def load(self) -> Any:
        if self._model is not None:
            return self._model
        self._prepare_dll_dirs()
        try:
            import llama_cpp
        except ImportError as exc:  # pragma: no cover
            raise ImportError(
                "llama-cpp-python is required. See README for the Windows wheel install."
            ) from exc

        model_cfg = self.config.model
        model_path = Path(model_cfg.path)
        if not model_path.exists():
            raise FileNotFoundError(f"GGUF model not found: {model_path}")

        try:
            offload_supported = bool(llama_cpp.llama_supports_gpu_offload())
        except Exception:  # noqa: BLE001 - older wheels may not expose the probe
            offload_supported = False
        if not offload_supported:
            _LOG.debug("Installed wheel has no GPU offload support; using CPU path")

        requested = int(model_cfg.n_gpu_layers)
        if requested < 0:
            gpu = offload_supported and _cuda_available()
            self.n_gpu_layers = 99 if gpu else 0
            self.device = "cuda" if gpu else "cpu"
        else:
            self.n_gpu_layers = requested if offload_supported else 0
            self.device = "cuda" if self.n_gpu_layers > 0 else "cpu"
        _LOG.info(
            "Loading GGUF once | model=%s | device=%s | n_gpu_layers=%d",
            model_path.name,
            self.device,
            self.n_gpu_layers,
        )

        threads = model_cfg.threads or os.cpu_count() or 4
        kwargs: dict[str, Any] = {
            "model_path": str(model_path),
            "n_ctx": int(model_cfg.n_ctx),
            "n_gpu_layers": self.n_gpu_layers,
            "n_threads": int(threads),
            "temperature": float(model_cfg.temperature),
            "top_p": float(model_cfg.top_p),
            "repeat_penalty": float(model_cfg.repeat_penalty),
            "use_mmap": True,
            "verbose": False,
        }

        mmproj = model_cfg.mmproj_path
        if mmproj and Path(mmproj).exists():
            for key in ("mmproj_path", "clip_model_path"):
                attempt = dict(kwargs)
                attempt[key] = mmproj
                try:
                    with stage("load_multimodal", Path(mmproj).name):
                        self._model = llama_cpp.Llama(**attempt)
                    self.has_vision = True
                    break
                except TypeError:
                    continue
            if self._model is None:
                _LOG.warning("mmproj could not be loaded; continuing text-only")
        if self._model is None:
            with stage("load_model", model_path.name):
                self._model = llama_cpp.Llama(**kwargs)

        self._llama_module = llama_cpp
        return self._model

    # ----------------------------------------------------------- tokenize ---
    def tokenizer(self) -> tuple[Any, Any]:
        """Return (encode, decode) callables backed by the model tokenizer."""
        model = self.load()

        def encode(text: str) -> list[int]:
            return list(model.tokenize(text.encode("utf-8")))

        def decode(tokens: Sequence[int]) -> str:
            return model.detokenize(list(tokens)).decode("utf-8", errors="replace")

        return encode, decode

    # ---------------------------------------------------------- completion ---
    def complete(self, prompt: str, max_tokens: int | None = None, stream: bool = False) -> Any:
        """Generate with the GGUF model's chat template (Gemma-3 needs this)."""
        model = self.load()
        options: dict[str, Any] = {
            "max_tokens": int(max_tokens or self.config.model.max_tokens),
            "temperature": float(self.config.model.temperature),
            "top_p": float(self.config.model.top_p),
            "repeat_penalty": float(self.config.model.repeat_penalty),
            "stop": ["USER QUESTION:", "\n\nUser:", "### Analysis", "Analysis:"],
        }
        messages = [{"role": "user", "content": prompt}]
        if stream:
            return self._stream(model, messages, options)
        response = model.create_chat_completion(messages=messages, **options)
        return response["choices"][0]["message"]["content"]

    def _stream(
        self, model: Any, messages: list[dict[str, str]], options: dict[str, Any]
    ) -> Iterator[str]:
        for chunk in model.create_chat_completion(messages=messages, stream=True, **options):
            delta = chunk["choices"][0].get("delta", {})
            text = delta.get("content", "") if isinstance(delta, dict) else ""
            if text:
                yield text

    # --------------------------------------------------------------- vision --
    def describe_images(self, images: Sequence[Path], question: str) -> str:
        """Best-effort multimodal call; text-only models simply return ''."""
        if not self.has_vision or not images:
            return ""
        model = self.load()
        content: list[dict[str, Any]] = [
            {
                "type": "text",
                "text": (
                    "Describe only what is visible. Identify the animal species, obvious "
                    "injuries or abnormalities, and the scene. Be brief. "
                    f"User context: {question}"
                ),
            }
        ]
        for path in images[:4]:
            encoded = base64.b64encode(Path(path).read_bytes()).decode("ascii")
            content.append(
                {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{encoded}"}}
            )
        try:
            response = model.create_chat_completion(
                messages=[{"role": "user", "content": content}],
                max_tokens=160,
                temperature=0.1,
            )
            return str(response["choices"][0]["message"]["content"]).strip()
        except Exception as exc:  # noqa: BLE001
            _LOG.warning("Multimodal description failed: %s", exc)
            self.has_vision = False
            return ""

    def close(self) -> None:
        self._model = None
        self._llama_module = None
