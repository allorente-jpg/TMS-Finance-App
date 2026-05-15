"""
Populate minority_report table from Minority Report by Tiers.xlsx → Summary TIERs tab.

Reads Tier 1 (total sales, DELL sales, minority supplier ratio) and
Tier 2 (individual minority vendor spend by quarter) and inserts into SQLite.
"""
from __future__ import annotations

import sys
from pathlib import Path

import openpyxl

# Ensure project utils are importable
sys.path.insert(0, str(Path(__file__).parent))
from utils import db

SRC = Path(__file__).parent.parent / "Finance" / "TMS" / "Minority Report by Tiers.xlsx"


def _build_col_map(ws):
    """Build list of (col_index, year, quarter) from header rows 4-5."""
    row4 = [c.value for c in ws[4]]
    row5 = [c.value for c in ws[5]]
    col_map = []
    for i in range(len(row4)):
        year = row4[i]
        qtr = row5[i]
        if isinstance(year, (int, float)) and isinstance(qtr, str) and "Q" in qtr.upper():
            col_map.append((i, int(year), qtr.strip().upper()))
    return col_map


def _read_row_values(ws, row_num, col_map):
    """Read numeric values for a row across all quarter columns."""
    cells = list(ws[row_num])
    result = []
    for col_idx, year, qtr in col_map:
        val = cells[col_idx].value if col_idx < len(cells) else None
        if val is not None and not isinstance(val, str):
            result.append((year, qtr, float(val)))
        else:
            result.append((year, qtr, 0.0))
    return result


def main():
    if not SRC.exists():
        print(f"Source file not found: {SRC}")
        return

    wb = openpyxl.load_workbook(str(SRC), data_only=True)
    ws = wb["Summary TIERs"]
    col_map = _build_col_map(ws)
    if not col_map:
        print("Could not parse column headers")
        return

    db.init_db()
    conn = db._conn()

    # Clear existing data
    with db._write_lock:
        conn.execute("DELETE FROM minority_report")
        conn.commit()

    rows_inserted = 0

    # ── Tier 1 rows ──────────────────────────────────────────────────────────
    tier1_rows = {
        8: "TOTAL SALES TMS",
        9: "Tier 1 - TMS Invoice/Sales to DELL",
        10: "TMS Minority Supplier Number",
    }
    for row_num, vendor_name in tier1_rows.items():
        values = _read_row_values(ws, row_num, col_map)
        with db._write_lock:
            for year, qtr, amount in values:
                if amount != 0.0:
                    conn.execute(
                        """INSERT OR REPLACE INTO minority_report
                           (tier, vendor, vendor_type, year, quarter, amount)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        ("Tier 1", vendor_name, None, year, qtr, amount),
                    )
                    rows_inserted += 1
            conn.commit()

    # ── Tier 2 vendor rows (rows 16-27) ──────────────────────────────────────
    tier2_vendor_rows = range(16, 28)  # 16 through 27
    for row_num in tier2_vendor_rows:
        cells = list(ws[row_num])
        vendor_name = cells[1].value  # Column B
        if not vendor_name:
            continue
        vendor_name = str(vendor_name).strip()

        # Vendor type in column 56 (0-indexed = 55)
        vendor_type = None
        if len(cells) > 55 and cells[55].value:
            vendor_type = str(cells[55].value).strip()

        values = _read_row_values(ws, row_num, col_map)
        with db._write_lock:
            for year, qtr, amount in values:
                if amount != 0.0:
                    conn.execute(
                        """INSERT OR REPLACE INTO minority_report
                           (tier, vendor, vendor_type, year, quarter, amount)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        ("Tier 2", vendor_name, vendor_type, year, qtr, amount),
                    )
                    rows_inserted += 1
            conn.commit()

    # ── Tier 2 total (row 28) ────────────────────────────────────────────────
    values = _read_row_values(ws, 28, col_map)
    with db._write_lock:
        for year, qtr, amount in values:
            if amount != 0.0:
                conn.execute(
                    """INSERT OR REPLACE INTO minority_report
                       (tier, vendor, vendor_type, year, quarter, amount)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    ("Tier 2", "Total services from minority own companies", None, year, qtr, amount),
                )
                rows_inserted += 1
        conn.commit()

    db.audit("populate", "minority_report", "*", f"Loaded {rows_inserted} rows from spreadsheet")
    print(f"Done — inserted {rows_inserted} rows into minority_report")


if __name__ == "__main__":
    main()
