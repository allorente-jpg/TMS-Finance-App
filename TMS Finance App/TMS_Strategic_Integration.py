#!/usr/bin/env python3
"""
Strategic Integration View — How TMS Finance Dashboard correlates with
operating platforms in a logistics & warehousing business.
"""

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE
import os

NAVY       = RGBColor(0x1B, 0x3A, 0x5C)
NAVY_DEEP  = RGBColor(0x0F, 0x26, 0x40)
ACCENT     = RGBColor(0x2E, 0x75, 0xB6)
GREEN      = RGBColor(0x16, 0xA3, 0x4A)
RED        = RGBColor(0xDC, 0x26, 0x26)
YELLOW     = RGBColor(0xD9, 0x77, 0x06)
PURPLE     = RGBColor(0x7C, 0x3A, 0xED)
CYAN       = RGBColor(0x08, 0x91, 0xB2)
PINK       = RGBColor(0xDB, 0x27, 0x77)
ORANGE     = RGBColor(0xEA, 0x58, 0x0C)
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
LIGHT_GRAY = RGBColor(0xF8, 0xF9, 0xFB)
MED_GRAY   = RGBColor(0x6B, 0x72, 0x80)
DARK       = RGBColor(0x1A, 0x1A, 0x2E)
BORDER     = RGBColor(0xE5, 0xE7, 0xEB)
CODE_BG    = RGBColor(0x1E, 0x29, 0x3B)
LBLUE      = RGBColor(0xBF, 0xDB, 0xFE)
LGREEN     = RGBColor(0xDC, 0xFC, 0xE7)
LYELLOW    = RGBColor(0xFE, 0xF3, 0xC7)
LRED       = RGBColor(0xFE, 0xE2, 0xE2)
LPURPLE    = RGBColor(0xED, 0xE9, 0xFE)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
W = prs.slide_width
MONO = 'Consolas'

def bg(s, c=NAVY_DEEP):
    s.background.fill.solid(); s.background.fill.fore_color.rgb = c

def rc(s, l, t, w, h, fc):
    sh = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, l, t, w, h)
    sh.fill.solid(); sh.fill.fore_color.rgb = fc; sh.line.fill.background()
    return sh

def rr(s, l, t, w, h, fc, bc=None, bw=1):
    sh = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, l, t, w, h)
    sh.fill.solid(); sh.fill.fore_color.rgb = fc
    if bc: sh.line.color.rgb = bc; sh.line.width = Pt(bw)
    else: sh.line.fill.background()
    return sh

def ov(s, l, t, w, h, fc):
    sh = s.shapes.add_shape(MSO_SHAPE.OVAL, l, t, w, h)
    sh.fill.solid(); sh.fill.fore_color.rgb = fc; sh.line.fill.background()
    return sh

def tb(s, l, t, w, h, text, sz=14, c=DARK, b=False, a=PP_ALIGN.LEFT, f='Calibri'):
    bx = s.shapes.add_textbox(l, t, w, h)
    tf = bx.text_frame; tf.word_wrap = True
    p = tf.paragraphs[0]; p.text = text; p.font.size = Pt(sz); p.font.color.rgb = c
    p.font.bold = b; p.font.name = f; p.alignment = a
    return bx

def ml(s, l, t, w, h, lines, sz=11, c=DARK, sp=Pt(3), f='Calibri'):
    bx = s.shapes.add_textbox(l, t, w, h)
    tf = bx.text_frame; tf.word_wrap = True
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line; p.font.size = Pt(sz); p.font.color.rgb = c; p.font.name = f; p.space_after = sp
    return bx

def footer(s):
    tb(s, Inches(0.5), Inches(7.1), Inches(8), Inches(0.3),
       "TMS Finance Dashboard — Strategic Platform Integration Roadmap", sz=8, c=MED_GRAY)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 1 — TITLE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s)
rc(s, 0, 0, W, Inches(0.08), ACCENT)

tb(s, Inches(0.8), Inches(0.9), Inches(6), Inches(0.5), "TMS", sz=48, c=WHITE, b=True)
tb(s, Inches(2.6), Inches(0.95), Inches(5), Inches(0.5), "Finance", sz=48, c=ACCENT, b=True)

tb(s, Inches(0.8), Inches(2.0), Inches(11), Inches(1.0),
   "Strategic Platform Integration\nRoadmap", sz=40, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(3.5), Inches(10), Inches(0.5),
   "How the Financial Analytics Dashboard connects to Logistics & Warehousing Operations",
   sz=16, c=MED_GRAY)

rc(s, Inches(0.8), Inches(4.3), Inches(3), Inches(0.04), ACCENT)

# Platform ecosystem preview
platforms = [
    ("🚛", "TMS\nTransportation", ACCENT),
    ("🏭", "WMS\nWarehouse", GREEN),
    ("📦", "YMS\nYard Mgmt", YELLOW),
    ("📊", "Tableau\nBI & Analytics", PURPLE),
    ("🤖", "AI Engine\nOptimization", CYAN),
    ("🔒", "C-TPAT / ISO\nCompliance", RED),
    ("🌎", "LATAM\nExpansion", ORANGE),
    ("💰", "TMS Finance\nDashboard", NAVY),
]
for i, (icon, label, color) in enumerate(platforms):
    x = Inches(0.5) + i * Inches(1.58)
    y = Inches(5.0)
    rr(s, x, y, Inches(1.42), Inches(1.6), NAVY, color, 2)
    tb(s, x, y + Inches(0.1), Inches(1.42), Inches(0.45), icon, sz=22, c=color, a=PP_ALIGN.CENTER)
    tb(s, x, y + Inches(0.55), Inches(1.42), Inches(0.9), label, sz=10, c=WHITE, b=True, a=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 2 — CURRENT STATE: PLATFORM LANDSCAPE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Current Platform Landscape — Where We Are Today", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.3),
   "The TMS Finance Dashboard sits alongside operational platforms, each managing a critical business function",
   sz=11, c=MED_GRAY)

