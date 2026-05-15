"""
One-time script to populate contracts.json from the contracts directory.
"""
import json
import uuid
from pathlib import Path

OUT_PATH = Path.home() / ".tms-finance" / "contracts.json"


def main():
    contracts = []

    # ═══════════════════════════════════════════════════════════════════════
    # CLIENT CONTRACTS
    # ═══════════════════════════════════════════════════════════════════════

    # 1. Dell - Master SOW (Original 2009, multiple amendments)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies",
        "contract_number": "SOW-A",
        "start_date": "2009-01-01",
        "end_date": "",
        "annual_value": "",
        "description": "Master Statement of Work (SOW A) for logistics services — warehousing, transportation, and 2nd touch services in the USA. Original signed 2009, with multiple amendments (No. 2 Oct 2021, No. 4 Dec 2022).",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": True,
        "notes": "Primary client contract. Files: Original SOW signed in 2009.pdf, TMS Transp and WH Amendment No. 2 (2021), Amendment No. 4 (Dec 2022). GCS 2nd Touch SOW also in place.",
    })

    # 2. Dell - Austin WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies",
        "contract_number": "SOW-A / Austin SLC",
        "start_date": "2024-01-01",
        "end_date": "",
        "annual_value": "",
        "description": "Dell Austin warehouse services contract (2024). SLC contract with final rates. Amendment #5 also executed.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: TMS Contract with DELL Austin WH services 2024, SLC Contract signed with final rates, TMS-DELL AUS SLC AMENDMENT #5.",
    })

    # 3. Dell - 2T (Second Touch) Amendment
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies",
        "contract_number": "2T Amendment",
        "start_date": "2023-07-01",
        "end_date": "",
        "annual_value": "",
        "description": "Dell 2T (Second Touch) contract amendment with new rates, signed July 2023.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: 2T Amendment new rates signed July 2023.pdf, 2T Contract Dell Amendment Final.pdf.",
    })

    # 4. Dell - Mexico OTR (SOW D)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies",
        "contract_number": "SOW-D / Mexico OTR",
        "start_date": "2024-11-01",
        "end_date": "",
        "annual_value": "",
        "description": "Dell Mexico OTR lanes — Statement of Work D (Nov 2024) for cross-border transportation. Amendment 3 signed May 2025.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: SOW D 01Nov2024 Mexico, Amendment 3 to SOW D 05May2025, TMS Cross-Border Rate Card.",
    })

    # 5. Dell - Mexico LCH (SOW E)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies",
        "contract_number": "SOW-E / ICMSOW_4525",
        "start_date": "2026-01-31",
        "end_date": "",
        "annual_value": "",
        "description": "Dell Mexico LCH — Statement of Work E (Jan 2026) for Mexico logistics operations.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: TRADE MANAGEMENT SOLUTIONS LLP_Logistics_SOW E_31Jan2026_Mexico (ICMSOW_4525).pdf.",
    })

    # 6. Dell - GCS 2nd Touch SOW
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies (GCS)",
        "contract_number": "GCS SOW - 2nd Touch",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Dell GCS (Global Client Services) Statement of Work for 2nd Touch partner services — laptop add-on program.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: TMS_GCS SOW_final - 2nd Touch signed.pdf. Rye Technology involved in implementation.",
    })

    # 7. QHE / Dell Mexico (Grupo Escalante - SOW C)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Dell Technologies (via QHE / Grupo Escalante)",
        "contract_number": "SOW-C / ICMSOW_2994",
        "start_date": "2023-02-01",
        "end_date": "",
        "annual_value": "",
        "description": "Dell Mexico operations through QHE entity (Grupo Escalante Agencias Aduanales S.C.). SOW C for logistics, transportation rider, and MRA (DPA) — all signed Feb 2023.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: Grupo Escalante SOW C, MRA (DPA), Transportation Rider — all 01Feb2023.",
    })

    # 8. Toyota - QHE Mexico
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Toyota Tsusho Corporation de Mexico S.A. de C.V.",
        "contract_number": "",
        "start_date": "2023-01-01",
        "end_date": "",
        "annual_value": "",
        "description": "Transportation and logistics professional services contract between Toyota Tsusho Mexico and QHE Logistics Mexico S. de R.L. de C.V., represented by Hector Quintanar Pineda.",
        "contact_name": "Taku Hosono",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Contrato Toyota 2023 QHE.pdf.",
    })

    # 9. Fisker International - WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Fisker International",
        "contract_number": "",
        "start_date": "2023-03-15",
        "end_date": "",
        "annual_value": "",
        "description": "Warehouse services contract — rate quotation for special services at Medley, FL 33166 warehouse.",
        "contact_name": "Daniel Fisker",
        "contact_email": "daniel@fiskerintl.com",
        "contact_phone": "(305) 298-6767",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Address: 7610 NE 4th Ct Unite 105, Miami FL 33138. Original contract May 2021, renewed 2023.",
    })

    # 10. Bluereef Corp (Panama) - WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Bluereef Corp",
        "contract_number": "",
        "start_date": "2023-11-29",
        "end_date": "",
        "annual_value": "",
        "description": "Warehouse services contract — rate quotation for special services at Medley, FL warehouse. Panama-based client.",
        "contact_name": "Alejandro Tapia Escobar",
        "contact_email": "alexbluereef@gmail.com",
        "contact_phone": "+507 62343870",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "RUC: 155696640-2-2020 DV 61. Address: Panama San Francisco, Via Israel, PH Street Mall.",
    })

    # 11. Intermaco / International Trade Company - WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Intermaco SRL / International Trade Company LLC",
        "contract_number": "",
        "start_date": "2023-09-21",
        "end_date": "",
        "annual_value": "",
        "description": "Warehouse services master contract — special services rate schedule at Medley, FL facility. Also covers FFWD services and Argentina WH.",
        "contact_name": "Maria Fernanda Barros",
        "contact_email": "arros@intermaco.com.ar",
        "contact_phone": "+54 911-4157-2601",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Buenos Aires: 11 de Septiembre 2173 P.9 CABA. Miami: 11013 NW 30th Street, Miami FL 33172.",
    })

    # 12. Mexlink - WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Mexlink",
        "contract_number": "",
        "start_date": "2022-02-04",
        "end_date": "",
        "annual_value": "",
        "description": "Warehouse services contract and rate quotation at Doral, FL warehouse. Updated contract for 2025.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: CONTRACT MEXLINK (2022), RATESHEET MEXLINK, Contract Mexlink 2025.",
    })

    # 13. Andres Pena / Landstar - WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Landstar (Andres Pena)",
        "contract_number": "",
        "start_date": "2022-04-12",
        "end_date": "",
        "annual_value": "",
        "description": "Warehouse services contract and rate quotation — business development at Doral, FL warehouse.",
        "contact_name": "Andres Pena",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "",
    })

    # 14. Boldyn Networks - OTR
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Boldyn Networks HED",
        "contract_number": "",
        "start_date": "2025-08-07",
        "end_date": "",
        "annual_value": "",
        "description": "OTR transportation contract.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: OTR TMS - BOLDYN NETWORKS HED_Contract 08-07-2025.docx.",
    })

    # 15. Meshify Inc - WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Meshify, Inc.",
        "contract_number": "",
        "start_date": "2025-08-21",
        "end_date": "",
        "annual_value": "",
        "description": "Master Warehouse Agreement for warehouse services.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: TMS - Meshify, Inc - Master Warehouse Agreement Aug 21, 2025.docx.",
    })

    # 16. CAF (Corporacion Andina de Fomento) - NDA
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Corporacion Andina de Fomento (CAF)",
        "contract_number": "",
        "start_date": "2025-03-07",
        "end_date": "",
        "annual_value": "",
        "description": "Non-Disclosure Agreement (NDA) for confidential information exchange.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: CAF NDA.pdf.",
    })

    # 17. Broxel - Agreement
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "client",
        "status": "active",
        "company": "Broxel",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Service agreement — signed by Broxel.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: TMS & Broxel Agreement FINAL signed by Broxel.pdf.",
    })

    # ═══════════════════════════════════════════════════════════════════════
    # VENDOR CONTRACTS
    # ═══════════════════════════════════════════════════════════════════════

    # 18. Austin Warehouse Lease (AUTX 2200 CHIS, LLC)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "AUTX 2200 CHIS, LLC (Austin WH Landlord)",
        "contract_number": "",
        "start_date": "2024-04-25",
        "end_date": "",
        "annual_value": "",
        "description": "Industrial warehouse lease — approximately 72,754 rentable sq ft in Austin, TX area for Dell warehouse operations.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Commencement letter fully executed. File: Executed Lease - Trade Management Solutions - 4.25.24.pdf.",
    })

    # 19. Medley WH Lease (First Industrial)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "First Industrial, L.P.",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Industrial building lease — approximately 43,560 rentable sq ft at Medley, FL location. Primary Miami warehouse.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: New Warehouse Lease Medley.pdf. Address: 8404 NW 90th St, Medley FL 33166.",
    })

    # 20. Doral WH 2 Lease (Foundry SVF 25th Doral)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Foundry SVF 25th Doral, LLC",
        "contract_number": "MA 27 / WA 26-30",
        "start_date": "2021-12-31",
        "end_date": "",
        "annual_value": "",
        "description": "Temporary license agreement for warehouse space in Doral, FL. Multiple amendments for license extension (MA 27, WA 26-30, Fourth Amendment).",
        "contact_name": "Scott Renaud",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Licensor: 420 S. Orange Avenue, Suite 950, Orlando, FL 32801. File: Lease Agreement Doral WH 2.pdf.",
    })

    # 21. Round Rock Office Lease
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "1970 Rawhide Dr Landlord",
        "contract_number": "",
        "start_date": "2024-01-01",
        "end_date": "",
        "annual_value": "",
        "description": "Office space lease at 1970 Rawhide Dr Suite 316, Round Rock, TX 78681. TMS headquarters / admin office. Amendment executed 2024.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Amendment 1970 RHD 316 Trade Management LA 2024.pdf.",
    })

    # 22. Pyramid Security
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Pyramid Security Agency Inc.",
        "contract_number": "",
        "start_date": "2022-02-01",
        "end_date": "",
        "annual_value": "",
        "description": "Security service agreement for Medley warehouse facility at 2315 NW 107th Ave, Miami, FL 33172.",
        "contact_name": "Maria",
        "contact_email": "maria@pyramidsecurityagency.net",
        "contact_phone": "(786) 600-0224",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Pyramid address: 7235 Coral Way, Ste 205, Miami, FL 33155.",
    })

    # 23. ADT Security
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "ADT Security",
        "contract_number": "Acct #: 90084252",
        "start_date": "2022-07-27",
        "end_date": "2028-07-27",
        "annual_value": "",
        "description": "CCTV, cameras, and access control system for Medley warehouse. Includes WH area and office area camera coverage.",
        "contact_name": "Lazaro Martinez / Segisfredo Pena",
        "contact_email": "lazaromartinez@adt.com",
        "contact_phone": "(305) 609-7866",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Coverage certificate on file. Submittal book and layout documents available.",
    })

    # 24. Ascend Staffing
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Ascend Staffing",
        "contract_number": "",
        "start_date": "2025-06-20",
        "end_date": "",
        "annual_value": "",
        "description": "Master Staffing Agreement — Ascend recruits, screens, interviews, and assigns employees to TMS at 1970 Rawhide Dr #316 Round Rock, TX 78681.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Ascend: 450 East 1000 North, North Salt Lake, UT 84054.",
    })

    # 25. Forklift Maintenance
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Forklift Maintenance Vendor",
        "contract_number": "20230811-AG-TM",
        "start_date": "2023-08-11",
        "end_date": "",
        "annual_value": "",
        "description": "Scheduled maintenance agreement for forklifts at Medley, FL warehouse (8404 NW 90th St Suite 500 Bldg 11, Medley, FL 33166).",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "(512) 751-1903",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Vendor address: 1360 SW 32nd Way, Deerfield Beach, FL 33442.",
    })

    # 26. Waste Management
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Waste Management (WM)",
        "contract_number": "",
        "start_date": "2023-04-27",
        "end_date": "",
        "annual_value": "",
        "description": "Waste management and document destruction services contract.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "(800) 963-4776",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Certificate of disposal available upon request.",
    })

    # 27. Phoenix Air Conditioning
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Phoenix Air Conditioning Inc.",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "HVAC / air conditioning service contract for warehouse facilities.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Air Conditioning Contract, Phoenix air conditioning customer information.",
    })

    # 28. Absolute Logistics - Carrier
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Absolute Logistics",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Transportation carrier agreement.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Absolute Logistics.docx.",
    })

    # 29. Lykes - Carrier
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Lykes",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Broker-carrier agreement for local delivery services.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Broker Carrier Agreement Lykes.",
    })

    # 30. Austin Cargo - Carrier
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Austin Cargo",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Broker-carrier agreement for long-haul transportation (Austin).",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Broker Carrier Agreement LH Austin Cargo.",
    })

    # 31. Miami Cargo - Carrier
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Miami Cargo",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Broker-carrier agreement for long-haul transportation (Miami). Also holds Power of Attorney for TMS.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: Broker Carrier Agreement LH Miami Cargo, POA Miami Cargo to TMS.",
    })

    # 32. Total Pack - Vendor
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Total Pack",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "Credit application / vendor account for packaging and supplies.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: APPLICATION FOR CREDIT Total Pack.pdf.",
    })

    # 33. A&A Worldwide Logistic - Office Sublease & Commission
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "A&A Worldwide Logistic Inc.",
        "contract_number": "",
        "start_date": "2023-03-10",
        "end_date": "",
        "annual_value": "",
        "description": "Temporary in-house office space assignment at Medley warehouse + commission agreement for sales services (dated March 2023).",
        "contact_name": "Adrian Basulto",
        "contact_email": "aaworldwidelogistics@outlook.com",
        "contact_phone": "+1 (786) 532-8266",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: CONTRACT TMS A&A Worldwide Office Space Mar 10.pdf, Commission Agreement 2023.",
    })

    # 34. E Global Freight / Carsten Dahl - Office Sublease
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "E Global Freight (Carsten Dahl)",
        "contract_number": "",
        "start_date": "2023-12-06",
        "end_date": "",
        "annual_value": "",
        "description": "Temporary in-house office space assignment at Medley warehouse (Suite B).",
        "contact_name": "Carsten Dahl",
        "contact_email": "carsten.dahl@landstarmail.com",
        "contact_phone": "+1 (786) 475-7313",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Address: 3105 NW 107th Ave Suite 600, 33172 Miami, FL.",
    })

    # 35. Raminatrans - Office Sublease & WH Services
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Raminatrans",
        "contract_number": "",
        "start_date": "2022-06-01",
        "end_date": "",
        "annual_value": "",
        "description": "In-house office space assignment and warehouse services agreement.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: CONTRACT TMS WH Raminatrans Office Space, CONTRACT TMS WH Raminatrans WH Services June 2022.",
    })

    # 36. Prova - Mexico WH Services (QHE)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Prova",
        "contract_number": "",
        "start_date": "2023-10-01",
        "end_date": "",
        "annual_value": "",
        "description": "Warehouse deposit and connected services contract for QHE Mexico operations. Updated Feb 2026.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: Contrato QHE-PROVA DRAFT OCT2023, TMS:QHE contract with Prova Feb 2026, QHE_PROVA_Complete_Contract_with_Annexes_English.",
    })

    # 37. AIO - Strategic Alliance
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "AIO",
        "contract_number": "",
        "start_date": "2026-02-01",
        "end_date": "",
        "annual_value": "",
        "description": "Strategic alliance addendum between TMS and AIO for logistics operations.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: ADDENDUM ASOCIACION ESTRATEGICA TMS Y AIO FEB 2026.docx, ANEXO 1 Alianza.docx.",
    })

    # 38. Chassis Lease (2025)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Chassis Lease Provider",
        "contract_number": "",
        "start_date": "2025-01-14",
        "end_date": "",
        "annual_value": "",
        "description": "Chassis lease agreement for container transportation operations (2025).",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Chassis Lease Agreement 2025.docx.",
    })

    # 39. Better Way Logistics - Chassis Lease
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Better Way Logistics",
        "contract_number": "",
        "start_date": "2025-02-20",
        "end_date": "",
        "annual_value": "",
        "description": "Chassis lease agreement for transportation operations.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Chassis Lease Agreement Better Way Logistics 2025.docx.",
    })

    # 40. Multiglobal - ISO 9001
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Multiglobal (ISO 9001 Consulting)",
        "contract_number": "",
        "start_date": "2025-08-01",
        "end_date": "",
        "annual_value": "",
        "description": "ISO 9001 certification consulting contract for TMS and QHE. Includes Anexo A and Anexo B.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "Files: CONTRATO Multiglobal Aug 2025, Contrato Final Multiglobal QHE Aug 2025 firmado.",
    })

    # 41. Intertec Mexico - White Glove Insurance
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Intertec (Mexico Insurance)",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "6000",
        "description": "Insurance coverage for Mexico White Glove transportation operations (EMC).",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "$6,000 USD with 30% deductible.",
    })

    # 42. FTZ Consulting (IS&D)
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "IS&D Consulting",
        "contract_number": "",
        "start_date": "",
        "end_date": "",
        "annual_value": "",
        "description": "FTZ (Foreign Trade Zone) consulting proposal for TMS Medley / Miami-Dade County operations.",
        "contact_name": "Gary Goldfarb",
        "contact_email": "",
        "contact_phone": "(305) 389-0956",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: IS&D Consulting Proposal TMS-Medley-Miami Dade County.pdf.",
    })

    # 43. Rye Technology - 2nd Touch
    contracts.append({
        "id": str(uuid.uuid4()),
        "type": "vendor",
        "status": "active",
        "company": "Rye Technology",
        "contract_number": "",
        "start_date": "2020-03-24",
        "end_date": "",
        "annual_value": "",
        "description": "Second Touch laptop add-on program requirements proposal — design and documentation of additional functionality for Dell 2nd Touch project.",
        "contact_name": "",
        "contact_email": "",
        "contact_phone": "",
        "payment_terms": "",
        "auto_renew": False,
        "notes": "File: Rye Technology Contract.pdf. Revision Date: March 24, 2020.",
    })

    # Write output
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(contracts, f, indent=2, ensure_ascii=False)

    clients = sum(1 for c in contracts if c["type"] == "client")
    vendors = sum(1 for c in contracts if c["type"] == "vendor")

    print(f"Wrote {len(contracts)} contract records to {OUT_PATH}")
    print(f"  Clients: {clients}, Vendors: {vendors}")


if __name__ == "__main__":
    main()
