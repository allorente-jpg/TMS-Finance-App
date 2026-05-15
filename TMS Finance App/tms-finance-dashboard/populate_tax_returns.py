"""
Populate tax_returns from the Finance/TMS/Tax Returns folder.

Scans the folder structure, identifies files belonging to TMS, QHE US (QHE),
and QHE Mexico, creates records by year, and copies documents into the
app's managed storage at ~/.tms-finance/tax_return_docs/.
"""
from __future__ import annotations

import shutil
import sys
import uuid
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from utils import db, config_manager

TAX_DIR = Path(__file__).parent.parent / "Finance" / "TMS" / "Tax Returns"
DOCS_BASE = Path.home() / ".tms-finance" / "tax_return_docs"

# ── Mapping: folder → company name in the app ────────────────────────────────
# Only the three requested entities
ENTITY_MAP = {
    "TMS": "TMS",
    "QHE": "QHE US",
    "QHE Mexico": "QHE Mexico",
}

# Files/folders to skip
SKIP = {".DS_Store", "__MACOSX"}


def _find_files_recursive(folder: Path) -> list[Path]:
    """Return all real files under folder, skipping junk."""
    results = []
    if not folder.is_dir():
        return results
    for item in sorted(folder.rglob("*")):
        if item.is_file() and item.name not in SKIP and not item.name.startswith("."):
            results.append(item)
    return results


def _guess_year_from_path(file_path: Path, folder_year: str | None) -> int | None:
    """Try to extract tax year from the folder name or filename."""
    # 1. Folder name is a year
    if folder_year and folder_year.isdigit() and 2000 <= int(folder_year) <= 2030:
        return int(folder_year)
    # 2. Look for 4-digit year in filename
    import re
    name = file_path.stem
    # Find all 4-digit numbers that look like years
    years = [int(m) for m in re.findall(r'\b(20[0-2]\d)\b', name)]
    if years:
        return min(years)  # Earliest year is typically the tax year
    return None


def main():
    if not TAX_DIR.exists():
        print(f"Tax Returns folder not found: {TAX_DIR}")
        return

    db.init_db()

    # Load existing data (or start fresh)
    existing = config_manager.load_setting("tax_returns", {})
    if not isinstance(existing, dict):
        existing = {}

    total_records = 0
    total_docs = 0

    for folder_name, company in ENTITY_MAP.items():
        entity_dir = TAX_DIR / folder_name
        if not entity_dir.exists():
            print(f"  Skipping {company}: folder not found ({entity_dir})")
            continue

        # Group files by year subfolder
        year_folders = {}

        # Check if entity has year subfolders (TMS/2018, TMS/2020, etc.)
        for child in sorted(entity_dir.iterdir()):
            if child.name in SKIP or child.name.startswith("."):
                continue
            if child.is_dir():
                # This is a year folder (e.g., "2018", "2020") or a subfolder
                files = _find_files_recursive(child)
                if files:
                    year = _guess_year_from_path(child, child.name)
                    if year:
                        year_folders.setdefault(year, []).extend(files)
                    else:
                        # Put in unknown bucket
                        year_folders.setdefault(None, []).extend(files)
            elif child.is_file():
                # File directly in entity folder
                year = _guess_year_from_path(child, None)
                year_folders.setdefault(year, []).append(child)

        # Build records for this company
        records = existing.get(company, [])
        existing_years = {r["year"] for r in records if "year" in r}

        for year, files in sorted(year_folders.items(), key=lambda x: (x[0] or 0)):
            if year in existing_years:
                # Find existing record and add new docs
                record = next(r for r in records if r.get("year") == year)
            else:
                record = {
                    "id": str(uuid.uuid4()),
                    "company": company,
                    "year": year or 0,
                    "status": "Filed",
                    "notes": "",
                    "documents": [],
                }
                records.append(record)
                total_records += 1

            # Copy documents
            rec_docs_dir = DOCS_BASE / record["id"]
            rec_docs_dir.mkdir(parents=True, exist_ok=True)

            existing_doc_names = {d["name"] for d in record.get("documents", [])}

            for src in files:
                # Skip zip files and duplicates
                if src.suffix.lower() == ".zip":
                    continue

                filename = src.name
                # Avoid duplicate uploads
                if filename in existing_doc_names:
                    continue

                dest = rec_docs_dir / filename
                if dest.exists():
                    stem, suffix = src.stem, src.suffix
                    ts = datetime.now().strftime("%Y%m%d%H%M%S")
                    filename = f"{stem}_{ts}{suffix}"
                    dest = rec_docs_dir / filename

                shutil.copy2(str(src), str(dest))

                doc_meta = {
                    "name": filename,
                    "path": str(dest),
                    "uploaded_at": datetime.now().isoformat(),
                    "original_path": str(src),
                }
                record.setdefault("documents", []).append(doc_meta)
                existing_doc_names.add(filename)
                total_docs += 1

            doc_count = len(record.get("documents", []))
            print(f"  {company} {year}: {doc_count} document(s)")

        existing[company] = records

    # Save
    config_manager.save_setting("tax_returns", existing)
    db.audit("populate", "tax_returns", "*",
             f"Loaded {total_records} records, {total_docs} documents")
    print(f"\nDone — {total_records} new records, {total_docs} documents copied")


if __name__ == "__main__":
    main()
