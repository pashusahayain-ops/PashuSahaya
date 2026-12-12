"""VCF and FASTA: headers, counts and short previews."""

from __future__ import annotations

from pathlib import Path

from ..router import Kind
from .base import ExtractContext, ExtractResult

_PREVIEW = 25


class VCFExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        lines: list[str] = []
        records = 0
        with Path(path).open("r", encoding="utf-8", errors="replace") as handle:
            for line in handle:
                if line.startswith("##"):
                    lines.append(line.strip())
                elif line.startswith("#CHROM"):
                    lines.append(line.strip())
                elif line.strip() and not line.startswith("#"):
                    records += 1
                    if records <= _PREVIEW:
                        lines.append(line.strip())
        lines.insert(0, f"[VCF] variants: {records}")
        return ExtractResult(
            kind=Kind.GENOMICSVCF.value,
            text="\n".join(lines),
            metadata={"variants": records},
        )


class FASTAExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        records: list[tuple[str, str]] = []
        header: str | None = None
        chunks: list[str] = []
        with Path(path).open("r", encoding="utf-8", errors="replace") as handle:
            for raw in handle:
                line = raw.strip()
                if not line:
                    continue
                if line.startswith(">"):
                    if header is not None:
                        records.append((header, "".join(chunks)))
                    header = line[1:]
                    chunks = []
                else:
                    chunks.append(line)
        if header is not None:
            records.append((header, "".join(chunks)))

        lines = [f"[FASTA] sequences: {len(records)}"]
        for name, sequence in records[:_PREVIEW]:
            lines.append(f">{name}")
            lines.append(f"length={len(sequence)}")
            lines.append(sequence[:500] + ("..." if len(sequence) > 500 else ""))
        return ExtractResult(
            kind=Kind.GENOMICSFASTA.value,
            text="\n".join(lines),
            metadata={"sequences": len(records)},
        )
