#!/usr/bin/env python3
"""Build a workshop presentation by merging:
  1. The existing deck  /Goals/TMS Strategic Plan 2026.pptx  (mission, vision,
     4 strategic pillars, 3-year waves, metrics).
  2. The live 2026 strategic_plan data from the app's SQLite kv_store (8
     working pillars with initiatives, metrics, status and weights).

Output:
  ~/Desktop/TMS Finance App/TMS_Strategic_Plan_2026_Workshop.pptx
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

from utils import db


# ─── Palette ────────────────────────────────────────────────────────────────
NAVY   = RGBColor(0x1B, 0x3A, 0x5C)
BLUE   = RGBColor(0x2E, 0x75, 0xB6)
PURPLE = RGBColor(0x7C, 0x3A, 0xED)
GREEN  = RGBColor(0x16, 0xA3, 0x4A)
AMBER  = RGBColor(0xD9, 0x77, 0x06)
RED    = RGBColor(0xDC, 0x26, 0x26)
TEAL   = RGBColor(0x0F, 0x76, 0x6E)
GRAY   = RGBColor(0x6B, 0x72, 0x80)
LIGHT  = RGBColor(0xF3, 0xF4, 0xF6)
WHITE  = RGBColor(0xFF, 0xFF, 0xFF)
BLACK  = RGBColor(0x1F, 0x29, 0x37)

STATUS_COLORS = {
    "completed":   GREEN,
    "in_progress": AMBER,
    "in-progress": AMBER,
    "pending":     RED,
}
STATUS_LABELS = {
    "completed":   "Completed",
    "in_progress": "In Progress",
    "in-progress": "In Progress",
    "pending":     "Pending",
}

# ─── Pillar metadata (8 working pillars from the app) ───────────────────────
PILLARS = [
    {"id": "process",        "name": "Process Standardization",        "icon": "📐", "color": BLUE},
    {"id": "technology",     "name": "Technology & Innovation",        "icon": "💻", "color": PURPLE},
    {"id": "customer",       "name": "Customer Experience",            "icon": "🤝", "color": TEAL},
    {"id": "partners",       "name": "Supplier & Partner Engagement",  "icon": "🌐", "color": GREEN},
    {"id": "security",       "name": "Security & Compliance",          "icon": "🔒", "color": RED},
    {"id": "financial",      "name": "Financial Performance",          "icon": "📈", "color": AMBER},
    {"id": "employees",      "name": "Employee Engagement",            "icon": "👥", "color": PURPLE},
    {"id": "sustainability", "name": "Sustainability",                 "icon": "🌱", "color": GREEN},
]

# ─── Helpers ────────────────────────────────────────────────────────────────

def _add_title_bar(slide, title_text, color=NAVY, subtitle=None):
    """Navy top bar with title text and an optional thin subtitle."""
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.33), Inches(0.9))
    bar.fill.solid(); bar.fill.fore_color.rgb = color
    bar.line.fill.background()
    tf = bar.text_frame
    tf.margin_left = Inches(0.4); tf.margin_right = Inches(0.4)
    tf.margin_top = Inches(0.15); tf.margin_bottom = Inches(0.05)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    r = p.add_run(); r.text = title_text
    r.font.size = Pt(24); r.font.bold = True; r.font.color.rgb = WHITE
    if subtitle:
        p2 = tf.add_paragraph()
        p2.alignment = PP_ALIGN.LEFT
        r2 = p2.add_run(); r2.text = subtitle
        r2.font.size = Pt(11); r2.font.color.rgb = WHITE; r2.font.italic = True


def _textbox(slide, left, top, width, height, text, *, size=14, bold=False,
             color=BLACK, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, italic=False):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.alignment = align
    r = p.add_run(); r.text = text
    r.font.size = Pt(size); r.font.bold = bold; r.font.italic = italic; r.font.color.rgb = color
    return tb


def _bullets_box(slide, left, top, width, height, items, *, size=12, color=BLACK, line_spacing=1.1):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_top = Inches(0.05); tf.margin_bottom = Inches(0.05)
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = PP_ALIGN.LEFT
        p.line_spacing = line_spacing
        r = p.add_run(); r.text = f"• {item}"
        r.font.size = Pt(size); r.font.color.rgb = color
    return tb


def _chip(slide, left, top, width, height, text, *, fill=BLUE, font_color=WHITE, size=11, bold=True):
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    shp.fill.solid(); shp.fill.fore_color.rgb = fill
    shp.line.fill.background()
    tf = shp.text_frame
    tf.margin_top = Inches(0.02); tf.margin_bottom = Inches(0.02)
    tf.margin_left = Inches(0.1); tf.margin_right = Inches(0.1)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.word_wrap = True
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER
    r = p.add_run(); r.text = text
    r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = font_color
    return shp


def _card(slide, left, top, width, height, *, fill=WHITE, border=None):
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    shp.fill.solid(); shp.fill.fore_color.rgb = fill
    if border is not None:
        shp.line.color.rgb = border; shp.line.width = Pt(1.25)
    else:
        shp.line.fill.background()
    shp.shadow.inherit = False
    return shp


def _footer(slide, text="TMS-LP & QHE Logistics · Strategic Plan 2026 Workshop"):
    _textbox(slide, 0.3, 7.1, 13.0, 0.3, text, size=9, color=GRAY, italic=True)


# ─── Slide builders ─────────────────────────────────────────────────────────

def build_cover(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid(); slide.background.fill.fore_color.rgb = NAVY

    # Accent bar
    _card(slide, 0, 3.2, 13.33, 0.08, fill=AMBER)

    _textbox(slide, 0.8, 1.6, 11.7, 0.7, "TMS-LP & QHE Logistics",
             size=18, bold=True, color=WHITE, italic=True)
    _textbox(slide, 0.8, 2.2, 11.7, 1.0, "Strategic Plan 2026",
             size=44, bold=True, color=WHITE)
    _textbox(slide, 0.8, 3.5, 11.7, 0.8, "Annual Workshop · Progress Review & Path to 2027–2028",
             size=18, color=WHITE)
    _textbox(slide, 0.8, 5.2, 11.7, 0.6, "Combining the 2026–2028 Three-Year Plan with live progress data",
             size=14, italic=True, color=WHITE)
    _textbox(slide, 0.8, 6.5, 11.7, 0.4, "Workshop facilitation deck · generated from the Finance App strategic_plan dataset",
             size=10, italic=True, color=WHITE)


def build_agenda(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Workshop Agenda", subtitle="A working session, not a status report. Come ready to commit.")
    agenda = [
        ("1", "Context: Mission, Vision, Values",                "5 min"),
        ("2", "The 3-Year Plan: Where we stand on the 4 Strategic Pillars", "10 min"),
        ("3", "2026 Scorecard: 8 Working Pillars with live status",        "15 min"),
        ("4", "Deep dive by pillar — Financial, Security, Technology first", "50 min"),
        ("5", "Risks, roadblocks and dependencies",              "20 min"),
        ("6", "Breakout: Owners finalize Q2–Q4 commitments",     "30 min"),
        ("7", "Consolidation & read-out",                        "15 min"),
        ("8", "2027 Wave 3 preview",                             "10 min"),
        ("9", "Decisions, action items, close",                  "15 min"),
    ]
    top = 1.2
    for idx, title, duration in agenda:
        _chip(slide, 0.8, top, 0.55, 0.45, idx, fill=AMBER)
        _textbox(slide, 1.5, top - 0.03, 9.0, 0.5, title, size=14, bold=True)
        _textbox(slide, 10.6, top - 0.03, 2.0, 0.5, duration, size=12, italic=True, color=GRAY, align=PP_ALIGN.RIGHT)
        top += 0.55
    _footer(slide)


def build_mission_vision_values(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Mission · Vision · Values")

    mission = (
        "To deliver superior value to our customers by looking at their short- "
        "and long-term supply chain requirements, designing logistics solutions "
        "that best fit their needs through a performance-driven culture built "
        "on operational excellence, continuous improvement, and commitment to "
        "quality, customer satisfaction and employee safety."
    )
    vision = (
        "To become a business partner that helps clients build world-class "
        "logistics and supply chain solutions that are competitive, sustainable "
        "and cost effective. End-to-end fulfillment and 5PL services for B2C "
        "and B2B operations, integrated with all major sales and logistics channels."
    )
    values = ["Integrity", "Commitment", "Creativity", "Empower others"]

    # Mission card
    _card(slide, 0.5, 1.2, 6.1, 2.6, border=BLUE)
    _textbox(slide, 0.7, 1.35, 5.8, 0.45, "MISSION", size=12, bold=True, color=BLUE)
    _textbox(slide, 0.7, 1.85, 5.8, 1.8, mission, size=11, color=BLACK)

    # Vision card
    _card(slide, 6.7, 1.2, 6.1, 2.6, border=PURPLE)
    _textbox(slide, 6.9, 1.35, 5.8, 0.45, "VISION", size=12, bold=True, color=PURPLE)
    _textbox(slide, 6.9, 1.85, 5.8, 1.8, vision, size=11, color=BLACK)

    # Values
    _textbox(slide, 0.5, 4.1, 12.3, 0.4, "CORE VALUES", size=12, bold=True, color=NAVY)
    left = 0.5
    for v in values:
        _chip(slide, left, 4.55, 2.9, 0.8, v, fill=NAVY, size=16, bold=True)
        left += 3.1

    _textbox(slide, 0.5, 5.7, 12.3, 0.4,
             "Every decision today should trace back to these. When the plan clashes with values, values win.",
             size=11, italic=True, color=GRAY)
    _footer(slide)


def build_four_pillars(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Four Strategic Pillars (Long-Term Identity)",
                   subtitle="The business we are becoming — framing for every initiative")

    pillars = [
        ("Strong 4PL", "Multi-Site & Multi-Country Presence", GREEN),
        ("Technology Solutions", "for Electronics, Telco & Computer Industry", PURPLE),
        ("Strong WW Transportation", "Integrated carrier network & GPS visibility", BLUE),
        ("Asset-Based Warehousing", "& Fulfillment Organization", AMBER),
    ]
    positions = [(0.5, 1.3), (6.9, 1.3), (0.5, 4.2), (6.9, 4.2)]
    for (heading, sub, color), (x, y) in zip(pillars, positions):
        _card(slide, x, y, 6.0, 2.6, border=color)
        _card(slide, x, y, 0.15, 2.6, fill=color)
        _textbox(slide, x + 0.35, y + 0.25, 5.5, 0.7, heading,
                 size=20, bold=True, color=color)
        _textbox(slide, x + 0.35, y + 1.0, 5.5, 1.5, sub, size=13, color=BLACK)
    _footer(slide)


def build_three_year_timeline(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Three-Year Plan · Waves 2025 → 2026 → 2027")

    # Three columns
    waves = [
        ("WAVE 1 · 2025 (delivered)", GREEN, [
            "ISO 9001 QHE México certified",
            "AIO transport + Lykes MIA partnerships live",
            "Security protocols + control center in operation",
            "Group strategy, goals and PM evaluation rolled out",
            "Round Rock office + Mexico warehouse opened",
            "Customer portal, feedback and real-time insights launched",
        ]),
        ("WAVE 2 · 2026 (executing now)", AMBER, [
            "AI-first operations, finance and admin platforms",
            "Customer and quality dashboards with SLAs by LOB",
            "C-TPAT certification for TMS",
            "LATAM presence (Costa Rica, Honduras, Argentina)",
            "Non-DELL volumes +25%, transportation costs -5%",
            "Solar panels for WHs + carbon footprint tracking",
        ]),
        ("WAVE 3 · 2027 (planning)", BLUE, [
            "ISO 27001 information security certification",
            "Single data lake: WITS/YMS/WMS consolidated",
            "AI predictive analytics in production",
            "Int’l revenue ≥ 25% of total revenue",
            "Hybrid last-mile vehicles, recycling program",
            "Annual satisfaction survey + recognition program",
        ]),
    ]
    xs = [0.3, 4.78, 9.26]
    for (title, color, items), x in zip(waves, xs):
        _card(slide, x, 1.2, 3.85, 5.7, border=color)
        _card(slide, x, 1.2, 3.85, 0.55, fill=color)
        _textbox(slide, x + 0.15, 1.27, 3.6, 0.45, title,
                 size=12, bold=True, color=WHITE, anchor=MSO_ANCHOR.MIDDLE)
        _bullets_box(slide, x + 0.2, 1.9, 3.55, 4.9, items, size=11)
    _footer(slide)


def _pillar_card(slide, x, y, w, h, pillar, pillar_data):
    initiatives = pillar_data.get("initiatives", [])
    metrics = pillar_data.get("metrics", [])
    weight = pillar_data.get("weight", 0)
    total = len(metrics)
    completed = sum(1 for m in metrics if m.get("status") == "completed")
    in_progress = sum(1 for m in metrics if m.get("status") in ("in_progress", "in-progress"))
    pending = sum(1 for m in metrics if m.get("status") == "pending")
    pct = int(round(completed / total * 100)) if total else 0

    _card(slide, x, y, w, h, border=pillar["color"])
    _card(slide, x, y, w, 0.6, fill=pillar["color"])
    _textbox(slide, x + 0.15, y + 0.08, w - 0.3, 0.45,
             f"{pillar['icon']} {pillar['name']}", size=13, bold=True, color=WHITE,
             anchor=MSO_ANCHOR.MIDDLE)
    _textbox(slide, x + w - 1.6, y + 0.08, 1.4, 0.45,
             f"Weight {weight}%", size=10, bold=True, color=WHITE,
             align=PP_ALIGN.RIGHT, anchor=MSO_ANCHOR.MIDDLE)

    # Stats row
    sy = y + 0.75
    _textbox(slide, x + 0.15, sy, 1.8, 0.3, f"{pct}% complete", size=11, bold=True,
             color=(GREEN if pct >= 70 else AMBER if pct >= 30 else RED))
    _textbox(slide, x + 0.15, sy + 0.3, w - 0.3, 0.3,
             f"{completed} done · {in_progress} in progress · {pending} pending  ({total} metrics)",
             size=9, color=GRAY)

    # Top initiatives (max 4)
    _textbox(slide, x + 0.15, sy + 0.7, w - 0.3, 0.3, "Key initiatives",
             size=9, bold=True, color=GRAY)
    inits = [i.get("text", "")[:95] for i in initiatives[:4]]
    _bullets_box(slide, x + 0.25, sy + 1.0, w - 0.35, h - 1.6, inits, size=9)


def build_eight_pillars_overview(prs, plan_2026):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "2026 Scorecard · 8 Working Pillars",
                   subtitle="Live status from the Finance App · this is the ground-truth snapshot")

    # Compute overall
    total_metrics = 0
    total_done = 0
    total_prog = 0
    for p in PILLARS:
        pd_ = plan_2026.get(p["id"], {})
        for m in pd_.get("metrics", []):
            total_metrics += 1
            if m.get("status") == "completed": total_done += 1
            elif m.get("status") in ("in_progress", "in-progress"): total_prog += 1
    overall = int(round(total_done / total_metrics * 100)) if total_metrics else 0

    # Summary strip
    _card(slide, 0.4, 1.2, 12.6, 0.7, fill=LIGHT)
    summary = (
        f"Total metrics: {total_metrics}   ·   "
        f"Completed: {total_done} ({overall}%)   ·   "
        f"In progress: {total_prog}   ·   "
        f"Pending: {total_metrics - total_done - total_prog}"
    )
    _textbox(slide, 0.55, 1.3, 12.3, 0.5, summary, size=12, bold=True, color=NAVY,
             anchor=MSO_ANCHOR.MIDDLE)

    # Grid of 4 cards across, 2 rows
    card_w = 3.05
    card_h = 2.55
    gap = 0.1
    for idx, pillar in enumerate(PILLARS):
        row = idx // 4
        col = idx % 4
        x = 0.4 + col * (card_w + gap)
        y = 2.05 + row * (card_h + gap)
        _pillar_card(slide, x, y, card_w, card_h, pillar, plan_2026.get(pillar["id"], {}))
    _footer(slide)


def build_pillar_deep_dive(prs, pillar, pillar_data):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    total = len(pillar_data.get("metrics", []))
    completed = sum(1 for m in pillar_data.get("metrics", []) if m.get("status") == "completed")
    pct = int(round(completed / total * 100)) if total else 0
    subtitle = (f"Weight {pillar_data.get('weight', 0)}% of overall plan · "
                f"{completed}/{total} metrics complete ({pct}%)")
    _add_title_bar(slide, f"{pillar['icon']} {pillar['name']}", color=pillar["color"], subtitle=subtitle)

    # Initiatives panel (left)
    _card(slide, 0.4, 1.2, 6.25, 5.6, border=pillar["color"])
    _textbox(slide, 0.55, 1.3, 6.0, 0.45, "INITIATIVES (what we said we'd do)",
             size=11, bold=True, color=pillar["color"])

    init_tb = slide.shapes.add_textbox(Inches(0.55), Inches(1.8), Inches(6.0), Inches(4.9))
    itf = init_tb.text_frame; itf.word_wrap = True
    inits = pillar_data.get("initiatives", [])
    for i, item in enumerate(inits):
        p = itf.paragraphs[0] if i == 0 else itf.add_paragraph()
        p.line_spacing = 1.15
        r = p.add_run()
        dept = item.get("department", "")
        text = item.get("text", "")
        r.text = f"• {text}"
        r.font.size = Pt(11); r.font.color.rgb = BLACK
        if dept:
            r2 = p.add_run(); r2.text = f"  [{dept}]"
            r2.font.size = Pt(9); r2.font.italic = True; r2.font.color.rgb = GRAY

    # Metrics panel (right)
    _card(slide, 6.9, 1.2, 6.05, 5.6, border=pillar["color"])
    _textbox(slide, 7.05, 1.3, 5.8, 0.45, "METRICS (how we measure progress)",
             size=11, bold=True, color=pillar["color"])

    # Table-like layout for metrics
    met_y = 1.85
    for m in pillar_data.get("metrics", []):
        status = m.get("status", "pending")
        color = STATUS_COLORS.get(status, RED)
        label = STATUS_LABELS.get(status, "Pending")
        _chip(slide, 7.05, met_y, 1.15, 0.3, label, fill=color, size=9)
        _textbox(slide, 8.3, met_y - 0.02, 3.4, 0.35, m.get("name", "")[:85], size=10, color=BLACK)
        target = m.get("target", "")
        if target:
            _textbox(slide, 11.8, met_y - 0.02, 1.1, 0.35, target, size=10, bold=True,
                     color=NAVY, align=PP_ALIGN.RIGHT)
        met_y += 0.45
        if met_y > 6.5:
            break

    _footer(slide)


def build_pillar_discussion(prs, pillar, pillar_data):
    """A second slide per pillar: workshop discussion prompts + risks."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, f"Discussion · {pillar['name']}", color=pillar["color"],
                   subtitle="Questions to answer as a team before leaving the room")

    # Left: discussion questions
    _textbox(slide, 0.4, 1.2, 12.5, 0.4, "🗣  Discussion questions",
             size=14, bold=True, color=pillar["color"])
    questions = [
        "What specifically blocks each pending metric? Capacity, budget, dependency, decision?",
        "Which in-progress items will realistically close by end of Q3 vs slip to Q4?",
        "Who owns each metric in name and who owns it in practice — is that the same person?",
        "What cross-functional handoffs are missing?",
        "What assumptions behind these metrics are no longer true?",
    ]
    _bullets_box(slide, 0.6, 1.65, 12.0, 2.4, questions, size=12)

    # Right/bottom: risks + commitments table
    _textbox(slide, 0.4, 4.1, 12.5, 0.4, "⚠️  Top risks to record during the discussion",
             size=14, bold=True, color=RED)
    risks_hint = [
        "Dependency on external vendors (AI providers, DELL modernization, carrier partners).",
        "Resource contention across IT, Operations, Security teams.",
        "Data quality gaps that block the analytics / dashboard deliverables.",
        "Regulatory/certification timing (C-TPAT, ISO, OSHA).",
    ]
    _bullets_box(slide, 0.6, 4.55, 12.0, 1.5, risks_hint, size=12)

    _textbox(slide, 0.4, 6.2, 12.5, 0.4, "✍️  Commitment to record",
             size=14, bold=True, color=GREEN)
    _textbox(slide, 0.6, 6.6, 12.3, 0.45,
             "Owner:  ____________________    Revised target:  ____________________    First checkpoint:  ____________________",
             size=11, color=BLACK)
    _footer(slide)


