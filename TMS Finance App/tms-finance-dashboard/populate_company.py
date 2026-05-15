"""
One-time script to populate company.json with entity data
extracted from formation documents, W-9, good standing letters, etc.
"""
import json
from pathlib import Path

OUT_PATH = Path.home() / ".tms-finance" / "company.json"
CONTRACTS_DIR = Path(__file__).parent.parent / "contracts"


def main():
    company = {
        # ── Entity Information ──
        "legal_name": "Trade Management Solutions, LP",
        "dba": "Latinamerica Trade Management Solutions LLP (historical)",
        "entity_type": "Texas Domestic Limited Partnership",
        "state_of_formation": "Texas (converted from Delaware LLP on 12/30/2016)",
        "formation_date": "2005-01-07",
        "ein": "55-0888507",
        "taxpayer_number": "15508885074",
        "sos_file_number": "802615743",
        "registered_agent": "Hector P. Quintanar Sr.",
        "franchise_tax_status": "Active",

        # ── Principal Address ──
        "street": "1970 Rawhide Dr., Suite 316",
        "city": "Round Rock",
        "state": "TX",
        "zip": "78681",
        "phone": "",
        "website": "",

        # ── General Partner ──
        "gp_name": "Trade MS Company, LLC",
        "gp_interest": "1%",

        # ── Limited Partners ──
        "limited_partners": [
            "Hector Quintanar — 89.5%",
            "Gabriel Escalante — 9.5%",
        ],

        # ── Related Entities ──
        "related_entities": [
            "Trade MS Company, LLC — General Partner LLC — Hector Quintanar 90% / Gabriel Escalante 10%",
            "QHE Logistics, Inc. — Texas Domestic Corporation — Sole Director/Officer: Hector P. Quintanar, 1,000 shares (100%)",
            "QHE Logistics Mexico, S de RL de CV — Mexico Entity — RFC: QLM150701HD2, Rep: Alejandro Llorente, Calle Rio Poo No. 43 CP 06500 CDMX",
            "Trade Fleet Trucking, LLC — Texas LLC — Sole Member: Trade MS Company, LLC",
            "Trade Management Solutions, LLP — Prior Entity (Delaware) — SOS File #801082465, converted to LP 12/30/2016",
        ],

        # ── Key Contacts ──
        "contacts": [
            "Hector P. Quintanar — Managing Partner / Registered Agent — — ",
            "Gabriel Escalante — Limited Partner (9.5%) — — ",
            "Alejandro Llorente — Operations / QHE Mexico Rep — — allorente@tms-lp.com",
            "Michael Z. Stern, PLLC — Corporate Attorney — — 3301 Northland Dr Ste 103, Austin TX 78731",
            "John G. Lione, Jr. (Fowler Law Firm) — Real Estate Attorney — — 312 W University Ave, Georgetown TX 78626",
        ],

        # ── Notes ──
        "notes": (
            "Originally formed as Trade Management Solutions, LLP in Delaware on January 7, 2005. "
            "Registered in Texas under fictitious name 'Latinamerica Trade Management Solutions, LLP' "
            "(SOS file #801082465, effective 02/04/2009). Converted to Texas LP on 12/30/2016 "
            "(SOS file #802615743). "
            "\n\nOwnership transfer Jan 1, 2021: Gabriel Escalante transferred 40% LP interest + "
            "40% LLC membership to Hector Quintanar for $426,937.42 ($284,342.28 cash + $142,595.14 promissory note). "
            "Also included $100,000 payment to On Time Forwarding, Inc."
        ),

        # ── Company Documents ──
        "documents": [],
    }

    # Attach relevant company-level documents
    doc_mappings = [
        "Certificate of Creation.pdf",
        "Trade Mgt Solutions Texas Good Standing Lttr 9-25-2013.pdf",
        "TMS LP Authorization.pdf",
        "Shares Purchase TMS H Quintanar.pdf",
        "TMS Docs/Amendment Bnak Signatures Aug 2023.pdf",
        "NMew DELL Mexico Lanes OTR/TMS Certificate of Filing.pdf",
        "NMew DELL Mexico Lanes OTR/TMS W9.pdf",
        "NMew DELL Mexico Lanes OTR/ID Hector Quintanar.pdf",
        "US Passport HQ 2025.pdf",
        "Commercial Real State Attorney Service Agreement.pdf",
        "QHE Logistics Austin/2023 QHE Logistics annual minutes.pdf",
        "Trade Fleet Trucking/2023 trade fleet trucking annual minutes.pdf",
    ]

    for rel_path in doc_mappings:
        full_path = CONTRACTS_DIR / rel_path
        if full_path.exists():
            company["documents"].append({
                "name": full_path.name,
                "path": str(full_path.resolve()),
            })
        else:
            print(f"  Warning: not found: {rel_path}")

    # Save
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(company, f, indent=2, ensure_ascii=False)

    print(f"Wrote company profile to {OUT_PATH}")
    print(f"  Documents attached: {len(company['documents'])}")


if __name__ == "__main__":
    main()