# Three zones: Operations | Finance | HR & Compliance
zones = [
    ("LOGISTICS & OPERATIONS", ACCENT, [
        ("🚛 TMST", "Transportation\nManagement System", "Dispatch, routing, load\nplanning, carrier mgmt\nRate negotiation, tracking", "Operational"),
        ("🏭 WMS / WITS", "Warehouse Information\n& Tracking System", "Inventory, receiving,\nput-away, pick/pack/ship\nCycle counts, storage", "Operational"),
        ("📦 YMS", "Yard Management\nSystem", "Trailer tracking, dock\nscheduling, gate check-in\nDwell time monitoring", "Operational"),
    ]),
    ("FINANCE & ANALYTICS", GREEN, [
        ("💰 TMS Finance", "Financial Analytics\nDashboard", "P&L, COGS, OPEX, Sales\nPayroll, AR, Cost Allocation\n28 modules, 111 APIs", "Live"),
        ("📊 QuickBooks", "Accounting\nPlatform", "General ledger, AP/AR\nInvoicing, bank feeds\nTransaction Pro exports", "Live"),
        ("📈 Tableau", "Business Intelligence\n(Planned 2026)", "Visual KPI dashboards\nAll-area reporting\nReal-time data feeds", "Planned"),
    ]),
    ("HR & COMPLIANCE", PURPLE, [
        ("👥 Gusto", "HR & Payroll\nPlatform (US)", "Employee records, payroll\nprocessing, benefits\nTax filing, W-2/1099", "Live"),
        ("🇲🇽 MX Nomina", "Mexico Payroll\n(IMSS / SAT)", "Sueldos, IMSS cuotas\nImpuesto s/nominas\nConcentrado PDF export", "Live"),
        ("🔒 C-TPAT / OEA", "Security &\nCompliance", "Customs-Trade Partnership\nAEO certification\nAudit management", "Active"),
    ]),
]

for zi, (zone_name, zone_color, items) in enumerate(zones):
    x_base = Inches(0.3) + zi * Inches(4.3)
    # Zone header
    rc(s, x_base, Inches(1.1), Inches(4.1), Inches(0.35), zone_color)
    tb(s, x_base, Inches(1.12), Inches(4.1), Inches(0.3), zone_name, sz=10, c=WHITE, b=True, a=PP_ALIGN.CENTER, f=MONO)

    for j, (icon_label, subtitle, desc, status) in enumerate(items):
        y = Inches(1.6) + j * Inches(1.85)
        status_color = GREEN if status == "Live" else (YELLOW if status == "Planned" else (ACCENT if status == "Operational" else CYAN))
        status_bg = LGREEN if status == "Live" else (LYELLOW if status == "Planned" else (LBLUE if status == "Operational" else LGREEN))

        rr(s, x_base, y, Inches(4.1), Inches(1.65), LIGHT_GRAY, zone_color, 1)
        tb(s, x_base + Inches(0.12), y + Inches(0.08), Inches(2.5), Inches(0.3),
           icon_label, sz=13, c=zone_color, b=True)
        # Status badge
        badge = rr(s, x_base + Inches(2.8), y + Inches(0.08), Inches(1.1), Inches(0.25), status_bg, status_color)
        tb(s, x_base + Inches(2.8), y + Inches(0.06), Inches(1.1), Inches(0.25),
           status, sz=8, c=status_color, b=True, a=PP_ALIGN.CENTER)
        tb(s, x_base + Inches(0.12), y + Inches(0.4), Inches(2.3), Inches(0.4),
           subtitle, sz=10, c=DARK, b=True)
        tb(s, x_base + Inches(0.12), y + Inches(0.85), Inches(3.8), Inches(0.7),
           desc, sz=9, c=MED_GRAY)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 3 — DATA FLOW: OPERATIONS → FINANCE DASHBOARD
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "How Operational Data Feeds the Finance Dashboard", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "Every operational transaction generates financial data that flows into the analytics platform", sz=11, c=MED_GRAY)

# Left: Operational Events
tb(s, Inches(0.3), Inches(1.1), Inches(4), Inches(0.3), "OPERATIONAL EVENTS", sz=11, c=ACCENT, b=True, f=MONO)

ops = [
    ("🚛", "Shipment Dispatched", "TMST creates load\nCarrier assigned, rate set", "Revenue (Invoice)\nCOGS - Transportation"),
    ("🏭", "Warehouse Activity", "Receiving, storage, pick/pack\nLabor hours, supplies used", "COGS - Warehouse\nWarehouse Rent, Labor"),
    ("📦", "Yard Movement", "Trailer check-in/out\nDock appointment, dwell time", "Drayage, Cross Dock\nEquipment Rental"),
    ("🌎", "Cross-Border Shipment", "MX ↔ US freight\nCustoms clearance, duties", "Customs Brokerage\nDuties & Taxes, ISF"),
    ("💳", "Customer Invoice", "Bill generated in QB\nPayment terms set", "Revenue by Customer\nAR Aging Tracking"),
    ("👥", "Payroll Processed", "Gusto/MX Nomina run\nEmployee costs recorded", "Payroll by Entity\nOverhead Allocation"),
]

for i, (icon, title, desc, finance_impact) in enumerate(ops):
    y = Inches(1.4) + i * Inches(0.95)
    rr(s, Inches(0.3), y, Inches(4.0), Inches(0.85), LIGHT_GRAY, ACCENT, 1)
    tb(s, Inches(0.4), y + Inches(0.03), Inches(0.35), Inches(0.3), icon, sz=16, c=ACCENT)
    tb(s, Inches(0.8), y + Inches(0.03), Inches(1.8), Inches(0.25), title, sz=11, c=DARK, b=True)
    tb(s, Inches(0.8), y + Inches(0.3), Inches(3.4), Inches(0.5), desc, sz=8, c=MED_GRAY)

# Center: QuickBooks as bridge
tb(s, Inches(4.5), Inches(1.1), Inches(1.8), Inches(0.3), "ACCOUNTING", sz=10, c=GREEN, b=True, f=MONO, a=PP_ALIGN.CENTER)
rr(s, Inches(4.5), Inches(1.45), Inches(1.8), Inches(5.5), LGREEN, GREEN, 2)
tb(s, Inches(4.5), Inches(1.5), Inches(1.8), Inches(0.4),
   "📊 QuickBooks", sz=13, c=GREEN, b=True, a=PP_ALIGN.CENTER)
qb_items = [
    "Invoices recorded",
    "Bills entered",
    "Payroll posted",
    "Journal entries",
    "Bank reconciled",
    "Classes assigned",
    "—————————",
    "Transaction Pro",
    "CSV Export",
    "→ Upload to TMS",
    "  Finance Dashboard",
]
for i, item in enumerate(qb_items):
    tb(s, Inches(4.6), Inches(2.0) + i * Inches(0.38), Inches(1.6), Inches(0.35),
       item, sz=9, c=DARK if i < 6 else GREEN, b=(i >= 7), f=MONO if i >= 7 else 'Calibri')