def build_financial_focus(prs, plan_2026):
    """Deep dive on Financial — 40% weight so it gets its own commercial/financial page."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Financial Performance · 40% of the Plan", color=AMBER,
                   subtitle="If this pillar slips, the overall plan slips. Full stop.")

    fd = plan_2026.get("financial", {})

    _textbox(slide, 0.4, 1.2, 12.5, 0.4, "Top-line commitments", size=14, bold=True, color=NAVY)
    lines = [
        ("Total revenue", "$20 M", RED, "Pending"),
        ("Net margin uplift", "+15% (≈ $3 M)", AMBER, "In Progress"),
        ("Cash conversion cycle", "+20%", AMBER, "In Progress"),
        ("Landstar revenue", "$4 M", RED, "Pending"),
        ("New business captured", "$1 M", RED, "Pending"),
        ("Red files / sanctions", "−80%", RED, "Pending"),
        ("LOB P&L finance platform", "EOM Oct", RED, "Pending"),
    ]
    y = 1.75
    for label, target, color, status in lines:
        _card(slide, 0.4, y, 12.5, 0.48, fill=LIGHT)
        _textbox(slide, 0.6, y + 0.05, 6.5, 0.4, label, size=12, bold=True, color=BLACK, anchor=MSO_ANCHOR.MIDDLE)
        _textbox(slide, 7.2, y + 0.05, 3.5, 0.4, f"Target: {target}", size=12, color=NAVY, anchor=MSO_ANCHOR.MIDDLE)
        _chip(slide, 11.0, y + 0.05, 1.8, 0.38, status, fill=color, size=10)
        y += 0.55

    _textbox(slide, 0.4, 5.7, 12.5, 0.4, "💡 Workshop prompt", size=12, bold=True, color=GREEN)
    _textbox(slide, 0.4, 6.1, 12.5, 0.8,
             "Pick the three levers — among revenue, margin, new business and cash cycle — that we will "
             "defend first. The rest become secondary. Record the owner and a 30-day checkpoint for each.",
             size=11, italic=True, color=BLACK)
    _footer(slide)


def build_breakout(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Breakout Working Session · 30 minutes",
                   subtitle="Split the room into pillar teams. Every pending metric needs an owner and a date before we reconvene.")

    _textbox(slide, 0.4, 1.2, 12.5, 0.4, "Team formation", size=14, bold=True, color=NAVY)
    teams = [
        "Team A — Financial Performance + Sales + FFWD",
        "Team B — Technology & Innovation + IT",
        "Team C — Security & Compliance + Traffic + Warehouse",
        "Team D — Process Standardization + Customer Experience + Partners",
        "Team E — Employee Engagement + Sustainability",
    ]
    _bullets_box(slide, 0.6, 1.7, 12.0, 2.0, teams, size=12)

    _textbox(slide, 0.4, 3.9, 12.5, 0.4, "Breakout deliverable per pending metric",
             size=14, bold=True, color=PURPLE)
    deliverable = [
        "Single named owner (one throat to choke).",
        "Confidence level (Green / Amber / Red) that the Q4 target is still achievable.",
        "Critical dependency flagged (another team, a vendor, a budget decision).",
        "One specific ask from the leadership team to unblock it.",
        "First measurable checkpoint within 30 days.",
    ]
    _bullets_box(slide, 0.6, 4.4, 12.0, 2.2, deliverable, size=12)

    _textbox(slide, 0.4, 6.7, 12.5, 0.4,
             "Time check: 3 min intros · 20 min working · 7 min sync the punch list before read-out.",
             size=11, italic=True, color=GRAY)
    _footer(slide)


def build_action_items(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Action Items & Decisions · Read-out Template",
                   subtitle="This is what we record and what leadership will review in 30 days.")

    # Table header
    headers = ["#", "Pillar", "Commitment / Decision", "Owner", "Due", "Status"]
    widths  = [0.5, 2.0, 5.2, 1.8, 1.5, 1.3]
    x = 0.4
    _card(slide, 0.4, 1.2, 12.3, 0.5, fill=NAVY)
    cx = x
    for h, w in zip(headers, widths):
        _textbox(slide, cx + 0.1, 1.25, w - 0.1, 0.4, h, size=11, bold=True, color=WHITE,
                 anchor=MSO_ANCHOR.MIDDLE)
        cx += w

    # Empty rows (fill in live)
    for i in range(9):
        y = 1.75 + i * 0.5
        _card(slide, 0.4, y, 12.3, 0.48, fill=LIGHT if i % 2 == 0 else WHITE, border=GRAY)
        cx = x
        for j, w in enumerate(widths):
            if j == 0:
                _textbox(slide, cx + 0.1, y + 0.05, w - 0.1, 0.4, str(i + 1),
                         size=10, color=GRAY, anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
            cx += w

    _footer(slide)


def build_next_checkpoints(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Cadence to Protect the Plan",
                   subtitle="No plan survives without rhythm. These are the touch points locked in from today.")

    items = [
        ("Weekly pillar stand-ups", "Pillar owner leads · 20 min · blockers and this-week deliverables"),
        ("Monthly scorecard review", "Finance App General Dashboard — progress bars, variance alerts, overdue metrics"),
        ("Quarterly leadership review", "Formal re-scoring of every pillar and weight adjustment if context changed"),
        ("Semester workshop", "Two refresh sessions per year mirroring today's format"),
        ("Annual strategic plan refresh", "Feb 2027: build Wave 3 (2027) from this plan's outcomes, confirm 2028 Wave"),
    ]
    top = 1.2
    for title, desc in items:
        _card(slide, 0.4, top, 12.5, 0.9, fill=LIGHT)
        _card(slide, 0.4, top, 0.15, 0.9, fill=NAVY)
        _textbox(slide, 0.65, top + 0.08, 12.1, 0.4, title, size=13, bold=True, color=NAVY)
        _textbox(slide, 0.65, top + 0.48, 12.1, 0.4, desc, size=11, color=BLACK)
        top += 1.0
    _footer(slide)


def build_closing(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid(); slide.background.fill.fore_color.rgb = NAVY

    _textbox(slide, 0.8, 2.6, 11.7, 1.2, "Plans don't execute themselves.",
             size=40, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    _textbox(slide, 0.8, 4.0, 11.7, 0.8, "Owners do. Commit out loud.",
             size=22, italic=True, color=WHITE, align=PP_ALIGN.CENTER)
    _card(slide, 4.65, 5.2, 4.0, 0.08, fill=AMBER)
    _textbox(slide, 0.8, 5.6, 11.7, 0.5,
             "Thank you. See you at the 30-day checkpoint.",
             size=16, color=WHITE, align=PP_ALIGN.CENTER)


# ─── Main ───────────────────────────────────────────────────────────────────

def main():
    db.init_db()
    plan = db.get_kv("strategic_plan") or {}
    plan_2026 = plan.get("2026", {}) or {}

    # Start from 16:9 blank
    prs = Presentation()
    prs.slide_width  = Inches(13.33)
    prs.slide_height = Inches(7.5)

    build_cover(prs)
    build_agenda(prs)
    build_mission_vision_values(prs)
    build_four_pillars(prs)
    build_three_year_timeline(prs)
    build_eight_pillars_overview(prs, plan_2026)

    # Order deep-dives by weight (Financial 40%, Tech 15%, Security 15%, Process 10%, Customer 10%, Partners 5%, Employees 4%, Sustain 1%)
    build_financial_focus(prs, plan_2026)
    for pid in ["financial", "technology", "security", "process", "customer", "partners", "employees", "sustainability"]:
        pillar = next(p for p in PILLARS if p["id"] == pid)
        pd_ = plan_2026.get(pid, {})
        build_pillar_deep_dive(prs, pillar, pd_)
        build_pillar_discussion(prs, pillar, pd_)

    build_breakout(prs)
    build_action_items(prs)
    build_next_checkpoints(prs)
    build_closing(prs)

    out = Path.home() / "Desktop" / "TMS Finance App" / "TMS_Strategic_Plan_2026_Workshop.pptx"
    prs.save(str(out))
    print(f"Workshop deck generated: {out}")
    print(f"Slides: {len(prs.slides)}")


if __name__ == "__main__":
    main()
