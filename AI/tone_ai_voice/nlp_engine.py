"""
Lightweight per-language NLP Emotion & Prosody Engine.
Detects sentence intent/sentiment (question, excitement, greeting, gratitude,
empathy, or neutral) and returns natural human-like prosody adjustments
(rate and pitch deltas) WITHOUT adding or modifying any words in the text.
"""

import re

INTENT_PROSODY = {
    "greeting":  {"rate_delta": 4,   "pitch_delta": 8},
    "question":  {"rate_delta": -2,  "pitch_delta": 10},
    "excited":   {"rate_delta": 10,  "pitch_delta": 14},
    "gratitude": {"rate_delta": -4,  "pitch_delta": 6},
    "sad":       {"rate_delta": -10, "pitch_delta": -10},
    "neutral":   {"rate_delta": 0,   "pitch_delta": 0},
}

_GREETING_RE = re.compile(r"\b(hi|hello|hey|namaste|nomoshkar|hola|bonjour)\b|नमस्ते|নমস্কার|வணக்கம்|నమస్కారం", re.I)
_GRATITUDE_RE = re.compile(r"\b(thank|thanks|dhanyabad|shukriya|gracias|merci)\b|धन्यवाद|ধন্যবাদ", re.I)
_SAD_RE = re.compile(r"\b(sorry|sad|bad|hurt|unfortunate|miss)\b|দুঃখ|খারাপ|बुरा", re.I)


def detect_intent(text: str) -> str:
    t = text.strip()
    if "?" in t or "？" in t:
        return "question"
    if "!" in t or "！" in t:
        return "excited"
    if _GREETING_RE.search(t):
        return "greeting"
    if _GRATITUDE_RE.search(t):
        return "gratitude"
    if _SAD_RE.search(t):
        return "sad"
    return "neutral"


def get_nlp_prosody(text: str) -> tuple[str, int, int]:
    """
    Analyze text intent and return (intent, rate_delta_pct, pitch_delta_hz)
    without altering the user's text.
    """
    intent = detect_intent(text)
    prosody = INTENT_PROSODY.get(intent, INTENT_PROSODY["neutral"])
    return intent, prosody["rate_delta"], prosody["pitch_delta"]
