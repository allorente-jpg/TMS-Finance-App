#!/usr/bin/env python3
"""Generate the Area Heads Goals presentation with consolidated ownership.

Consolidation rules (from leadership decision 2026-04-25):
  • Alejandro Llorente — CFO & GM
        ← his own goals + Patricia Duarte + Taly McClain
  • Carlos Pacheco — IT Director
        ← his own goals (cybersecurity-themed leak to Gilbert)
  • Gilbert Garcia — Security & Compliance Director  (NEW role)
        ← every security/compliance/audit/ISO/C-TPAT/OEA/OSHA goal, from any
          source, regardless of who originally owned it
  • Alejandro Quintanar — Operations Director  (NEW role)
        ← Samantha Cavana + Yuri + Monica Leon
  • Fabian Hoyos — Traffic Director
        ← his own goals + every traffic / customs / carrier / SLA / red-file
          goal from any source

Output:  ~/Desktop/TMS Finance App/Area_Heads_Goals_2026.pptx
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR


GOALS_ROOT = Path("/Users/alejandrollorente/Desktop/TMS Finance App/Goals/Goals 2025")
OUT_PATH   = Path.home() / "Desktop" / "TMS Finance App" / "Area_Heads_Goals_2026.pptx"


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


# ─── Source workbooks (where goal rows physically live) ─────────────────────
# (path, sheet_name_or_None, original_owner_label)
SOURCES = [
    (GOALS_ROOT / "Goals Traffic and Finance" / "Goals Finance Result 2025.xlsx",
        "ALEJANDRO LLORENTE", "Alejandro Llorente"),
    (GOALS_ROOT / "Goals Traffic and Finance" / "Goals Finance Result 2025.xlsx",
        "Patricia Duarte",    "Patricia Duarte"),
    (GOALS_ROOT / "Goals Traffic and Finance" / "Goals Finance Result 2025.xlsx",
        "TALY MCCLAIN",       "Taly McClain"),
    (GOALS_ROOT / "Goals IT" / "IT_Goals 2025 -vf.xlsx",
        "Carlos Pacheco",     "Carlos Pacheco"),
    (GOALS_ROOT / "Goals FFWD Monica" / "Goals 2025 FFWD_ml.xlsx",
        None,                 "Monica Leon"),
    (GOALS_ROOT / "Goals Team Alex" / "Yuri Goals.xlsx",
        None,                 "Yuri"),
    (GOALS_ROOT / "Goals Austin WH" / "Austin Warehouse Goals 2025.xlsx",
        "Samantha Cavana",    "Samantha Cavana"),
    (GOALS_ROOT / "Goals Traffic and Finance" / "Traffic Goals Result 2025.xlsx",
        "FABIAN HOYOS",       "Fabian Hoyos"),
]


# ─── Goal classifier (theme detection) ──────────────────────────────────────
SECURITY_KEYWORDS = [
    "c-tpat", "ctpat", "oea", "iso 9001", "iso 27", "iso 2701", "iso 17712",
    "osha", "5s standard", "compliance", "audit",
    "cybersecurity", "cyber security", "ciberseguridad",
    "security policy", "security platform", "security plan",
    "security protocol", "security audit", "control center",
    "applicable oea", "applicable principles", "data protection", "isms",
    "incident response", "regulatory", "certificate tms", "certificate qhe",
    "iso ", "audit compliance", "applicable osha", "compliance management",
]

TRAFFIC_KEYWORDS = [
    "traffic", "transportation rate", "transportation cost",
    "carrier", "carriers", "lane", "lanes",
    "red file", "red files", "sanction", "sanctions", "customs",
    "logistics security entit", "logistics security entity",
    "otr ", "in transit", "in-transit",
    "incidents during transit", "transit incident", "transit",
    "carrier safety", "sla", "carrier's", "manifest",
    "gps", "trailer", "fleet", "freight", "shipment route",
    "rate negotiation", "renegotiate transportation",
]

# Words that, when matched alongside a security/traffic keyword, force
# classification back to "other". Examples: "warehouse safety" should not be
# tagged as security; "shipments" alone should not be traffic.
NEUTRAL_OVERRIDES = ["warehouse safety", "warehouse 5s"]


def classify(desc: str) -> str:
    d = desc.lower()
    if any(n in d for n in NEUTRAL_OVERRIDES):
        return "other"
    if any(kw in d for kw in SECURITY_KEYWORDS):
        return "security"
    if any(kw in d for kw in TRAFFIC_KEYWORDS):
        return "traffic"
    return "other"


# ─── Consolidation map (non-themed goals route by their original owner) ────
ORIGINAL_TO_HEAD = {
    "Alejandro Llorente": "Alejandro Llorente",
    "Patricia Duarte":    "Alejandro Llorente",
    "Taly McClain":       "Alejandro Llorente",
    "Carlos Pacheco":     "Carlos Pacheco",
    "Monica Leon":        "Alejandro Quintanar",
    "Yuri":               "Alejandro Quintanar",
    "Samantha Cavana":    "Alejandro Quintanar",
    "Fabian Hoyos":       "Fabian Hoyos",
}


# ─── Area heads roster (for slide rendering metadata) ───────────────────────
HEADS = [
    {"name": "Alejandro Llorente",   "role": "CFO & General Manager",
     "scope": "Finance · Strategy · Group leadership",
     "color": NAVY,   "icon": "👔",
     "received_from": ["His own", "Patricia Duarte", "Taly McClain"]},
    {"name": "Carlos Pacheco",       "role": "IT Director",
     "scope": "Systems, AI platform, data infrastructure",
     "color": PURPLE, "icon": "💻",
     "received_from": ["His own (security goals route to Gilbert)"]},
    {"name": "Gilbert Garcia",       "role": "Security & Compliance Director",
     "scope": "C-TPAT · OEA · ISO · OSHA · Cybersecurity",
     "color": RED,    "icon": "🔒",
     "received_from": ["Security & Compliance themed goals from any source"]},
    {"name": "Alejandro Quintanar",  "role": "Operations Director",
     "scope": "Warehouse + Operations + FFWD",
     "color": GREEN,  "icon": "📦",
     "received_from": ["Samantha Cavana", "Yuri", "Monica Leon"]},
    {"name": "Fabian Hoyos",         "role": "Traffic Director",
     "scope": "Traffic · Customs · Carrier compliance",
     "color": AMBER,  "icon": "🚚",
     "received_from": ["His own", "Traffic & customs-compliance goals from any source"]},
]


# ─── Goal parser (handles 12-col standard + 24-col FFWD layouts) ────────────

def _to_float(val):
    try:
        if val is None: return None
        if isinstance(val, str):
            s = val.replace("$", "").replace(",", "").strip()
            if s.endswith("%"):
                return float(s[:-1]) / 100.0
            return float(s)
        f = float(val)
        if pd.isna(f): return None
        return f
    except Exception:
        return None


def _fmt_target(val) -> str:
    if val is None or (isinstance(val, float) and pd.isna(val)): return "—"
    if isinstance(val, str): return val.strip()
    f = float(val)
    if 0 < f <= 1.5: return f"{f * 100:.1f}%"
    if abs(f) >= 1000: return f"{f:,.0f}"
    return f"{f:.2f}"


def parse_goals_sheet(path: Path, sheet_name, owner: str) -> list[dict]:
    if not path.exists():
        return []
    try:
        sheet_arg = 0 if sheet_name is None else sheet_name
        df = pd.read_excel(path, sheet_name=sheet_arg, header=None)
    except Exception as exc:
        print(f"⚠️  Could not read {path.name} / {sheet_name}: {exc}")
        return []

    n_cols = df.shape[1]
    if n_cols >= 24:
        target_col, ytd_col, score_col = 8, 23, None
    else:
        target_col, ytd_col, score_col = 6, 10, 11

    goals: list[dict] = []
    for r in range(5, len(df)):
        row = df.iloc[r]
        if len(row) < max(filter(None, [3, 5, target_col, ytd_col, score_col or 0])) + 1:
            continue
        desc = row.iloc[3]
        if not isinstance(desc, str) or not desc.strip(): continue
        weight = _to_float(row.iloc[5])
        if weight is None: continue
        target = row.iloc[target_col]
        ytd    = row.iloc[ytd_col]
        ach    = _to_float(row.iloc[score_col]) if score_col is not None else _to_float(row.iloc[ytd_col])
        goals.append({
            "description":    desc.strip(),
            "weight":         weight,
            "target":         _fmt_target(target),
            "ytd":            _fmt_target(ytd),
            "achievement":    ach,
            "original_owner": owner,
            "source_file":    path.name,
            "source_sheet":   sheet_name or "(only sheet)",
        })
    return goals


def consolidate(all_goals: list[dict]) -> dict[str, list[dict]]:
    """Apply theme classification + original-owner mapping. Dedupe by description
    within each area head's bucket so universal goals appear once each."""
    buckets: dict[str, list[dict]] = {h["name"]: [] for h in HEADS}

    for goal in all_goals:
        cls   = classify(goal["description"])
        owner = goal["original_owner"]

        if cls == "security":
            target_head = "Gilbert Garcia"
        elif cls == "traffic":
            target_head = "Fabian Hoyos"
        else:
            target_head = ORIGINAL_TO_HEAD.get(owner, owner)

        if target_head in buckets:
            buckets[target_head].append(goal)

    # Dedupe by description within each bucket; keep highest-weight occurrence.
    deduped: dict[str, list[dict]] = {}
    for head_name, goals in buckets.items():
        by_desc: dict[str, dict] = {}
        for g in goals:
            key = g["description"].strip().lower()
            if key not in by_desc or (g.get("weight") or 0) > (by_desc[key].get("weight") or 0):
                by_desc[key] = g
        deduped[head_name] = list(by_desc.values())

    # Sort each bucket: universal goals first (by description match), then
    # by weight descending.
    UNIVERSAL = [
        "increase annual revenue",
        "improve net profit margin",
        "ensure 100% employees have",
    ]
    def _sort_key(g):
        d = g["description"].lower()
        for i, kw in enumerate(UNIVERSAL):
            if kw in d:
                return (0, i, -1 * (g.get("weight") or 0))
        return (1, 0, -1 * (g.get("weight") or 0))
    for head_name in deduped:
        deduped[head_name].sort(key=_sort_key)
    return deduped


