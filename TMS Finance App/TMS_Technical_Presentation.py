#!/usr/bin/env python3
"""
Generate a Technical Architecture presentation for TMS Finance Dashboard.
Outputs: TMS_Finance_Dashboard_Technical.pptx
"""

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE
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
CODE_BG    = RGBColor(0x1E, 0x29, 0x3B)
CODE_GREEN = RGBColor(0x4A, 0xDE, 0x80)
CODE_BLUE  = RGBColor(0x60, 0xA5, 0xFA)
CODE_ORANGE= RGBColor(0xFB, 0xBF, 0x24)

prs = Presentation()
prs.slide_width  = Inches(13.333)
prs.slide_height = Inches(7.5)
W = prs.slide_width
H = prs.slide_height

MONO = 'Consolas'
SANS = 'Calibri'


def add_bg(slide, color=NAVY_DEEP):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color

def add_shape(slide, left, top, width, height, fill_color, border_color=None, border_width=1):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(border_width)
    else:
        shape.line.fill.background()
    return shape

def add_rect(slide, left, top, width, height, fill_color):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    shape.line.fill.background()
    return shape

def tb(slide, left, top, width, height, text, size=14, color=DARK_TEXT, bold=False, align=PP_ALIGN.LEFT, font=SANS):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(size)
    p.font.color.rgb = color
    p.font.bold = bold
    p.font.name = font
    p.alignment = align
    return box

def multi_text(slide, left, top, width, height, lines, size=11, color=DARK_TEXT, spacing=Pt(4), font=SANS):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line
        p.font.size = Pt(size)
        p.font.color.rgb = color
        p.font.name = font
        p.space_after = spacing
    return box

def code_block(slide, left, top, width, height, lines, size=10):
    add_shape(slide, left, top, width, height, CODE_BG)
    box = slide.shapes.add_textbox(left + Inches(0.2), top + Inches(0.15), width - Inches(0.4), height - Inches(0.3))
    tf = box.text_frame
    tf.word_wrap = True
    for i, (text, col) in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = text
        p.font.size = Pt(size)
        p.font.color.rgb = col
        p.font.name = MONO
        p.space_after = Pt(2)
    return box

def section_slide(slide, title, subtitle):
    add_bg(slide, NAVY_DEEP)
    bar = add_rect(slide, 0, 0, W, Inches(0.06), ACCENT)
    tb(slide, Inches(0.8), Inches(2.5), Inches(11), Inches(1), title, size=36, color=WHITE, bold=True)
    tb(slide, Inches(0.8), Inches(3.5), Inches(11), Inches(0.6), subtitle, size=16, color=MED_GRAY)
    tb(slide, Inches(0.8), Inches(6.8), Inches(5), Inches(0.4),
       "TMS Finance Dashboard — Technical Architecture", size=9, color=MED_GRAY)

def footer(slide):
    tb(slide, Inches(0.5), Inches(7.1), Inches(6), Inches(0.3),
       "TMS Finance Dashboard — Technical Architecture 2026", size=8, color=MED_GRAY)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 1 — TITLE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, NAVY_DEEP)
add_rect(s, 0, 0, W, Inches(0.08), ACCENT)

tb(s, Inches(0.8), Inches(1.0), Inches(6), Inches(0.6), "TMS", size=48, color=WHITE, bold=True)
tb(s, Inches(2.6), Inches(1.05), Inches(4), Inches(0.6), "Finance", size=48, color=ACCENT, bold=True)
tb(s, Inches(0.8), Inches(2.2), Inches(11), Inches(0.8),
   "Technical Architecture & Development", size=36, color=WHITE, bold=True)
tb(s, Inches(0.8), Inches(3.2), Inches(10), Inches(0.5),
   "System Design, Data Pipeline, Code Structure & Production Standards", size=16, color=MED_GRAY)

add_rect(s, Inches(0.8), Inches(4.2), Inches(3), Inches(0.04), ACCENT)

# Tech badges
techs = [
    ("Python 3.11", ACCENT), ("pandas", GREEN), ("SQLite + WAL", YELLOW),
    ("pywebview", PURPLE), ("Plotly.js v2.35", CYAN), ("Vanilla JS", ACCENT),
    ("d3-org-chart", GREEN), ("PyPDF2", RED),
]
for i, (label, color) in enumerate(techs):
    col = i % 4
    row = i // 4
    x = Inches(0.8) + col * Inches(2.6)
    y = Inches(4.6) + row * Inches(0.55)
    badge = add_shape(s, x, y, Inches(2.3), Inches(0.4), NAVY, color)
    tb(s, x, y + Inches(0.02), Inches(2.3), Inches(0.35), label, size=12, color=color, bold=True, align=PP_ALIGN.CENTER, font=MONO)

