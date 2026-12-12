"""Prompt construction: evidence is appended, never left implicit."""

from __future__ import annotations

from typing import Any, Iterable

from .safety import medical_disclaimer

_MEDICAL_KINDS = {"dicom", "nifti", "hl7", "fhir", "ecg", "pdf", "image", "docx", "xlsx", "pptx"}

SYSTEM = (
    "You are PashuSahay, an offline assistant for animal health, veterinary support "
    "and animal rescue. Answer only from the user's question and the FILE EVIDENCE "
    "provided below. Be concise and practical. If the evidence is insufficient, say so. "
    "Never output planning notes, reasoning headings, or 'Analysis'. Never claim you "
    "cannot read files or images — the evidence is already extracted for you. "
    "For animal clinical cases, do not present findings as a final diagnosis."
)


def build_prompt(question: str, evidence: Iterable[tuple[Any, float]], kinds: set[str]) -> str:
    blocks: list[str] = []
    for chunk, score in evidence:
        blocks.append(
            f"--- evidence: {chunk.source} (chunk {chunk.index + 1}, score {score:.3f}) ---\n"
            f"{chunk.text}"
        )
    evidence_text = "\n\n".join(blocks) if blocks else "(no file evidence supplied)"
    system = SYSTEM
    if kinds & _MEDICAL_KINDS:
        system += (
            " This is animal-health awareness, not a medical diagnosis; "
            "never copy that reminder as the answer."
        )
    return (
        f"{system}\n\n"
        f"FILE EVIDENCE:\n{evidence_text}\n\n"
        f"USER QUESTION:\n{question}\n\n"
        "ANSWER:"
    )


def finalise_answer(answer: str, disclaimer: str, is_medical: bool) -> str:
    """Strip accidental reasoning leaks, then add a deterministic disclaimer."""
    cleaned = answer.strip()
    leak_markers = ("### Analysis", "Analysis:", "Planning:", "Let me think", "Reasoning:")
    for marker in leak_markers:
        position = cleaned.find(marker)
        if position >= 0:
            cleaned = cleaned[:position].strip()
    if is_medical:
        disclaimer_text = medical_disclaimer(disclaimer)
        # The disclaimer must be the final text, even if the model repeated it
        # in the middle of its answer.
        if not cleaned.lower().endswith(disclaimer_text.lower()):
            cleaned = f"{cleaned}\n\n{disclaimer_text}" if cleaned else disclaimer_text
    return cleaned
