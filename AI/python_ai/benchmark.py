"""Extraction benchmark: time every supported file type on real local files.

    python benchmark.py --generate
    python benchmark.py --dir C:\path\to\samples
    python benchmark.py --files a.pdf b.jpg --json
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from typing import Any, Sequence

from local_ai.pipeline import FileReader


def generate_samples(folder: Path) -> list[Path]:
    """Create small representative files; skip formats whose library is absent."""
    folder.mkdir(parents=True, exist_ok=True)
    made: list[Path] = []

    def write(name: str, content: str) -> None:
        path = folder / name
        path.write_text(content, encoding="utf-8")
        made.append(path)

    write(
        "sample.txt",
        "Animal case notes\nPatient Name: Test Animal\nPatient ID: A-123\n"
        "DOB: 2020-01-01\nObserved limping on right hind leg after a fall.\n",
    )
    write(
        "sample.json",
        json.dumps(
            {
                "resourceType": "Patient",
                "id": "p-1",
                "name": [{"text": "Test Animal"}],
                "birthDate": "2020-01-01",
                "identifier": [{"value": "A-123"}],
            },
            indent=2,
        ),
    )
    write(
        "sample.hl7",
        "MSH|^~\\&|CLINIC|LOCAL|LAB|LOCAL|202601011200||ORU^R01|1|P|2.5\n"
        "PID|1||A-123||Test^Animal||20200101|U\n"
        "OBR|1|||XRAY^Radiograph\n"
        "OBX|1|ST|RESULT||Limping observed|N|||F\n",
    )
    write(
        "sample.vcf",
        "##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n"
        "chr1\t100\t.\tA\tG\t50\tPASS\t.\n",
    )
    write("sample.fasta", ">seq1 sample sequence\nACGTACGTACGT\n>seq2\nTTTTAAAA\n")

    try:
        import pymupdf as fitz

        doc = fitz.open()
        page = doc.new_page()
        page.insert_text((72, 72), "Veterinary radiograph report: no fracture seen.")
        path = folder / "sample.pdf"
        doc.save(str(path))
        doc.close()
        made.append(path)
    except ImportError:
        pass

    try:
        from PIL import Image, ImageDraw

        image = Image.new("RGB", (640, 360), "white")
        ImageDraw.Draw(image).text((40, 40), "Dog photo - sample", fill="black")
        path = folder / "sample.png"
        image.save(path)
        made.append(path)
    except ImportError:
        pass

    try:
        from docx import Document

        doc = Document()
        doc.add_paragraph("Clinical summary: animal is alert and responsive.")
        path = folder / "sample.docx"
        doc.save(str(path))
        made.append(path)
    except ImportError:
        pass

    try:
        from openpyxl import Workbook

        book = Workbook()
        sheet = book.active
        sheet.append(["Animal", "Temperature", "Note"])
        sheet.append(["Dog", "38.5", "Normal"])
        path = folder / "sample.xlsx"
        book.save(str(path))
        made.append(path)
    except ImportError:
        pass

    try:
        from pptx import Presentation

        presentation = Presentation()
        slide = presentation.slides.add_slide(presentation.slide_layouts[0])
        slide.shapes.title.text = "Animal rescue plan"
        slide.placeholders[1].text = "Check breathing, control bleeding, call vet."
        path = folder / "sample.pptx"
        presentation.save(str(path))
        made.append(path)
    except ImportError:
        pass

    try:
        import nibabel as nib
        import numpy as np

        volume = np.arange(64, dtype=np.int16).reshape(4, 4, 4)
        path = folder / "sample.nii.gz"
        nib.save(nib.Nifti1Image(volume, np.eye(4)), str(path))
        made.append(path)
    except ImportError:
        pass

    try:
        import pydicom
        from pydicom.dataset import Dataset, FileDataset
        from pydicom.uid import ExplicitVRLittleEndian, generate_uid

        meta = Dataset()
        meta.MediaStorageSOPClassUID = generate_uid()
        meta.MediaStorageSOPInstanceUID = generate_uid()
        meta.TransferSyntaxUID = ExplicitVRLittleEndian
        meta.ImplementationClassUID = generate_uid()
        dataset = FileDataset(str(folder / "sample.dcm"), {}, file_meta=meta, preamble=b"\0" * 128)
        dataset.PatientName = "Test^Animal"
        dataset.PatientID = "A-123"
        dataset.Modality = "OT"
        dataset.StudyDescription = "Sample study"
        dataset.Rows = 8
        dataset.Columns = 8
        dataset.SamplesPerPixel = 1
        dataset.PhotometricInterpretation = "MONOCHROME2"
        dataset.BitsAllocated = 8
        dataset.BitsStored = 8
        dataset.HighBit = 7
        dataset.PixelRepresentation = 0
        dataset.PixelData = bytes(range(64))
        path = folder / "sample.dcm"
        dataset.save_as(str(path), enforce_file_format=True)
        made.append(path)
    except Exception:
        pass

    return made


def run(files: Sequence[Path], config_path: str | None, no_cache: bool) -> list[dict[str, Any]]:
    reader = FileReader(config_path)
    if no_cache:
        reader.config.cache.enabled = False
        reader.cache.enabled = False
    rows: list[dict[str, Any]] = []
    try:
        for path in files:
            started = time.perf_counter()
            results = reader.ingest([path])
            elapsed = (time.perf_counter() - started) * 1000
            result = results[0] if results else None
            rows.append(
                {
                    "file": path.name,
                    "kind": result.kind if result else "unknown",
                    "bytes": path.stat().st_size if path.exists() else 0,
                    "extraction_ms": round(elapsed, 1),
                    "text_chars": len(result.text) if result else 0,
                    "images": len(result.images) if result else 0,
                    "warnings": result.warnings if result else [f"missing: {path}"],
                }
            )
    finally:
        reader.close()
    return rows


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Benchmark local extraction")
    parser.add_argument("--dir", help="Folder with sample files")
    parser.add_argument("--files", nargs="*", default=[])
    parser.add_argument("--config")
    parser.add_argument("--generate", action="store_true", help="Generate samples in --dir")
    parser.add_argument("--no-cache", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)

    folder = Path(args.dir) if args.dir else Path("benchmark_samples")
    if args.generate:
        made = generate_samples(folder)
        print(f"Generated {len(made)} sample file(s) in {folder.resolve()}")
    files = [Path(p) for p in args.files]
    if not files:
        files = sorted(p for p in folder.rglob("*") if p.is_file()) if folder.exists() else []
    if not files:
        print("No files to benchmark. Use --generate or --files/--dir.", file=__import__("sys").stderr)
        return 1

    rows = run(files, args.config, args.no_cache)
    if args.json:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
    else:
        header = f"{'FILE':<28}{'KIND':<12}{'BYTES':>10}{'MS':>10}{'CHARS':>9}{'IMG':>5}"
        print(header)
        print("-" * len(header))
        for row in rows:
            print(
                f"{row['file'][:27]:<28}{row['kind'][:11]:<12}{row['bytes']:>10}"
                f"{row['extraction_ms']:>10}{row['text_chars']:>9}{row['images']:>5}"
            )
            for warning in row["warnings"]:
                print(f"  ! {warning}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
