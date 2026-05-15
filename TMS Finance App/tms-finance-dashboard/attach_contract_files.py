"""
One-time script to attach PDF/docx files from the contracts directory
to existing contract records in contracts.json.
"""
import json
from pathlib import Path

CONTRACTS_DIR = Path(__file__).parent.parent / "contracts"
CONTRACTS_JSON = Path.home() / ".tms-finance" / "contracts.json"


def main():
    with open(CONTRACTS_JSON, "r", encoding="utf-8") as f:
        contracts = json.load(f)

    # Build a mapping: contract company (lowercase) -> contract index(es)
    # We'll match files to contracts by company name + notes references
    all_files = list(CONTRACTS_DIR.rglob("*"))
    # Filter to real document files (skip temp ~$ files, .DS_Store, etc.)
    doc_files = [
        f for f in all_files
        if f.is_file()
        and f.suffix.lower() in (".pdf", ".docx", ".doc", ".xlsx")
        and not f.name.startswith("~$")
        and not f.name.startswith(".")
    ]

    print(f"Found {len(doc_files)} document files in {CONTRACTS_DIR}")

    # Define explicit file-to-contract mappings
    # Each entry: (file path pattern or substring, contract index)
    # Contract indices match the order in populate_contracts.py (0-indexed)

    # Build mapping rules: list of (file_match_func, contract_indices)
    mappings = []

    def path_contains(substrings):
        """Return a matcher that checks if any substring is in the file path."""
        if isinstance(substrings, str):
            substrings = [substrings]
        def matcher(fp):
            fp_lower = str(fp).lower()
            return all(s.lower() in fp_lower for s in substrings)
        return matcher

    def path_any(substrings):
        """Return a matcher that checks if any substring matches."""
        def matcher(fp):
            fp_lower = str(fp).lower()
            return any(s.lower() in fp_lower for s in substrings)
        return matcher

    # Helper to find contract by company name
    def find_by_company(name):
        matches = []
        for i, c in enumerate(contracts):
            if name.lower() in c.get("company", "").lower():
                matches.append(i)
        return matches

    def find_by_company_and_number(name, number):
        for i, c in enumerate(contracts):
            if name.lower() in c.get("company", "").lower() and number.lower() in c.get("contract_number", "").lower():
                return [i]
        return []

    # ── Dell Master SOW (index 0) ──
    mappings.append((path_contains(["DELL", "Original SOW signed in 2009"]), 0))
    mappings.append((path_contains(["TMS Transp and WH Amendment No. 2"]), 0))
    mappings.append((path_contains(["Amendment No. 4 to SOW A"]), 0))
    mappings.append((path_contains(["Trade Management Solutions LP SOW Amendment final"]), 0))
    mappings.append((path_contains(["Amendment No. 2 to Statement of Work A"]), 0))
    mappings.append((path_contains(["MDM VM form"]), 0))
    mappings.append((path_contains(["DELL", "Master WH Contract"]), 0))

    # ── Dell Austin WH (index 1) ──
    mappings.append((path_contains(["TMS Contract with DELL Austin WH"]), 1))
    mappings.append((path_contains(["SLC Contract signed with final rates"]), 1))
    mappings.append((path_contains(["TMS-DELL AUS SLC AMENDMENT"]), 1))
    mappings.append((path_contains(["Commencement Letter"]), 1))

    # ── Dell 2T (index 2) ──
    mappings.append((path_contains(["2T Amendment new rates"]), 2))
    mappings.append((path_contains(["2T Contract Dell Amendment"]), 2))

    # ── Dell Mexico OTR SOW D (index 3) ──
    mappings.append((path_contains(["Statement of Work D"]), 3))
    mappings.append((path_contains(["SOW D"]), 3))
    mappings.append((path_contains(["Amendment 3 to Statement of Work D"]), 3))
    mappings.append((path_contains(["NMew DELL Mexico Lanes OTR", "Rate Card"]), 3))
    mappings.append((path_contains(["NMew DELL Mexico Lanes OTR", "Business Profile"]), 3))
    mappings.append((path_contains(["NMew DELL Mexico Lanes OTR", "Certificate of Filing"]), 3))
    mappings.append((path_contains(["NMew DELL Mexico Lanes OTR", "W9"]), 3))
    mappings.append((path_contains(["NMew DELL Mexico Lanes OTR", "ID Hector"]), 3))
    mappings.append((path_contains(["NMew DELL Mexico Lanes OTR", "audit"]), 3))

    # ── Dell Mexico LCH SOW E (index 4) ──
    mappings.append((path_contains(["SOW E"]), 4))
    mappings.append((path_contains(["ICMSOW_4525"]), 4))

    # ── Dell GCS 2nd Touch (index 5) ──
    mappings.append((path_contains(["GCS SOW"]), 5))
    mappings.append((path_contains(["GCS S_final"]), 5))

    # ── Dell via QHE / Grupo Escalante SOW C (index 6) ──
    mappings.append((path_contains(["GRUPO ESCALANTE"]), 6))
    mappings.append((path_contains(["QHE Contract GE 2024"]), 6))
    mappings.append((path_contains(["CONTRATO_SERVICIOS_LOGISTICOS_4PL"]), 6))

    # ── Toyota (index 7) ──
    mappings.append((path_contains(["Toyota"]), 7))

    # ── Fisker (index 8) ──
    mappings.append((path_any(["FISKER", "Fisker"]), 8))

    # ── Bluereef (index 9) ──
    mappings.append((path_any(["BLUEREEF", "Bluereef"]), 9))

    # ── Intermaco (index 10) ──
    mappings.append((path_contains(["Intermaco"]), 10))
    mappings.append((path_contains(["DELL", "Contract Intermaco FFWD"]), 10))

    # ── Mexlink (index 11) ──
    mappings.append((path_any(["MEXLINK", "Mexlink"]), 11))

    # ── Landstar / Andres Pena (index 12) ──
    mappings.append((path_contains(["CONTRACT Andres Pena"]), 12))

    # ── Boldyn Networks (index 13) ──
    mappings.append((path_contains(["BOLDYN"]), 13))

    # ── Meshify (index 14) ──
    mappings.append((path_contains(["Meshify"]), 14))

    # ── CAF NDA (index 15) ──
    mappings.append((path_contains(["CAF NDA"]), 15))

    # ── Broxel (index 16) ──
    mappings.append((path_contains(["Broxel"]), 16))

    # ── Austin WH Lease - AUTX 2200 (index 17) ──
    mappings.append((path_contains(["New Austin Warehouse", "Executed Lease"]), 17))
    mappings.append((path_contains(["New Austin Warehouse", "Commencement"]), 17))

    # ── Medley WH Lease - First Industrial (index 18) ──
    mappings.append((path_contains(["New Warehouse Lease Medley"]), 18))
    mappings.append((path_contains(["Contrato TMS firmado EJI"]), 18))
    mappings.append((path_contains(["Standard Lease Agreement_TMS"]), 18))

    # ── Doral WH - Foundry SVF (index 19) ──
    mappings.append((path_contains(["Foundry SVF"]), 19))
    mappings.append((path_contains(["Lease Agreement Doral WH"]), 19))

    # ── Round Rock Office (index 20) ──
    mappings.append((path_contains(["Amendment 1970 RHD"]), 20))

    # ── Pyramid Security (index 21) ──
    mappings.append((path_contains(["Pyramid Security"]), 21))

    # ── ADT Security (index 22) ──
    mappings.append((path_contains(["ADT"]), 22))

    # ── Ascend Staffing (index 23) ──
    mappings.append((path_contains(["Ascend Staffing"]), 23))

    # ── Forklift Maintenance (index 24) ──
    mappings.append((path_contains(["Forklift Maintenance"]), 24))

    # ── Waste Management (index 25) ──
    mappings.append((path_contains(["Waste Management"]), 25))

    # ── Phoenix AC (index 26) ──
    mappings.append((path_any(["Phoenix air conditioning", "Air Conditioning Contract"]), 26))

    # ── Absolute Logistics (index 27) ──
    mappings.append((path_contains(["Absolute Logistics"]), 27))

    # ── Lykes (index 28) ──
    mappings.append((path_contains(["Lykes"]), 28))

    # ── Austin Cargo (index 29) ──
    mappings.append((path_contains(["Austin Cargo"]), 29))

    # ── Miami Cargo (index 30) ──
    mappings.append((path_contains(["Miami Cargo"]), 30))

    # ── Total Pack (index 31) ──
    mappings.append((path_contains(["Total Pack"]), 31))

    # ── A&A Worldwide (index 32) ──
    mappings.append((path_any(["A&A Worldwide", "A&A Worlwide"]), 32))
    mappings.append((path_contains(["Commission Agreement"]), 32))

    # ── E Global Freight / Carsten (index 33) ──
    mappings.append((path_contains(["Carsten Office Space"]), 33))

    # ── Raminatrans (index 34) ──
    mappings.append((path_contains(["Raminatrans"]), 34))

    # ── Prova (index 35) ──
    mappings.append((path_contains(["Prova"]), 35))
    mappings.append((path_contains(["QHE-PROVA"]), 35))
    mappings.append((path_contains(["QHE_PROVA"]), 35))
    mappings.append((path_contains(["TMS : QHE contract with Prova"]), 35))
    mappings.append((path_contains(["Contrato de deposito y servicios"]), 35))

    # ── AIO (index 36) ──
    mappings.append((path_contains(["AIO"]), 36))
    mappings.append((path_contains(["ANEXO 1 Alianza"]), 36))

    # ── Chassis Lease (index 37) ──
    mappings.append((lambda fp: "chassis lease agreement 2025" in str(fp).lower() and "better way" not in str(fp).lower(), 37))

    # ── Better Way Logistics (index 38) ──
    mappings.append((path_contains(["Better Way Logistics"]), 38))

    # ── Multiglobal ISO 9001 (index 39) ──
    mappings.append((path_contains(["ISO 9001"]), 39))
    mappings.append((path_contains(["Multiglobal"]), 39))

    # ── Intertec Mexico (index 40) — no PDF files in contracts dir

    # ── IS&D FTZ Consulting (index 41) ──
    mappings.append((path_contains(["IS&D"]), 41))
    mappings.append((path_contains(["FTZ Contract"]), 41))
    mappings.append((path_contains(["FTZ", "Doctos fir Hector"]), 41))
    mappings.append((path_contains(["FTZ", "Hector.pdf"]), 41))

    # ── Rye Technology (index 42) ──
    mappings.append((path_contains(["Rye Technology"]), 42))

    # ── Additional files that belong to specific contracts ──
    # Dell rate sheets
    mappings.append((path_contains(["DELL", "Final TMS Rate Sheet"]), 0))
    mappings.append((path_contains(["DELL", "SOP 01 Importacion DELL"]), 0))

    # QHE Rate sheets for Grupo Escalante
    mappings.append((path_contains(["QHE Contract GE 2024", "Rate Sheet"]), 6))

    # New Austin Warehouse files → Austin WH Lease
    mappings.append((path_contains(["New Austin Warehouse", "COI Miami Cargo"]), 17))

    # QHE Mexico employee agreements
    mappings.append((path_contains(["QHE Mexico", "EMPLOYEE SERVICES"]), 6))

    # Warehouse master contracts → Medley lease context
    mappings.append((path_contains(["CONTRACT TMS WH MASTER"]), 18))
    mappings.append((path_contains(["Final TMS WH Master Contract"]), 18))
    mappings.append((path_contains(["Template TMS WH Master Contract"]), 18))

    # Cargo Services Contract
    mappings.append((path_contains(["Cargo Sergices Contract"]), 18))

    # OTR Contract template
    mappings.append((path_contains(["Transporation", "OTR TMS Contract"]), 13))
    mappings.append((path_contains(["Transportation Equipment Lease"]), 37))

    # Sublease Agreement Office Space → E Global Freight / Carsten
    mappings.append((path_contains(["Sublease Agreement Office Space"]), 33))
    mappings.append((path_contains(["Contract WH Office Lease"]), 33))

    # QHE Mexico wires - skip (not contract documents)
    # POA files
    mappings.append((path_contains(["POA", "DPLP_POA"]), 0))  # Dell POA
    mappings.append((path_contains(["POA", "Power of Attorney Miami Cargo"]), 30))
    mappings.append((path_contains(["POA", "CEVA"]), 0))  # General POA

    # Apply mappings
    for i, c in enumerate(contracts):
        c["documents"] = []

    matched_files = set()
    for doc_file in doc_files:
        for matcher, idx in mappings:
            if idx < len(contracts) and matcher(doc_file):
                file_entry = {
                    "name": doc_file.name,
                    "path": str(doc_file.resolve()),
                }
                # Avoid duplicates
                existing_paths = [d["path"] for d in contracts[idx]["documents"]]
                if file_entry["path"] not in existing_paths:
                    contracts[idx]["documents"].append(file_entry)
                matched_files.add(str(doc_file))

    # Report
    total_attached = sum(len(c["documents"]) for c in contracts)
    contracts_with_docs = sum(1 for c in contracts if c["documents"])
    unmatched = [f for f in doc_files if str(f) not in matched_files]

    print(f"\nAttached {total_attached} documents to {contracts_with_docs} contracts")
    print(f"Unmatched files ({len(unmatched)}):")
    for f in sorted(unmatched):
        print(f"  {f.relative_to(CONTRACTS_DIR)}")

    # Sort documents within each contract by name
    for c in contracts:
        c["documents"].sort(key=lambda d: d["name"])

    # Save
    with open(CONTRACTS_JSON, "w", encoding="utf-8") as f:
        json.dump(contracts, f, indent=2, ensure_ascii=False)

    print(f"\nUpdated {CONTRACTS_JSON}")

    # Summary per contract
    print("\n── Documents per contract ──")
    for c in contracts:
        count = len(c["documents"])
        if count > 0:
            print(f"  [{count:2d}] {c['company']}")


if __name__ == "__main__":
    main()
