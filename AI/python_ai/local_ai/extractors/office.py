"""Office formats: DOCX, XLSX, PPTX via small, pure-python readers."""

from __future__ import annotations

from pathlib import Path

from ..router import Kind
from .base import ExtractContext, ExtractResult

_MAX_ROWS = 5000
_MAX_COLS = 80


class DocxExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        try:
            from docx import Document
        except ImportError as exc:  # pragma: no cover
            raise ImportError("DOCX support needs python-docx") from exc

        document = Document(path)
        lines = [p.text.strip() for p in document.paragraphs if p.text.strip()]
        tables = 0
        for table in document.tables:
            tables += 1
            for row in table.rows:
                cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
                if any(cells):
                    lines.append(" | ".join(cells))
        return ExtractResult(
            kind=Kind.OFFICE_DOCX.value,
            text="\n".join(lines),
            metadata={"paragraphs": len(document.paragraphs), "tables": tables},
        )


class XlsxExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        try:
            from openpyxl import load_workbook
        except ImportError as exc:  # pragma: no cover
            raise ImportError("XLSX support needs openpyxl") from exc

        workbook = load_workbook(path, read_only=True, data_only=True)
        chunks: list[str] = []
        sheet_info: dict[str, int] = {}
        for sheet in workbook.worksheets:
            rows_written = 0
            chunks.append(f"[Sheet: {sheet.title}]")
            for row in sheet.iter_rows(max_col=_MAX_COLS, values_only=True):
                values = ["" if value is None else str(value) for value in row]
                if not any(values):
                    continue
                chunks.append(" | ".join(values))
                rows_written += 1
                if rows_written >= _MAX_ROWS:
                    chunks.append("[Rows truncated]")
                    break
            sheet_info[sheet.title] = rows_written
        workbook.close()
        return ExtractResult(
            kind=Kind.OFFICE_XLSX.value,
            text="\n".join(chunks),
            metadata={"sheets": sheet_info},
        )


class PptxExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        try:
            from pptx import Presentation
        except ImportError as exc:  # pragma: no cover
            raise ImportError("PPTX support needs python-pptx") from exc

        presentation = Presentation(path)
        lines: list[str] = []
        for index, slide in enumerate(presentation.slides, 1):
            lines.append(f"[Slide {index}]")
            for shape in slide.shapes:
                if shape.has_text_frame and shape.text_frame.text.strip():
                    lines.append(shape.text_frame.text.strip())
            if slide.has_notes_slide:
                notes = slide.notes_slide.notes_text_frame.text.strip()
                if notes:
                    lines.append(f"[Notes] {notes}")
        return ExtractResult(
            kind=Kind.OFFICE_PPTX.value,
            text="\n".join(lines),
            metadata={"slides": len(presentation.slides)},
        )
