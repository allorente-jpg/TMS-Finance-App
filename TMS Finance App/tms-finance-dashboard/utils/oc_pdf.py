"""oc_pdf.py — Professional PDF generator for Ordenes de Compra."""
from __future__ import annotations
import json
from datetime import datetime
from pathlib import Path

def generar_oc_pdf(oc: dict, output_dir: Path) -> str:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.units import inch
    from reportlab.lib.colors import HexColor
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, HRFlowable
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.enums import TA_CENTER, TA_RIGHT

    filename = f"{oc['numero']}.pdf"
    filepath = output_dir / filename
    doc = SimpleDocTemplate(str(filepath), pagesize=letter,
        topMargin=0.6*inch, bottomMargin=0.6*inch,
        leftMargin=0.7*inch, rightMargin=0.7*inch)

    styles = getSampleStyleSheet()
    NAVY = HexColor("#0f172a")
    BLUE = HexColor("#2563EB")
    GRAY = HexColor("#64748B")
    LIGHT = HexColor("#F8FAFC")
    WHITE = HexColor("#FFFFFF")
    GREEN = HexColor("#16A34A")
    RED = HexColor("#DC2626")

    title_s = ParagraphStyle("T", parent=styles["Title"], fontSize=18, textColor=NAVY, spaceAfter=2)
    sub_s = ParagraphStyle("S", parent=styles["Normal"], fontSize=10, textColor=GRAY, spaceAfter=10)
    h2_s = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=12, textColor=NAVY, spaceBefore=14, spaceAfter=6)
    norm = ParagraphStyle("N", parent=styles["Normal"], fontSize=9, textColor=NAVY, leading=13)
    small = ParagraphStyle("Sm", parent=styles["Normal"], fontSize=8, textColor=GRAY)

    elements = []

    # Header
    elements.append(Paragraph("ORDEN DE COMPRA", title_s))

    estatus_label = oc.get("estatus", "borrador").upper().replace("_", " ")
    prioridad = oc.get("prioridad", "normal")
    pri_text = " — URGENTE" if prioridad == "urgente" else ""
    elements.append(Paragraph(
        f"<b>{oc['numero']}</b> &nbsp;|&nbsp; Fecha: {oc.get('fecha_solicitud','')} "
        f"&nbsp;|&nbsp; Estatus: <b>{estatus_label}</b>{pri_text}",
        sub_s))
    elements.append(HRFlowable(width="100%", thickness=2, color=BLUE))
    elements.append(Spacer(1, 10))

    # Solicitante + Proveedor side by side
    elements.append(Paragraph("SOLICITANTE", h2_s))
    sol_data = [
        ["Nombre:", oc.get("solicitante_nombre", "—"), "Area:", oc.get("area", "—")],
        ["Email:", oc.get("solicitante_email", "—"), "", ""],
    ]
    t1 = Table(sol_data, colWidths=[0.9*inch, 2.3*inch, 0.9*inch, 2.3*inch])
    t1.setStyle(TableStyle([
        ("FONTNAME", (0,0), (-1,-1), "Helvetica"), ("FONTSIZE", (0,0), (-1,-1), 9),
        ("FONTNAME", (0,0), (0,-1), "Helvetica-Bold"), ("FONTNAME", (2,0), (2,-1), "Helvetica-Bold"),
        ("TEXTCOLOR", (0,0), (0,-1), GRAY), ("TEXTCOLOR", (2,0), (2,-1), GRAY),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
    ]))
    elements.append(t1)
    elements.append(Spacer(1, 8))

    elements.append(Paragraph("PROVEEDOR", h2_s))
    prov_data = [
        ["Nombre:", oc.get("proveedor_nombre", "—"), "RFC:", oc.get("proveedor_rfc", "—")],
        ["Contacto:", oc.get("proveedor_contacto", "—"), "Tel:", oc.get("proveedor_telefono", "—")],
        ["Email:", oc.get("proveedor_email", "—"), "", ""],
    ]
    t2 = Table(prov_data, colWidths=[0.9*inch, 2.3*inch, 0.9*inch, 2.3*inch])
    t2.setStyle(TableStyle([
        ("FONTNAME", (0,0), (-1,-1), "Helvetica"), ("FONTSIZE", (0,0), (-1,-1), 9),
        ("FONTNAME", (0,0), (0,-1), "Helvetica-Bold"), ("FONTNAME", (2,0), (2,-1), "Helvetica-Bold"),
        ("TEXTCOLOR", (0,0), (0,-1), GRAY), ("TEXTCOLOR", (2,0), (2,-1), GRAY),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
    ]))
    elements.append(t2)
    elements.append(Spacer(1, 12))

    # Items
    elements.append(Paragraph("ARTICULOS", h2_s))
    items = json.loads(oc.get("items_json", "[]")) if isinstance(oc.get("items_json"), str) else oc.get("items_json", [])
    header = ["#", "Descripcion", "Cant.", "Unidad", "P. Unitario", "Subtotal"]
    rows = []
    for i, item in enumerate(items, 1):
        rows.append([
            str(i), item.get("descripcion", ""),
            str(item.get("cantidad", "")), item.get("unidad", ""),
            f"${item.get('precio_unitario', 0):,.2f}",
            f"${item.get('subtotal', 0):,.2f}",
        ])
    t3 = Table([header] + rows,
               colWidths=[0.3*inch, 2.8*inch, 0.5*inch, 0.7*inch, 1.1*inch, 1.1*inch])
    t3.setStyle(TableStyle([
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"), ("FONTSIZE", (0,0), (-1,-1), 9),
        ("BACKGROUND", (0,0), (-1,0), BLUE), ("TEXTCOLOR", (0,0), (-1,0), WHITE),
        ("ALIGN", (2,0), (5,-1), "RIGHT"),
        ("ROWBACKGROUNDS", (0,1), (-1,-1), [WHITE, LIGHT]),
        ("GRID", (0,0), (-1,-1), 0.5, HexColor("#E2E8F0")),
        ("TOPPADDING", (0,0), (-1,-1), 4), ("BOTTOMPADDING", (0,0), (-1,-1), 4),
    ]))
    elements.append(t3)
    elements.append(Spacer(1, 10))

    # Totals
    totals = [
        ["", "", "", "", "Subtotal:", f"${oc.get('subtotal', 0):,.2f}"],
        ["", "", "", "", "IVA (16%):", f"${oc.get('iva', 0):,.2f}"],
        ["", "", "", "", "TOTAL:", f"${oc.get('total', 0):,.2f}"],
    ]
    t4 = Table(totals, colWidths=[0.3*inch, 2.8*inch, 0.5*inch, 0.7*inch, 1.1*inch, 1.1*inch])
    t4.setStyle(TableStyle([
        ("FONTNAME", (4,0), (4,-1), "Helvetica-Bold"), ("FONTSIZE", (0,0), (-1,-1), 10),
        ("FONTNAME", (4,-1), (5,-1), "Helvetica-Bold"), ("FONTSIZE", (4,-1), (5,-1), 12),
        ("TEXTCOLOR", (4,-1), (5,-1), BLUE),
        ("ALIGN", (4,0), (5,-1), "RIGHT"),
        ("TOPPADDING", (0,0), (-1,-1), 3),
    ]))
    elements.append(t4)
    elements.append(Spacer(1, 14))

    # Justification
    if oc.get("justificacion"):
        elements.append(Paragraph("JUSTIFICACION", h2_s))
        elements.append(Paragraph(oc["justificacion"], norm))
        elements.append(Spacer(1, 10))

    # Approvals
    elements.append(HRFlowable(width="100%", thickness=1, color=BLUE))
    elements.append(Spacer(1, 8))
    elements.append(Paragraph("AUTORIZACIONES", h2_s))

    appr_data = [["Nivel", "Nombre", "Fecha", "Notas"]]
    if oc.get("aprobacion_gerente_nombre"):
        appr_data.append(["Gerente",
            oc["aprobacion_gerente_nombre"],
            oc.get("aprobacion_gerente_fecha", ""),
            oc.get("aprobacion_gerente_notas", "")])
    if oc.get("aprobacion_director_nombre"):
        appr_data.append(["Dir. Finanzas",
            oc["aprobacion_director_nombre"],
            oc.get("aprobacion_director_fecha", ""),
            oc.get("aprobacion_director_notas", "")])
    if oc.get("rechazo_nombre"):
        appr_data.append(["RECHAZADA",
            oc["rechazo_nombre"],
            oc.get("rechazo_fecha", ""),
            oc.get("rechazo_motivo", "")])

    if len(appr_data) > 1:
        t5 = Table(appr_data, colWidths=[1.2*inch, 2*inch, 1.2*inch, 2.1*inch])
        t5.setStyle(TableStyle([
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"), ("FONTSIZE", (0,0), (-1,-1), 9),
            ("BACKGROUND", (0,0), (-1,0), NAVY), ("TEXTCOLOR", (0,0), (-1,0), WHITE),
            ("GRID", (0,0), (-1,-1), 0.5, HexColor("#E2E8F0")),
            ("TOPPADDING", (0,0), (-1,-1), 4), ("BOTTOMPADDING", (0,0), (-1,-1), 4),
        ]))
        elements.append(t5)
    else:
        elements.append(Paragraph("Pendiente de autorizacion", norm))

    elements.append(Spacer(1, 16))

    # Signature lines
    sig_data = [
        ["_________________________", "_________________________", "_________________________"],
        ["Solicitante", "Gerente / Jefe Inmediato", "Director de Finanzas"],
    ]
    t6 = Table(sig_data, colWidths=[2.2*inch, 2.2*inch, 2.2*inch])
    t6.setStyle(TableStyle([
        ("ALIGN", (0,0), (-1,-1), "CENTER"),
        ("FONTSIZE", (0,0), (-1,0), 9), ("FONTSIZE", (0,1), (-1,1), 8),
        ("TEXTCOLOR", (0,1), (-1,1), GRAY),
        ("TOPPADDING", (0,1), (-1,1), 2),
    ]))
    elements.append(t6)

    # Footer
    elements.append(Spacer(1, 12))
    elements.append(Paragraph(
        f"Trade Management Solutions, LP — Generado el {datetime.now().strftime('%d/%m/%Y %H:%M')}",
        ParagraphStyle("F", parent=small, alignment=TA_CENTER)))

    doc.build(elements)
    return str(filepath)
