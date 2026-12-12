"""PashuSahay local, offline file-reading AI.

The GGUF model never reads a file directly. Every attachment is converted to
text (and, where useful, to images for a vision model) before prompting.
"""

from .config import Config
from .pipeline import FileReader

__all__ = ["Config", "FileReader"]
__version__ = "1.0.0"
