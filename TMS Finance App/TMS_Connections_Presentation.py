#!/usr/bin/env python3
"""
Generate a presentation showing how TMS Finance Dashboard sections connect
and how daily operations map to the system.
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
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
LIGHT_GRAY = RGBColor(0xF8, 0xF9, 0xFB)
MED_GRAY   = RGBColor(0x6B, 0x72, 0x80)
DARK_TEXT   = RGBColor(0x1A, 0x1A, 0x2E)
BORDER     = RGBColor(0xE5, 0xE7, 0xEB)
CODE_BG    = RGBColor(0x1E, 0x29, 0x3B)
LIGHT_BLUE = RGBColor(0xBF, 0xDB, 0xFE)
LIGHT_GREEN= RGBColor(0xDC, 0xFC, 0xE7)
LIGHT_YELLOW=RGBColor(0xFE, 0xF3, 0xC7)
LIGHT_RED  = RGBColor(0xFE, 0xE2, 0xE2)
LIGHT_PURPLE=RGBColor(0xED, 0xE9, 0xFE)

prs = Presentation()
prs.slide_width  = Inches(13.333)
prs.slide_height = Inches(7.5)
W = prs.slide_width
MONO = 'Consolas'
SANS = 'Calibri'

def add_bg(s, c=NAVY_DEEP):
    s.background.fill.solid(); s.background.fill.fore_color.rgb = c

def rect(s, l, t, w, h, fc):
    sh = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, l, t, w, h)
    sh.fill.solid(); sh.fill.fore_color.rgb = fc; sh.line.fill.background()
    return sh

def rr(s, l, t, w, h, fc, bc=None, bw=1):
    sh = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, l, t, w, h)
    sh.fill.solid(); sh.fill.fore_color.rgb = fc
    if bc: sh.line.color.rgb = bc; sh.line.width = Pt(bw)
    else: sh.line.fill.background()
    return sh

def oval(s, l, t, w, h, fc):
    sh = s.shapes.add_shape(MSO_SHAPE.OVAL, l, t, w, h)
    sh.fill.solid(); sh.fill.fore_color.rgb = fc; sh.line.fill.background()
    return sh

def tb(s, l, t, w, h, text, sz=14, c=DARK_TEXT, b=False, a=PP_ALIGN.LEFT, f=SANS):
    bx = s.shapes.add_textbox(l, t, w, h)
    tf = bx.text_frame; tf.word_wrap = True
    p = tf.paragraphs[0]; p.text = text; p.font.size = Pt(sz); p.font.color.rgb = c
    p.font.bold = b; p.font.name = f; p.alignment = a
    return bx

def arrow_h(s, x, y, label=""):
    tb(s, x, y, Inches(0.3), Inches(0.3), "→", sz=20, c=ACCENT, b=True, a=PP_ALIGN.CENTER)
    if label:
        tb(s, x - Inches(0.2), y + Inches(0.25), Inches(0.7), Inches(0.2), label, sz=7, c=MED_GRAY, a=PP_ALIGN.CENTER)

def arrow_v(s, x, y, label=""):
    tb(s, x, y, Inches(0.3), Inches(0.3), "▼", sz=16, c=ACCENT, b=True, a=PP_ALIGN.CENTER)
    if label:
        tb(s, x + Inches(0.25), y, Inches(0.8), Inches(0.25), label, sz=7, c=MED_GRAY)

def footer(s):
    tb(s, Inches(0.5), Inches(7.1), Inches(6), Inches(0.3),
       "TMS Finance Dashboard — System Connections & Operations", sz=8, c=MED_GRAY)

def node(s, x, y, w, h, icon, label, color, bg=None):
    """Draw a system node box."""
    rr(s, x, y, w, h, bg or LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.08), y + Inches(0.04), Inches(0.35), Inches(0.3), icon, sz=14, c=color)
    tb(s, x + Inches(0.08), y + Inches(0.3), w - Inches(0.16), h - Inches(0.35),
       label, sz=9, c=DARK_TEXT, b=True)

def flow_arrow(s, x1, y1, x2, y2, label="", color=ACCENT):
    """Draw a connector line (horizontal or vertical) with optional label."""
    if abs(y1 - y2) < Inches(0.05):
        mid = x1 + (x2 - x1) // 2
        tb(s, mid, y1 - Inches(0.02), Inches(0.3), Inches(0.3), "→", sz=18, c=color, b=True, a=PP_ALIGN.CENTER)
        if label:
            tb(s, mid - Inches(0.3), y1 + Inches(0.2), Inches(0.9), Inches(0.2), label, sz=7, c=MED_GRAY, a=PP_ALIGN.CENTER)
    else:
        mid = y1 + (y2 - y1) // 2
        tb(s, x1, mid, Inches(0.3), Inches(0.3), "▼", sz=14, c=color, b=True, a=PP_ALIGN.CENTER)
        if label:
            tb(s, x1 + Inches(0.25), mid, Inches(0.8), Inches(0.2), label, sz=7, c=MED_GRAY)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 1 — TITLE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, NAVY_DEEP)
rect(s, 0, 0, W, Inches(0.08), ACCENT)

tb(s, Inches(0.8), Inches(1.2), Inches(6), Inches(0.5), "TMS", sz=44, c=WHITE, b=True)
tb(s, Inches(2.5), Inches(1.25), Inches(4), Inches(0.5), "Finance", sz=44, c=ACCENT, b=True)
tb(s, Inches(0.8), Inches(2.3), Inches(11), Inches(0.8),
   "System Connections &\nOperational Workflows", sz=38, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(3.8), Inches(10), Inches(0.5),
   "How sections are connected  |  How operations map to the system", sz=16, c=MED_GRAY)
rect(s, Inches(0.8), Inches(4.6), Inches(3), Inches(0.04), ACCENT)

# Three key points
points = [
    ("🔗", "Data Connections", "How data flows between\nthe 28 system modules", ACCENT),
    ("🔄", "Operational Workflows", "How daily tasks map to\nsystem actions", GREEN),
    ("📊", "Consolidated Views", "How 3 entities merge\ninto unified reports", YELLOW),
]
for i, (icon, title, desc, color) in enumerate(points):
    x = Inches(0.8) + i * Inches(4.0)
    y = Inches(5.2)
    rr(s, x, y, Inches(3.6), Inches(1.5), NAVY, color, 2)
    tb(s, x + Inches(0.2), y + Inches(0.1), Inches(0.5), Inches(0.4), icon, sz=22, c=color)
    tb(s, x + Inches(0.7), y + Inches(0.12), Inches(2.7), Inches(0.35), title, sz=14, c=WHITE, b=True)
    tb(s, x + Inches(0.7), y + Inches(0.5), Inches(2.7), Inches(0.8), desc, sz=11, c=LIGHT_BLUE)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 2 — MASTER DATA FLOW MAP
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5), "Master Data Flow — How Sections Connect", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "Every arrow represents live data flowing between modules. Changes in upstream sections auto-update downstream reports.", sz=10, c=MED_GRAY)

# ─── Layer 1: Data Sources (top) ───
tb(s, Inches(0.3), Inches(1.0), Inches(3), Inches(0.3), "DATA SOURCES", sz=10, c=ACCENT, b=True, f=MONO)
sources = [
    ("📂", "QB CSV\nUpload", ACCENT), ("💰", "Intuit\nPayroll", GREEN),
    ("🚛", "Landstar\nCSV", YELLOW), ("🇲🇽", "Nomina\nPDF", RED),
]
for i, (icon, label, color) in enumerate(sources):
    x = Inches(0.3) + i * Inches(1.55)
    node(s, x, Inches(1.3), Inches(1.4), Inches(0.75), icon, label, color)

# Arrow down
for i in range(4):
    arrow_v(s, Inches(0.75) + i * Inches(1.55), Inches(2.05))

# ─── Layer 2: Settings (configuration) ───
tb(s, Inches(0.3), Inches(2.35), Inches(3), Inches(0.3), "CONFIGURATION", sz=10, c=PURPLE, b=True, f=MONO)
config_nodes = [
    ("⚙️", "Account\nMapping", PURPLE), ("🏷️", "Class\nMapping", PURPLE),
    ("📊", "Thresholds", PURPLE), ("💱", "MXN/USD\nRates", PURPLE),
]
for i, (icon, label, color) in enumerate(config_nodes):
    x = Inches(0.3) + i * Inches(1.55)
    node(s, x, Inches(2.65), Inches(1.4), Inches(0.75), icon, label, color, LIGHT_PURPLE)

# Arrows down from config
for i in range(4):
    arrow_v(s, Inches(0.75) + i * Inches(1.55), Inches(3.4))

# ─── Layer 3: Financial Engine ───
tb(s, Inches(0.3), Inches(3.65), Inches(3), Inches(0.3), "FINANCIAL ENGINE", sz=10, c=NAVY, b=True, f=MONO)

engine_nodes = [
    ("📋", "P&L\nCalc", NAVY), ("📊", "Revenue\nby LOB", GREEN),
    ("🏭", "COGS\nDetail", RED), ("📑", "OPEX\nDetail", YELLOW),
    ("⚡", "Variance\nAlerts", PINK), ("📈", "Revenue\nShares", CYAN),
]
for i, (icon, label, color) in enumerate(engine_nodes):
    x = Inches(0.3) + i * Inches(1.55)
    node(s, x, Inches(3.95), Inches(1.4), Inches(0.75), icon, label, color)

# Arrows down
for i in range(6):
    arrow_v(s, Inches(0.75) + i * Inches(1.55), Inches(4.7))

# ─── Layer 4: Report pages ───
tb(s, Inches(0.3), Inches(4.95), Inches(3), Inches(0.3), "REPORT PAGES", sz=10, c=GREEN, b=True, f=MONO)

report_nodes = [
    ("📊", "Overview", ACCENT), ("💰", "Sales\nBreakdown", GREEN),
    ("🏭", "COGS", RED), ("📑", "OPEX", YELLOW),
    ("🧾", "AR\nAnalysis", PURPLE), ("📐", "Cost\nAllocation", CYAN),
]
for i, (icon, label, color) in enumerate(report_nodes):
    x = Inches(0.3) + i * Inches(1.55)
    node(s, x, Inches(5.25), Inches(1.4), Inches(0.7), icon, label, color)

# All feed into General Dashboard
for i in range(6):
    arrow_v(s, Inches(0.75) + i * Inches(1.55), Inches(5.95))

rr(s, Inches(0.3), Inches(6.2), Inches(9.0), Inches(0.6), NAVY)
tb(s, Inches(0.5), Inches(6.22), Inches(8.6), Inches(0.55),
   "🏠 GENERAL DASHBOARD — Pulls from all 14 API endpoints above into a single executive view", sz=12, c=WHITE, b=True)

# ─── Right column: HR & Operations ───
tb(s, Inches(9.7), Inches(1.0), Inches(3), Inches(0.3), "HR & OPERATIONS", sz=10, c=GREEN, b=True, f=MONO)

hr_nodes = [
    ("👥", "Employee\nFiles", GREEN, Inches(1.3)),
    ("💵", "Payroll\n(3 entities)", ACCENT, Inches(2.3)),
    ("🏢", "Org\nChart", PURPLE, Inches(3.3)),
    ("📐", "Payroll\nAllocation", CYAN, Inches(4.3)),
    ("🎯", "Strategic\nPlan", YELLOW, Inches(5.3)),
    ("🏆", "Goals &\nPerformance", PINK, Inches(6.15)),
]
for icon, label, color, y in hr_nodes:
    node(s, Inches(9.7), y, Inches(1.4), Inches(0.75), icon, label, color)

# Vertical flow arrows on right
for i in range(len(hr_nodes) - 1):
    arrow_v(s, Inches(10.15), hr_nodes[i][3] + Inches(0.75))

# Connections: Employee → Org Chart, Allocation
tb(s, Inches(11.3), Inches(1.3), Inches(1.7), Inches(5.8), "", sz=1, c=WHITE)  # spacer

# Right side: Risk column
tb(s, Inches(11.5), Inches(1.0), Inches(1.8), Inches(0.3), "RISK & COMPLIANCE", sz=9, c=RED, b=True, f=MONO)
risk_nodes = [
    ("📄", "Contracts", YELLOW, Inches(1.3)),
    ("🛡️", "Insurance", ACCENT, Inches(2.3)),
    ("✅", "Compliance", RED, Inches(3.3)),
]
for icon, label, color, y in risk_nodes:
    node(s, Inches(11.5), y, Inches(1.4), Inches(0.75), icon, label, color)

for i in range(len(risk_nodes) - 1):
    arrow_v(s, Inches(11.95), risk_nodes[i][3] + Inches(0.75))

# Arrow from risk → General Dashboard
tb(s, Inches(11.5), Inches(4.3), Inches(1.5), Inches(0.25),
   "Expiry alerts feed →", sz=8, c=MED_GRAY, a=PP_ALIGN.CENTER)
tb(s, Inches(11.5), Inches(4.55), Inches(1.5), Inches(0.25),
   "General Dashboard", sz=8, c=ACCENT, b=True, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 3 — SETTINGS → EVERYTHING
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Settings as the Control Center", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "Account & Class mappings in Settings control how all financial data is categorized and reported",
   sz=11, c=MED_GRAY)

# Center: Settings hub
rr(s, Inches(4.8), Inches(2.5), Inches(3.5), Inches(2.5), NAVY, ACCENT, 3)
tb(s, Inches(4.8), Inches(2.6), Inches(3.5), Inches(0.4), "⚙️  SETTINGS", sz=20, c=WHITE, b=True, a=PP_ALIGN.CENTER)
settings_items = [
    "Account → P&L Mapping",
    "Class → Customer/LOB Mapping",
    "Variance Alert Thresholds",
    "MXN/USD Exchange Rates",
    "Data Source Connections",
]
for i, item in enumerate(settings_items):
    tb(s, Inches(5.1), Inches(3.15) + i * Inches(0.33), Inches(3.0), Inches(0.3),
       f"• {item}", sz=10, c=LIGHT_BLUE)

# Surrounding nodes that settings feeds
targets = [
    (Inches(0.3),  Inches(1.0),  "📊 Overview\nKPIs & Alerts",          ACCENT,  "Account mapping\n→ Revenue, COGS, OPEX totals"),
    (Inches(0.3),  Inches(2.5),  "📋 P&L Summary\nLine items by year",  NAVY,    "Account mapping\n→ P&L categories & labels"),
    (Inches(0.3),  Inches(4.0),  "💰 Sales Breakdown\nBy LOB & Customer", GREEN,   "Class mapping\n→ customer_group, lob, sub_lob"),
    (Inches(0.3),  Inches(5.5),  "🏭 COGS Analysis\nTransport & Warehouse",RED,   "Account mapping\n→ COGS-Trans vs COGS-WH split"),
    (Inches(9.0),  Inches(1.0),  "📑 OPEX Tracking\nExpense categories", YELLOW,  "Account mapping\n→ OPEX subcategories & labels"),
    (Inches(9.0),  Inches(2.5),  "📐 Cost Allocation\n6 methodologies",   CYAN,    "Class mapping → Sub LOBs\nRevenue shares for overhead"),
    (Inches(9.0),  Inches(4.0),  "⚡ Variance Alerts\nYoY change flags",  PINK,    "Thresholds\n→ red/yellow/green severity"),
    (Inches(9.0),  Inches(5.5),  "🇲🇽 QHE Mex Payroll\nMXN → USD",        RED,     "Exchange rates\n→ Consolidated USD conversion"),
]

for x, y, label, color, desc in targets:
    rr(s, x, y, Inches(3.8), Inches(1.1), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.12), y + Inches(0.08), Inches(2.0), Inches(0.5), label, sz=11, c=DARK_TEXT, b=True)
    tb(s, x + Inches(2.1), y + Inches(0.08), Inches(1.6), Inches(0.9), desc, sz=9, c=color, f=MONO)

    # Draw arrow from settings to target
    if x < Inches(4):
        tb(s, Inches(4.5), y + Inches(0.35), Inches(0.3), Inches(0.3), "←", sz=18, c=ACCENT, b=True)
    else:
        tb(s, Inches(8.5), y + Inches(0.35), Inches(0.3), Inches(0.3), "→", sz=18, c=ACCENT, b=True)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 4 — MULTI-ENTITY CONSOLIDATION
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Multi-Entity Consolidation — 3 Entities → 1 View", sz=24, c=NAVY, b=True)

# Three entities at top
ents = [
    ("🏢 TMS", "QuickBooks CSV\nIntuit Payroll CSV\nEmployee Details XLS", "USD", ACCENT, Inches(0.4)),
    ("🏢 QHE USA (Landstar)", "QHE Logistics XLS\nLandstar Commission CSV", "USD", GREEN, Inches(4.6)),
    ("🏢 QHE Mexico", "Concentrado Nomina PDF\n(PyPDF2 auto-parsed)", "MXN", RED, Inches(8.8)),
]
for label, sources, curr, color, x in ents:
    rr(s, x, Inches(0.9), Inches(3.8), Inches(1.6), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.15), Inches(0.95), Inches(3.5), Inches(0.3), label, sz=14, c=color, b=True)
    tb(s, x + Inches(0.15), Inches(1.3), Inches(2.8), Inches(0.8), sources, sz=10, c=MED_GRAY)
    badge = rr(s, x + Inches(2.8), Inches(1.95), Inches(0.8), Inches(0.3), color)
    tb(s, x + Inches(2.8), Inches(1.93), Inches(0.8), Inches(0.3), curr, sz=10, c=WHITE, b=True, a=PP_ALIGN.CENTER, f=MONO)

# Arrows down + currency conversion callout
arrow_v(s, Inches(2.1), Inches(2.55))
arrow_v(s, Inches(6.3), Inches(2.55))
arrow_v(s, Inches(10.5), Inches(2.55))

# Currency conversion box for Mexico
rr(s, Inches(8.6), Inches(2.8), Inches(4.2), Inches(0.7), LIGHT_YELLOW, YELLOW, 2)
tb(s, Inches(8.75), Inches(2.85), Inches(4.0), Inches(0.6),
   "💱  MXN ÷ Exchange Rate = USD\nRates set per year in QHE Mex Payroll tab → saved to SQLite", sz=10, c=DARK_TEXT)

# Consolidated sections
tb(s, Inches(0.4), Inches(3.7), Inches(12), Inches(0.3), "CONSOLIDATED VIEWS (all in USD)", sz=12, c=NAVY, b=True, f=MONO)

consol_sections = [
    ("📊", "Overview\nConsolidated", "Combined Revenue, GP,\nEBITDA, Net Income\nfrom getPnl() +\ngetLandstarPnl()", ACCENT),
    ("📋", "P&L\nConsolidated", "Full P&L statement\nmerging all 3 entities\nby line item × year", NAVY),
    ("💰", "Sales\nConsolidated", "TMS customers +\nLandstar customers\ninto single revenue view", GREEN),
    ("💵", "Payroll\nConsolidated", "getPayroll() +\ngetLandstarPayroll() +\ngetQheMexPayroll()\nMexico converted to USD", PURPLE),
    ("🧾", "AR\nConsolidated", "Receivables by entity\nTMS + Landstar +\nQHE Mex combined", CYAN),
]
for i, (icon, label, desc, color) in enumerate(consol_sections):
    x = Inches(0.3) + i * Inches(2.55)
    rr(s, x, Inches(4.1), Inches(2.35), Inches(2.4), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.1), Inches(4.15), Inches(0.4), Inches(0.35), icon, sz=18, c=color)
    tb(s, x + Inches(0.5), Inches(4.18), Inches(1.7), Inches(0.5), label, sz=12, c=DARK_TEXT, b=True)
    tb(s, x + Inches(0.1), Inches(4.75), Inches(2.15), Inches(1.6), desc, sz=10, c=MED_GRAY)

# All feed into General Dashboard
arrow_v(s, Inches(6.4), Inches(6.55))
rr(s, Inches(2.5), Inches(6.8), Inches(8.3), Inches(0.5), NAVY)
tb(s, Inches(2.5), Inches(6.82), Inches(8.3), Inches(0.45),
   "🏠  General Dashboard — All 5 consolidated views feed into the executive summary", sz=12, c=WHITE, b=True, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 5 — HR DATA CASCADE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Employee Data Cascade — One Record, Six Modules", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "A single employee record in Employee Files cascades across the entire HR & Operations ecosystem", sz=11, c=MED_GRAY)

# Center: Employee Files hub
rr(s, Inches(4.5), Inches(1.3), Inches(4.3), Inches(2.0), NAVY, GREEN, 3)
tb(s, Inches(4.5), Inches(1.35), Inches(4.3), Inches(0.4), "👥  EMPLOYEE FILES", sz=20, c=WHITE, b=True, a=PP_ALIGN.CENTER)
emp_fields = ["Full Name, Entity (TMS/QHE USA/QHE Mex)", "Department, Position, Supervisor",
              "Status (Active/On Leave/Terminated)", "Salary, % of Market, Hire Date",
              "Document Expediente (15+ US / 24+ MX docs)"]
for i, item in enumerate(emp_fields):
    tb(s, Inches(4.7), Inches(1.85) + i * Inches(0.27), Inches(4.0), Inches(0.25),
       f"• {item}", sz=9, c=LIGHT_BLUE)

# Six target modules
targets = [
    (Inches(0.3), Inches(1.2),  "🏢 Org Chart",        "Builds hierarchy via\nsupervisor_id links\nd3-org-chart tree", GREEN),
    (Inches(0.3), Inches(3.0),  "💵 Payroll",           "Fuzzy-match to Gusto CSV\nEnrich with HR details\nLocation assignment", ACCENT),
    (Inches(0.3), Inches(4.8),  "📐 Payroll Allocation", "Employee rows in\nSub LOB × Period grid\nOverhead vs Variable", CYAN),
    (Inches(9.2), Inches(1.2),  "🚀 New Hire",          "Onboarding workflow\n25+ USA / 20+ MX tasks\nAuto due dates", YELLOW),
    (Inches(9.2), Inches(3.0),  "📤 Termination",       "Offboarding workflow\nLegal compliance tasks\nWARN, COBRA, LFT", RED),
    (Inches(9.2), Inches(4.8),  "🏆 Performance",       "Individual goal tracking\nLinked to strategic pillars\nTarget vs actual", PURPLE),
]

for x, y, label, desc, color in targets:
    rr(s, x, y, Inches(3.5), Inches(1.4), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.12), y + Inches(0.08), Inches(3.3), Inches(0.3), label, sz=13, c=color, b=True)
    tb(s, x + Inches(0.12), y + Inches(0.45), Inches(3.3), Inches(0.9), desc, sz=10, c=MED_GRAY)

    # Arrows
    if x < Inches(4):
        tb(s, Inches(4.2), y + Inches(0.5), Inches(0.3), Inches(0.3), "←", sz=18, c=GREEN, b=True)
    else:
        tb(s, Inches(9.0), y + Inches(0.5), Inches(0.3), Inches(0.3), "→", sz=18, c=GREEN, b=True)

# Bottom: General Dashboard connection
rr(s, Inches(2.5), Inches(6.5), Inches(8.3), Inches(0.7), LIGHT_GRAY, NAVY, 2)
tb(s, Inches(2.5), Inches(6.52), Inches(8.3), Inches(0.65),
   "🏠  General Dashboard — Headcount KPI + Payroll KPIs + Goals On Target + Avg Cost/Employee",
   sz=12, c=NAVY, b=True, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 6 — OPERATIONAL WORKFLOW: ACCOUNTING
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Operational Workflow — Accounting & Finance", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "How the accounting team's daily tasks connect to system modules", sz=11, c=MED_GRAY)

# Left: accounting tasks
tb(s, Inches(0.3), Inches(1.1), Inches(4), Inches(0.3), "ACCOUNTING TASKS", sz=12, c=ACCENT, b=True, f=MONO)

tasks = [
    ("1", "Export QB transactions", "QuickBooks → Transaction Pro\nCSV export by fiscal year", ACCENT),
    ("2", "Upload to dashboard", "Click Upload → select CSV\nAuto-parses & maps accounts", GREEN),
    ("3", "Review unmapped items", "Settings → fix any new\naccounts not yet categorized", YELLOW),
    ("4", "Verify P&L accuracy", "P&L Summary → compare to\nQB reports for validation", NAVY),
    ("5", "Upload payroll data", "Payroll tab → upload Intuit\nCSV for headcount & costs", PURPLE),
    ("6", "Set MXN exchange rates", "QHE Mex tab → enter annual\nMXN/USD rates for conversion", RED),
]

for i, (num, title, desc, color) in enumerate(tasks):
    y = Inches(1.5) + i * Inches(0.93)
    badge = rr(s, Inches(0.3), y, Inches(0.4), Inches(0.4), color)
    tb(s, Inches(0.3), y + Inches(0.02), Inches(0.4), Inches(0.35), num, sz=16, c=WHITE, b=True, a=PP_ALIGN.CENTER)
    tb(s, Inches(0.8), y, Inches(3.5), Inches(0.3), title, sz=12, c=DARK_TEXT, b=True)
    tb(s, Inches(0.8), y + Inches(0.32), Inches(3.5), Inches(0.55), desc, sz=9, c=MED_GRAY)

# Right: system response
tb(s, Inches(5.5), Inches(1.1), Inches(7), Inches(0.3), "SYSTEM AUTO-GENERATES", sz=12, c=GREEN, b=True, f=MONO)

responses = [
    ("📊 Overview", "Revenue, EBITDA, Net Income\nKPIs + YoY trend charts", ACCENT, [
        "Revenue trend line", "Sales growth %", "Net income bars",
        "Margin analysis", "Variance alerts"]),
    ("📋 P&L + COGS + OPEX", "Full financial breakdown\nwith YoY comparison", GREEN, [
        "P&L statement table", "COGS Transport/WH split", "OPEX by category",
        "Top accounts ranked", "Variance color-coding"]),
    ("💰 Sales Breakdown", "Revenue by customer &\nLine of Business", YELLOW, [
        "Customer concentration", "Main & Sub LOB charts", "Customer mix %",
        "Sub LOB YoY changes"]),
    ("🏠 General Dashboard", "Executive summary\nacross all modules", NAVY, [
        "6 KPI cards", "P&L summary table", "Strategic scorecard",
        "Risk & alerts panel", "Business unit comparison"]),
]

for i, (title, desc, color, items) in enumerate(responses):
    x = Inches(5.5)
    y = Inches(1.5) + i * Inches(1.45)
    rr(s, x, y, Inches(7.2), Inches(1.3), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.12), y + Inches(0.05), Inches(2.5), Inches(0.3), title, sz=12, c=color, b=True)
    tb(s, x + Inches(0.12), y + Inches(0.38), Inches(2.5), Inches(0.8), desc, sz=9, c=MED_GRAY)
    # Items list
    for j, item in enumerate(items):
        col = j // 3
        row = j % 3
        ix = x + Inches(2.8) + col * Inches(2.2)
        iy = y + Inches(0.1) + row * Inches(0.35)
        tb(s, ix, iy, Inches(2.1), Inches(0.3), f"✓ {item}", sz=9, c=DARK_TEXT)

# Arrow connecting left to right
for i in range(4):
    y = Inches(1.8) + i * (Inches(0.93) if i < 3 else Inches(1.2))
    tb(s, Inches(4.5), Inches(1.8) + i * Inches(1.45), Inches(0.8), Inches(0.3), "→→→", sz=14, c=ACCENT, b=True, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 7 — OPERATIONAL WORKFLOW: HR
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Operational Workflow — Human Resources", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "How HR team activities flow through the system from hire to separation", sz=11, c=MED_GRAY)

# Lifecycle stages (left to right)
stages = [
    ("🚀", "HIRE", GREEN, [
        "New Hire section",
        "Select country (USA/MX)",
        "25+ tasks auto-generated",
        "Due dates from start date",
        "I-9, W-4, NDA, Background",
        "IT setup, badge, training",
    ]),
    ("👥", "ONBOARD", ACCENT, [
        "Employee Files → + Add",
        "Full name, dept, salary",
        "Upload 15+ docs (US)",
        "Upload 24+ docs (MX)",
        "Supervisor assignment",
        "Market rate tracking",
    ]),
    ("💵", "MANAGE", PURPLE, [
        "Payroll: cost tracking",
        "Org Chart: hierarchy",
        "Performance: goals",
        "Allocation: cost assign",
        "Expediente: doc mgmt",
        "Status: Active/Leave",
    ]),
    ("🏆", "EVALUATE", YELLOW, [
        "Goals Setting section",
        "Company + individual",
        "Weight-based scoring",
        "On Target / Below / No",
        "Strategic pillar links",
        "YTD progress tracking",
    ]),
    ("📤", "SEPARATE", RED, [
        "Employee Termination",
        "Select employee + date",
        "Legal tasks auto-built",
        "WARN, COBRA, FLSA (US)",
        "LFT, IMSS, SAT (MX)",
        "Final pay, benefits end",
    ]),
]

for i, (icon, title, color, items) in enumerate(stages):
    x = Inches(0.2) + i * Inches(2.55)
    y = Inches(1.1)
    # Header
    rr(s, x, y, Inches(2.4), Inches(0.55), color)
    tb(s, x, y + Inches(0.05), Inches(2.4), Inches(0.45), f"{icon}  {title}", sz=15, c=WHITE, b=True, a=PP_ALIGN.CENTER)
    # Items card
    rr(s, x, y + Inches(0.6), Inches(2.4), Inches(3.2), LIGHT_GRAY, color, 2)
    for j, item in enumerate(items):
        tb(s, x + Inches(0.12), y + Inches(0.72) + j * Inches(0.45), Inches(2.2), Inches(0.4),
           f"• {item}", sz=10, c=DARK_TEXT)

    # Arrow to next stage
    if i < len(stages) - 1:
        tb(s, x + Inches(2.4), y + Inches(1.8), Inches(0.2), Inches(0.3), "→", sz=18, c=color, b=True)

# Bottom: system modules affected
tb(s, Inches(0.3), Inches(5.1), Inches(12), Inches(0.3),
   "SYSTEM MODULES UPDATED AT EACH STAGE", sz=11, c=NAVY, b=True, f=MONO)

module_map = [
    ("HIRE",    ["New Hire", "Task Lists"],                     GREEN),
    ("ONBOARD", ["Employee Files", "Org Chart", "Payroll"],     ACCENT),
    ("MANAGE",  ["Payroll", "Allocation", "Org Chart", "Files"], PURPLE),
    ("EVALUATE",["Performance", "Strategic Plan", "Dashboard"],  YELLOW),
    ("SEPARATE",["Termination", "Employee Files", "Payroll"],    RED),
]

for i, (stage, modules, color) in enumerate(module_map):
    x = Inches(0.2) + i * Inches(2.55)
    y = Inches(5.45)
    for j, mod in enumerate(modules):
        rr(s, x, y + j * Inches(0.35), Inches(2.4), Inches(0.3), color)
        tb(s, x, y + j * Inches(0.35), Inches(2.4), Inches(0.28), mod, sz=9, c=WHITE, b=True, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 8 — OPERATIONAL WORKFLOW: RISK & COMPLIANCE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Operational Workflow — Risk Monitoring & Compliance", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "How the system automatically monitors risk across contracts, insurance, compliance, and financial variance", sz=11, c=MED_GRAY)

# Four risk channels
channels = [
    ("📄", "Contract Expiry\nMonitoring", YELLOW, [
        ("Input", "Contracts section: end_date per contract"),
        ("Logic", "System checks: end_date within 90 days of today"),
        ("Alert", "Badge count on dashboard + expiry list"),
        ("Action", "Renew, renegotiate, or let expire"),
    ]),
    ("🛡️", "Insurance & Bond\nExpiry Tracking", ACCENT, [
        ("Input", "Insurance section: expiry_date per policy"),
        ("Logic", "System checks: expiry within 90 days"),
        ("Alert", "Count + provider + date on dashboard"),
        ("Action", "Renew policy, update coverage, notify broker"),
    ]),
    ("✅", "OEA / C-TPAT\nCompliance", RED, [
        ("Input", "6+ compliance categories, procedures"),
        ("Logic", "Status: Compliant / In Progress / Non-Compliant"),
        ("Alert", "% compliant + open findings count"),
        ("Action", "Close findings, update procedures, audit prep"),
    ]),
    ("⚡", "Financial Variance\nAlerts", PINK, [
        ("Input", "COGS + OPEX YoY detail from transactions"),
        ("Logic", "Flag accounts with >10% YoY change"),
        ("Alert", "Top 5-6 variances with ▲/▼ % on dashboard"),
        ("Action", "Investigate, adjust budget, reclassify"),
    ]),
]

for i, (icon, title, color, steps) in enumerate(channels):
    x = Inches(0.3) + i * Inches(3.2)
    y = Inches(1.1)
    rr(s, x, y, Inches(3.0), Inches(0.7), color)
    tb(s, x, y + Inches(0.05), Inches(3.0), Inches(0.6), f"{icon}  {title}", sz=13, c=WHITE, b=True, a=PP_ALIGN.CENTER)

    for j, (step_label, step_desc) in enumerate(steps):
        sy = y + Inches(0.85) + j * Inches(1.05)
        step_color = [MED_GRAY, ACCENT, RED, GREEN][j]
        rr(s, x, sy, Inches(3.0), Inches(0.9), LIGHT_GRAY, BORDER)
        badge = rr(s, x + Inches(0.08), sy + Inches(0.08), Inches(0.7), Inches(0.22), step_color)
        tb(s, x + Inches(0.08), sy + Inches(0.06), Inches(0.7), Inches(0.22), step_label, sz=8, c=WHITE, b=True, a=PP_ALIGN.CENTER)
        tb(s, x + Inches(0.08), sy + Inches(0.35), Inches(2.8), Inches(0.5), step_desc, sz=9, c=DARK_TEXT)

        # Arrow down
        if j < 3:
            tb(s, x + Inches(1.3), sy + Inches(0.9), Inches(0.3), Inches(0.2), "▼", sz=10, c=color, b=True, a=PP_ALIGN.CENTER)

# Bottom: All feed into General Dashboard
rr(s, Inches(0.3), Inches(6.2), Inches(12.7), Inches(1.0), NAVY)
tb(s, Inches(0.5), Inches(6.25), Inches(12.3), Inches(0.35),
   "🏠  GENERAL DASHBOARD — Risk & Alerts Panel", sz=16, c=WHITE, b=True, a=PP_ALIGN.CENTER)
tb(s, Inches(0.5), Inches(6.65), Inches(12.3), Inches(0.5),
   "All four risk channels are displayed in a 3-column grid: Contracts & Insurance | Compliance Status | Cost Variance Alerts",
   sz=11, c=LIGHT_BLUE, a=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 9 — REVENUE → COST ALLOCATION CHAIN
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.5), Inches(0.2), Inches(12), Inches(0.5),
   "Revenue → Cost Allocation Chain", sz=24, c=NAVY, b=True)
tb(s, Inches(0.5), Inches(0.7), Inches(12), Inches(0.25),
   "How sales revenue data drives automatic cost allocation across Sub Lines of Business", sz=11, c=MED_GRAY)

# Step-by-step chain
chain = [
    ("1", "QB Transactions", "Upload CSV with\nClass column per\ntransaction", ACCENT, "class_mapping\napplied"),
    ("2", "Class Mapping", "Rules map Class →\ncustomer_group +\nmain_lob + sub_lob", PURPLE, "sub_lobs\nextracted"),
    ("3", "Sales Breakdown", "Revenue grouped by\nSub LOB with totals\nand % share", GREEN, "revenue shares\ncalculated"),
    ("4", "Revenue Shares", "Each Sub LOB's %\nof total revenue\nper year", YELLOW, "shares feed\nallocation"),
    ("5", "Cost Allocation", "6 methodologies use\nSub LOBs as rows\nRevenue % for overhead", CYAN, "allocated\ncosts"),
    ("6", "Payroll Allocation", "Employee × Sub LOB\ngrid with overhead\nauto-populated", RED, "final cost\nper LOB"),
]

for i, (num, title, desc, color, arrow_label) in enumerate(chain):
    x = Inches(0.3) + i * Inches(2.1)
    y = Inches(1.2)
    # Number badge
    badge = rr(s, x, y, Inches(0.4), Inches(0.4), color)
    tb(s, x, y + Inches(0.02), Inches(0.4), Inches(0.35), num, sz=16, c=WHITE, b=True, a=PP_ALIGN.CENTER)
    tb(s, x + Inches(0.5), y + Inches(0.02), Inches(1.5), Inches(0.35), title, sz=12, c=color, b=True)
    # Card
    rr(s, x, y + Inches(0.5), Inches(1.95), Inches(1.3), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.1), y + Inches(0.6), Inches(1.75), Inches(1.1), desc, sz=10, c=DARK_TEXT)
    # Arrow
    if i < len(chain) - 1:
        tb(s, x + Inches(1.95), y + Inches(0.9), Inches(0.2), Inches(0.3), "→", sz=16, c=ACCENT, b=True)
        tb(s, x + Inches(1.85), y + Inches(1.15), Inches(0.4), Inches(0.3), arrow_label, sz=7, c=MED_GRAY, a=PP_ALIGN.CENTER)

# Detail: 6 allocation methods
tb(s, Inches(0.3), Inches(3.2), Inches(12), Inches(0.3),
   "6 COST ALLOCATION METHODOLOGIES — each uses Sub LOBs from the chain above", sz=12, c=NAVY, b=True, f=MONO)

methods = [
    ("📌", "Direct\nAllocation", "Direct costs traceable\nto each Sub LOB\n→ % allocation", ACCENT),
    ("⚙️", "Activity-Based\nCosting", "Cost driver × volume\n× rate per unit\n→ allocated amount", PURPLE),
    ("💰", "Revenue-Based\nAllocation", "Revenue share %\nauto from sales data\n→ proportional split", GREEN),
    ("🛣️", "Lane / Route\nBased", "Shipments × miles\n× cost per mile\n→ transport costs", YELLOW),
    ("🔄", "Headhaul /\nBackhaul", "Forward vs return\ntrip revenue split\n→ load cost share", CYAN),
    ("⏱️", "Time-Based\nAllocation", "Hours × time share %\n× hourly rate\n→ labor distribution", RED),
]

for i, (icon, title, desc, color) in enumerate(methods):
    x = Inches(0.3) + i * Inches(2.1)
    y = Inches(3.6)
    rr(s, x, y, Inches(1.95), Inches(2.3), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.1), y + Inches(0.08), Inches(0.35), Inches(0.3), icon, sz=16, c=color)
    tb(s, x + Inches(0.1), y + Inches(0.4), Inches(1.75), Inches(0.5), title, sz=11, c=DARK_TEXT, b=True)
    tb(s, x + Inches(0.1), y + Inches(1.0), Inches(1.75), Inches(1.2), desc, sz=9, c=MED_GRAY)

# Overhead vs Variable note
rr(s, Inches(0.3), Inches(6.1), Inches(12.7), Inches(1.1), CODE_BG)
tb(s, Inches(0.5), Inches(6.15), Inches(6), Inches(0.35),
   "OVERHEAD vs VARIABLE ALLOCATION", sz=13, c=RGBColor(0x60, 0xA5, 0xFA), b=True, f=MONO)
tb(s, Inches(0.5), Inches(6.55), Inches(5.8), Inches(0.55),
   "Overhead accounts/employees: % auto-populated from\nSub LOB revenue share (updated each time sales data loads)",
   sz=10, c=RGBColor(0x4A, 0xDE, 0x80), f=MONO)
tb(s, Inches(6.8), Inches(6.55), Inches(5.8), Inches(0.55),
   "Variable accounts/employees: manual % entry by user\nfor costs not proportional to revenue (direct assignment)",
   sz=10, c=RGBColor(0xFB, 0xBF, 0x24), f=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 10 — SUMMARY
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, NAVY_DEEP)
rect(s, 0, 0, W, Inches(0.08), ACCENT)

tb(s, Inches(0.8), Inches(0.8), Inches(11), Inches(0.7),
   "System Connections Summary", sz=36, c=WHITE, b=True)
tb(s, Inches(0.8), Inches(1.5), Inches(11), Inches(0.5),
   "Every module is connected — no data lives in isolation", sz=18, c=ACCENT)

summary = [
    ("Settings drives everything", "Account & class mappings control how all QB transactions are categorized.\nChanging a mapping instantly updates P&L, COGS, OPEX, Sales, and Dashboard.", ACCENT),
    ("Revenue flows to allocation", "Sales → LOB breakdown → Sub LOB revenue shares → auto-populate overhead\nallocations in both Cost Allocation and Payroll Allocation grids.", GREEN),
    ("Employee data cascades", "One employee record feeds Org Chart, Payroll, Allocation, Performance,\nOnboarding, and Termination — across 6 modules.", PURPLE),
    ("3 entities → 1 consolidated view", "TMS (USD) + QHE USA (USD) + QHE Mexico (MXN→USD) merge at report level\nfor Overview, P&L, Sales, Payroll, and AR consolidated tabs.", YELLOW),
    ("Risk monitoring is automatic", "Contract/insurance expiry (90-day), compliance status, and cost variance\nalerts (>10% YoY) all feed into the General Dashboard risk panel.", RED),
    ("General Dashboard pulls from all", "15 parallel API calls aggregate KPIs, charts, tables, alerts, and scorecard\nfrom every module into a single executive view.", NAVY),
]

for i, (title, desc, color) in enumerate(summary):
    y = Inches(2.3) + i * Inches(0.83)
    dot = rect(s, Inches(0.8), y + Inches(0.1), Inches(0.12), Inches(0.12), color)
    tb(s, Inches(1.1), y, Inches(4.5), Inches(0.3), title, sz=13, c=color, b=True)
    tb(s, Inches(5.8), y, Inches(7), Inches(0.75), desc, sz=10, c=LIGHT_BLUE)

tb(s, Inches(0.8), Inches(7.0), Inches(11), Inches(0.35),
   "TMS Finance Dashboard v1.0  •  28 Connected Modules  •  111 API Endpoints  •  March 2026",
   sz=10, c=MED_GRAY, a=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SAVE
# ═══════════════════════════════════════════════════════════════════════════
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "TMS_Finance_Dashboard_Connections.pptx")
prs.save(out)
print(f"Saved: {out}")
print(f"Slides: {len(prs.slides)}")
