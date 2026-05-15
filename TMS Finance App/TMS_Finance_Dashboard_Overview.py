#!/usr/bin/env python3
"""
Generate a Board of Directors presentation for TMS Finance Dashboard.
Outputs: TMS_Finance_Dashboard_Board_Presentation.pptx
"""

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION
import os

# ── Brand colors ───────────────────────────────────────────────────────────
NAVY       = RGBColor(0x1B, 0x3A, 0x5C)
NAVY_DEEP  = RGBColor(0x0F, 0x26, 0x40)
ACCENT     = RGBColor(0x2E, 0x75, 0xB6)
GREEN      = RGBColor(0x16, 0xA3, 0x4A)
RED        = RGBColor(0xDC, 0x26, 0x26)
YELLOW     = RGBColor(0xD9, 0x77, 0x06)
PURPLE     = RGBColor(0x7C, 0x3A, 0xED)
CYAN       = RGBColor(0x08, 0x91, 0xB2)
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
LIGHT_GRAY = RGBColor(0xF8, 0xF9, 0xFB)
MED_GRAY   = RGBColor(0x6B, 0x72, 0x80)
DARK_TEXT   = RGBColor(0x1A, 0x1A, 0x2E)
BORDER     = RGBColor(0xE5, 0xE7, 0xEB)

prs = Presentation()
prs.slide_width  = Inches(13.333)
prs.slide_height = Inches(7.5)
W = prs.slide_width
H = prs.slide_height


# ── Helper functions ────────────────────────────────────────────────────────

def add_bg(slide, color=NAVY_DEEP):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color

def add_shape(slide, left, top, width, height, fill_color, border_color=None, radius=None):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(1)
    else:
        shape.line.fill.background()
    return shape

def add_text_box(slide, left, top, width, height, text, font_size=14, color=DARK_TEXT, bold=False, alignment=PP_ALIGN.LEFT, font_name='Calibri'):
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(font_size)
    p.font.color.rgb = color
    p.font.bold = bold
    p.font.name = font_name
    p.alignment = alignment
    return txBox

def add_bullet_list(slide, left, top, width, height, items, font_size=13, color=DARK_TEXT, spacing=Pt(6)):
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.text = item
        p.font.size = Pt(font_size)
        p.font.color.rgb = color
        p.font.name = 'Calibri'
        p.space_after = spacing
        p.level = 0
    return txBox

def add_icon_card(slide, left, top, width, height, icon, title, desc, card_color, text_color=WHITE):
    shape = add_shape(slide, left, top, width, height, card_color)
    # Icon
    add_text_box(slide, left + Inches(0.2), top + Inches(0.15), Inches(0.5), Inches(0.4),
                 icon, font_size=22, color=text_color)
    # Title
    add_text_box(slide, left + Inches(0.2), top + Inches(0.55), width - Inches(0.4), Inches(0.35),
                 title, font_size=13, color=text_color, bold=True)
    # Desc
    add_text_box(slide, left + Inches(0.2), top + Inches(0.85), width - Inches(0.4), height - Inches(1.0),
                 desc, font_size=10, color=text_color)
    return shape

def section_header(slide, number, title, subtitle=""):
    add_bg(slide, NAVY_DEEP)
    # Accent bar
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, Inches(0.06))
    bar.fill.solid()
    bar.fill.fore_color.rgb = ACCENT
    bar.line.fill.background()
    # Number badge
    badge = add_shape(slide, Inches(0.8), Inches(2.3), Inches(0.9), Inches(0.9), ACCENT)
    add_text_box(slide, Inches(0.8), Inches(2.35), Inches(0.9), Inches(0.85),
                 str(number), font_size=36, color=WHITE, bold=True, alignment=PP_ALIGN.CENTER)
    # Title
    add_text_box(slide, Inches(2.0), Inches(2.2), Inches(9), Inches(1),
                 title, font_size=36, color=WHITE, bold=True)
    if subtitle:
        add_text_box(slide, Inches(2.0), Inches(3.2), Inches(9), Inches(0.8),
                     subtitle, font_size=16, color=MED_GRAY)
    # Footer
    add_text_box(slide, Inches(0.8), Inches(6.8), Inches(5), Inches(0.4),
                 "TMS Finance Dashboard — Board Presentation 2026", font_size=9, color=MED_GRAY)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 1 — TITLE
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])  # blank
add_bg(slide, NAVY_DEEP)

