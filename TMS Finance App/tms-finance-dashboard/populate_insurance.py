"""
One-time script to populate insurance.json from the Insurance Costs & Policies Summary Excel file.
"""
import json
import uuid
from pathlib import Path

OUT_PATH = Path.home() / ".tms-finance" / "insurance.json"


def main():
    items = []

    # ═══ INSURANCE POLICIES ═══
    # From "Insurance" sheet of the Excel file

    # 1. Inland Marine - Chubb
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Inland Marine / Cargo",
        "carrier": "Chubb",
        "policy_number": "4547-51-72EUC",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "79491",
        "deductible": "",
        "annual_premium": "49491",
        "effective_date": "2024-01-20",
        "expiration_date": "2025-01-20",
        "status": "expired",
        "coverage_description": "Inland Marine cargo policy covering domestic transit ($19,200), international ($3,307), warehouse ($25,355), terrorism ($1,629), and Mexico ($30,000). Insured freight value $79,491.",
        "agent_name": "Katie Loftin / Ramon Tristan (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Action: Revisit the whole Inland Marine Cargo Policies for the different markets. Endorsement pending to be sent/received.",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 2. Contractor's Equipment
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Inland Marine / Cargo",
        "carrier": "Marsh McLennan Agency",
        "policy_number": "",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "1250",
        "deductible": "",
        "annual_premium": "1000",
        "effective_date": "",
        "expiration_date": "",
        "status": "active",
        "coverage_description": "Contractor's Equipment coverage. Insured value $1,250.",
        "agent_name": "Katie Loftin (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 3. Property WH Round Rock
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Property / Building",
        "carrier": "Covington Specialty Insurance",
        "policy_number": "",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "5989",
        "deductible": "",
        "annual_premium": "5989",
        "effective_date": "",
        "expiration_date": "2025-05-30",
        "status": "active",
        "coverage_description": "Property insurance for Warehouse in Round Rock, TX. GL policy. Insured value $5,989.21.",
        "agent_name": "Katie Loftin (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Action: Revisit the value we are insuring, i.e. Building.",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 4. Property Miami WH & RR office & Other WH's
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Property / Building",
        "carrier": "Nationwide Assurance Company",
        "policy_number": "",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "34818",
        "deductible": "",
        "annual_premium": "22372",
        "effective_date": "",
        "expiration_date": "2025-01-28",
        "status": "expired",
        "coverage_description": "Property insurance for Miami WH, Round Rock office, and other warehouses. GL policy. Insured value $34,818.",
        "agent_name": "Katie Loftin (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Action: Revisit the value we are insuring, i.e. Building.",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 5. Property Rawhide Drive
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Property / Building",
        "carrier": "",
        "policy_number": "",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "3500",
        "deductible": "",
        "annual_premium": "491",
        "effective_date": "",
        "expiration_date": "",
        "status": "active",
        "coverage_description": "Property insurance for Rawhide Drive location. GL policy. Insured value $3,500.",
        "agent_name": "",
        "agent_phone": "",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 6. Cyber Security
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Cyber Liability",
        "carrier": "Trisura",
        "policy_number": "18530",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "6560",
        "deductible": "",
        "annual_premium": "6560",
        "effective_date": "2022-09-07",
        "expiration_date": "2023-09-07",
        "status": "expired",
        "coverage_description": "Cyber security / cyber liability policy. Covers warehouse and office contents. Insured value $6,559.82.",
        "agent_name": "Katie Loftin / Ramon Tristan (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 7. Worker's Comp
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Workers Compensation",
        "carrier": "Accident Fund Ins Co of America",
        "policy_number": "AF WCP 100000522 02",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "15840",
        "deductible": "",
        "annual_premium": "5608",
        "effective_date": "2023-01-28",
        "expiration_date": "2024-01-28",
        "status": "expired",
        "coverage_description": "Workers Compensation policy covering TMS employees across Miami, Texas, and Tennessee. Terrorism coverage $5,608. Mexico $15,000. 38 employees covered.",
        "agent_name": "Katie Loftin / Ramon Tristan (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Action: Pull a report from Accounting. Covers Admin vs Ops classifications.",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 8. Liability / Umbrella
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Umbrella / Excess",
        "carrier": "Nationwide",
        "policy_number": "ACP3066501986",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "7867",
        "deductible": "",
        "annual_premium": "5341",
        "effective_date": "2023-01-28",
        "expiration_date": "2024-01-28",
        "status": "expired",
        "coverage_description": "General Liability / Umbrella policy. Covers warehouse liability and contents liability. Insured value $7,867.",
        "agent_name": "Katie Loftin / Ramon Tristan (Marsh McLennan Agency)",
        "agent_phone": "(210) 249-2389",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 9. Commercial Auto
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Commercial Auto",
        "carrier": "Progressive",
        "policy_number": "3502248",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "5588",
        "deductible": "",
        "annual_premium": "5588",
        "effective_date": "2023-06-25",
        "expiration_date": "2024-06-25",
        "status": "expired",
        "coverage_description": "Commercial auto policy covering drayage vehicles. Insured value $5,588.",
        "agent_name": "Progressive Customer Service",
        "agent_phone": "1-800-444-4487",
        "agent_email": "",
        "claims_phone": "1-800-444-4487",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 10. Commercial Truck
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Commercial Auto",
        "carrier": "Progressive",
        "policy_number": "979974015",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "16634",
        "deductible": "",
        "annual_premium": "16634",
        "effective_date": "2024-04-19",
        "expiration_date": "2025-04-19",
        "status": "active",
        "coverage_description": "Commercial truck policy covering OTR and drayage operations. Insured value $16,634.",
        "agent_name": "Osiel Giraldo (Sebanda Insurance)",
        "agent_phone": "(305) 390-8804",
        "agent_email": "ogiraldo@sebandainsurance.com",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 11. QHE Liability
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "General Liability",
        "carrier": "IOA (Insurance Office of America)",
        "policy_number": "WS516611",
        "named_insured": "QHE",
        "additional_insured": "",
        "coverage_limit": "1574",
        "deductible": "",
        "annual_premium": "1574",
        "effective_date": "2022-09-11",
        "expiration_date": "2023-09-11",
        "status": "expired",
        "coverage_description": "General liability policy for QHE entity. Insured value $1,574.",
        "agent_name": "",
        "agent_phone": "",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 12. Intertec Mexico (White Glove)
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Inland Marine / Cargo",
        "carrier": "Intertec",
        "policy_number": "",
        "named_insured": "TMS / GE",
        "additional_insured": "",
        "coverage_limit": "6000",
        "deductible": "",
        "annual_premium": "6000",
        "effective_date": "",
        "expiration_date": "",
        "status": "active",
        "coverage_description": "Mexico White Glove transportation insurance through Intertec. Covers EMC White Glove operations. Cost $6,000 USD with 30% deductible.",
        "agent_name": "",
        "agent_phone": "",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 13. Health Insurance
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Other Insurance",
        "carrier": "BlueCross BlueShield of Texas",
        "policy_number": "3096501986",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "",
        "deductible": "",
        "annual_premium": "184608",
        "effective_date": "2023-01-28",
        "expiration_date": "2024-01-28",
        "status": "expired",
        "coverage_description": "Group health insurance for TMS employees.",
        "agent_name": "Sam Bakir / Sherry Eades (TNT Asset Management)",
        "agent_phone": "(512) 255-1600",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # 14. Fidelity Surety (In House Personnel) - Pending
    items.append({
        "id": str(uuid.uuid4()),
        "category": "insurance",
        "policy_type": "Crime / Fidelity",
        "carrier": "Marsh McLennan Agency",
        "policy_number": "",
        "named_insured": "TMS",
        "additional_insured": "",
        "coverage_limit": "100000",
        "deductible": "",
        "annual_premium": "",
        "effective_date": "",
        "expiration_date": "",
        "status": "pending",
        "coverage_description": "Fidelity Surety bond for in-house personnel. Coverage amount $100,000. Status: Pending.",
        "agent_name": "Marsh McLennan Agency",
        "agent_phone": "",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Pending activation.",
        "bond_type": "", "surety_company": "", "bond_number": "", "obligee": "", "principal": "", "bond_amount": "",
    })

    # ═══ BONDS ═══
    # From "Bonds" sheet

    # 1. FTZ Bond
    items.append({
        "id": str(uuid.uuid4()),
        "category": "bond",
        "bond_type": "Customs Bond",
        "surety_company": "Trade Roanoke",
        "bond_number": "19C000JOQ",
        "obligee": "U.S. Customs and Border Protection",
        "principal": "TMS",
        "bond_amount": "50000",
        "annual_premium": "1875",
        "effective_date": "2023-04-30",
        "expiration_date": "2024-04-30",
        "status": "expired",
        "agent_name": "Josie Duchens / Iliana Alvarez",
        "agent_phone": "(305) 593-5577",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Foreign Trade Zone (FTZ) bond.",
        "policy_type": "", "carrier": "", "policy_number": "", "named_insured": "", "additional_insured": "",
        "coverage_limit": "", "deductible": "", "coverage_description": "",
    })

    # 2. Carrier/Broker/FFW Bond - TMS
    items.append({
        "id": str(uuid.uuid4()),
        "category": "bond",
        "bond_type": "Surety Bond",
        "surety_company": "IOA USA (Insurance Office of America)",
        "bond_number": "2216570",
        "obligee": "FMCSA / DOT",
        "principal": "TMS",
        "bond_amount": "75000",
        "annual_premium": "1575",
        "effective_date": "2023-08-17",
        "expiration_date": "2024-08-16",
        "status": "expired",
        "agent_name": "Shenee Francis / Jayda Williams (IOA)",
        "agent_phone": "(407) 998-5404",
        "agent_email": "Jayda.Williams@ioausa.com",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Carrier/Broker/Freight Forwarder bond for TMS. Required for OTR and drayage operations.",
        "policy_type": "", "carrier": "", "policy_number": "", "named_insured": "", "additional_insured": "",
        "coverage_limit": "", "deductible": "", "coverage_description": "",
    })

    # 3. CFS Bond - TMS
    items.append({
        "id": str(uuid.uuid4()),
        "category": "bond",
        "bond_type": "Warehouse Bond",
        "surety_company": "",
        "bond_number": "",
        "obligee": "U.S. Customs and Border Protection",
        "principal": "TMS",
        "bond_amount": "",
        "annual_premium": "",
        "effective_date": "",
        "expiration_date": "",
        "status": "pending",
        "agent_name": "Shenee Francis / Jayda Williams (IOA)",
        "agent_phone": "(408) 998-5404",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Container Freight Station (CFS) bond. Details pending.",
        "policy_type": "", "carrier": "", "policy_number": "", "named_insured": "", "additional_insured": "",
        "coverage_limit": "", "deductible": "", "coverage_description": "",
    })

    # 4. NVOCC Federal Maritime Commission - Trade MS Company LLC
    items.append({
        "id": str(uuid.uuid4()),
        "category": "bond",
        "bond_type": "License & Permit Bond",
        "surety_company": "IOA USA (Insurance Office of America)",
        "bond_number": "E255337",
        "obligee": "Federal Maritime Commission",
        "principal": "Trade MS Company LLC",
        "bond_amount": "75000",
        "annual_premium": "938",
        "effective_date": "2023-02-08",
        "expiration_date": "2024-02-07",
        "status": "expired",
        "agent_name": "Shenee Francis / Jayda Williams (IOA)",
        "agent_phone": "(407) 998-5404",
        "agent_email": "",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "NVOCC Federal Maritime Commission bond for ocean freight forwarding operations.",
        "policy_type": "", "carrier": "", "policy_number": "", "named_insured": "", "additional_insured": "",
        "coverage_limit": "", "deductible": "", "coverage_description": "",
    })

    # 5. Carrier/Broker/FFW Bond - QHE
    items.append({
        "id": str(uuid.uuid4()),
        "category": "bond",
        "bond_type": "Surety Bond",
        "surety_company": "IOA USA (Insurance Office of America)",
        "bond_number": "2216570",
        "obligee": "FMCSA / DOT",
        "principal": "QHE",
        "bond_amount": "75000",
        "annual_premium": "1313",
        "effective_date": "2023-03-26",
        "expiration_date": "2024-03-25",
        "status": "expired",
        "agent_name": "Shenee Francis / Jayda Williams (IOA)",
        "agent_phone": "(407) 998-5404",
        "agent_email": "Jayda.Williams@ioausa.com",
        "claims_phone": "",
        "auto_renew": False,
        "notes": "Carrier/Broker/Freight Forwarder bond for QHE entity.",
        "policy_type": "", "carrier": "", "policy_number": "", "named_insured": "", "additional_insured": "",
        "coverage_limit": "", "deductible": "", "coverage_description": "",
    })

    # Write output
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=2, ensure_ascii=False)

    policies = sum(1 for i in items if i["category"] == "insurance")
    bonds = sum(1 for i in items if i["category"] == "bond")
    active = sum(1 for i in items if i["status"] == "active")
    expired = sum(1 for i in items if i["status"] == "expired")
    pending = sum(1 for i in items if i["status"] == "pending")

    print(f"Wrote {len(items)} records to {OUT_PATH}")
    print(f"  Policies: {policies}, Bonds: {bonds}")
    print(f"  Active: {active}, Expired: {expired}, Pending: {pending}")


if __name__ == "__main__":
    main()
