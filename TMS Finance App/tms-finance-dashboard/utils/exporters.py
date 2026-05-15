"""
Exporters: CSV and PDF export helpers.
These return bytes/paths and are called from the API layer.
"""
from __future__ import annotations

import csv
import io
from pathlib import Path


def list_of_dicts_to_csv_bytes(rows: list[dict]) -> bytes:
    """Serialize a list of dicts to UTF-8 encoded CSV bytes."""
    if not rows:
        return b""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue().encode("utf-8")


def save_csv(rows: list[dict], path: str | Path) -> None:
    data = list_of_dicts_to_csv_bytes(rows)
    Path(path).write_bytes(data)