# Top accent line
bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, Inches(0.08))
bar.fill.solid(); bar.fill.fore_color.rgb = ACCENT; bar.line.fill.background()

# Logo area
add_text_box(slide, Inches(0.8), Inches(1.5), Inches(6), Inches(0.6),
             "TMS", font_size=48, color=WHITE, bold=True)
add_text_box(slide, Inches(2.6), Inches(1.55), Inches(4), Inches(0.6),
             "Finance", font_size=48, color=ACCENT, bold=True)

# Main title
add_text_box(slide, Inches(0.8), Inches(2.8), Inches(11), Inches(1.2),
             "Financial Analytics Dashboard", font_size=40, color=WHITE, bold=True)

# Subtitle
add_text_box(slide, Inches(0.8), Inches(4.0), Inches(10), Inches(0.8),
             "System Overview & Capabilities — Board of Directors Presentation",
             font_size=18, color=MED_GRAY)

# Divider
div = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.8), Inches(5.0), Inches(3), Inches(0.04))
div.fill.solid(); div.fill.fore_color.rgb = ACCENT; div.line.fill.background()

# Date & version
add_text_box(slide, Inches(0.8), Inches(5.3), Inches(5), Inches(0.4),
             "March 2026  |  v1.0  |  Local-Only Architecture  |  No Data Leaves This Machine",
             font_size=12, color=MED_GRAY)

# Key stats on right side
stats = [("28", "System Modules"), ("50+", "API Endpoints"), ("20+", "Chart Types"), ("100%", "Local & Secure")]
for i, (val, label) in enumerate(stats):
    x = Inches(9.0) + Inches(i * 1.1)
    add_shape(slide, x, Inches(5.0), Inches(0.95), Inches(1.1), NAVY)
    add_text_box(slide, x, Inches(5.05), Inches(0.95), Inches(0.55),
                 val, font_size=22, color=ACCENT, bold=True, alignment=PP_ALIGN.CENTER)
    add_text_box(slide, x, Inches(5.55), Inches(0.95), Inches(0.5),
                 label, font_size=8, color=MED_GRAY, alignment=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 2 — SYSTEM ARCHITECTURE OVERVIEW
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "System Architecture", font_size=28, color=NAVY, bold=True)
add_text_box(slide, Inches(0.6), Inches(0.85), Inches(12), Inches(0.4),
             "7 integrated modules spanning the entire business operation", font_size=14, color=MED_GRAY)

# Architecture blocks
modules = [
    ("🏠", "General Dashboard",  "Executive summary\nAll KPIs at a glance\nReal-time alerts",        ACCENT),
    ("🎯", "Strategic Planning",  "3-year plan (2026-28)\n8 strategic pillars\nGoal tracking",         PURPLE),
    ("📊", "Finance & Analytics", "P&L, Revenue, COGS\nOPEX, AR Analysis\n6 consolidated views",     NAVY),
    ("📋", "Contracts & Risk",    "Contract tracking\nInsurance & Bonds\nExpiry alerts (90-day)",     YELLOW),
    ("✅", "Compliance",          "OEA / C-TPAT / AEO\nAudit management\nFinding tracking",          RED),
    ("👥", "Human Resources",     "Payroll (3 entities)\nEmployee files\nOnboarding & Offboarding",  GREEN),
    ("⚙️", "System & Admin",      "Account mapping\nUser management\nCost allocation",               MED_GRAY),
]