# Arrows from ops → QB
for i in range(6):
    tb(s, Inches(4.3), Inches(1.6) + i * Inches(0.95), Inches(0.3), Inches(0.3), "→", sz=14, c=ACCENT, b=True)

# Right: Finance Dashboard outputs
tb(s, Inches(6.6), Inches(1.1), Inches(6), Inches(0.3), "TMS FINANCE DASHBOARD SECTIONS", sz=11, c=NAVY, b=True, f=MONO)

# Arrow QB → Dashboard
tb(s, Inches(6.3), Inches(3.0), Inches(0.3), Inches(0.4), "→", sz=20, c=GREEN, b=True)

finance_outputs = [
    ("📊", "Overview", "Revenue, GP, EBITDA, NI\nYoY trends & variance alerts", ACCENT),
    ("📋", "P&L Summary", "Full income statement\nMulti-year comparison", NAVY),
    ("💰", "Sales Breakdown", "Revenue by customer & LOB\nSub LOB concentration", GREEN),
    ("🏭", "COGS Analysis", "Transportation vs Warehouse\nCost drivers & variance", RED),
    ("📑", "OPEX Tracking", "Operating expenses by category\nTop accounts & YoY change", YELLOW),
    ("📐", "Cost Allocation", "Sub LOB × Account grid\n6 methodologies, overhead/var", CYAN),
]

for i, (icon, title, desc, color) in enumerate(finance_outputs):
    col = i % 2
    row = i // 2
    x = Inches(6.6) + col * Inches(3.3)
    y = Inches(1.45) + row * Inches(1.8)
    rr(s, x, y, Inches(3.1), Inches(1.6), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.1), y + Inches(0.05), Inches(0.35), Inches(0.3), icon, sz=16, c=color)
    tb(s, x + Inches(0.5), y + Inches(0.05), Inches(2.5), Inches(0.3), title, sz=12, c=DARK, b=True)
    tb(s, x + Inches(0.1), y + Inches(0.4), Inches(2.9), Inches(1.1), desc, sz=9, c=MED_GRAY)

    # Finance impact labels from ops
    if i < len(ops):
        impact = ops[i][3]
        tb(s, x + Inches(0.1), y + Inches(1.05), Inches(2.9), Inches(0.5),
           impact, sz=8, c=color, f=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 4 — INTEGRATION ARCHITECTURE (HUB & SPOKE)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Integration Architecture — Hub & Spoke Model", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "TMS Finance Dashboard as the financial intelligence hub connecting all operational spokes", sz=11, c=MED_GRAY)

# Center hub
cx, cy = Inches(5.4), Inches(3.2)
hw, hh = Inches(2.5), Inches(1.8)
rr(s, cx, cy, hw, hh, NAVY, ACCENT, 3)
tb(s, cx, cy + Inches(0.15), hw, Inches(0.35), "💰 TMS Finance", sz=16, c=WHITE, b=True, a=PP_ALIGN.CENTER)
tb(s, cx, cy + Inches(0.5), hw, Inches(0.3), "Dashboard", sz=16, c=ACCENT, b=True, a=PP_ALIGN.CENTER)
tb(s, cx, cy + Inches(0.9), hw, Inches(0.7),
   "P&L · COGS · OPEX · Sales\nPayroll · AR · Allocation\nStrategic · Compliance", sz=8, c=LBLUE, a=PP_ALIGN.CENTER)

# Spokes around the hub
spokes = [
    # (x, y, icon, label, sublabel, color, arrow_direction, connection_desc)
    (Inches(0.3),  Inches(1.0),  "🚛", "TMST", "Transportation\nManagement", ACCENT, "→", "Shipment costs\nCarrier rates\nRoute analytics"),
    (Inches(3.5),  Inches(0.5),  "🏭", "WMS / WITS", "Warehouse\nManagement", GREEN, "↘", "Storage costs\nLabor hours\nInventory value"),
    (Inches(7.5),  Inches(0.5),  "📦", "YMS", "Yard\nManagement", YELLOW, "↙", "Dwell time costs\nDock utilization\nEquipment rental"),
    (Inches(10.3), Inches(1.0),  "📊", "Tableau", "BI & KPI\nDashboards", PURPLE, "←", "Live KPIs feed\nExecutive reports\nDrilldown analysis"),
    (Inches(10.3), Inches(3.5),  "🤖", "AI Engine", "Route & Demand\nOptimization", CYAN, "←", "Cost projections\nSavings tracking\nEfficiency metrics"),
    (Inches(10.3), Inches(5.5),  "🌎", "LATAM Ops", "Costa Rica · Honduras\nArgentina", ORANGE, "←", "Multi-currency P&L\nRegional COGS\nCross-border costs"),
    (Inches(7.5),  Inches(6.0),  "🔒", "C-TPAT / ISO", "Security &\nCompliance", RED, "↗", "Compliance status\nAudit findings\nRisk scoring"),
    (Inches(3.5),  Inches(6.0),  "👥", "Gusto / MX", "HR & Payroll\nUS + Mexico", PINK, "↗", "Payroll costs\nHeadcount data\nBenefits expense"),
    (Inches(0.3),  Inches(3.5),  "📊", "QuickBooks", "General Ledger\n& Accounting", GREEN, "→", "All transactions\nAccount mapping\nClass → LOB"),
    (Inches(0.3),  Inches(5.5),  "🚛", "Landstar", "Commission &\nPartner Revenue", YELLOW, "→", "Gross revenue\nCommission rates\nShipment counts"),
]

for x, y, icon, label, sublabel, color, arrow_dir, conn_desc in spokes:
    rr(s, x, y, Inches(2.5), Inches(1.6), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.1), y + Inches(0.05), Inches(0.35), Inches(0.3), icon, sz=16, c=color)
    tb(s, x + Inches(0.5), y + Inches(0.05), Inches(1.9), Inches(0.3), label, sz=12, c=DARK, b=True)
    tb(s, x + Inches(0.5), y + Inches(0.35), Inches(1.9), Inches(0.45), sublabel, sz=9, c=MED_GRAY)
    tb(s, x + Inches(0.1), y + Inches(0.85), Inches(2.3), Inches(0.7), conn_desc, sz=8, c=color, f=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 5 — PHASE 1 (2026): CONNECT & CONSOLIDATE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s)