# ─── Slide helpers ──────────────────────────────────────────────────────────

def _add_title_bar(slide, title_text, color=NAVY, subtitle=None):
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,
        Inches(0), Inches(0), Inches(13.33), Inches(0.95))
    bar.fill.solid(); bar.fill.fore_color.rgb = color
    bar.line.fill.background()
    tf = bar.text_frame
    tf.margin_left = Inches(0.4); tf.margin_right = Inches(0.4)
    tf.margin_top = Inches(0.15); tf.margin_bottom = Inches(0.05)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.word_wrap = True
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.LEFT
    r = p.add_run(); r.text = title_text
    r.font.size = Pt(24); r.font.bold = True; r.font.color.rgb = WHITE
    if subtitle:
        p2 = tf.add_paragraph(); p2.alignment = PP_ALIGN.LEFT
        r2 = p2.add_run(); r2.text = subtitle
        r2.font.size = Pt(11); r2.font.italic = True; r2.font.color.rgb = WHITE


def _textbox(slide, left, top, width, height, text, *, size=14, bold=False,
             color=BLACK, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, italic=False):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame; tf.word_wrap = True; tf.vertical_anchor = anchor
    p = tf.paragraphs[0]; p.alignment = align
    r = p.add_run(); r.text = text
    r.font.size = Pt(size); r.font.bold = bold; r.font.italic = italic; r.font.color.rgb = color
    return tb


