"""ECG / EDF / WFDB: header summary, signal stats and an optional plot."""

from __future__ import annotations

from pathlib import Path

import numpy as np

from ..router import Kind
from .base import ExtractContext, ExtractResult


def _save_plot(signal: np.ndarray, out: Path) -> bool:
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        return False
    try:
        segment = signal[: min(len(signal), 2000)]
        figure, axis = plt.subplots(figsize=(8, 2.5), dpi=110)
        axis.plot(np.arange(len(segment)), segment, linewidth=0.7)
        axis.set_title("Lead I (first samples)")
        axis.set_xlabel("sample")
        axis.set_ylabel("amplitude")
        figure.tight_layout()
        out.parent.mkdir(parents=True, exist_ok=True)
        figure.savefig(out, format="PNG")
        plt.close(figure)
        return True
    except Exception:
        return False


def _signal_lines(signal: np.ndarray, label: str) -> list[str]:
    flat = np.asarray(signal, dtype=np.float32).ravel()
    if flat.size == 0:
        return [f"{label}: no samples"]
    return [
        f"{label}: samples={flat.size}",
        f"min={float(np.min(flat)):.3f} max={float(np.max(flat)):.3f}",
        f"mean={float(np.mean(flat)):.3f} std={float(np.std(flat)):.3f}",
    ]


class ECGExtractor:
    def extract(self, path: str, ctx: ExtractContext) -> ExtractResult:
        source = Path(path)
        lines: list[str] = []
        images: list[Path] = []
        metadata: dict[str, object] = {}
        signal: np.ndarray | None = None

        if source.suffix.lower() == ".edf":
            try:
                import mne
            except ImportError as exc:  # pragma: no cover
                raise ImportError("EDF support needs mne") from exc
            raw = mne.io.read_raw_edf(str(source), preload=True, verbose=False)
            metadata["channels"] = len(raw.ch_names)
            metadata["duration_s"] = round(float(raw.n_times / raw.info["sfreq"]), 2)
            lines.append("[EDF recording]")
            lines.extend(f"channel: {name}" for name in raw.ch_names[:40])
            data = raw.get_data()[:1]
            signal = data[0]
            lines.extend(_signal_lines(signal, "Lead I"))
        else:
            try:
                import wfdb
            except ImportError as exc:  # pragma: no cover
                raise ImportError("WFDB support needs wfdb") from exc
            record = wfdb.rdrecord(str(source.with_suffix("")))
            metadata["channels"] = len(record.sig_name)
            metadata["sample_rate"] = record.fs
            lines.append("[WFDB recording]")
            lines.extend(f"channel: {name}" for name in record.sig_name[:40])
            signal = record.p_signal[:, 0]
            lines.extend(_signal_lines(signal, "Lead I"))

        if signal is not None:
            out = ctx.work_dir / f"{source.stem}_ecg.png"
            if _save_plot(signal, out):
                images.append(out)
                lines.append(f"Plot available: {out.name}")
            else:
                metadata["plot"] = "matplotlib unavailable"

        return ExtractResult(
            kind=Kind.ECG.value,
            text="\n".join(lines),
            images=images,
            metadata=metadata,
        )