card_w = Inches(1.65)
card_h = Inches(2.2)
start_x = Inches(0.4)
gap = Inches(0.12)

for i, (icon, title, desc, color) in enumerate(modules):
    x = start_x + i * (card_w + gap)
    y = Inches(1.6)
    add_icon_card(slide, x, y, card_w, card_h, icon, title, desc, color)

# Data flow section
add_text_box(slide, Inches(0.6), Inches(4.2), Inches(12), Inches(0.5),
             "Data Flow & Integration", font_size=18, color=NAVY, bold=True)

flow_items = [
    ("📂 Data Sources", "QuickBooks CSV\nIntuit Payroll\nLandstar Commission\nConcentrado Nomina PDF", ACCENT),
    ("⚙️ Processing", "Account Mapping\nClass → LOB Mapping\nCurrency Conversion\nMXN → USD (rates)", NAVY),
    ("📊 Analytics", "P&L Calculation\nYoY Variance\nCost Allocation\n6 Methodologies", GREEN),
    ("📈 Visualization", "Plotly.js Charts\nKPI Dashboards\n20+ Chart Types\nInteractive Tables", PURPLE),
    ("🔒 Security", "Local-Only Storage\nSQLite Database\nRole-Based Access\nAudit Logging", RED),
]

for i, (title, desc, color) in enumerate(flow_items):
    x = Inches(0.4) + i * Inches(2.5)
    y = Inches(4.8)
    card = add_shape(slide, x, y, Inches(2.3), Inches(2.0), LIGHT_GRAY, BORDER)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.1), Inches(2.0), Inches(0.4),
                 title, font_size=12, color=color, bold=True)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.5), Inches(2.0), Inches(1.4),
                 desc, font_size=10, color=DARK_TEXT)
    # Arrow between cards
    if i < len(flow_items) - 1:
        add_text_box(slide, x + Inches(2.3), y + Inches(0.7), Inches(0.2), Inches(0.4),
                     "→", font_size=18, color=ACCENT, bold=True)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 3 — GENERAL DASHBOARD
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
section_header(slide, 1, "General Dashboard", "Company-wide executive summary — single-page view of all business units")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 4 — GENERAL DASHBOARD DETAIL
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "General Dashboard — Executive Summary", font_size=24, color=NAVY, bold=True)

rows_data = [
    ("Row 1", "6 KPI Cards", "Revenue, Gross Margin %, EBITDA, Net Income, Headcount, Strategic Plan %", ACCENT),
    ("Row 2", "Financial Trends", "Revenue/GP/EBITDA/NI trend line + Sales Growth % YoY chart", GREEN),
    ("Row 3", "Revenue Composition", "Revenue by Customer (stacked bar) + Customer Concentration %", PURPLE),
    ("Row 4", "P&L Summary", "Multi-year comparison table: Revenue → COGS → GP → OPEX → EBITDA → Net Income", NAVY),
    ("Row 5", "Cost Structure", "COGS/OPEX KPIs + trend charts + breakdown tables (top 12 accounts)", YELLOW),
    ("Row 6", "Strategic Scorecard", "8 pillar progress bars + overall gauge (Plotly indicator)", CYAN),
    ("Row 7", "HR & Payroll", "Payroll cost KPIs + headcount/cost charts + top employees table", GREEN),
    ("Row 8", "Risk & Alerts", "Expiring contracts/insurance + Compliance % + Cost variance alerts (>10%)", RED),
    ("Row 9", "Accounts Receivable", "AR by entity (TMS/Landstar/QHE Mex) + top customers by AR balance", ACCENT),
    ("Row 10", "Business Units", "TMS vs Landstar comparison table + revenue source stacked bar + pie chart", NAVY),
]