def _bullets(slide, left, top, width, height, items, *, size=12, color=BLACK):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame; tf.word_wrap = True
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing = 1.15
        r = p.add_run(); r.text = f"• {item}"
        r.font.size = Pt(size); r.font.color.rgb = color


def _chip(slide, left, top, width, height, text, *, fill=BLUE, font_color=WHITE,
          size=10, bold=True):
    s = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,
        Inches(left), Inches(top), Inches(width), Inches(height))
    s.fill.solid(); s.fill.fore_color.rgb = fill
    s.line.fill.background()
    tf = s.text_frame; tf.margin_top = Inches(0.02); tf.margin_bottom = Inches(0.02)
    tf.margin_left = Inches(0.05); tf.margin_right = Inches(0.05)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE; tf.word_wrap = True
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER
    r = p.add_run(); r.text = text
    r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = font_color


def _card(slide, left, top, width, height, *, fill=WHITE, border=None):
    s = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,
        Inches(left), Inches(top), Inches(width), Inches(height))
    s.fill.solid(); s.fill.fore_color.rgb = fill
    if border is not None:
        s.line.color.rgb = border; s.line.width = Pt(1.25)
    else:
        s.line.fill.background()
    s.shadow.inherit = False
    return s


def _footer(slide, text="TMS-LP & QHE Logistics · Goals by Area Head · 2026"):
    _textbox(slide, 0.3, 7.15, 13.0, 0.3, text, size=9, color=GRAY, italic=True)


