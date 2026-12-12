"""Tiny logging / timing helpers so every stage's cost is visible."""

from __future__ import annotations

import logging
import time
from contextlib import contextmanager
from typing import Iterator

LOGGER_NAME = "pashusahay.local_ai"


def setup_logging(level: str = "INFO") -> logging.Logger:
    """Configure the package logger once and return it."""
    logger = logging.getLogger(LOGGER_NAME)
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(
            logging.Formatter("%(asctime)s | %(levelname)-7s | %(message)s", "%H:%M:%S")
        )
        logger.addHandler(handler)
    logger.propagate = False
    return logger


def get_logger() -> logging.Logger:
    return logging.getLogger(LOGGER_NAME)


@contextmanager
def stage(name: str, detail: str = "") -> Iterator[None]:
    """Log wall-clock time for a block: ``with stage('extract', file.name):``."""
    logger = get_logger()
    started = time.perf_counter()
    suffix = f" [{detail}]" if detail else ""
    logger.debug("start stage %s%s", name, suffix)
    try:
        yield
    finally:
        elapsed_ms = (time.perf_counter() - started) * 1000
        logger.info("TIMING %-12s %9.1f ms%s", name, elapsed_ms, suffix)