for i, (row, title, desc, color) in enumerate(rows_data):
    y = Inches(1.1) + i * Inches(0.58)
    # Color dot
    dot = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(0.6), y + Inches(0.1), Inches(0.22), Inches(0.22))
    dot.fill.solid(); dot.fill.fore_color.rgb = color; dot.line.fill.background()
    # Row label
    add_text_box(slide, Inches(0.9), y, Inches(0.8), Inches(0.45),
                 row, font_size=10, color=MED_GRAY, bold=True)
    # Title
    add_text_box(slide, Inches(1.7), y, Inches(2.3), Inches(0.45),
                 title, font_size=12, color=DARK_TEXT, bold=True)
    # Description
    add_text_box(slide, Inches(4.0), y, Inches(9), Inches(0.45),
                 desc, font_size=11, color=MED_GRAY)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 5 — STRATEGIC PLANNING
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
section_header(slide, 2, "Strategic Planning & Goals", "3-year plan with 8 pillars + company & individual goal tracking")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 6 — STRATEGIC PILLARS DETAIL
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "8 Strategic Pillars (2026 – 2028)", font_size=24, color=NAVY, bold=True)
add_text_box(slide, Inches(0.6), Inches(0.85), Inches(12), Inches(0.4),
             "Each pillar has year-specific initiatives, measurable metrics, and weighted completion tracking",
             font_size=13, color=MED_GRAY)

pillars = [
    ("📐", "Process\nStandardization", "SOP manuals, AI route\noptimization, KPI dashboards", ACCENT),
    ("💻", "Technology &\nInnovation", "Digital POD, Tableau,\ndash cams, AI analytics", PURPLE),
    ("🤝", "Customer\nExperience", "Real-time alerts, visibility,\nself-service portal", CYAN),
    ("🌐", "Supplier & Partner\nEngagement", "LATAM presence, int'l\nloads +20%, alliances", GREEN),
    ("🔒", "Security &\nCompliance", "Zero hacking, C-TPAT,\nISO 27001, zero-trust", RED),
    ("📈", "Financial\nPerformance", "Non-DELL +25%, costs\n-5%, AI efficiency +20%", YELLOW),
    ("👥", "Employee\nEngagement", "Global workforce,\nrecruitment, training", PURPLE),
    ("🌱", "Sustainability", "Solar panels, carbon\ntracking, green logistics", GREEN),
]

for i, (icon, title, desc, color) in enumerate(pillars):
    col = i % 4
    row = i // 4
    x = Inches(0.5) + col * Inches(3.1)
    y = Inches(1.5) + row * Inches(2.7)
    card = add_shape(slide, x, y, Inches(2.9), Inches(2.4), LIGHT_GRAY, color)
    card.line.width = Pt(2)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.1), Inches(0.6), Inches(0.5),
                 icon, font_size=26, color=color)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.6), Inches(2.6), Inches(0.6),
                 title, font_size=14, color=DARK_TEXT, bold=True)
    add_text_box(slide, x + Inches(0.15), y + Inches(1.3), Inches(2.6), Inches(1.0),
                 desc, font_size=11, color=MED_GRAY)

# Year waves at bottom
for i, (yr, label) in enumerate([("2026", "1st Wave"), ("2027", "2nd Wave"), ("2028", "3rd Wave")]):
    x = Inches(0.5) + i * Inches(4.2)
    y = Inches(6.8)
    add_shape(slide, x, y, Inches(3.8), Inches(0.45), NAVY)
    add_text_box(slide, x, y + Inches(0.02), Inches(3.8), Inches(0.4),
                 f"{yr} — {label}", font_size=12, color=WHITE, bold=True, alignment=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 7 — FINANCE & ANALYTICS
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
section_header(slide, 3, "Finance & Analytics", "6 financial modules with consolidated multi-entity views (TMS, Landstar, QHE Mex)")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 8 — FINANCE DETAIL
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "Finance Modules — 6 Consolidated Views", font_size=24, color=NAVY, bold=True)