def _achievement_color(pct, weight):
    if pct is None or weight <= 0: return GRAY
    ratio = pct / weight
    if ratio >= 0.9: return GREEN
    if ratio >= 0.5: return AMBER
    return RED


# ─── Slide builders ─────────────────────────────────────────────────────────

def build_cover(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid(); slide.background.fill.fore_color.rgb = NAVY
    _card(slide, 0, 3.3, 13.33, 0.08, fill=AMBER)
    _textbox(slide, 0.8, 1.3, 11.7, 0.6, "TMS-LP & QHE Logistics",
             size=18, bold=True, italic=True, color=WHITE)
    _textbox(slide, 0.8, 1.9, 11.7, 1.1, "Goals by Area Head — 2026",
             size=42, bold=True, color=WHITE)
    _textbox(slide, 0.8, 3.5, 11.7, 0.6, "Consolidated leadership scorecard",
             size=18, color=WHITE)
    _textbox(slide, 0.8, 5.0, 11.7, 0.6,
             "Goals re-routed to: Alejandro Llorente · Carlos Pacheco · Gilbert Garcia · Alejandro Quintanar · Fabian Hoyos",
             size=14, italic=True, color=WHITE)
    _textbox(slide, 0.8, 6.7, 11.7, 0.4,
             "Sources: /Goals/Goals 2025/* — auto-generated from the Finance App",
             size=10, italic=True, color=WHITE)


def build_consolidation_rules(prs, buckets):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Consolidation Rules",
                   subtitle="How each goal was routed to its new owner")

    rules = [
        ("Alejandro Llorente · CFO & GM", NAVY,
         "His own goals + Patricia Duarte + Taly McClain  "
         "(security/compliance items removed → Gilbert · traffic items removed → Fabian)"),
        ("Carlos Pacheco · IT Director", PURPLE,
         "Original IT goals retained, except cybersecurity audits → Gilbert"),
        ("Gilbert Garcia · Security & Compliance Director", RED,
         "Pulled from every workbook: C-TPAT, OEA, ISO, OSHA, cybersecurity, "
         "security policy/platform/audit, compliance management"),
        ("Alejandro Quintanar · Operations Director", GREEN,
         "Samantha Cavana (Warehouse) + Yuri (Operations) + Monica Leon (FFWD), "
         "minus traffic-flavored goals which moved to Fabian"),
        ("Fabian Hoyos · Traffic Director", AMBER,
         "His own goals + every traffic / carrier / customs / SLA / red-file "
         "goal pulled from any sheet"),
    ]
    y = 1.2
    for title, color, body in rules:
        _card(slide, 0.4, y, 12.55, 1.05, fill=LIGHT)
        _card(slide, 0.4, y, 0.18, 1.05, fill=color)
        _textbox(slide, 0.7, y + 0.1, 12.0, 0.4, title, size=14, bold=True, color=color)
        _textbox(slide, 0.7, y + 0.5, 12.0, 0.5, body, size=11, color=BLACK)
        # Goal count for this head if matched
        head_name = title.split(" ·")[0]
        if head_name in buckets:
            n = len(buckets[head_name])
            _chip(slide, 11.4, y + 0.1, 1.1, 0.4, f"{n} goals", fill=color, size=11)
        y += 1.1
    _footer(slide)


