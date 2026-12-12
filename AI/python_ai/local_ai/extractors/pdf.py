"""PDF extraction: embedded text first, page PNGs for text-less pages.

OCR is intentionally disabled: pages without embedded text are rendered as
images for the optional mmproj vision path instead of being sent to an OCR engine.
"""

from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from ..logging_utils import get_logger
from ..router import Kind
from .base import ExtractContext, ExtractResult

_LOG = get_logger()
_MIN_TEXT_CHARS = 40


def _pymupdf() -> Any:
    """Prefer the new import name; older PyMuPDF only ships ``fitz``."""
    try:
        import pymupdf  # type: ignore

        return pymupdf
    except ImportError:  # pragma: no cover - legacy PyMuPDF
        import fitz  # type: ignore

        return fitz


def _render_page(
    pdf_path: str, page_index: int, dpi: int, out_path: str
) -> tuple[int, str, str]:
    """Render one text-less page to PNG (picklable worker)."""
    try:
        fitz = _pymupdf()
        document = fitz.open(pdf_path)
        page = document.load_page(page_index)
        pixmap = page.get_pixmap(dpi=dpi, alpha=False)
        out = Path(out_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        pixmap.save(str(out))
        document.close()
        return page_index, str(out), ""
    except Exception as exc:  # noqa: BLE001
        return page_index, "", f"page {page_index + 1} render failed: {exc}"


class PDFExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        try:
            fitz = _pymupdf()
        except ImportError as exc:  # pragma: no cover
            raise ImportError("PDF support needs PyMuPDF (pip install PyMuPDF)") from exc

        pdf_path = Path(path)
        processing = ctx.config_dict.get("processing", {})
        dpi = int(processing.get("page_dpi", 200))
        parallel = bool(processing.get("page_parallel", True))

        document = fitz.open(str(pdf_path))
        page_count = document.page_count
        page_texts: list[str] = [""] * page_count
        images: list[Path] = []
        warnings: list[str] = []
        textless_pages: list[int] = []

        for index in range(page_count):
            page_texts[index] = document.load_page(index).get_text("text").strip()
            if len(page_texts[index]) < _MIN_TEXT_CHARS:
                textless_pages.append(index)
        document.close()

        if textless_pages:
            warnings.append(
                f"{len(textless_pages)} page(s) have no embedded text; "
                "rendered as images (OCR disabled)."
            )
            image_dir = ctx.work_dir / pdf_path.stem
            image_dir.mkdir(parents=True, exist_ok=True)

            if len(textless_pages) == 1:
                parallel = False

            if parallel:
                workers = min(len(textless_pages), 4)
                try:
                    with ProcessPoolExecutor(max_workers=workers) as pool:
                        futures = [
                            pool.submit(
                                _render_page,
                                str(pdf_path),
                                index,
                                dpi,
                                str(image_dir / f"page_{index + 1:03d}.png"),
                            )
                            for index in textless_pages
                        ]
                        for future in as_completed(futures):
                            index, image_path, error = future.result()
                            if error:
                                warnings.append(error)
                                continue
                            images.append(Path(image_path))
                            page_texts[index] = (
                                f"[Page {index + 1} image: {Path(image_path).name}]"
                            )
                except Exception as exc:  # noqa: BLE001 - fall back to sequential
                    _LOG.warning("Parallel page rendering failed (%s); retrying sequentially", exc)
                    parallel = False

            if not parallel:
                for index in textless_pages:
                    _, image_path, error = _render_page(
                        str(pdf_path),
                        index,
                        dpi,
                        str(image_dir / f"page_{index + 1:03d}.png"),
                    )
                    if error:
                        warnings.append(error)
                        continue
                    images.append(Path(image_path))
                    page_texts[index] = f"[Page {index + 1} image: {Path(image_path).name}]"

        text = "\n\n".join(
            f"[Page {i + 1}]\n{value}" for i, value in enumerate(page_texts) if value
        )
        return ExtractResult(
            kind=Kind.PDF.value,
            text=text,
            images=sorted(images),
            metadata={"pages": page_count, "textless_pages": len(textless_pages)},
            warnings=warnings,
        )