finance_modules = [
    ("📊", "Overview", "4 KPI cards (Revenue, Gross Margin,\nEBITDA, Net Income)\n8+ charts (trend, growth, margin)\nVariance alerts panel\nSales growth drivers", ACCENT),
    ("📋", "P&L Summary", "Full P&L statement by year\nHierarchical line items\nRevenue → Gross Profit →\nEBITDA → Net Income\nExport to Excel", NAVY),
    ("💰", "Sales Breakdown", "Revenue by Customer & LOB\nSub LOB analysis (top 10)\nCustomer concentration %\nYear/Quarter/Month filters\nYoY change panel", GREEN),
    ("🏭", "COGS Analysis", "Transportation vs Warehouse split\n7+ charts (trend, breakdown)\nYoY variance with color coding\nTop accounts by amount\nDetail drill-down tables", RED),
    ("📑", "OPEX Tracking", "Total OPEX & % of Revenue\nTop N category breakdown\nVariance panel (favorable/unfav.)\nAccount-level detail\nTransaction viewer", YELLOW),
    ("🧾", "AR Analysis", "Aging buckets (0-30, 31-60,\n61-90, 90+ days)\nDSO calculation\nAR by entity & customer\nCollection rate tracking", PURPLE),
]

for i, (icon, title, desc, color) in enumerate(finance_modules):
    col = i % 3
    row = i // 3
    x = Inches(0.4) + col * Inches(4.2)
    y = Inches(1.2) + row * Inches(3.0)
    card = add_shape(slide, x, y, Inches(3.9), Inches(2.7), LIGHT_GRAY, color)
    card.line.width = Pt(2)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.1), Inches(0.5), Inches(0.45),
                 icon, font_size=24, color=color)
    add_text_box(slide, x + Inches(0.7), y + Inches(0.12), Inches(3.0), Inches(0.4),
                 title, font_size=16, color=DARK_TEXT, bold=True)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.65), Inches(3.6), Inches(2.0),
                 desc, font_size=11, color=MED_GRAY)

# Multi-entity badge
add_text_box(slide, Inches(0.6), Inches(7.0), Inches(12), Inches(0.35),
             "All 6 modules support 4 tabs: Consolidated | TMS | Landstar | QHE Mex — each with entity-specific data",
             font_size=11, color=ACCENT, bold=True, alignment=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 9 — CONTRACTS, INSURANCE & COMPLIANCE
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
section_header(slide, 4, "Contracts, Insurance & Compliance", "Contract lifecycle management, insurance tracking, and OEA/C-TPAT audit compliance")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 10 — CONTRACTS/INSURANCE/COMPLIANCE DETAIL
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "Contracts, Insurance & Compliance", font_size=24, color=NAVY, bold=True)

# Three columns
sections = [
    ("📄 Contracts", YELLOW, [
        "Full CRUD for vendor & client contracts",
        "Expiry tracking with 90-day alerts",
        "Filter by type (Vendor / Client)",
        "Annual value tracking",
        "Status: Active / Expired / Pending",
        "Renewal date management",
        "Document attachment support",
        "4 KPI cards (total, active, expiring, value)",
    ]),
    ("🛡️ Insurance & Bonds", ACCENT, [
        "4 categories: Policy, Bond, Cert, License",
        "Expiry alerts (auto 90-day warning)",
        "Provider & policy number tracking",
        "Coverage amount & premium tracking",
        "Color-coded status badges",
        "Category filter tabs",
        "Full CRUD per item",
        "Annual cost aggregation",
    ]),
    ("✅ Compliance", RED, [
        "OEA / C-TPAT / AEO procedures",
        "6+ compliance categories",
        "Per-procedure status tracking",
        "Audit management (7 audit types)",
        "Finding tracking (severity levels)",
        "Corrective action workflow",
        "Checklist-based assessments",
        "Pass/Fail/Observation scoring",
    ]),
]