rc(s, 0, 0, W, Inches(0.06), ACCENT)

tb(s, Inches(0.8), Inches(0.5), Inches(11), Inches(0.5),
   "Phase 1 — 2026: Connect & Consolidate", sz=30, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(1.05), Inches(11), Inches(0.3),
   "Establish data bridges between operational systems and the finance dashboard", sz=14, c=MED_GRAY)

initiatives = [
    ("🚛 TMST + Digital POD", ACCENT, [
        "Digitize Proof of Delivery in TMST",
        "POD data → QB invoicing automation",
        "Shipment cost reconciliation",
        "Carrier KPI dashboard (on-time, claims)",
        "Finance impact: faster Revenue recognition",
    ]),
    ("📊 Tableau Integration", PURPLE, [
        "Connect Finance Dashboard KPIs to Tableau",
        "Live data feeds from SQLite → Tableau",
        "Executive dashboards for all business areas",
        "Drill-down from Tableau → Finance detail",
        "Finance impact: board-level reporting",
    ]),
    ("🏭 Warehouse Visibility", GREEN, [
        "WMS/WITS user manuals & SOPs",
        "Warehouse cost tracking by location",
        "Austin + Miami warehouse comparison",
        "Pallet storage cost per customer/LOB",
        "Finance impact: COGS-Warehouse accuracy",
    ]),
    ("🔒 C-TPAT Compliance", RED, [
        "Full C-TPAT certification preparation",
        "Compliance module → audit readiness",
        "Security robotics for warehouse",
        "Dash cams on all trailers",
        "Finance impact: insurance cost reduction",
    ]),
    ("🌎 LATAM Presence", ORANGE, [
        "Costa Rica, Honduras, Argentina ops",
        "Multi-currency P&L (MXN + new currencies)",
        "Cross-border cost tracking expansion",
        "Mexico/US shipment loads +20%",
        "Finance impact: Revenue diversification",
    ]),
    ("🤖 AI Route Optimization", CYAN, [
        "AI-powered route selection",
        "Transportation cost reduction target: -5%",
        "Manual work reduction target: -20%",
        "Cost savings tracked in Finance Dashboard",
        "Finance impact: COGS-Transportation -5%",
    ]),
]

for i, (title, color, items) in enumerate(initiatives):
    col = i % 3
    row = i // 3
    x = Inches(0.5) + col * Inches(4.1)
    y = Inches(1.6) + row * Inches(2.8)
    rr(s, x, y, Inches(3.8), Inches(2.5), CODE_BG, color, 2)
    tb(s, x + Inches(0.12), y + Inches(0.08), Inches(3.6), Inches(0.35), title, sz=13, c=color, b=True)
    for j, item in enumerate(items):
        is_finance = "Finance impact" in item
        tb(s, x + Inches(0.12), y + Inches(0.5) + j * Inches(0.35), Inches(3.5), Inches(0.3),
           f"{'→' if is_finance else '•'} {item}", sz=9,
           c=color if is_finance else LBLUE, b=is_finance)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 6 — PHASE 2 (2027): UNIFY & PREDICT
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s)
rc(s, 0, 0, W, Inches(0.06), GREEN)

tb(s, Inches(0.8), Inches(0.5), Inches(11), Inches(0.5),
   "Phase 2 — 2027: Unify & Predict", sz=30, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(1.05), Inches(11), Inches(0.3),
   "Merge TMST/WMS/YMS into one platform. Deploy AI analytics. Achieve ISO 27001.", sz=14, c=MED_GRAY)

# Main initiative: Unified Platform
rr(s, Inches(0.5), Inches(1.6), Inches(7.5), Inches(3.0), CODE_BG, ACCENT, 2)
tb(s, Inches(0.7), Inches(1.7), Inches(7), Inches(0.4),
   "🔗  UNIFIED OPERATIONS PLATFORM — TMST + WMS + YMS → Single System", sz=16, c=ACCENT, b=True)

unified_items = [
    ("TMST\nTransportation", "Dispatch, routing, carrier\nmgmt, rate tables, tracking", ACCENT),
    ("WMS / WITS\nWarehouse", "Inventory, receiving, storage\npick/pack/ship, cycle counts", GREEN),
    ("YMS\nYard Mgmt", "Trailer tracking, dock sched\ngate check-in, dwell time", YELLOW),
]
for i, (label, desc, color) in enumerate(unified_items):
    x = Inches(0.7) + i * Inches(2.45)
    rr(s, x, Inches(2.25), Inches(2.3), Inches(1.3), NAVY, color, 1)
    tb(s, x + Inches(0.1), Inches(2.3), Inches(2.1), Inches(0.5), label, sz=11, c=color, b=True)
    tb(s, x + Inches(0.1), Inches(2.8), Inches(2.1), Inches(0.7), desc, sz=9, c=LBLUE)

# Arrow: Unified → Data Lake → Finance Dashboard
tb(s, Inches(0.7), Inches(3.65), Inches(7), Inches(0.3),
   "→  Unified data model  →  Data Lake  →  Real-time feed to Finance Dashboard + Tableau",
   sz=10, c=GREEN, b=True, f=MONO)

# Right column: Other 2027 initiatives
rr(s, Inches(8.3), Inches(1.6), Inches(4.5), Inches(3.0), CODE_BG, PURPLE, 2)
tb(s, Inches(8.5), Inches(1.7), Inches(4.2), Inches(0.35),
   "2027 ADDITIONAL INITIATIVES", sz=12, c=PURPLE, b=True)

right_items = [
    ("🤖 AI Predictive Analytics", "Demand forecasting, route optimization\n→ COGS projections in Finance Dashboard", CYAN),
    ("🔒 ISO 27001 Certification", "Info security compliance platform\n→ Compliance module audit-ready", RED),
    ("🌐 E-Commerce Alliances", "International partnerships, +25% int'l rev\n→ New Sub LOBs in Sales Breakdown", ORANGE),
    ("📊 Data Lake Reports", "Centralized data warehouse\n→ All operational metrics in one place", GREEN),
]
for i, (title, desc, color) in enumerate(right_items):
    y = Inches(2.15) + i * Inches(0.6)
    tb(s, Inches(8.5), y, Inches(4.2), Inches(0.25), title, sz=10, c=color, b=True)
    tb(s, Inches(8.5), y + Inches(0.23), Inches(4.2), Inches(0.35), desc, sz=8, c=LBLUE)

