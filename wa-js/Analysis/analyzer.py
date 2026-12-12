"""Degraded image/KB helpers for the offline WhatsApp build.

When the real SpeciesNet/custom models are absent, analysis must never claim a
visual diagnosis. The backend Anaya model remains the primary chat engine.
"""

print("[Analysis] Offline analyzer stubs loaded (no SpeciesNet/custom models).")


def load_speciesnet():
    return None


def load_custom_models():
    return {}


def load_vet_kb():
    return {
        "status": "degraded",
        "message": "Local veterinary knowledge base is not installed; using Anaya backend.",
        "diseases": [],
    }


def nearby_hospitals(lat=None, lng=None, state=None, limit=3):
    return []


def analyze_image(path, state=None, lat=None, lng=None):
    return {
        "degraded": True,
        "detection": {
            "species": "Not identified",
            "category": "Livestock",
        },
        "custom_diagnosis": [],
        "problem": {
            "name": "General animal health",
            "severity": "Unknown",
        },
        "upai": {
            "immediate": (
                "No local vision model is installed, so no image was analyzed. "
                "Describe the animal, age, symptoms and duration to Anaya, or "
                "contact a veterinarian / call 1962 for an emergency."
            ),
        },
        "warning": "Local vision model unavailable - text-only triage via Anaya Sen AI.",
    }