for i, (title, color, items) in enumerate(sections):
    x = Inches(0.4) + i * Inches(4.2)
    y = Inches(1.2)
    card = add_shape(slide, x, y, Inches(3.9), Inches(5.8), LIGHT_GRAY, color)
    card.line.width = Pt(2)
    add_text_box(slide, x + Inches(0.2), y + Inches(0.15), Inches(3.5), Inches(0.4),
                 title, font_size=16, color=color, bold=True)
    for j, item in enumerate(items):
        bullet_y = y + Inches(0.7) + j * Inches(0.58)
        add_text_box(slide, x + Inches(0.2), bullet_y, Inches(3.5), Inches(0.5),
                     f"• {item}", font_size=11, color=DARK_TEXT)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 11 — HUMAN RESOURCES
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
section_header(slide, 5, "Human Resources", "Payroll analytics, employee files, org chart, onboarding & offboarding workflows")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 12 — HR DETAIL
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "Human Resources — 6 Integrated Modules", font_size=24, color=NAVY, bold=True)

hr_modules = [
    ("💵", "Payroll (Nomina)", "4 tabs: Consolidated | TMS | QHE USA | QHE Mex\nKPIs: Headcount, Cost, Avg/Emp, Cost/Hour\nCharts: Trend bars, stacked entity comparison\nMXN/USD toggle for QHE Mex (exchange rates)\nContractor payments section", GREEN),
    ("👥", "Employee Files", "4 entity tabs with full CRUD\n6 KPI cards per entity\nDocument expediente (15+ US / 24+ MX docs)\nSalary tracking & % of market\nDepartment & status filtering", ACCENT),
    ("🏢", "Org Chart", "Interactive d3-org-chart tree\nPan, zoom, collapse/expand\nEntity & department color coding\nCard view grouped by entity\nHierarchical supervisor links", PURPLE),
    ("🚀", "New Hire", "Onboarding workflow by country\nUSA: 5 task categories (25+ tasks)\nMexico: 5 task categories (20+ tasks)\nAuto-generated due dates\nTask completion tracking", CYAN),
    ("📤", "Termination", "Offboarding workflow\nLegal compliance (WARN, COBRA, FLSA)\nMexico: LFT, IMSS, INFONAVIT\n7 workflow areas\nCorrective action tracking", RED),
    ("📋", "Contractor Files", "Full CRUD contractor database\nPayment history by year\nActive/Inactive status\nRate & tax ID tracking\nPayment aggregation", YELLOW),
]

for i, (icon, title, desc, color) in enumerate(hr_modules):
    col = i % 3
    row = i // 3
    x = Inches(0.4) + col * Inches(4.2)
    y = Inches(1.1) + row * Inches(3.1)
    card = add_shape(slide, x, y, Inches(3.9), Inches(2.8), LIGHT_GRAY, color)
    card.line.width = Pt(2)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.1), Inches(0.5), Inches(0.45),
                 icon, font_size=22, color=color)
    add_text_box(slide, x + Inches(0.7), y + Inches(0.12), Inches(3.0), Inches(0.4),
                 title, font_size=14, color=DARK_TEXT, bold=True)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.6), Inches(3.6), Inches(2.1),
                 desc, font_size=10, color=MED_GRAY)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 13 — SYSTEM & COST ALLOCATION
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
section_header(slide, 6, "System Administration & Cost Allocation", "Settings, user management, RBAC, and 6 cost allocation methodologies")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 14 — SYSTEM DETAIL
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "System Administration & Cost Allocation", font_size=24, color=NAVY, bold=True)

# Left side: System
add_text_box(slide, Inches(0.6), Inches(1.1), Inches(5), Inches(0.4),
             "System & Configuration", font_size=16, color=NAVY, bold=True)

sys_items = [
    ("⚙️ Settings", "QB Account → P&L category mapping\nClass → Customer/LOB mapping\nVariance alert thresholds\nAI auto-suggest for unmapped items"),
    ("🔐 User Management", "3-tier RBAC: Admin / Editor / Viewer\nSection-level permissions (read/write)\n28 section permission slots\nActive/Inactive status management"),
    ("🏢 Company Profile", "Legal entity details & ownership\nGeneral/Limited partner structure\nRelated entities listing\nContact & registration info"),
]