# Bottom: Finance Dashboard impact
rr(s, Inches(0.5), Inches(4.9), Inches(12.3), Inches(2.3), NAVY, GREEN, 2)
tb(s, Inches(0.7), Inches(5.0), Inches(12), Inches(0.35),
   "💰  FINANCE DASHBOARD EVOLUTION IN 2027", sz=14, c=GREEN, b=True)

evolutions = [
    ("Real-time Data Feeds", "Unified platform pushes operational\ndata directly to Finance Dashboard\n(no more CSV exports needed)", ACCENT),
    ("Predictive P&L", "AI engine generates cost forecasts\nthat appear as projected columns\nin P&L Summary & COGS Analysis", CYAN),
    ("98% On-Time Delivery", "Service quality tracked against\ncost — margin per customer/LOB\nwith delivery performance overlay", GREEN),
    ("Automated Notifications", "Variance alerts auto-sent to\nstakeholders via email/Teams\nwhen thresholds are breached", YELLOW),
]
for i, (title, desc, color) in enumerate(evolutions):
    x = Inches(0.7) + i * Inches(3.05)
    rr(s, x, Inches(5.5), Inches(2.85), Inches(1.5), CODE_BG, color, 1)
    tb(s, x + Inches(0.1), Inches(5.55), Inches(2.65), Inches(0.3), title, sz=11, c=color, b=True)
    tb(s, x + Inches(0.1), Inches(5.9), Inches(2.65), Inches(1.0), desc, sz=9, c=LBLUE)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 7 — PHASE 3 (2028): SCALE & SUSTAIN
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s)
rc(s, 0, 0, W, Inches(0.06), YELLOW)

tb(s, Inches(0.8), Inches(0.5), Inches(11), Inches(0.5),
   "Phase 3 — 2028: Scale & Sustain", sz=30, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(1.05), Inches(11), Inches(0.3),
   "Global expansion, full AI optimization, zero-trust security, and green logistics targets", sz=14, c=MED_GRAY)

pillars_2028 = [
    ("🌏", "Global Expansion", ORANGE, [
        "Asia / Europe market entry",
        "Strategic e-commerce alliances",
        "Multi-region P&L in Finance Dashboard",
        "Currency: USD + MXN + EUR + CNY",
        "Sub LOBs expand to 20+ routes",
    ], "Finance: Regional consolidated\nP&L with auto FX conversion"),
    ("🤖", "Full AI-Driven Logistics", CYAN, [
        "End-to-end AI route optimization",
        "Predictive demand + inventory",
        "Autonomous cost allocation",
        "99% on-time delivery target",
        "AI-augmented workforce",
    ], "Finance: Automated COGS\nprojections & budget variance"),
    ("🔒", "Zero-Trust Security", RED, [
        "Zero-trust architecture deployed",
        "ISO 27001 maintained + renewed",
        "All platforms under single SSO",
        "Encrypted data at rest + transit",
        "Continuous compliance monitoring",
    ], "Finance: Compliance module\nreal-time risk scoring"),
    ("🌱", "Green Logistics", GREEN, [
        "30% carbon reduction achieved",
        "Full green logistics certification",
        "Solar panels on warehouses",
        "Hybrid vehicles (Miami/Mexico)",
        "Carbon cost per shipment tracked",
    ], "Finance: Sustainability costs\nas new P&L line + KPI card"),
]

for i, (icon, title, color, items, finance_note) in enumerate(pillars_2028):
    x = Inches(0.4) + i * Inches(3.2)
    rr(s, x, Inches(1.6), Inches(3.0), Inches(4.2), CODE_BG, color, 2)
    tb(s, x, Inches(1.65), Inches(3.0), Inches(0.4), f"{icon}  {title}", sz=14, c=color, b=True, a=PP_ALIGN.CENTER)
    for j, item in enumerate(items):
        tb(s, x + Inches(0.12), Inches(2.15) + j * Inches(0.38), Inches(2.8), Inches(0.35),
           f"• {item}", sz=9, c=LBLUE)

    # Finance impact box
    rr(s, x + Inches(0.08), Inches(4.15), Inches(2.85), Inches(0.7), NAVY, color, 1)
    tb(s, x + Inches(0.08), Inches(4.1), Inches(2.85), Inches(0.2), "💰 Finance Dashboard", sz=8, c=color, b=True, a=PP_ALIGN.CENTER)
    tb(s, x + Inches(0.15), Inches(4.35), Inches(2.7), Inches(0.5), finance_note, sz=8, c=LBLUE, a=PP_ALIGN.CENTER)

# Bottom: Evolution timeline
rr(s, Inches(0.4), Inches(6.1), Inches(12.5), Inches(1.1), NAVY)
tb(s, Inches(0.6), Inches(6.15), Inches(12), Inches(0.3),
   "FINANCE DASHBOARD MATURITY PROGRESSION", sz=12, c=ACCENT, b=True, f=MONO)

stages = [
    ("2025", "Standalone", "Manual CSV imports\nFile-based reporting\nLocal SQLite storage", MED_GRAY),
    ("2026", "Connected", "Digital POD links\nTableau KPI feeds\nMulti-entity MXN→USD", ACCENT),
    ("2027", "Unified", "Real-time data feeds\nAI cost projections\nData Lake integration", GREEN),
    ("2028", "Autonomous", "Global multi-currency\nAI-driven allocation\nPredictive budgeting", YELLOW),
]
for i, (year, label, desc, color) in enumerate(stages):
    x = Inches(0.6) + i * Inches(3.05)
    rr(s, x, Inches(6.5), Inches(2.85), Inches(0.6), CODE_BG, color, 1)
    tb(s, x + Inches(0.1), Inches(6.5), Inches(0.65), Inches(0.25), year, sz=12, c=color, b=True, f=MONO)
    tb(s, x + Inches(0.8), Inches(6.5), Inches(1.0), Inches(0.25), label, sz=10, c=WHITE, b=True)
    tb(s, x + Inches(0.8), Inches(6.78), Inches(2.0), Inches(0.3), desc, sz=7, c=LBLUE)
    if i < 3:
        tb(s, x + Inches(2.85), Inches(6.55), Inches(0.2), Inches(0.25), "→", sz=14, c=color, b=True)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 8 — WAREHOUSE OPERATIONS → FINANCE MAPPING
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Warehouse Operations → Finance Dashboard Mapping", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "Every warehouse activity generates a cost that maps to a specific line in the Finance Dashboard", sz=11, c=MED_GRAY)