# Stats
stats = [("32,666", "Lines of Code"), ("111", "API Methods"), ("29", "Page Modules"), ("11", "SQLite Tables")]
for i, (val, label) in enumerate(stats):
    x = Inches(0.8) + i * Inches(3.1)
    y = Inches(6.0)
    add_shape(s, x, y, Inches(2.8), Inches(1.0), NAVY)
    tb(s, x, y + Inches(0.05), Inches(2.8), Inches(0.5), val, size=28, color=ACCENT, bold=True, align=PP_ALIGN.CENTER, font=MONO)
    tb(s, x, y + Inches(0.55), Inches(2.8), Inches(0.35), label, size=10, color=MED_GRAY, align=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 2 — TECH STACK OVERVIEW
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Technology Stack", size=26, color=NAVY, bold=True)

layers = [
    ("PRESENTATION LAYER", ACCENT, [
        ("HTML/CSS", "Single-page app (SPA), 1,815-line index.html\nDM Sans font, CSS Grid/Flexbox, 1,290 lines"),
        ("Vanilla JavaScript", "29 IIFE page modules, 19,223 LOC\nNo framework — pure DOM manipulation"),
        ("Plotly.js v2.35", "24 chart factory functions, interactive\nLine, bar, scatter, pie, gauge, waterfall"),
        ("d3-org-chart", "Interactive organizational hierarchy\nPan, zoom, collapse/expand nodes"),
    ]),
    ("API BRIDGE", PURPLE, [
        ("pywebview 5.x", "Python ↔ JavaScript bridge\nWebKit (macOS), CEF (Windows)"),
        ("111 API Methods", "Async Promise-based calls\nJSON serialization, thread-safe"),
    ]),
    ("BUSINESS LOGIC", GREEN, [
        ("Python 3.11", "3,200 LOC API layer (data_api.py)\n543 LOC aggregator, 242 LOC parser"),
        ("pandas 2.x", "DataFrame operations, CSV parsing\nGroupBy, pivot, merge, aggregation"),
        ("PyPDF2", "QHE Mexico payroll PDF extraction\nRegex-based structured parsing"),
    ]),
    ("DATA LAYER", YELLOW, [
        ("SQLite + WAL", "11 tables, WAL mode, FK enforcement\nkv_store for config/settings/DataFrames"),
        ("Audit & Backup", "audit_log table, rotating logs (5MB×5)\nAutomatic backups (last 10 kept)"),
    ]),
]

y_pos = Inches(1.1)
for layer_name, color, items in layers:
    # Layer header
    add_rect(s, Inches(0.4), y_pos, Inches(12.5), Inches(0.35), color)
    tb(s, Inches(0.6), y_pos + Inches(0.02), Inches(12), Inches(0.3),
       layer_name, size=11, color=WHITE, bold=True, font=MONO)
    y_pos += Inches(0.4)

    # Items in row
    item_w = Inches(12.3) / len(items)
    for j, (title, desc) in enumerate(items):
        x = Inches(0.5) + j * item_w
        card = add_shape(s, x, y_pos, item_w - Inches(0.1), Inches(1.05), LIGHT_GRAY, BORDER)
        tb(s, x + Inches(0.1), y_pos + Inches(0.05), item_w - Inches(0.3), Inches(0.25),
           title, size=11, color=color, bold=True, font=MONO)
        tb(s, x + Inches(0.1), y_pos + Inches(0.32), item_w - Inches(0.3), Inches(0.7),
           desc, size=9, color=MED_GRAY)
    y_pos += Inches(1.15)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 3 — PROJECT STRUCTURE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Project Structure & File Organization", size=26, color=NAVY, bold=True)

# Left: directory tree
code_block(s, Inches(0.4), Inches(1.0), Inches(5.5), Inches(5.8), [
    ("tms-finance-dashboard/",                CODE_BLUE),
    ("├── main.py              # Entry point (43 LOC)", CODE_GREEN),
    ("├── api/",                              CODE_BLUE),
    ("│   └── data_api.py      # 111 methods (3,200 LOC)", CODE_GREEN),
    ("├── utils/",                            CODE_BLUE),
    ("│   ├── db.py            # SQLite layer (562 LOC)", CODE_GREEN),
    ("│   ├── config_manager.py# Config I/O (232 LOC)",   CODE_GREEN),
    ("│   ├── data_loader.py   # CSV parser (242 LOC)",   CODE_GREEN),
    ("│   ├── aggregator.py    # P&L math (543 LOC)",     CODE_GREEN),
    ("│   ├── alerts.py        # Variance detect (172 LOC)", CODE_GREEN),
    ("│   └── exporters.py     # CSV/Excel export",       CODE_GREEN),
    ("├── config/",                           CODE_BLUE),
    ("│   ├── default_account_mapping.json",  CODE_ORANGE),
    ("│   ├── default_class_mapping.json",    CODE_ORANGE),
    ("│   └── default_thresholds.json",       CODE_ORANGE),
    ("├── ui/",                               CODE_BLUE),
    ("│   ├── index.html       # SPA shell (1,815 LOC)",  CODE_GREEN),
    ("│   ├── css/style.css    # Brand styles (1,290 LOC)", CODE_GREEN),
    ("│   └── js/",                           CODE_BLUE),
    ("│       ├── api.js       # pywebview bridge",       CODE_GREEN),
    ("│       ├── main.js      # Navigation & upload",    CODE_GREEN),
    ("│       ├── charts.js    # 24 chart functions",     CODE_GREEN),
    ("│       ├── pages/       # 29 page modules",        CODE_BLUE),
    ("│       └── vendor/      # Plotly, D3, Mermaid",    CODE_BLUE),
    ("└── tests/               # pytest suite",           CODE_BLUE),
], size=9)

# Right: stats cards
tb(s, Inches(6.3), Inches(1.0), Inches(6), Inches(0.4),
   "Codebase Metrics", size=18, color=NAVY, bold=True)

metrics = [
    ("Python",     "10,338 LOC",  "33 files",   ACCENT),
    ("JavaScript", "19,223 LOC",  "34 files",   GREEN),
    ("CSS",        "1,290 LOC",   "1 file",     PURPLE),
    ("HTML",       "1,815 LOC",   "1 file",     CYAN),
    ("Total",      "32,666 LOC",  "74 files",   NAVY),
]

for i, (lang, loc, files, color) in enumerate(metrics):
    y = Inches(1.5) + i * Inches(0.75)
    add_shape(s, Inches(6.3), y, Inches(6.2), Inches(0.65), LIGHT_GRAY, color, 2)
    tb(s, Inches(6.5), y + Inches(0.08), Inches(2), Inches(0.3), lang, size=13, color=color, bold=True, font=MONO)
    tb(s, Inches(8.8), y + Inches(0.08), Inches(1.8), Inches(0.3), loc, size=13, color=DARK_TEXT, bold=True, align=PP_ALIGN.RIGHT, font=MONO)
    tb(s, Inches(10.8), y + Inches(0.08), Inches(1.5), Inches(0.3), files, size=11, color=MED_GRAY, align=PP_ALIGN.RIGHT)

# Vendor libraries
tb(s, Inches(6.3), Inches(5.4), Inches(6), Inches(0.35),
   "Vendor Libraries", size=14, color=NAVY, bold=True)

vendors = [
    ("plotly.min.js", "v2.35.2", "4.3 MB", "Interactive charts"),
    ("d3.min.js", "v7.x", "273 KB", "Data visualization"),
    ("mermaid.min.js", "v10.x", "2.8 MB", "Diagram rendering"),
    ("d3-org-chart.min.js", "v3.x", "42 KB", "Org hierarchy"),
    ("d3-flextree.js", "v2.x", "23 KB", "Tree layout"),
]
for i, (name, ver, size_str, purpose) in enumerate(vendors):
    y = Inches(5.8) + i * Inches(0.28)
    tb(s, Inches(6.4), y, Inches(2.2), Inches(0.25), name, size=9, color=ACCENT, font=MONO)
    tb(s, Inches(8.6), y, Inches(0.8), Inches(0.25), ver, size=9, color=MED_GRAY, font=MONO)
    tb(s, Inches(9.5), y, Inches(0.7), Inches(0.25), size_str, size=9, color=MED_GRAY, align=PP_ALIGN.RIGHT, font=MONO)
    tb(s, Inches(10.3), y, Inches(2.2), Inches(0.25), purpose, size=9, color=MED_GRAY)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 4 — DATABASE SCHEMA
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Database Schema — SQLite with WAL", size=26, color=NAVY, bold=True)
tb(s, Inches(0.6), Inches(0.8), Inches(12), Inches(0.3),
   "Storage: ~/.tms-finance/tms_finance.db  |  WAL mode  |  Foreign keys enforced  |  Thread-safe connections",
   size=11, color=MED_GRAY, font=MONO)

# Tables grid
tables = [
    ("transactions", "Fiscal year transactions\nfrom QB CSV imports", "fiscal_year, txn_id, type, date,\nname, account, amount,\npl_category, display_label,\ncustomer_group, lob, sub_lob", ACCENT, "Core"),
    ("employees", "Employee records\n(TMS, QHE USA, QHE Mex)", "id (PK), entity, full_name,\nstatus, data (JSON blob)", GREEN, "HR"),
    ("contractors", "Contractor profiles\n& payment tracking", "id (PK), company_name,\ndata (JSON blob)", GREEN, "HR"),
    ("contracts", "Vendor & client\ncontract records", "id (PK), name,\ndata (JSON blob)", YELLOW, "Ops"),
    ("insurance", "Policies, bonds,\ncerts, licenses", "id (PK), name,\ndata (JSON blob)", YELLOW, "Ops"),
    ("users", "System users\n& permissions", "id (PK), name, role,\ndata (JSON blob)", PURPLE, "Admin"),
    ("new_hires", "Onboarding\nworkflow records", "id (PK), full_name,\ndata (JSON blob)", CYAN, "HR"),
    ("terminations", "Offboarding\nworkflow records", "id (PK), employee_name,\nstatus, last_day, data (JSON)", CYAN, "HR"),
    ("kv_store", "Config, settings,\ncached DataFrames", "key (PK), value (JSON)\ndf:payroll, df:landstar,\nsetting:*, mapping:*", RED, "System"),
    ("audit_log", "All CRUD operations\nwith timestamps", "id (AUTO), ts, operation,\ntable_name, record_id, detail", RED, "System"),
]

for i, (name, desc, columns, color, group) in enumerate(tables):
    col = i % 5
    row = i // 5
    x = Inches(0.3) + col * Inches(2.55)
    y = Inches(1.3) + row * Inches(2.9)
    card = add_shape(s, x, y, Inches(2.4), Inches(2.7), LIGHT_GRAY, color, 2)
    # Group badge
    badge = add_shape(s, x + Inches(1.55), y + Inches(0.08), Inches(0.75), Inches(0.22), color)
    tb(s, x + Inches(1.55), y + Inches(0.06), Inches(0.75), Inches(0.22), group, size=8, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    # Name
    tb(s, x + Inches(0.12), y + Inches(0.08), Inches(1.5), Inches(0.3), name, size=12, color=color, bold=True, font=MONO)
    # Desc
    tb(s, x + Inches(0.12), y + Inches(0.4), Inches(2.2), Inches(0.5), desc, size=9, color=MED_GRAY)
    # Columns
    tb(s, x + Inches(0.12), y + Inches(1.0), Inches(2.2), Inches(1.6), columns, size=8, color=DARK_TEXT, font=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 5 — DATA PIPELINE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Data Pipeline — CSV to Dashboard", size=26, color=NAVY, bold=True)

# Pipeline stages
stages = [
    ("1", "INGEST", "data_loader.py", ACCENT, [
        "QuickBooks Transaction Pro CSV",
        "cp1252 encoding auto-detect",
        "Columns: TxnId, Type, Date, Name,",
        "  Memo, Account, Class, Debit/Credit",
        "Dollar parsing: ($1,234.56) → -1234.56",
        "QB credits (revenue) → negative values",
    ]),
    ("2", "MAP", "config_manager.py", GREEN, [
        "Account Mapping (kv_store)",
        "  QB Account → pl_category + display_label",
        "  8 categories: Revenue, COGS-Trans,",
        "  COGS-WH, OPEX, Depreciation, Exclude...",
        "Class Mapping (rule-based)",
        "  Specificity: name(4) + class(2) + memo(1)",
        "  → customer_group, lob, sub_lob",
    ]),
    ("3", "AGGREGATE", "aggregator.py", YELLOW, [
        "calc_pnl(df) → P&L totals",
        "  Revenue sign flip (negative → positive)",
        "  Gross Profit = Revenue - COGS",
        "  EBITDA = GP - OPEX",
        "calc_revenue_by_customer(df)",
        "calc_cogs_detail(df, revenue)",
        "calc_opex_detail(df, revenue)",
        "detect_variances() → alerts",
    ]),
    ("4", "STORE", "db.py", PURPLE, [
        "SQLite transactions table",
        "  Indexed by fiscal_year",
        "  Bulk INSERT OR REPLACE",
        "DataFrame cache in kv_store",
        "  JSON serialization (orient='split')",
        "Audit log for all writes",
        "WAL mode for concurrent reads",
    ]),
    ("5", "RENDER", "charts.js + pages/", CYAN, [
        "API.getOverview() → Promise",
        "pywebview bridge → Python method",
        "JSON response → DOM rendering",
        "Plotly.react() for charts",
        "Dynamic table generation",
        "KPI card updates",
        "Variance color coding",
    ]),
]

for i, (num, title, file, color, items) in enumerate(stages):
    x = Inches(0.3) + i * Inches(2.55)
    y = Inches(1.0)
    # Stage header
    badge = add_shape(s, x, y, Inches(0.4), Inches(0.4), color)
    tb(s, x, y + Inches(0.02), Inches(0.4), Inches(0.35), num, size=16, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    tb(s, x + Inches(0.5), y + Inches(0.02), Inches(1.5), Inches(0.35), title, size=14, color=color, bold=True, font=MONO)
    tb(s, x + Inches(0.5), y + Inches(0.3), Inches(1.8), Inches(0.22), file, size=8, color=MED_GRAY, font=MONO)

    # Items
    card = add_shape(s, x, y + Inches(0.6), Inches(2.4), Inches(3.4), LIGHT_GRAY, color)
    for j, item in enumerate(items):
        iy = y + Inches(0.75) + j * Inches(0.42)
        is_indent = item.startswith("  ")
        tb(s, x + Inches(0.15 if not is_indent else 0.3), iy, Inches(2.2), Inches(0.35),
           item.strip(), size=9, color=DARK_TEXT if not is_indent else MED_GRAY, font=MONO)

    # Arrow
    if i < len(stages) - 1:
        tb(s, x + Inches(2.4), y + Inches(1.8), Inches(0.2), Inches(0.4), "→", size=20, color=ACCENT, bold=True)

# Bottom: Sign convention note
add_shape(s, Inches(0.3), Inches(5.2), Inches(12.5), Inches(2.0), CODE_BG)
tb(s, Inches(0.5), Inches(5.3), Inches(12), Inches(0.3), "Sign Convention & Amount Normalization", size=13, color=CODE_BLUE, bold=True, font=MONO)

code_lines = [
    ("# QuickBooks exports credits as negative (revenue), debits as positive (expenses)", MED_GRAY),
    ("# data_loader._normalize_amount():", CODE_GREEN),
    ("'(1,234.56)' → -1234.56    # Parentheses = negative (QB convention)", CODE_ORANGE),
    ("'$5,678.00'  →  5678.00    # Positive = debit (expense)", CODE_ORANGE),
    ("", WHITE),
    ("# aggregator.calc_pnl() flips revenue sign for display:", CODE_GREEN),
    ("revenue = -df[df.pl_category == 'Revenue']['amount'].sum()  # negative → positive", CODE_ORANGE),
    ("gross_profit = revenue - total_cogs  # Both positive now", CODE_ORANGE),
]
for j, (text, col) in enumerate(code_lines):
    tb(s, Inches(0.5), Inches(5.65) + j * Inches(0.19), Inches(12), Inches(0.2),
       text, size=9, color=col, font=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 6 — API ARCHITECTURE
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "API Architecture — 111 Methods via pywebview Bridge", size=26, color=NAVY, bold=True)

# Bridge diagram
tb(s, Inches(0.6), Inches(0.9), Inches(12), Inches(0.3),
   "JavaScript  →  pywebview  →  Python  →  SQLite  →  JSON Response  →  DOM Update", size=12, color=ACCENT, bold=True, align=PP_ALIGN.CENTER, font=MONO)

# API categories
categories = [
    ("Financial Reporting", "11 methods", ACCENT, [
        "get_overview(yr, mo, qtr)", "get_pnl(years, months)", "get_pnl_account_detail(cat, yr)",
        "get_sales()", "get_sales_lob(months)", "get_cogs()", "get_opex()",
        "get_ar_from_transactions()", "get_transactions_for_label(label, yr)",
    ]),
    ("Payroll & HR", "9 methods", GREEN, [
        "get_payroll()", "get_payroll_by_location()", "get_landstar_payroll()",
        "get_qhemex_payroll()", "get_tms_employee_list()",
        "upload_payroll()", "upload_contractor_payments()",
        "get_contractor_payments()", "get_mxn_exchange_rates()",
    ]),
    ("Entity CRUD", "22 methods", YELLOW, [
        "get/save/delete_employee()", "upload/delete_employee_doc()",
        "get/save/delete_contractor()", "get/save/delete_contract()",
        "get/save/delete_insurance_item()", "get/save/delete_user()",
        "get/save/delete_new_hire()", "get/save/delete_termination()",
        "upload/delete_*_doc()  (6 doc handlers)",
    ]),
    ("Config & Mapping", "11 methods", PURPLE, [
        "get/save_account_mapping()", "get/save_class_mapping()",
        "get/save_thresholds()", "get_unmapped_items()",
        "suggest_category(name)", "reset_to_defaults()",
        "get/save_company()", "get_loaded_years()",
    ]),
    ("Strategic & Compliance", "12 methods", CYAN, [
        "get/save_strategic_plan()", "get/save_performance()",
        "get/save_compliance()", "get/save_allocations()",
        "get/save_payroll_allocations()", "get_allocation_structure()",
        "get_sub_lob_revenue_shares()", "upload/open/delete_strategic_doc()",
    ]),
    ("Data I/O & Export", "8 methods", RED, [
        "open_file_dialog()", "upload_files(paths)",
        "upload_landstar_csv()", "get_landstar_data()",
        "get_landstar_pnl()", "export_table_csv(tableId)",
        "export_excel(sheets, name)", "open_mailto(to, subj, body)",
    ]),
]

for i, (cat_name, count, color, methods) in enumerate(categories):
    col = i % 3
    row = i // 3
    x = Inches(0.3) + col * Inches(4.25)
    y = Inches(1.4) + row * Inches(2.9)
    card = add_shape(s, x, y, Inches(4.05), Inches(2.7), LIGHT_GRAY, color, 2)
    # Header
    tb(s, x + Inches(0.15), y + Inches(0.08), Inches(3.0), Inches(0.3), cat_name, size=13, color=color, bold=True)
    badge = add_shape(s, x + Inches(3.0), y + Inches(0.08), Inches(0.9), Inches(0.25), color)
    tb(s, x + Inches(3.0), y + Inches(0.06), Inches(0.9), Inches(0.25), count, size=9, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    # Methods
    for j, method in enumerate(methods):
        my = y + Inches(0.45) + j * Inches(0.24)
        tb(s, x + Inches(0.15), my, Inches(3.8), Inches(0.22), method, size=8, color=DARK_TEXT, font=MONO)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 7 — FRONTEND DESIGN PATTERNS
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Frontend Design Patterns", size=26, color=NAVY, bold=True)
tb(s, Inches(0.6), Inches(0.8), Inches(12), Inches(0.3),
   "29 page modules  |  No framework  |  IIFE pattern  |  Event delegation  |  Promise-based async",
   size=11, color=MED_GRAY, font=MONO)

# Pattern 1: IIFE Module
code_block(s, Inches(0.4), Inches(1.3), Inches(6.0), Inches(2.5), [
    ("// Pattern 1: IIFE Module (all 29 pages)", MED_GRAY),
    ("const PageName = (() => {",                CODE_BLUE),
    ("  let _data = null;  // private state",    CODE_GREEN),
    ("  let _activeTab = 'consolidated';",       CODE_GREEN),
    ("",                                         WHITE),
    ("  async function load() {",                CODE_BLUE),
    ("    const data = await API.getData();",     CODE_ORANGE),
    ("    _data = data;",                        CODE_ORANGE),
    ("    _render();",                           CODE_ORANGE),
    ("  }",                                      CODE_BLUE),
    ("",                                         WHITE),
    ("  return { load, switchTab };  // public", CODE_GREEN),
    ("})();",                                    CODE_BLUE),
], size=10)

# Pattern 2: API Bridge
code_block(s, Inches(6.8), Inches(1.3), Inches(6.0), Inches(2.5), [
    ("// Pattern 2: Singleton API Bridge",       MED_GRAY),
    ("const API = (() => {",                     CODE_BLUE),
    ("  let _ready = false, _queue = [];",       CODE_GREEN),
    ("",                                         WHITE),
    ("  window.addEventListener('pywebviewready',", CODE_BLUE),
    ("    () => { _ready = true; _queue.forEach(fn => fn()); });", CODE_ORANGE),
    ("",                                         WHITE),
    ("  function _call(method, ...args) {",      CODE_BLUE),
    ("    return new Promise((resolve, reject) => {", CODE_ORANGE),
    ("      window.pywebview.api[method](...args)", CODE_ORANGE),
    ("        .then(resolve).catch(reject);",    CODE_ORANGE),
    ("    });",                                  CODE_BLUE),
    ("  }",                                      CODE_BLUE),
], size=10)

# Pattern 3: Navigation
code_block(s, Inches(0.4), Inches(4.1), Inches(6.0), Inches(2.1), [
    ("// Pattern 3: SPA Navigation",            MED_GRAY),
    ("function navigate(pageId) {",              CODE_BLUE),
    ("  // Hide all pages",                      MED_GRAY),
    ("  document.querySelectorAll('.page')",      CODE_ORANGE),
    ("    .forEach(el => el.classList.remove('active'));", CODE_ORANGE),
    ("  // Show target & load data",             MED_GRAY),
    ("  document.getElementById(`page-${pageId}`)", CODE_ORANGE),
    ("    .classList.add('active');",             CODE_ORANGE),
    ("  PAGE_MODULES[pageId].load();",           CODE_ORANGE),
    ("}",                                        CODE_BLUE),
], size=10)

# Pattern 4: Charts
code_block(s, Inches(6.8), Inches(4.1), Inches(6.0), Inches(2.1), [
    ("// Pattern 4: Chart Factory (24 functions)", MED_GRAY),
    ("function revenueTrendLine(data, elementId) {", CODE_BLUE),
    ("  const traces = series.map(s => ({",      CODE_ORANGE),
    ("    x: years, y: data.map(d => d[s.key]),", CODE_ORANGE),
    ("    type: 'scatter', mode: 'lines+markers',", CODE_ORANGE),
    ("    fill: 'tonexty',  // Area under curve", CODE_GREEN),
    ("    line: { color: s.color, width: 3 },",  CODE_ORANGE),
    ("  }));",                                   CODE_BLUE),
    ("  Plotly.react(elementId, traces, layout);", CODE_ORANGE),
    ("}",                                        CODE_BLUE),
], size=10)

# Quick stats at bottom
for i, (label, val) in enumerate([("Page Modules", "29"), ("Chart Functions", "24"), ("API Calls", "111"), ("Event Listeners", "Delegated"), ("State Mgmt", "Closure-based")]):
    x = Inches(0.4) + i * Inches(2.55)
    add_shape(s, x, Inches(6.5), Inches(2.35), Inches(0.65), NAVY)
    tb(s, x, Inches(6.52), Inches(2.35), Inches(0.3), val, size=16, color=ACCENT, bold=True, align=PP_ALIGN.CENTER, font=MONO)
    tb(s, x, Inches(6.85), Inches(2.35), Inches(0.25), label, size=9, color=MED_GRAY, align=PP_ALIGN.CENTER)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 8 — PRODUCTION STANDARDS
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Production Standards & Security", size=26, color=NAVY, bold=True)

# Left column: Production features
standards = [
    ("SQLite Persistence", "WAL mode, foreign keys, thread-safe\nPer-thread connections via threading.local()", GREEN),
    ("Audit Logging", "Every CRUD operation logged\ntimestamp, operation, table, record_id, detail", ACCENT),
    ("Rotating App Log", "5 MB × 5 files rotation\n~/.tms-finance/logs/app.log", PURPLE),
    ("Automatic Backups", "Last 10 snapshots preserved\n~/.tms-finance/backups/tms_finance_*.db", YELLOW),
    ("Error Handling", "try/catch with logging at all layers\nGraceful UI error banners + toast", RED),
    ("Data Migration", "One-time JSON → SQLite (idempotent)\nLegacy flat files archived", CYAN),
]

for i, (title, desc, color) in enumerate(standards):
    y = Inches(1.1) + i * Inches(1.0)
    dot = add_shape(s, Inches(0.5), y + Inches(0.08), Inches(0.25), Inches(0.25), color)
    tb(s, Inches(0.5), y + Inches(0.04), Inches(0.25), Inches(0.25), "✓", size=12, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    tb(s, Inches(0.9), y, Inches(3), Inches(0.3), title, size=13, color=DARK_TEXT, bold=True)
    tb(s, Inches(0.9), y + Inches(0.32), Inches(5.5), Inches(0.6), desc, size=10, color=MED_GRAY)

# Right column: Security
tb(s, Inches(7.0), Inches(1.0), Inches(6), Inches(0.4), "Security Architecture", size=18, color=NAVY, bold=True)

security = [
    ("100% Local Architecture", "No cloud services, no external APIs, no telemetry\nAll data stored on local machine only", RED),
    ("Role-Based Access Control", "3-tier RBAC: Admin / Editor / Viewer\n28 section-level permission slots (read/write)", PURPLE),
    ("Desktop Application", "pywebview — native WebKit/CEF window\nNo browser exposure, no open ports", ACCENT),
    ("Data Isolation", "SQLite DB in user's home directory\nFile-level permissions (OS-native)", GREEN),
    ("Input Validation", "SQL parameterized queries (no injection)\nAmount parsing with error handling", YELLOW),
]

for i, (title, desc, color) in enumerate(security):
    y = Inches(1.5) + i * Inches(1.1)
    card = add_shape(s, Inches(6.9), y, Inches(5.8), Inches(0.95), LIGHT_GRAY, color, 2)
    tb(s, Inches(7.1), y + Inches(0.05), Inches(5.4), Inches(0.3), title, size=12, color=color, bold=True)
    tb(s, Inches(7.1), y + Inches(0.35), Inches(5.4), Inches(0.55), desc, size=9, color=MED_GRAY)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 9 — MULTI-ENTITY & CURRENCY
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, WHITE)
tb(s, Inches(0.6), Inches(0.3), Inches(12), Inches(0.5), "Multi-Entity Architecture & Currency Handling", size=26, color=NAVY, bold=True)

# Entity diagram
entities = [
    ("TMS", "Texas, USA", "QuickBooks CSV\nIntuit Payroll CSV", "USD", ACCENT),
    ("QHE USA\n(Landstar)", "Florida, USA", "QHE Logistics XLS\nLandstar Commission CSV", "USD", GREEN),
    ("QHE Mexico", "Mexico", "Concentrado Nomina PDF\n(PyPDF2 auto-parsed)", "MXN → USD", RED),
]

for i, (name, location, source, currency, color) in enumerate(entities):
    x = Inches(0.4) + i * Inches(4.2)
    y = Inches(1.0)
    card = add_shape(s, x, y, Inches(3.9), Inches(2.4), LIGHT_GRAY, color, 2)
    tb(s, x + Inches(0.15), y + Inches(0.1), Inches(3.6), Inches(0.5), name, size=18, color=color, bold=True)
    tb(s, x + Inches(0.15), y + Inches(0.6), Inches(3.6), Inches(0.25), location, size=11, color=MED_GRAY)
    tb(s, x + Inches(0.15), y + Inches(0.95), Inches(3.6), Inches(0.6), source, size=10, color=DARK_TEXT, font=MONO)
    badge = add_shape(s, x + Inches(0.15), y + Inches(1.8), Inches(1.5), Inches(0.35), color)
    tb(s, x + Inches(0.15), y + Inches(1.78), Inches(1.5), Inches(0.35), currency, size=11, color=WHITE, bold=True, align=PP_ALIGN.CENTER, font=MONO)

# Arrow down to consolidated
tb(s, Inches(5.5), Inches(3.5), Inches(2), Inches(0.4), "▼  CONSOLIDATE  ▼", size=14, color=ACCENT, bold=True, align=PP_ALIGN.CENTER)

# Consolidated box
card = add_shape(s, Inches(2.5), Inches(4.0), Inches(8.3), Inches(1.5), NAVY)
tb(s, Inches(2.7), Inches(4.1), Inches(7.9), Inches(0.4), "Consolidated View (All USD)", size=18, color=WHITE, bold=True)
tb(s, Inches(2.7), Inches(4.55), Inches(7.9), Inches(0.8),
   "QHE Mex MXN values are converted to USD using per-year exchange rates before consolidation.\n"
   "Headcount is always included (currency-independent). Financial values require saved rates.\n"
   "Missing rates trigger a warning banner. Users set rates in the QHE Mex Payroll tab.",
   size=10, color=RGBColor(0xBF, 0xDB, 0xFE))

# Currency conversion detail
tb(s, Inches(0.6), Inches(5.8), Inches(12), Inches(0.3), "MXN → USD Conversion Pipeline", size=14, color=NAVY, bold=True)

steps = [
    ("1. User sets rates", "QHE Mex tab → per-year\nMXN/USD input fields", MED_GRAY),
    ("2. Rates persisted", "API.saveMxnExchangeRates()\n→ kv_store in SQLite", ACCENT),
    ("3. Consolidated fetch", "API.getMxnExchangeRates()\nloaded alongside payroll", GREEN),
    ("4. Convert & merge", "mxYearlyRaw.map(yr =>\n  yr.total_cost / rate)", YELLOW),
    ("5. Render in USD", "Charts & tables show\nconverted values", PURPLE),
]
for i, (title, desc, color) in enumerate(steps):
    x = Inches(0.4) + i * Inches(2.55)
    y = Inches(6.15)
    card = add_shape(s, x, y, Inches(2.35), Inches(1.0), LIGHT_GRAY, BORDER)
    tb(s, x + Inches(0.1), y + Inches(0.05), Inches(2.15), Inches(0.25), title, size=10, color=DARK_TEXT, bold=True)
    tb(s, x + Inches(0.1), y + Inches(0.35), Inches(2.15), Inches(0.6), desc, size=9, color=color, font=MONO)
    if i < len(steps) - 1:
        tb(s, x + Inches(2.35), y + Inches(0.3), Inches(0.2), Inches(0.3), "→", size=16, color=ACCENT, bold=True)

footer(s)


# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 10 — CLOSING
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, NAVY_DEEP)
add_rect(s, 0, 0, W, Inches(0.08), ACCENT)

tb(s, Inches(0.8), Inches(1.5), Inches(11), Inches(0.8), "Technical Summary", size=36, color=WHITE, bold=True)
tb(s, Inches(0.8), Inches(2.3), Inches(11), Inches(0.5), "Built for performance, maintainability, and data security", size=18, color=ACCENT)

summary = [
    ("Architecture", "Desktop SPA with Python backend, pywebview bridge, SQLite storage", ACCENT),
    ("Codebase", "32,666 lines of custom code across 74 files (Python + JS + CSS + HTML)", GREEN),
    ("API Surface", "111 methods covering financial reporting, HR, compliance, and operations", YELLOW),
    ("Data Pipeline", "CSV → pandas → mapping → aggregation → SQLite → Plotly.js charts", PURPLE),
    ("Security", "100% local, no cloud, RBAC, audit logging, encrypted at OS level", RED),
    ("Multi-Entity", "3 business units consolidated with automatic MXN → USD conversion", CYAN),
]

for i, (label, desc, color) in enumerate(summary):
    y = Inches(3.2) + i * Inches(0.65)
    dot = add_rect(s, Inches(0.8), y + Inches(0.12), Inches(0.15), Inches(0.15), color)
    tb(s, Inches(1.15), y, Inches(2.2), Inches(0.55), label, size=13, color=color, bold=True)
    tb(s, Inches(3.4), y, Inches(9), Inches(0.55), desc, size=13, color=RGBColor(0xBF, 0xDB, 0xFE))

tb(s, Inches(0.8), Inches(6.8), Inches(11), Inches(0.4),
   "TMS-LP v1.0  •  Python 3.11  •  SQLite  •  pywebview  •  Plotly.js  •  March 2026",
   size=11, color=MED_GRAY, align=PP_ALIGN.CENTER)


# ═══════════════════════════════════════════════════════════════════════════
# SAVE
# ═══════════════════════════════════════════════════════════════════════════
output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "TMS_Finance_Dashboard_Technical.pptx")
prs.save(output_path)
print(f"Saved: {output_path}")
print(f"Slides: {len(prs.slides)}")