for i, (title, desc) in enumerate(sys_items):
    y = Inches(1.6) + i * Inches(1.9)
    card = add_shape(slide, Inches(0.5), y, Inches(5.5), Inches(1.6), LIGHT_GRAY, BORDER)
    add_text_box(slide, Inches(0.7), y + Inches(0.1), Inches(5), Inches(0.35),
                 title, font_size=13, color=DARK_TEXT, bold=True)
    add_text_box(slide, Inches(0.7), y + Inches(0.5), Inches(5), Inches(1.0),
                 desc, font_size=10, color=MED_GRAY)

# Right side: Cost Allocation
add_text_box(slide, Inches(6.8), Inches(1.1), Inches(6), Inches(0.4),
             "6 Cost Allocation Methodologies", font_size=16, color=NAVY, bold=True)

alloc_methods = [
    ("📌", "Direct Allocation", "Costs traceable to Sub LOBs", ACCENT),
    ("⚙️", "Activity-Based Costing", "Cost drivers & rate per unit", PURPLE),
    ("💰", "Revenue-Based", "Proportional to revenue share", GREEN),
    ("🛣️", "Lane / Route-Based", "By distance & shipment volume", YELLOW),
    ("🔄", "Headhaul / Backhaul", "Forward vs return trip split", CYAN),
    ("⏱️", "Time-Based", "Labor hours & equipment time", RED),
]

for i, (icon, title, desc, color) in enumerate(alloc_methods):
    y = Inches(1.6) + i * Inches(0.92)
    card = add_shape(slide, Inches(6.7), y, Inches(5.8), Inches(0.78), LIGHT_GRAY, color)
    card.line.width = Pt(1.5)
    add_text_box(slide, Inches(6.85), y + Inches(0.08), Inches(0.4), Inches(0.4),
                 icon, font_size=18, color=color)
    add_text_box(slide, Inches(7.3), y + Inches(0.08), Inches(2.5), Inches(0.35),
                 title, font_size=12, color=DARK_TEXT, bold=True)
    add_text_box(slide, Inches(7.3), y + Inches(0.4), Inches(5), Inches(0.3),
                 desc, font_size=10, color=MED_GRAY)

# Sub LOB note
add_text_box(slide, Inches(6.8), Inches(7.1), Inches(6), Inches(0.3),
             "All methods use Sub LOBs from Sales Breakdown as allocation rows",
             font_size=10, color=ACCENT, bold=True)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 15 — DATA SOURCES & SECURITY
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, WHITE)

add_text_box(slide, Inches(0.6), Inches(0.3), Inches(12), Inches(0.6),
             "Data Sources & Security Architecture", font_size=24, color=NAVY, bold=True)

# Left: Data sources
add_text_box(slide, Inches(0.6), Inches(1.1), Inches(5), Inches(0.4),
             "Integrated Data Sources", font_size=16, color=NAVY, bold=True)

sources = [
    ("📊 QuickBooks Online", "Transaction Pro CSV exports\nP&L, COGS, OPEX, Sales\nMultiple fiscal years", ACCENT),
    ("💰 Intuit Payroll", "Employee payroll CSV\nContractor payments XLSX\nTMS + QHE USA entities", GREEN),
    ("🚛 Landstar Commission", "Commission Review CSV\nGross revenue & commission\nCustomer-level detail", YELLOW),
    ("🇲🇽 Concentrado Nomina", "QHE Mexico payroll PDF\nAuto-parsed (PyPDF2)\nMXN with USD conversion", RED),
    ("📁 Excel / XLS Files", "Salary & bonus data\nEmployee details (Gusto)\nQHE Logistics payroll", PURPLE),
]