# Warehouse activities → Finance categories
mappings = [
    ("Receiving & Put-away", "Inbound handling, unloading,\nquality check, storage assignment", "COGS-Warehouse", "Warehouse Labor\nWarehouse Supplies", GREEN),
    ("Pallet Storage", "Monthly rack/floor storage\nby customer / LOB", "COGS-Warehouse", "Pallet Storage\nWarehouse Rent", GREEN),
    ("Pick / Pack / Ship", "Order fulfillment, labeling,\nloading, shipping docs", "COGS-Warehouse", "Warehouse Labor\nLabels, Packaging", GREEN),
    ("Cross-Dock / Transload", "Direct transfer without storage\ntrailer-to-trailer handling", "COGS-Transportation", "Cross Dock\nTransload", ACCENT),
    ("Equipment & Maintenance", "Forklift, pallet jacks,\nracking maintenance", "COGS-Warehouse", "Equipment Rental\nForklift Rental", YELLOW),
    ("Facility Overhead", "Rent, utilities, janitorial,\ninsurance, property tax", "OPEX", "Rent\nUtilities Office\nJanitorial Services", PURPLE),
    ("Warehouse Staff", "Full-time, temp, overtime\nby location (Austin, Miami)", "Payroll", "Payroll by Location\nOverhead Allocation", PINK),
    ("Inventory Shrinkage", "Damage, loss, obsolescence\nwrite-offs", "COGS-Warehouse", "Insurance Claims\nOther Expenses", RED),
]