def build_leadership_map(prs, heads, buckets):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Leadership Map",
                   subtitle="Five area heads accountable for 2026 execution")

    cols = 5
    card_w = 2.43; card_h = 4.4
    gap = 0.1
    top0 = 1.2
    for idx, head in enumerate(heads):
        col = idx
        x = 0.4 + col * (card_w + gap)
        y = top0
        _card(slide, x, y, card_w, card_h, border=head["color"])
        _card(slide, x, y, card_w, 0.6, fill=head["color"])
        _textbox(slide, x + 0.1, y + 0.07, card_w - 0.2, 0.5,
                 f"{head['icon']} {head['name']}",
                 size=11, bold=True, color=WHITE, anchor=MSO_ANCHOR.MIDDLE,
                 align=PP_ALIGN.CENTER)
        _textbox(slide, x + 0.15, y + 0.75, card_w - 0.3, 0.5,
                 head["role"], size=11, bold=True, color=head["color"],
                 align=PP_ALIGN.CENTER)
        _textbox(slide, x + 0.15, y + 1.3, card_w - 0.3, 0.7,
                 head["scope"], size=9, italic=True, color=GRAY,
                 align=PP_ALIGN.CENTER)

        _textbox(slide, x + 0.15, y + 2.05, card_w - 0.3, 0.3,
                 "Receives goals from:", size=9, bold=True, color=NAVY)
        for i, src in enumerate(head["received_from"][:4]):
            _textbox(slide, x + 0.2, y + 2.4 + i * 0.3, card_w - 0.3, 0.28,
                     f"• {src}", size=9, color=BLACK)

        n = len(buckets.get(head["name"], []))
        _chip(slide, x + 0.2, y + card_h - 0.5, card_w - 0.4, 0.4,
              f"{n} consolidated goals", fill=head["color"], size=10)
    _footer(slide)