for i, (title, desc, color) in enumerate(sources):
    y = Inches(1.6) + i * Inches(1.1)
    dot = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.6), y, Inches(0.08), Inches(0.9))
    dot.fill.solid(); dot.fill.fore_color.rgb = color; dot.line.fill.background()
    add_text_box(slide, Inches(0.85), y, Inches(4.5), Inches(0.3),
                 title, font_size=12, color=DARK_TEXT, bold=True)
    add_text_box(slide, Inches(0.85), y + Inches(0.35), Inches(4.5), Inches(0.6),
                 desc, font_size=10, color=MED_GRAY)

# Right: Security
add_text_box(slide, Inches(6.8), Inches(1.1), Inches(6), Inches(0.4),
             "Security & Privacy", font_size=16, color=NAVY, bold=True)

security_items = [
    "100% local-only architecture — no cloud, no external APIs",
    "All data stored on local machine in SQLite database",
    "No data ever leaves this machine",
    "Role-based access control (Admin / Editor / Viewer)",
    "Section-level granular permissions (28 sections)",
    "Audit logging for data changes",
    "Automatic database backups",
    "pywebview desktop app — no browser exposure",
]

for i, item in enumerate(security_items):
    y = Inches(1.6) + i * Inches(0.65)
    check = add_shape(slide, Inches(6.8), y + Inches(0.05), Inches(0.28), Inches(0.28), GREEN)
    add_text_box(slide, Inches(6.82), y + Inches(0.02), Inches(0.28), Inches(0.3),
                 "✓", font_size=13, color=WHITE, bold=True, alignment=PP_ALIGN.CENTER)
    add_text_box(slide, Inches(7.2), y, Inches(5.5), Inches(0.55),
                 item, font_size=12, color=DARK_TEXT)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 16 — SUMMARY / CLOSING
# ═══════════════════════════════════════════════════════════════════════════
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(slide, NAVY_DEEP)

bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, Inches(0.08))
bar.fill.solid(); bar.fill.fore_color.rgb = ACCENT; bar.line.fill.background()

add_text_box(slide, Inches(0.8), Inches(1.2), Inches(11), Inches(0.8),
             "TMS Finance Dashboard", font_size=36, color=WHITE, bold=True)
add_text_box(slide, Inches(0.8), Inches(2.0), Inches(11), Inches(0.6),
             "A Complete Business Intelligence Platform", font_size=22, color=ACCENT)

# Summary stats in boxes
summary_stats = [
    ("28", "Modules"),
    ("6", "Finance Views"),
    ("8", "Strategic Pillars"),
    ("4", "Business Entities"),
    ("6", "Cost Allocation\nMethods"),
    ("50+", "API Endpoints"),
    ("20+", "Chart Types"),
    ("100%", "Local & Secure"),
]

for i, (val, label) in enumerate(summary_stats):
    col = i % 4
    row = i // 4
    x = Inches(0.8) + col * Inches(3.0)
    y = Inches(3.2) + row * Inches(1.6)
    card = add_shape(slide, x, y, Inches(2.7), Inches(1.3), NAVY)
    add_text_box(slide, x, y + Inches(0.1), Inches(2.7), Inches(0.6),
                 val, font_size=32, color=ACCENT, bold=True, alignment=PP_ALIGN.CENTER)
    add_text_box(slide, x, y + Inches(0.7), Inches(2.7), Inches(0.5),
                 label, font_size=12, color=MED_GRAY, alignment=PP_ALIGN.CENTER)

# Footer
add_text_box(slide, Inches(0.8), Inches(6.8), Inches(11), Inches(0.4),
             "TMS-LP v1.0  •  Local Only  •  No Data Leaves This Machine  •  March 2026",
             font_size=11, color=MED_GRAY, alignment=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SAVE
# ═══════════════════════════════════════════════════════════════════════════
output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "TMS_Finance_Dashboard_Board_Presentation.pptx")
prs.save(output_path)
print(f"Presentation saved to: {output_path}")
print(f"Total slides: {len(prs.slides)}")