for i, (activity, desc, category, accounts, color) in enumerate(mappings):
    col = i % 2
    row = i // 2
    x = Inches(0.3) + col * Inches(6.5)
    y = Inches(1.1) + row * Inches(1.5)

    rr(s, x, y, Inches(6.2), Inches(1.35), LIGHT_GRAY, color, 1)
    # Activity
    tb(s, x + Inches(0.12), y + Inches(0.05), Inches(2.2), Inches(0.3), activity, sz=12, c=color, b=True)
    tb(s, x + Inches(0.12), y + Inches(0.35), Inches(2.2), Inches(0.9), desc, sz=9, c=MED_GRAY)
    # Arrow
    tb(s, x + Inches(2.35), y + Inches(0.35), Inches(0.3), Inches(0.3), "→", sz=16, c=ACCENT, b=True)
    # Category badge
    cat_color = GREEN if "Warehouse" in category else (ACCENT if "Transportation" in category else (YELLOW if "OPEX" in category else PURPLE))
    badge = rr(s, x + Inches(2.7), y + Inches(0.05), Inches(1.6), Inches(0.25), cat_color)
    tb(s, x + Inches(2.7), y + Inches(0.03), Inches(1.6), Inches(0.25), category, sz=8, c=WHITE, b=True, a=PP_ALIGN.CENTER, f=MONO)
    # Accounts
    tb(s, x + Inches(2.7), y + Inches(0.35), Inches(3.3), Inches(0.9), accounts, sz=9, c=DARK, f=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 9 — TRANSPORTATION OPS → FINANCE MAPPING
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Transportation Operations → Finance Dashboard Mapping", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "Every shipment lifecycle event maps to revenue and cost lines tracked in the Finance Dashboard", sz=11, c=MED_GRAY)

# Shipment lifecycle → Finance
transport_map = [
    ("📋 Order Entry", "Customer order received\nRoute planned, carrier selected", "Revenue", "Revenue by Customer\nRevenue by Sub LOB", ACCENT),
    ("🚛 Dispatch & Transit", "Load tendered to carrier\nIn-transit tracking, ETA", "COGS-Trans", "US Line Haul\nMexican Line Haul\nAir Freight, Ocean Freight", ACCENT),
    ("🌎 Border Crossing", "MX↔US customs clearance\nDuties, ISF filing, broker", "COGS-Trans", "Customs Brokerage\nDuties & Taxes\nISF Filing, Documentation", ORANGE),
    ("📦 Last-Mile Delivery", "Final delivery to consignee\nPOD capture, signature", "COGS-Trans", "Cartage, Drayage\nLocal Delivery", GREEN),
    ("💳 Invoicing", "Customer billed via QB\nPayment terms applied", "Revenue + AR", "AR Aging Buckets\nDSO Calculation\nCollection Rate", YELLOW),
    ("📊 Carrier Settlement", "Carrier invoice received\nRate reconciliation, payment", "COGS-Trans", "Carrier Cost by Lane\nRate per Mile Analysis", RED),
    ("🔄 Landstar Commission", "Agent commission calculated\nNet compensation posted", "Revenue", "Landstar Gross Revenue\nCommission Rate\nAgent Commission", PURPLE),
    ("📐 Cost Allocation", "Costs assigned to Sub LOBs\nOverhead distributed", "Allocation", "Lane/Route-Based\nRevenue-Based\nDirect Allocation", CYAN),
]

for i, (icon_label, desc, category, accounts, color) in enumerate(transport_map):
    col = i % 2
    row = i // 2
    x = Inches(0.3) + col * Inches(6.5)
    y = Inches(1.1) + row * Inches(1.5)

    rr(s, x, y, Inches(6.2), Inches(1.35), LIGHT_GRAY, color, 1)
    tb(s, x + Inches(0.1), y + Inches(0.05), Inches(2.3), Inches(0.3), icon_label, sz=12, c=color, b=True)
    tb(s, x + Inches(0.1), y + Inches(0.35), Inches(2.3), Inches(0.9), desc, sz=9, c=MED_GRAY)
    tb(s, x + Inches(2.4), y + Inches(0.35), Inches(0.3), Inches(0.3), "→", sz=16, c=ACCENT, b=True)
    cat_color = ACCENT if "Trans" in category else (GREEN if "Revenue" in category else (YELLOW if "AR" in category else CYAN))
    badge = rr(s, x + Inches(2.75), y + Inches(0.05), Inches(1.5), Inches(0.25), cat_color)
    tb(s, x + Inches(2.75), y + Inches(0.03), Inches(1.5), Inches(0.25), category, sz=8, c=WHITE, b=True, a=PP_ALIGN.CENTER, f=MONO)
    tb(s, x + Inches(2.75), y + Inches(0.35), Inches(3.3), Inches(0.9), accounts, sz=9, c=DARK, f=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 10 — KPI CORRELATION MAP
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Operational KPIs → Financial Impact Correlation", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "How improving operational metrics directly impacts financial outcomes visible in the dashboard", sz=11, c=MED_GRAY)

correlations = [
    ("On-Time Delivery %", "TMST", "98% → 99%", "↑ Customer retention\n↑ Revenue stability\n↓ Penalty charges", "Revenue +", GREEN, [
        "Sales Breakdown: retention rates",
        "OPEX: fewer penalty/claim costs",
        "P&L: stable top-line growth",
    ]),
    ("Cost per Mile", "TMST", "$2.50 → $2.38", "↓ Fuel optimization\n↓ Route efficiency\n↓ Empty miles", "COGS -5%", ACCENT, [
        "COGS Analysis: Transportation trend",
        "Cost Allocation: Lane/Route method",
        "Overview: Gross Margin % improves",
    ]),
    ("Warehouse Throughput", "WMS", "+15% units/hr", "↑ Labor efficiency\n↓ Cost per unit handled\n↓ Overtime hours", "COGS -", GREEN, [
        "COGS Analysis: Warehouse labor",
        "Payroll: Avg cost per employee",
        "Allocation: Time-Based method",
    ]),
    ("Yard Dwell Time", "YMS", "4.2 → 2.8 hrs", "↓ Detention charges\n↓ Equipment rental\n↑ Dock utilization", "OPEX -", YELLOW, [
        "OPEX: Equipment Rental reduction",
        "COGS: Drayage cost optimization",
        "Overview: OPEX % of Sales trend",
    ]),
    ("Carrier Fill Rate", "TMST", "78% → 92%", "↓ Cost per shipment\n↓ Empty backhauls\n↑ Revenue per load", "Margin +", CYAN, [
        "Allocation: Headhaul/Backhaul method",
        "COGS: Line Haul cost per unit",
        "Sales: Revenue per Sub LOB up",
    ]),
    ("Compliance Score", "C-TPAT", "85% → 98%", "↓ Customs delays\n↓ Insurance premiums\n↑ Customer trust", "Risk -", RED, [
        "Compliance: procedure status",
        "Insurance: premium tracking",
        "Dashboard: Risk panel updates",
    ]),
]

for i, (kpi, source, target, impact, finance_tag, color, dashboard_items) in enumerate(correlations):
    col = i % 3
    row = i // 3
    x = Inches(0.3) + col * Inches(4.25)
    y = Inches(1.1) + row * Inches(3.0)

    rr(s, x, y, Inches(4.05), Inches(2.8), LIGHT_GRAY, color, 2)
    # KPI name + source
    tb(s, x + Inches(0.12), y + Inches(0.05), Inches(3.0), Inches(0.3), kpi, sz=13, c=DARK, b=True)
    badge = rr(s, x + Inches(2.9), y + Inches(0.05), Inches(1.0), Inches(0.25), color)
    tb(s, x + Inches(2.9), y + Inches(0.03), Inches(1.0), Inches(0.25), source, sz=8, c=WHITE, b=True, a=PP_ALIGN.CENTER, f=MONO)

    # Target
    tb(s, x + Inches(0.12), y + Inches(0.35), Inches(2.5), Inches(0.25), f"Target: {target}", sz=10, c=color, b=True, f=MONO)

    # Operational impact
    tb(s, x + Inches(0.12), y + Inches(0.65), Inches(1.8), Inches(0.85), impact, sz=9, c=MED_GRAY)

    # Finance tag
    f_color = GREEN if "+" in finance_tag else RED
    rr(s, x + Inches(2.0), y + Inches(0.65), Inches(1.0), Inches(0.25), f_color)
    tb(s, x + Inches(2.0), y + Inches(0.63), Inches(1.0), Inches(0.25), finance_tag, sz=9, c=WHITE, b=True, a=PP_ALIGN.CENTER, f=MONO)

    # Dashboard items
    for j, item in enumerate(dashboard_items):
        tb(s, x + Inches(0.12), y + Inches(1.55) + j * Inches(0.35), Inches(3.8), Inches(0.3),
           f"📊 {item}", sz=8, c=DARK)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 11 — FULL ECOSYSTEM MAP (FUTURE STATE 2028)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s)
rc(s, 0, 0, W, Inches(0.06), ACCENT)
tb(s, Inches(0.5), Inches(0.3), Inches(12), Inches(0.5),
   "Target State 2028 — Fully Integrated Ecosystem", sz=24, c=WHITE, b=True)
tb(s, Inches(0.5), Inches(0.75), Inches(12), Inches(0.25),
   "All platforms feeding real-time data into the Finance Dashboard for autonomous financial intelligence", sz=11, c=MED_GRAY)

# Three tiers
# Tier 1: External / Operational
tb(s, Inches(0.3), Inches(1.15), Inches(12), Inches(0.25), "TIER 1 — OPERATIONAL PLATFORMS (Real-Time Data Feeds)", sz=10, c=ACCENT, b=True, f=MONO)
tier1 = [
    ("🚛 TMST", "Dispatch, POD,\nCarrier KPIs", ACCENT),
    ("🏭 WMS", "Inventory,\nThroughput", GREEN),
    ("📦 YMS", "Yard dwell,\nDock sched", YELLOW),
    ("🤖 AI Engine", "Route opt,\nForecasting", CYAN),
    ("🌎 Global Ops", "LATAM, Asia,\nEurope", ORANGE),
    ("📡 IoT/Cams", "Dash cams,\nSensors", PURPLE),
]
for i, (label, desc, color) in enumerate(tier1):
    x = Inches(0.3) + i * Inches(2.1)
    rr(s, x, Inches(1.45), Inches(1.95), Inches(1.0), CODE_BG, color, 1)
    tb(s, x + Inches(0.08), Inches(1.48), Inches(1.8), Inches(0.25), label, sz=10, c=color, b=True)
    tb(s, x + Inches(0.08), Inches(1.75), Inches(1.8), Inches(0.6), desc, sz=8, c=LBLUE)

# Arrows down
for i in range(6):
    tb(s, Inches(1.05) + i * Inches(2.1), Inches(2.45), Inches(0.3), Inches(0.25), "▼", sz=12, c=ACCENT, b=True, a=PP_ALIGN.CENTER)

# Tier 2: Data Layer
tb(s, Inches(0.3), Inches(2.75), Inches(12), Inches(0.25), "TIER 2 — DATA INTEGRATION LAYER", sz=10, c=GREEN, b=True, f=MONO)
tier2 = [
    ("📊 QuickBooks", "GL, AP/AR,\nInvoicing", GREEN),
    ("👥 Gusto / MX", "Payroll, HR,\nBenefits", PINK),
    ("🗄️ Data Lake", "Centralized\nwarehouse", PURPLE),
    ("📈 Tableau", "BI dashboards\nExecutive views", PURPLE),
    ("🔒 ISO 27001", "Security std,\nAudit platform", RED),
    ("🚛 Landstar", "Commission,\nPartner rev", YELLOW),
]
for i, (label, desc, color) in enumerate(tier2):
    x = Inches(0.3) + i * Inches(2.1)
    rr(s, x, Inches(3.05), Inches(1.95), Inches(0.95), CODE_BG, color, 1)
    tb(s, x + Inches(0.08), Inches(3.08), Inches(1.8), Inches(0.25), label, sz=10, c=color, b=True)
    tb(s, x + Inches(0.08), Inches(3.35), Inches(1.8), Inches(0.55), desc, sz=8, c=LBLUE)

# Arrows down
for i in range(6):
    tb(s, Inches(1.05) + i * Inches(2.1), Inches(4.0), Inches(0.3), Inches(0.25), "▼", sz=12, c=GREEN, b=True, a=PP_ALIGN.CENTER)

# Tier 3: Finance Dashboard (center, large)
tb(s, Inches(0.3), Inches(4.3), Inches(12), Inches(0.25), "TIER 3 — FINANCIAL INTELLIGENCE HUB", sz=10, c=NAVY, b=True, f=MONO)
rr(s, Inches(0.3), Inches(4.6), Inches(12.7), Inches(2.6), NAVY, ACCENT, 3)
tb(s, Inches(0.5), Inches(4.65), Inches(12.3), Inches(0.4),
   "💰  TMS FINANCE DASHBOARD — Autonomous Financial Intelligence", sz=16, c=WHITE, b=True, a=PP_ALIGN.CENTER)

modules = [
    ("📊", "General\nDashboard", ACCENT), ("📋", "P&L\nSummary", NAVY),
    ("💰", "Sales &\nRevenue", GREEN), ("🏭", "COGS\nAnalysis", RED),
    ("📑", "OPEX\nTracking", YELLOW), ("🧾", "AR\nAnalysis", PURPLE),
    ("📐", "Cost\nAllocation", CYAN), ("💵", "Payroll\n(3 entities)", PINK),
    ("🎯", "Strategic\nPlan", ORANGE), ("✅", "Compliance\n& Audit", RED),
    ("👥", "HR &\nEmployee", GREEN), ("🔄", "Predictive\nBudgeting", CYAN),
]
for i, (icon, label, color) in enumerate(modules):
    x = Inches(0.5) + i * Inches(1.04)
    rr(s, x, Inches(5.15), Inches(0.95), Inches(0.95), CODE_BG, color, 1)
    tb(s, x, Inches(5.18), Inches(0.95), Inches(0.3), icon, sz=14, c=color, a=PP_ALIGN.CENTER)
    tb(s, x, Inches(5.48), Inches(0.95), Inches(0.55), label, sz=7, c=LBLUE, a=PP_ALIGN.CENTER)

# Output arrows
tb(s, Inches(0.5), Inches(6.25), Inches(12.3), Inches(0.3),
   "→ Board Reports   → Tableau Live Feeds   → AI-Driven Cost Projections   → Automated Variance Alerts   → Multi-Currency Consolidation",
   sz=9, c=ACCENT, b=True, a=PP_ALIGN.CENTER, f=MONO)

# Bottom bar
rc(s, Inches(0.3), Inches(6.6), Inches(12.7), Inches(0.06), ACCENT)
tb(s, Inches(0.5), Inches(6.7), Inches(12.3), Inches(0.25),
   "Zero manual CSV exports  |  Real-time feeds from all platforms  |  AI-powered forecasting  |  100% local & secure",
   sz=9, c=MED_GRAY, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 12 — SUMMARY
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
bg(s)
rc(s, 0, 0, W, Inches(0.08), ACCENT)

tb(s, Inches(0.8), Inches(0.7), Inches(11), Inches(0.6),
   "Strategic Integration Summary", sz=36, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(1.3), Inches(11), Inches(0.4),
   "From standalone financial reporting to fully integrated operational intelligence", sz=16, c=ACCENT)

summary_items = [
    ("Today", "The Finance Dashboard processes data from QB, Gusto, Landstar, and Mexico payroll\nvia manual CSV/PDF imports — 28 modules covering all financial, HR, and compliance needs.", MED_GRAY),
    ("2026 — Connect", "Digital POD in TMST, Tableau KPI feeds, carrier dashboards, C-TPAT certification,\nLATAM expansion (Costa Rica, Honduras, Argentina), AI route optimization begins.", ACCENT),
    ("2027 — Unify", "TMST + WMS + YMS merge into single platform → Data Lake → real-time feeds to\nFinance Dashboard. AI predictive analytics, ISO 27001, 98% on-time delivery.", GREEN),
    ("2028 — Scale", "Global expansion (Asia/Europe), full AI-driven logistics, zero-trust security,\n30% carbon reduction. Dashboard becomes autonomous financial intelligence hub.", YELLOW),
    ("Key Principle", "Every operational event (shipment, warehouse pick, border crossing, payroll run)\ngenerates financial data that flows into the dashboard — operations and finance are one system.", WHITE),
]

for i, (label, desc, color) in enumerate(summary_items):
    y = Inches(2.1) + i * Inches(1.0)
    dot = rc(s, Inches(0.8), y + Inches(0.1), Inches(0.12), Inches(0.12), color)
    tb(s, Inches(1.1), y, Inches(2.2), Inches(0.35), label, sz=14, c=color, b=True)
    tb(s, Inches(3.5), y, Inches(9), Inches(0.9), desc, sz=11, c=LBLUE)

tb(s, Inches(0.8), Inches(7.0), Inches(11.5), Inches(0.3),
   "TMS Finance Dashboard v1.0  •  28 Modules  •  3 Entities  •  111 APIs  •  Roadmap 2026-2028",
   sz=10, c=MED_GRAY, a=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "TMS_Finance_Strategic_Integration.pptx")
prs.save(out)
print(f"Saved: {out}")
print(f"Slides: {len(prs.slides)}")