def build_head_slide(prs, head, goals):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide,
                   f"{head['icon']} {head['name']} — {head['role']}",
                   color=head["color"], subtitle=head["scope"])

    total_weight = sum(g["weight"] for g in goals)
    achieved = sum(g["achievement"] or 0 for g in goals)
    pct = int(round(achieved / total_weight * 100)) if total_weight else 0
    pct_color = GREEN if pct >= 90 else AMBER if pct >= 60 else RED

    _card(slide, 0.4, 1.15, 12.55, 0.6, fill=LIGHT)
    _textbox(slide, 0.55, 1.2, 9.0, 0.5,
             f"{len(goals)} goals · weights sum to {total_weight:.0%}",
             size=12, bold=True, color=NAVY, anchor=MSO_ANCHOR.MIDDLE)
    _chip(slide, 10.0, 1.2, 2.85, 0.45,
          f"YTD Achievement: {pct}%", fill=pct_color, size=11)

    headers = ["#", "Goal Description", "Weight", "Target", "YTD", "Score", "From"]
    widths  = [0.4, 6.4,                0.85,    1.25,    1.25,   0.7,    1.7]
    head_y = 1.85
    _card(slide, 0.4, head_y, 12.55, 0.4, fill=head["color"])
    cx = 0.4
    for h, w in zip(headers, widths):
        _textbox(slide, cx + 0.05, head_y, w - 0.05, 0.4, h,
                 size=10, bold=True, color=WHITE, anchor=MSO_ANCHOR.MIDDLE,
                 align=PP_ALIGN.LEFT if h in ("Goal Description", "From") else PP_ALIGN.CENTER)
        cx += w

    max_rows = 13
    rendered = goals[:max_rows]
    row_h = 0.36
    for i, g in enumerate(rendered):
        y = head_y + 0.4 + i * row_h
        bg = WHITE if i % 2 == 0 else LIGHT
        _card(slide, 0.4, y, 12.55, row_h, fill=bg)
        cx = 0.4

        _textbox(slide, cx + 0.05, y + 0.02, widths[0] - 0.05, row_h - 0.04,
                 str(i + 1), size=9, color=GRAY,
                 anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
        cx += widths[0]

        desc = g["description"]
        if len(desc) > 90: desc = desc[:87] + "…"
        _textbox(slide, cx + 0.05, y + 0.02, widths[1] - 0.05, row_h - 0.04,
                 desc, size=10, color=BLACK, anchor=MSO_ANCHOR.MIDDLE)
        cx += widths[1]

        _textbox(slide, cx + 0.05, y + 0.02, widths[2] - 0.05, row_h - 0.04,
                 f"{g['weight']:.0%}", size=10, color=NAVY, bold=True,
                 anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
        cx += widths[2]

        _textbox(slide, cx + 0.05, y + 0.02, widths[3] - 0.05, row_h - 0.04,
                 g["target"], size=10, color=BLACK,
                 anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
        cx += widths[3]

        _textbox(slide, cx + 0.05, y + 0.02, widths[4] - 0.05, row_h - 0.04,
                 g["ytd"], size=10, color=BLACK,
                 anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
        cx += widths[4]

        ach = g["achievement"]
        score_color = _achievement_color(ach, g["weight"])
        score_text = "—" if ach is None else f"{ach:.3f}"
        _chip(slide, cx + 0.05, y + 0.04, widths[5] - 0.1, row_h - 0.08,
              score_text, fill=score_color, size=9)
        cx += widths[5]

        # "From" column: original owner, italicized
        _textbox(slide, cx + 0.05, y + 0.02, widths[6] - 0.05, row_h - 0.04,
                 g.get("original_owner", "—"), size=9, italic=True, color=GRAY,
                 anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.LEFT)

    if len(goals) > max_rows:
        _textbox(slide, 0.4, head_y + 0.4 + max_rows * row_h + 0.05, 12.55, 0.3,
                 f"… {len(goals) - max_rows} additional goals captured (see source workbooks)",
                 size=9, italic=True, color=GRAY, align=PP_ALIGN.CENTER)

    _footer(slide,
            f"{head['name']}'s consolidated scorecard · sources merged: " +
            ", ".join(sorted({g['original_owner'] for g in goals})[:6]))


def build_company_wide(prs, buckets):
    """Roll-up the 3 universal company goals across every consolidated head."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "Company-Wide Goals · Cross-Team Roll-up",
                   subtitle="Universal goals every leader carries — averaged YTD across the 5 area heads")
    universal = [
        ("Increase annual revenue",        "Revenue growth",    AMBER),
        ("Improve net profit margin",      "Net margin uplift", GREEN),
        ("Ensure 100% employees have",     "100% goal coverage / PA", BLUE),
    ]
    y = 1.4
    for kw, label, color in universal:
        achs = []
        weight = None
        for goals in buckets.values():
            for g in goals:
                if kw.lower() in g["description"].lower():
                    if g["achievement"] is not None: achs.append(g["achievement"])
                    if weight is None: weight = g["weight"]
                    break

        _card(slide, 0.4, y, 12.55, 1.2, border=color)
        _textbox(slide, 0.6, y + 0.15, 7.5, 0.5, label,
                 size=18, bold=True, color=color)
        _textbox(slide, 0.6, y + 0.65, 7.5, 0.4,
                 f"Universal weight per leader: {weight:.0%}" if weight else "Universal weight: —",
                 size=11, italic=True, color=GRAY)
        if not achs:
            _chip(slide, 9.0, y + 0.35, 3.5, 0.5, "Not yet scored", fill=GRAY, size=12)
        else:
            avg = sum(achs) / len(achs)
            pct = (avg / weight * 100) if weight else 0
            tone = GREEN if pct >= 90 else AMBER if pct >= 60 else RED
            _chip(slide, 9.0, y + 0.20, 3.5, 0.4,
                  f"Avg achievement: {avg:.3f}", fill=NAVY, size=11)
            _chip(slide, 9.0, y + 0.65, 3.5, 0.4,
                  f"vs target: {pct:.0f}%   ·   n={len(achs)}",
                  fill=tone, size=11)
        y += 1.35

    _textbox(slide, 0.4, 6.4, 12.55, 0.5,
             "💡  These three goals dominate every area head's scorecard. "
             "If they slip, every individual scorecard slips with them.",
             size=11, italic=True, color=NAVY)
    _footer(slide)


def build_action_items(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    _add_title_bar(slide, "2026 Commitments per Area Head",
                   subtitle="Capture the top commitment, the date, and the unblocker for each leader")
    headers = ["#", "Area Head", "2026 Commitment", "Backup Owner", "Due", "Status"]
    widths  = [0.4, 2.2, 5.4, 2.0, 1.5, 1.4]
    head_y = 1.2
    _card(slide, 0.4, head_y, 12.9, 0.45, fill=NAVY)
    cx = 0.4
    for h, w in zip(headers, widths):
        _textbox(slide, cx + 0.08, head_y, w - 0.1, 0.45, h,
                 size=11, bold=True, color=WHITE,
                 anchor=MSO_ANCHOR.MIDDLE,
                 align=PP_ALIGN.LEFT if h in ("Area Head", "2026 Commitment") else PP_ALIGN.CENTER)
        cx += w
    for i, head in enumerate(HEADS):
        y = head_y + 0.45 + i * 0.7
        _card(slide, 0.4, y, 12.9, 0.7,
              fill=LIGHT if i % 2 == 0 else WHITE, border=GRAY)
        cx = 0.4
        _textbox(slide, cx + 0.05, y + 0.05, widths[0] - 0.05, 0.6,
                 str(i + 1), size=10, color=GRAY,
                 anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
        cx += widths[0]
        _textbox(slide, cx + 0.1, y + 0.08, widths[1] - 0.1, 0.3,
                 head["name"], size=11, bold=True, color=NAVY,
                 anchor=MSO_ANCHOR.TOP)
        _textbox(slide, cx + 0.1, y + 0.38, widths[1] - 0.1, 0.3,
                 head["role"], size=9, italic=True, color=GRAY,
                 anchor=MSO_ANCHOR.TOP)
    _footer(slide)


def build_closing(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid(); slide.background.fill.fore_color.rgb = NAVY
    _textbox(slide, 0.8, 2.4, 11.7, 1.2,
             "One name per goal.",
             size=44, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    _textbox(slide, 0.8, 3.7, 11.7, 1.0,
             "One throat to choke.",
             size=24, italic=True, color=WHITE, align=PP_ALIGN.CENTER)
    _card(slide, 4.65, 5.0, 4.0, 0.08, fill=AMBER)
    _textbox(slide, 0.8, 5.4, 11.7, 0.5,
             "If a goal lives on two slides, it doesn't really live anywhere.",
             size=14, color=WHITE, align=PP_ALIGN.CENTER)
    _textbox(slide, 0.8, 6.5, 11.7, 0.4,
             "Next checkpoint: 30-day review · live data in the Finance App",
             size=11, italic=True, color=WHITE, align=PP_ALIGN.CENTER)


# ─── Main ───────────────────────────────────────────────────────────────────

def main():
    print("Parsing source workbooks...")
    all_goals: list[dict] = []
    for path, sheet, owner in SOURCES:
        gs = parse_goals_sheet(path, sheet, owner)
        print(f"  · {owner:25s} ({path.name[:38]:38s}) → {len(gs):2d} rows")
        all_goals.extend(gs)
    print(f"  Total raw goal rows: {len(all_goals)}")

    print("\nApplying consolidation rules...")
    buckets = consolidate(all_goals)
    for h in HEADS:
        n = len(buckets.get(h["name"], []))
        print(f"  · {h['name']:25s} {h['role']:35s} → {n:2d} goals")

    print("\nBuilding deck...")
    prs = Presentation()
    prs.slide_width  = Inches(13.33)
    prs.slide_height = Inches(7.5)

    build_cover(prs)
    build_consolidation_rules(prs, buckets)
    build_leadership_map(prs, HEADS, buckets)
    build_company_wide(prs, buckets)
    for head in HEADS:
        build_head_slide(prs, head, buckets.get(head["name"], []))
    build_action_items(prs)
    build_closing(prs)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(OUT_PATH))
    print(f"\n✓ Saved: {OUT_PATH}")
    print(f"  Slides: {len(prs.slides)}")


if __name__ == "__main__":
    main()
