#!/usr/bin/env python3
"""Generate a detailed functional Word document describing what the user
can do in every section of the TMS Finance Dashboard. This is a hands-on
walkthrough — pantallas, botones, filtros, flujos y procedimientos paso a paso.

Output: ~/Desktop/TMS Finance App/Documentacion_Funcional_Finanzas_TMS.docx
"""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor, Cm

OUT_PATH = Path.home() / "Desktop" / "TMS Finance App" / "Documentacion_Funcional_Finanzas_TMS.docx"

COLOR_TITLE  = RGBColor(0x1B, 0x3A, 0x5C)
COLOR_H1     = RGBColor(0x2E, 0x75, 0xB6)
COLOR_H2     = RGBColor(0x7C, 0x3A, 0xED)
COLOR_H3     = RGBColor(0x1F, 0x29, 0x37)
COLOR_SUBTLE = RGBColor(0x6B, 0x72, 0x80)
COLOR_KEY    = RGBColor(0x0F, 0x76, 0x6E)
COLOR_WARN   = RGBColor(0xB9, 0x1C, 0x1C)
COLOR_OK     = RGBColor(0x16, 0x65, 0x34)


def _set_font(run, size=None, bold=None, color=None, italic=None, name="Calibri", mono=False):
    run.font.name = "Consolas" if mono else name
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if italic is not None:
        run.font.italic = italic
    if color is not None:
        run.font.color.rgb = color


def _p(doc, text, *, size=11, bold=False, italic=False, color=None, align=None, space_after=4, mono=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if align is not None:
        p.alignment = align
    r = p.add_run(text)
    _set_font(r, size=size, bold=bold, italic=italic, color=color, mono=mono)
    return p


def _h(doc, text, *, level=1):
    sizes = {0: 24, 1: 17, 2: 13.5, 3: 11.5}
    colors = {0: COLOR_TITLE, 1: COLOR_H1, 2: COLOR_H2, 3: COLOR_H3}
    return _p(
        doc, text,
        size=sizes.get(level, 11),
        bold=True,
        color=colors.get(level, COLOR_H3),
        space_after=6 if level <= 1 else 3,
    )


def _bullet(doc, text, *, level=0):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Cm(0.6 + 0.6 * level)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    _set_font(r, size=10.5)
    return p


def _numbered(doc, text):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    _set_font(r, size=10.5)
    return p


def _kv(doc, label, value):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.left_indent = Cm(0.3)
    r1 = p.add_run(f"{label}: ")
    _set_font(r1, size=10.5, bold=True, color=COLOR_H3)
    r2 = p.add_run(value)
    _set_font(r2, size=10.5)


def _callout(doc, title, body, *, kind="tip"):
    """Colored callout: tip/warning/info."""
    colors = {"tip": COLOR_OK, "warn": COLOR_WARN, "info": COLOR_KEY}
    c = colors.get(kind, COLOR_KEY)
    _p(doc, title, size=10.5, bold=True, color=c, space_after=1)
    _p(doc, body, size=10.5, italic=True, color=COLOR_SUBTLE, space_after=8)


# ─────────────────────────────────────────────────────────────────────────────
# Section descriptor helpers
# ─────────────────────────────────────────────────────────────────────────────

def section(titulo, descripcion, que_hace, pantalla=None, acciones=None, campos=None,
            filtros=None, flujos=None, notas=None, tips=None, advertencias=None):
    return {
        "titulo": titulo,
        "descripcion": descripcion,
        "que_hace": que_hace,
        "pantalla": pantalla or [],
        "acciones": acciones or [],
        "campos": campos or [],
        "filtros": filtros or [],
        "flujos": flujos or [],
        "notas": notas or [],
        "tips": tips or [],
        "advertencias": advertencias or [],
    }


def render_section(doc, sec):
    _h(doc, sec["titulo"], level=2)
    _p(doc, sec["descripcion"], size=11, color=COLOR_SUBTLE, space_after=8)

    _p(doc, "¿Para qué sirve?", size=11, bold=True, color=COLOR_H3, space_after=2)
    for item in sec["que_hace"]:
        _bullet(doc, item)

    if sec["pantalla"]:
        _p(doc, "Qué verá el usuario en pantalla", size=11, bold=True, color=COLOR_H3, space_after=2)
        for item in sec["pantalla"]:
            _bullet(doc, item)

    if sec["acciones"]:
        _p(doc, "Acciones disponibles", size=11, bold=True, color=COLOR_H3, space_after=2)
        for item in sec["acciones"]:
            _bullet(doc, item)

    if sec["filtros"]:
        _p(doc, "Filtros y segmentación", size=11, bold=True, color=COLOR_H3, space_after=2)
        for item in sec["filtros"]:
            _bullet(doc, item)

    if sec["campos"]:
        _p(doc, "Campos capturados", size=11, bold=True, color=COLOR_H3, space_after=2)
        for label, val in sec["campos"]:
            _kv(doc, label, val)

    if sec["flujos"]:
        _p(doc, "Flujos típicos paso a paso", size=11, bold=True, color=COLOR_H3, space_after=2)
        for flujo in sec["flujos"]:
            _p(doc, flujo["nombre"], size=11, bold=True, color=COLOR_H2, space_after=2)
            for paso in flujo["pasos"]:
                _numbered(doc, paso)

    if sec["notas"]:
        _p(doc, "Notas operativas", size=11, bold=True, color=COLOR_H3, space_after=2)
        for n in sec["notas"]:
            _bullet(doc, n)

    for tip in sec["tips"]:
        _callout(doc, "💡 Tip", tip, kind="tip")

    for warn in sec["advertencias"]:
        _callout(doc, "⚠️ Advertencia", warn, kind="warn")

    doc.add_paragraph()


# ─────────────────────────────────────────────────────────────────────────────
# Content: every sidebar section
# ─────────────────────────────────────────────────────────────────────────────

def build_sections():
    return [
        # ── Grupo: Panel General ────────────────────────────────────────
        {
            "grupo": "A. Panel General",
            "secciones": [
                section(
                    "A.1 General Dashboard",
                    "Página de inicio. Consolida indicadores ejecutivos y atajos a los módulos más usados.",
                    que_hace=[
                        "Muestra tarjetas KPI: ingresos YTD, utilidad neta, margen, AR total, órdenes de compra pendientes, alertas de cumplimiento.",
                        "Resalta comparativos YoY con flechas de tendencia.",
                        "Lista tareas próximas a vencer: cierre de mes, auditorías, revisiones C-TPAT, renovaciones de contratos.",
                    ],
                    pantalla=[
                        "Fila superior: 4-6 tarjetas KPI con valor grande y delta YoY en color verde/rojo.",
                        "Bloque central: gráfica de ingresos acumulados por mes.",
                        "Fila lateral: alertas en rojo/amarillo con link directo al módulo correspondiente.",
                    ],
                    acciones=[
                        "Clic en cualquier tarjeta navega al módulo de origen del dato.",
                        "Botón 'Refresh' para recargar los agregados.",
                    ],
                    tips=[
                        "Si un KPI muestra '—' es porque no hay datos cargados para el año en curso; ir al módulo correspondiente y cargar el archivo fuente.",
                    ],
                ),
            ],
        },

        # ── Grupo: Empresa ──────────────────────────────────────────────
        {
            "grupo": "B. Empresa (Company Profile)",
            "secciones": [
                section(
                    "B.1 Company",
                    "Administración de las entidades legales del grupo y su documentación corporativa.",
                    que_hace=[
                        "Mantiene la ficha fiscal de TMS (USA), Landstar (USA) y QHE México.",
                        "Centraliza documentos: actas constitutivas, Constancias de Situación Fiscal, W-9, poderes notariales.",
                        "Registra contactos oficiales (representante legal, contador fiscal, banco principal).",
                    ],
                    pantalla=[
                        "Pestañas por entidad en la parte superior.",
                        "Formulario con secciones: Identidad, Datos Fiscales, Dirección, Contactos, Documentos.",
                        "Lista de documentos con enlace para abrir, renombrar o eliminar.",
                    ],
                    acciones=[
                        "Botón 'Edit Company Profile' abre el modal de edición.",
                        "Botón 'Upload Document' (por entidad) copia un archivo desde el Finder a la carpeta interna.",
                        "Icono 'x' junto a un documento lo elimina (con auditoría).",
                    ],
                    campos=[
                        ("Nombre comercial / Razón social", "Texto libre; aparece en encabezados de reportes."),
                        ("Tax ID / RFC / EIN", "Identificador fiscal por país."),
                        ("Dirección", "Línea 1, línea 2, ciudad, estado, código postal, país."),
                        ("Contacto principal", "Nombre, puesto, email, teléfono."),
                        ("Logo corporativo", "Imagen para encabezados (opcional)."),
                    ],
                    notas=[
                        "Los documentos se almacenan en ~/.tms-finance/company_docs/<entity>/ y quedan en la copia de respaldo automática.",
                        "Cada alta/baja/edición se registra en el Audit Log.",
                    ],
                ),
            ],
        },

        # ── Grupo: Planeación Estratégica ───────────────────────────────
        {
            "grupo": "C. Planeación Estratégica",
            "secciones": [
                section(
                    "C.1 Strategic Plan",
                    "Repositorio del plan estratégico multianual con visión, misión, pilares y objetivos.",
                    que_hace=[
                        "Captura pilares estratégicos (Ej. Crecimiento, Operaciones, Talento, Digital).",
                        "Bajo cada pilar permite definir objetivos anuales con métrica, baseline y meta.",
                        "Permite adjuntar presentaciones (board decks) como evidencia de respaldo.",
                    ],
                    pantalla=[
                        "Vista estructurada por pilar con tarjetas apilables.",
                        "Tabla de objetivos con columnas: Título, Responsable, KPI, Baseline, Meta, Avance %, Estatus.",
                        "Zona inferior con documentos adjuntos.",
                    ],
                    acciones=[
                        "Agregar pilar / objetivo / KPI.",
                        "Asignar responsable (dropdown con empleados activos).",
                        "Subir documento de soporte (PowerPoint, PDF, Excel).",
                        "Marcar objetivo como Completado / En Riesgo / En Pausa.",
                    ],
                    tips=[
                        "Usar el campo 'Baseline' para dejar el punto de partida antes de arrancar iniciativa; el porcentaje de avance se calcula automáticamente (Actual − Baseline) / (Meta − Baseline).",
                    ],
                ),
                section(
                    "C.2 Performance",
                    "Tablero de desempeño por equipo y empleado con evaluaciones periódicas.",
                    que_hace=[
                        "Captura KPIs por empleado o departamento con meta y frecuencia.",
                        "Registra evaluaciones trimestrales/anuales con calificación y comentarios.",
                        "Sirve como insumo para promociones, bonos y planes de carrera.",
                    ],
                    pantalla=[
                        "Lista de empleados activos a la izquierda; al seleccionar, a la derecha se cargan sus KPIs.",
                        "Tabla editable con KPI, Meta, Real, Calificación, Comentario.",
                        "Pestañas por periodo: Q1, Q2, Q3, Q4 y Anual.",
                    ],
                    acciones=[
                        "Crear/duplicar plantilla de KPIs para un puesto.",
                        "Asignar/copiar plantilla a múltiples empleados.",
                        "Capturar evaluación final con comentarios del supervisor.",
                    ],
                ),
            ],
        },

        # ── Grupo: Financials ───────────────────────────────────────────
        {
            "grupo": "D. Financials",
            "secciones": [
                section(
                    "D.1 Overview",
                    "Resumen consolidado de resultados del periodo con ventas, costos, márgenes y utilidad.",
                    que_hace=[
                        "Presenta la foto mensual/anual consolidada con comparativo YoY.",
                        "Proporciona drill-down a cualquier categoría para ver sus transacciones.",
                    ],
                    pantalla=[
                        "KPIs grandes: Revenue, COGS, Gross Profit, OPEX, EBITDA, Net Income.",
                        "Gráfica de barras apiladas mes a mes.",
                        "Tabla con las 20 cuentas QB con mayor impacto.",
                    ],
                    filtros=[
                        "Selector multi-año.",
                        "Selector multi-mes y multi-cuatrimestre.",
                        "Filtro opcional por entidad (TMS / Landstar / QHE Mex).",
                    ],
                    acciones=[
                        "Click en cualquier categoría abre modal con las transacciones que la componen.",
                        "Botón 'Export CSV' descarga el tablero.",
                    ],
                ),
                section(
                    "D.2 P&L (Estado de Resultados)",
                    "Estado de resultados por categoría y cuenta con comparativo Year-over-Year.",
                    que_hace=[
                        "Consolida ingresos, COGS, OPEX, gastos financieros y otros hasta llegar a Net Income.",
                        "Resalta la variación YoY en monto y porcentaje.",
                        "Permite visualizar P&L por entidad y por LOB cuando se combina con LOB Financials.",
                    ],
                    pantalla=[
                        "Tabla con columnas por año seleccionado + columnas YoY $ / YoY %.",
                        "Totales en negrita con bordes gruesos.",
                        "Celdas verdes/rojas según signo de la variación.",
                    ],
                    acciones=[
                        "Click en una cuenta expande su detalle (subcategorías).",
                        "Click en el número de una cuenta abre las transacciones individuales.",
                        "Botón 'Export Excel' genera libro con hojas por bloque (Revenue/COGS/OPEX/Other).",
                    ],
                    tips=[
                        "Si ves desviaciones pequeñas (< $1 USD) puede ser redondeo entre reclasificaciones; correr smoke_test.py para validar consistencia.",
                    ],
                ),
                section(
                    "D.3 Sales Breakdown",
                    "Análisis detallado de ventas por cliente, Main LOB y Sub LOB, separado por unidad de negocio.",
                    que_hace=[
                        "Muestra ingresos agrupados por cliente, LOB y Sub LOB.",
                        "Permite entender mezcla de ingresos y crecimiento por cliente año a año.",
                        "Presenta vistas separadas: Consolidated, TMS, Landstar, QHE México.",
                    ],
                    pantalla=[
                        "Barra superior con pestañas de entidad.",
                        "Bloque 'Revenue by Customer' con gráficas y tabla.",
                        "Bloque 'Revenue by Main LOB' con YoY.",
                        "Bloque 'Revenue by Sub LOB' con waterfall de crecimiento/caída.",
                    ],
                    filtros=[
                        "Multi-select de años.",
                        "Multi-select de cuatrimestres (Q1–Q4).",
                        "Multi-select de meses (Ene–Dic).",
                        "Multi-select de clientes (dropdown con 'All Customers' + checkboxes).",
                    ],
                    acciones=[
                        "Click en cliente abre sus transacciones.",
                        "Click en Sub LOB abre los clientes que lo componen.",
                        "Exportación a Excel con una hoja por tabla.",
                    ],
                ),
                section(
                    "D.4 COGS (Costo de Ventas)",
                    "Desglose del Costo de Ventas en sus componentes de Transporte y Almacén.",
                    que_hace=[
                        "Separa Transportation vs Warehouse y sus subcategorías.",
                        "Permite ver la evolución del costo y medir palancas de eficiencia.",
                    ],
                    pantalla=[
                        "Tabla con subcategorías (Warehouse Supplies, Freight, Labels, Fuel, etc.).",
                        "Gráfica de barras por año.",
                    ],
                    filtros=[
                        "Año / Mes / Cuatrimestre.",
                    ],
                    acciones=[
                        "Click en subcategoría abre las cuentas QB que aporta.",
                    ],
                ),
                section(
                    "D.5 OPEX (Gastos Operativos)",
                    "Detalle de los gastos operativos por subcategoría con mapeo al COA interno.",
                    que_hace=[
                        "Agrupa Rent, Marketing, Car & Truck, Office, Professional Development, etc.",
                        "Resalta los incrementos anormales vs año anterior.",
                    ],
                    pantalla=[
                        "Tabla con una fila por subcategoría.",
                        "Panel lateral con las 10 cuentas QB que más crecieron.",
                    ],
                    acciones=[
                        "Click en subcategoría → transacciones.",
                        "Reclasificar una cuenta QB editando config/default_account_mapping.json desde Settings.",
                    ],
                ),
                section(
                    "D.6 AR Analysis (Cuentas por Cobrar)",
                    "Seguimiento de facturación pendiente, días promedio de cobro y aging por cliente.",
                    que_hace=[
                        "Muestra AR total abierto por cliente.",
                        "Clasifica facturas en buckets de antigüedad (0-30, 31-60, 61-90, 90+).",
                        "Calcula Days to Pay promedio por cliente.",
                        "Separa AR de Landstar (losses) y de QHE México.",
                    ],
                    pantalla=[
                        "Tarjetas con AR total, % > 60 días, % > 90 días.",
                        "Tabla por cliente con montos en cada bucket.",
                        "Gráfica de tendencia de AR promedio mensual.",
                    ],
                    acciones=[
                        "Importar AR CSV desde QuickBooks.",
                        "Marcar una factura como incobrable (notas internas).",
                        "Exportar Aging Report.",
                    ],
                ),
                section(
                    "D.7 Days to Invoice",
                    "Mide el tiempo entre la entrega del servicio y la emisión de la factura.",
                    que_hace=[
                        "Calcula días promedio de facturación por cliente.",
                        "Identifica clientes con lags altos que afectan flujo de caja.",
                    ],
                    pantalla=[
                        "Tabla cliente / días promedio / tendencia.",
                        "Gráfica histórica mensual.",
                    ],
                ),
                section(
                    "D.8 Tax Returns (Declaraciones Fiscales)",
                    "Registro de declaraciones federales/estatales por empresa y periodo.",
                    que_hace=[
                        "Captura declaración (tipo, periodo, monto, fecha).",
                        "Adjunta acuses y cálculos de soporte.",
                        "Emite alerta por vencimientos próximos.",
                    ],
                    acciones=[
                        "Nueva declaración → modal con tipo, periodo, monto pagado, referencia.",
                        "Subir acuse (PDF).",
                        "Eliminar entrada (con confirmación y auditoría).",
                    ],
                ),
                section(
                    "D.9 Balance Sheet",
                    "Balance general por año con saldos iniciales calibrados y cierre por mes.",
                    que_hace=[
                        "Presenta Activos, Pasivos y Capital por año.",
                        "Permite calibrar saldos iniciales al iniciar operación en la app.",
                        "Genera preview para Board of Directors.",
                    ],
                    pantalla=[
                        "Tabla con columnas por año y filas por cuenta.",
                        "Sección 'Opening Balances' editable para el primer año registrado.",
                    ],
                    acciones=[
                        "Calibrar saldos iniciales (botón 'Calibrate Opening').",
                        "Exportar snapshot a PDF para BOD.",
                    ],
                ),
                section(
                    "D.10 Business Volumes",
                    "Volúmenes agregados de operación (cargas, envíos, transacciones) por periodo.",
                    que_hace=[
                        "Muestra volúmenes mensuales consolidados.",
                        "Permite correlacionar volumen contra ingresos para ver ticket promedio.",
                    ],
                    filtros=["Multi-select de meses."],
                ),
                section(
                    "D.11 LOB Volumes",
                    "Volúmenes por Main LOB y Sub LOB con filtros de clase.",
                    que_hace=[
                        "Desglose por línea de negocio de los volúmenes operados.",
                        "Identifica concentración de actividad en un LOB específico.",
                    ],
                ),
                section(
                    "D.12 OTR Loads",
                    "Análisis de cargas Over-The-Road (transporte terrestre de larga distancia).",
                    que_hace=[
                        "Cuenta cargas OTR por cliente y periodo.",
                        "Diferencia tipos de embarque (LTL vs FTL si aplica).",
                    ],
                ),
                section(
                    "D.13 Customer Volumes",
                    "Volúmenes segmentados por cliente con filtro multi-select.",
                    que_hace=[
                        "Permite ver la evolución de volumen por cada cliente.",
                        "Compara top clientes entre años.",
                    ],
                    filtros=["Multi-select de clientes."],
                ),
                section(
                    "D.14 LOB Financials",
                    "Estados financieros completos por Main LOB con pestañas por unidad.",
                    que_hace=[
                        "Presenta P&L por cada Main LOB (Warehouse, Traffic, FFWD).",
                        "Aplica reglas de asignación (Cost Allocation) editables.",
                    ],
                    pantalla=[
                        "Pestañas: P&L, Warehouse, Traffic, FFWD.",
                        "Cada pestaña reutiliza la estructura de Overview con filtros de año.",
                    ],
                    acciones=[
                        "Editar reglas de asignación en Allocation Tables.",
                    ],
                ),
                section(
                    "D.15 Financial Planning (Presupuesto)",
                    "Planeación financiera anual con proyecciones editables por línea.",
                    que_hace=[
                        "Captura presupuesto mensual por categoría.",
                        "Permite comparar real vs presupuestado en cierre de mes.",
                    ],
                    pantalla=[
                        "Sub-pestañas: Overview, P&L, Sales, COGS, OPEX, AR, Days to Invoice.",
                        "Tabla editable con 12 columnas (Ene-Dic).",
                    ],
                    acciones=[
                        "Copiar presupuesto del año anterior como punto de partida.",
                        "Aplicar ajustes porcentuales a un bloque completo.",
                    ],
                ),
                section(
                    "D.16 Month-End Closing (Cierre de Mes)",
                    "Checklist y entregables para el cierre contable mensual.",
                    que_hace=[
                        "Presenta lista de tareas del cierre con responsables, fechas y estatus.",
                        "Genera comparativo P&L Real vs Presupuesto.",
                        "Exporta paquete de cierre en PDF para archivo y envío.",
                    ],
                    pantalla=[
                        "Selector de Mes / Año en la parte superior.",
                        "Lista de tareas con checkboxes, responsables y fecha límite.",
                        "Panel 'Variance Analysis' comparativo Real vs Presupuesto.",
                    ],
                    acciones=[
                        "Agregar / editar / eliminar tarea.",
                        "Marcar tarea como Completada (quedó registrada con fecha y usuario).",
                        "Generar PDF del paquete.",
                        "Snapshot de Balance Sheet para el cierre.",
                    ],
                    advertencias=[
                        "Una vez que el cierre se marca como 'Closed' se genera snapshot inmutable; se requiere procedimiento manual para reabrir el periodo.",
                    ],
                ),
            ],
        },

        # ── Grupo: Activos y Contratos ──────────────────────────────────
        {
            "grupo": "E. Activos y Contratos",
            "secciones": [
                section(
                    "E.1 Asset Management",
                    "Inventario de activos fijos con valor, depreciación y documentación.",
                    que_hace=[
                        "Lleva control de equipo, vehículos, mobiliario e inmuebles.",
                        "Calcula depreciación lineal según vida útil capturada.",
                        "Guarda facturas y fotos del activo.",
                    ],
                    acciones=[
                        "Nuevo activo → modal con categoría, fecha de adquisición, valor, vida útil, ubicación.",
                        "Upload de factura y fotos.",
                        "Marcar activo como Vendido / Dado de Baja.",
                    ],
                ),
                section(
                    "E.2 Contracts (Contratos)",
                    "Repositorio centralizado de contratos activos y sus anexos.",
                    que_hace=[
                        "Captura contratos por tipo (servicios, arrendamiento, comercial, laboral).",
                        "Registra contraparte, vigencia, monto, responsable interno.",
                        "Alerta vencimientos próximos (dentro de 60 días).",
                    ],
                    acciones=[
                        "Nuevo contrato → modal con datos generales y múltiples documentos adjuntos.",
                        "Duplicar contrato para renovación.",
                        "Abrir documentos desde el listado.",
                    ],
                ),
                section(
                    "E.3 Insurance (Seguros)",
                    "Pólizas de seguros vigentes con prima, vigencia y aseguradora.",
                    que_hace=[
                        "Controla pólizas de flota, inmuebles, responsabilidad civil, salud.",
                        "Adjunta póliza y endosos.",
                    ],
                    acciones=[
                        "Nueva póliza → modal.",
                        "Subir PDFs de póliza.",
                        "Marcar póliza como Renovada al subir endoso.",
                    ],
                ),
            ],
        },

        # ── Grupo: Cumplimiento ─────────────────────────────────────────
        {
            "grupo": "F. Cumplimiento",
            "secciones": [
                section(
                    "F.1 CTPAT / OEA Compliance",
                    "Cumplimiento C-TPAT (MSC) con segmentación por Unidad de Negocio.",
                    que_hace=[
                        "Administra los 11 dominios C-TPAT oficiales (CBP) + sus 54 requisitos.",
                        "Agrupa las secciones en tres unidades: Oficina Corporativa, Almacén, Transporte.",
                        "Permite subir procedimientos bilingües (EN/ES) por cada requisito.",
                        "Registra pruebas de control (test samples) para auditoría.",
                    ],
                    pantalla=[
                        "Encabezado azul con KPIs de la Unidad de Negocio activa (Total, Compliant, In Progress, Pending, %, Tests).",
                        "Panel 'Compliance by Business Unit' con tres barras de progreso.",
                        "Tres cards selectoras: Corporate Office, Warehouse, Transportation.",
                        "Debajo, pestañas de cada sección MSC pertenecientes a la unidad activa.",
                        "Detalle por ítem (ej. 4.1, 5.3) con todos los campos OEA Document Control.",
                    ],
                    acciones=[
                        "Seleccionar Unidad de Negocio (Corporate / Warehouse / Transportation).",
                        "Subir documento EN / Subir documento ES.",
                        "Editar Estatus (Compliant / In Progress / Non-Compliant).",
                        "Asignar Responsable desde dropdown de empleados activos.",
                        "Capturar fechas de Última Revisión y Próxima Revisión.",
                        "Llenar Document Control: Doc ID, Versión, Fechas, Ciclo de Revisión, Autor, Aprobado por.",
                        "Capturar referencia C-TPAT/CBP, Nivel de Riesgo y Frecuencia.",
                        "Registrar pruebas de control (Pass / Fail / Pending / Observation) con fecha, tester y evidencia.",
                        "Botón '⬇ Import procedures from Compliance folder' ejecuta importación automática desde ~/Desktop/TMS Finance App/Compliance.",
                    ],
                    campos=[
                        ("Document Control", "Doc ID, Versión, Fecha Efectiva, Fecha de Expiración, Ciclo de Revisión, Autor, Aprobado por, Fecha de Aprobación."),
                        ("C-TPAT / Risk", "Referencia CBP, Nivel de Riesgo (Critical/High/Medium/Low), Frecuencia."),
                        ("Scope & Applicability", "Departamentos, ubicaciones, operaciones aplicables."),
                        ("Compliance Requirements", "Qué debe cumplirse + Pasos de Implementación."),
                        ("Evidence & Corrective Action", "Evidencia requerida para auditoría + Plan de acción correctiva."),
                        ("Documents", "Upload English + Upload Español por requisito."),
                    ],
                    flujos=[
                        {
                            "nombre": "Importar procedimientos en lote",
                            "pasos": [
                                "Colocar los procedimientos en ~/Desktop/TMS Finance App/Compliance/ (subcarpetas permitidas).",
                                "Clic en '⬇ Import procedures from Compliance folder'.",
                                "El sistema escanea nombres y rutas, detecta idioma y asigna a la sección MSC más relevante.",
                                "Revisar la UI y ajustar asignaciones manualmente si algo quedó mal clasificado.",
                                "Guardar (el botón Save se auto-ejecuta al asignar documento).",
                            ],
                        },
                        {
                            "nombre": "Registrar una prueba de control (audit sample)",
                            "pasos": [
                                "Abrir el ítem (ej. 5.3 Seal Log & Inventory) y bajar a la sección 'Control Testing'.",
                                "Clic en '+ Add Test Sample'.",
                                "Capturar descripción, fecha, tester y resultado (Pass / Fail / Observation).",
                                "Subir la evidencia (foto, documento, log).",
                                "Guardar (autosave al completar fila).",
                            ],
                        },
                    ],
                    tips=[
                        "Si un procedimiento tiene ambos idiomas pero con nombres muy distintos, sube primero el inglés, luego el español; el sistema los asocia por ref.",
                    ],
                ),
                section(
                    "F.2 OSHA Compliance",
                    "Checklist de seguridad laboral según lineamientos OSHA (USA).",
                    que_hace=[
                        "Captura ítems de seguridad física del trabajo.",
                        "Permite adjuntar manuales, evidencias y actas de inspección.",
                    ],
                    acciones=[
                        "Actualizar estatus por ítem.",
                        "Subir documento.",
                        "Asignar responsable.",
                    ],
                ),
                section(
                    "F.3 FDA Compliance",
                    "Checklist FDA para mercancía regulada (principalmente importaciones DELL).",
                    que_hace=[
                        "Lista ítems FDA obligatorios.",
                        "Adjunta evidencia de cumplimiento.",
                    ],
                ),
                section(
                    "F.4 5S Compliance",
                    "Checklist de metodología 5S (Seiri, Seiton, Seiso, Seiketsu, Shitsuke) para auditorías de almacén.",
                    que_hace=[
                        "Evaluaciones periódicas por zona.",
                        "Comparativo histórico de auditorías 5S.",
                    ],
                ),
            ],
        },

        # ── Grupo: Personal ─────────────────────────────────────────────
        {
            "grupo": "G. Personal y Recursos Humanos",
            "secciones": [
                section(
                    "G.1 Employees",
                    "Expediente completo de cada empleado (USA y México).",
                    que_hace=[
                        "Lista empleados con filtro por entidad y estatus.",
                        "Abre expediente con datos personales, puesto, supervisor, departamento.",
                        "Permite cargar documentos por tipo (ID, contrato, certificaciones, visa, etc.).",
                        "Soporta expediente bajo Ley Federal del Trabajo para empleados MEX.",
                    ],
                    pantalla=[
                        "Lista principal con búsqueda, filtro por estatus (Active/Inactive) y entidad.",
                        "Al seleccionar un empleado, panel derecho con datos y pestañas por categoría de documento.",
                    ],
                    acciones=[
                        "Nuevo empleado → modal.",
                        "Editar empleado → modal con todos los campos.",
                        "Upload documento por tipo.",
                        "Cambiar supervisor (dropdown cross-entidad).",
                        "Desactivar (marca Inactive; se conserva historial).",
                    ],
                ),
                section(
                    "G.2 Org Chart",
                    "Organigrama jerárquico construido automáticamente desde el campo Supervisor.",
                    que_hace=[
                        "Visualiza la jerarquía completa.",
                        "Permite navegar por nodos y filtrar por entidad.",
                    ],
                ),
                section(
                    "G.3 Payroll (Nómina)",
                    "Procesamiento y análisis de nómina semanal/mensual.",
                    que_hace=[
                        "Importa archivos Payroll (Excel/CSV) y Contractor Payments.",
                        "Genera top empleados y contratistas por costo.",
                        "Separa nómina Landstar vs TMS.",
                        "Alimenta el módulo de Cost Allocation con el detalle por empleado.",
                    ],
                    flujos=[
                        {
                            "nombre": "Cargar nómina semanal",
                            "pasos": [
                                "Clic en 'Upload Payroll'.",
                                "Seleccionar archivo Excel/CSV.",
                                "Revisar resumen de carga (filas procesadas, monto total).",
                                "Confirmar para guardar.",
                            ],
                        },
                    ],
                ),
                section(
                    "G.4 PTO (Vacaciones)",
                    "Saldo y uso de Paid Time Off por empleado.",
                    que_hace=[
                        "Captura saldo anual por empleado.",
                        "Registra días tomados.",
                        "Muestra pendientes por consumir.",
                    ],
                ),
                section(
                    "G.5 New Employee",
                    "Flujo de onboarding con checklist estandarizado y documentos.",
                    que_hace=[
                        "Crea expediente de nuevo ingreso con tareas por categoría (contrato, uniformes, accesos, capacitación, IT).",
                        "Permite subir documentos por tarea.",
                        "Marcar tareas como completadas con responsable y fecha.",
                    ],
                ),
                section(
                    "G.6 Employee Termination",
                    "Flujo de offboarding con checklist de entrega.",
                    que_hace=[
                        "Controla devolución de equipo, cierre de accesos, finiquito y entrevista de salida.",
                        "Adjunta finiquito y renuncia voluntaria.",
                    ],
                ),
                section(
                    "G.7 Contractors",
                    "Listado de contratistas independientes con estatus y datos de pago.",
                    que_hace=[
                        "Captura contratistas con datos de empresa, email y método de pago.",
                        "Estatus Active alimenta el dropdown de Solicitantes de Órdenes de Compra.",
                    ],
                ),
            ],
        },

        # ── Grupo: Inversionistas ───────────────────────────────────────
        {
            "grupo": "H. Inversionistas y Reportes Ejecutivos",
            "secciones": [
                section(
                    "H.1 Partner Distributions",
                    "Cálculo y seguimiento de distribuciones a socios.",
                    que_hace=[
                        "Calcula distribuciones por año y por socio con base en utilidades reportadas.",
                        "Registra retiros reales y balance acumulado.",
                    ],
                ),
                section(
                    "H.2 Minority Report",
                    "Reporte trimestral de compras a proveedores minoritarios (Tier 1 / Tier 2).",
                    que_hace=[
                        "Captura montos por proveedor, Tier, tipo (SBE, MBE, WBE) y trimestre.",
                        "Genera agregados por Tier y por trimestre para reporte a cliente.",
                    ],
                    acciones=[
                        "Nueva entrada trimestral (Agregar múltiples proveedores).",
                        "Editar o eliminar entrada.",
                        "Exportar reporte a Excel.",
                    ],
                ),
                section(
                    "H.3 BOD Presentations",
                    "Generador de paquetes para Board of Directors.",
                    que_hace=[
                        "Reúne Balance, P&L, Plan Estratégico y KPIs en un solo PDF.",
                        "Permite preview antes de exportar.",
                    ],
                    acciones=[
                        "Preview BOD Package (modal).",
                        "Export to PDF.",
                    ],
                ),
            ],
        },

        # ── Grupo: Configuración ────────────────────────────────────────
        {
            "grupo": "I. Configuración y Administración",
            "secciones": [
                section(
                    "I.1 Settings",
                    "Ajustes globales: umbrales de alertas, preferencias de UI y Runtime Error Log.",
                    que_hace=[
                        "Configura umbrales de % revenue y % costo sobre ventas para alertas.",
                        "Muestra los últimos 200 errores de la UI capturados por window.onerror.",
                        "Permite restablecer mapeos por defecto.",
                    ],
                    acciones=[
                        "Editar umbrales.",
                        "Limpiar error log.",
                        "Restablecer a valores por defecto (account/class mapping).",
                    ],
                ),
                section(
                    "I.2 Users",
                    "Administración de usuarios del sistema con roles y permisos por módulo.",
                    que_hace=[
                        "Alta, edición y baja de usuarios.",
                        "Cambio de contraseña (PBKDF2-SHA256 200k iteraciones).",
                        "Asignación de rol y permisos por módulo.",
                    ],
                    acciones=[
                        "Nuevo usuario → modal con email, nombre, rol.",
                        "Reset password (envía password temporal al usuario).",
                        "Marcar usuario Inactive.",
                    ],
                ),
                section(
                    "I.3 Audit Log",
                    "Bitácora inmutable de cambios en tablas clave.",
                    que_hace=[
                        "Registra insert/update/delete en tablas sensibles con timestamp, operación, tabla, record_id y detalle.",
                        "Permite filtrar por fechas, usuario, operación, tabla.",
                        "Exportación a CSV.",
                    ],
                    acciones=[
                        "Aplicar filtros.",
                        "Exportar CSV.",
                    ],
                ),
                section(
                    "I.4 Allocation Tables",
                    "Reglas de asignación de ingresos y costos a Main LOB y Sub LOB.",
                    que_hace=[
                        "Define porcentajes de asignación por Sub LOB.",
                        "Configura Revenue Shares cuando un ingreso se reparte entre múltiples LOBs.",
                    ],
                    acciones=[
                        "Editor visual de reglas con drag & drop de porcentajes.",
                        "Guardar cambios (afecta todas las vistas financieras).",
                    ],
                ),
                section(
                    "I.5 Cost Allocation",
                    "Asignación de costos específicos (payroll, rent, utilities) a LOBs.",
                    que_hace=[
                        "Permite reasignar gastos no directamente atribuibles.",
                        "Impacta LOB Financials y su P&L.",
                    ],
                ),
            ],
        },

        # ── Grupo: Compras ──────────────────────────────────────────────
        {
            "grupo": "J. Compras (Purchases)",
            "secciones": [
                section(
                    "J.1 Purchase Orders",
                    "Generación, autorización y seguimiento de órdenes de compra con flujo por monto y tipo de solicitante.",
                    que_hace=[
                        "Genera OC con numeración automática OC-YYYY-NNNN.",
                        "Calcula subtotal, IVA (16%) y total.",
                        "Determina el nivel de aprobación en base a monto y tipo de solicitante.",
                        "Genera PDF de la OC una vez aprobada.",
                    ],
                    pantalla=[
                        "Listado con filtros por estatus (All, Draft, Pend. Supervisor, Pend. Finance Director, Approved, Rejected, Cancelled, Executed).",
                        "Cards por OC con número, estatus, total, solicitante, proveedor, aprobaciones y acciones contextuales.",
                        "Modal 'New Purchase Order' con secciones Applicant, Request, Vendor, Items, Justification.",
                    ],
                    campos=[
                        ("Applicant", "Dropdown con Active Employees + Active Contractors."),
                        ("Email / Department", "Auto-rellenado desde el empleado/contratista seleccionado."),
                        ("Approver", "Supervisor del empleado (auto); contratistas se enrutan directo al Director de Finanzas."),
                        ("Vendor", "Dropdown con vendors del catálogo; opción 'Other' para ad-hoc."),
                        ("Items", "Descripción, cantidad, unidad, precio unitario, subtotal (auto)."),
                        ("Priority", "Normal / Urgent."),
                        ("Justification", "Texto libre con el motivo de la compra."),
                    ],
                    flujos=[
                        {
                            "nombre": "Crear y enviar una OC",
                            "pasos": [
                                "Clic en '+ New Purchase Order'.",
                                "Elegir solicitante del dropdown. Email, departamento y supervisor se auto-rellenan.",
                                "Elegir proveedor del dropdown (o 'Other' + texto libre).",
                                "Agregar items con descripción, cantidad y precio unitario.",
                                "Escribir justificación y prioridad.",
                                "Clic en Save — la OC queda en Draft.",
                                "Clic en 'Submit for Approval' — se calcula el nivel y se asigna estatus.",
                            ],
                        },
                        {
                            "nombre": "Aprobar como supervisor",
                            "pasos": [
                                "Filtrar por 'Pend. Supervisor'.",
                                "Abrir la OC y revisar detalle.",
                                "Clic en 'Approve (Supervisor)'; capturar nombre y notas opcionales.",
                                "Si el monto ≥ $25,000 USD la OC pasa a 'Pend. Finance Director'; si no, pasa a 'Approved'.",
                            ],
                        },
                    ],
                    notas=[
                        "Reglas de nivel: < $5,000 auto-aprobada; $5k-$25k Supervisor; ≥ $25k Supervisor + Finance Director.",
                        "Contratistas siempre omiten al supervisor y van directo al Director de Finanzas cuando el monto ≥ $5,000.",
                        "Los estatus en DB están en español para preservar datos históricos; la UI muestra la traducción.",
                    ],
                ),
                section(
                    "J.2 Vendors (Proveedores)",
                    "Catálogo maestro de proveedores con datos fiscales, bancarios, documentos y estatus.",
                    que_hace=[
                        "Administra un catálogo único de proveedores con nombre único (case-insensitive).",
                        "Captura clasificación fiscal USA/MEX/Foreign, datos de contacto, domicilio, banco, términos de pago.",
                        "Almacena documentos (W-9, Constancia de Situación Fiscal, contratos, seguros) por proveedor.",
                        "Importa proveedores desde el CSV de AP de QuickBooks 2025 con un clic.",
                    ],
                    pantalla=[
                        "Listado con buscador por nombre, RFC, email o contacto.",
                        "Filtros por estatus Active / Inactive.",
                        "Card superior con conteos (total, activos, inactivos, importados de AP).",
                        "Botones '+ New Vendor' y '⬇ Import from AP (2025 CSV)'.",
                    ],
                    campos=[
                        ("Identidad", "Nombre comercial, razón social, estatus."),
                        ("Fiscal", "Tax ID / RFC / EIN, Tax Classification (US 1099/Corp/LLC, MX Persona Moral/Física/RIF, Foreign), Currency."),
                        ("Contacto", "Nombre de contacto, email, teléfono, sitio web."),
                        ("Dirección", "Línea 1, línea 2, ciudad, estado, código postal, país."),
                        ("Banco", "Banco, cuenta, routing/ABA/CLABE, términos de pago (Net 30, COD, Prepay)."),
                        ("Notas", "Texto libre interno."),
                        ("Documentos", "Upload múltiple (W-9, CSF, contratos, seguros)."),
                    ],
                    flujos=[
                        {
                            "nombre": "Importar proveedores desde el CSV de AP",
                            "pasos": [
                                "Clic en '⬇ Import from AP (2025 CSV)'.",
                                "Confirmar en el diálogo.",
                                "El sistema lee el archivo 'Finance/TMS/2025 Transactions Transaction Pro 2.csv', filtra filas con Account = Accounts Payable y toma los Name distintos.",
                                "Inserta los nombres nuevos como vendors con source='ap_import'. Los existentes (match por nombre) se conservan intactos.",
                                "Toast informa cuántos se insertaron y cuántos se omitieron.",
                            ],
                        },
                        {
                            "nombre": "Crear vendor manualmente",
                            "pasos": [
                                "Clic en '+ New Vendor'.",
                                "Completar nombre (obligatorio); demás campos opcionales.",
                                "Clic en Save Vendor.",
                                "El modal se mantiene abierto y se habilita la sección Documents.",
                                "Clic en '+ Upload Document' para cada documento que corresponda.",
                            ],
                        },
                    ],
                    tips=[
                        "Si un vendor ya tiene datos manuales y se corre la importación de AP, sus datos existentes no se sobreescriben — el importador respeta el source='manual'.",
                    ],
                ),
            ],
        },
    ]


# ─────────────────────────────────────────────────────────────────────────────
# Build document
# ─────────────────────────────────────────────────────────────────────────────

def build_document() -> Document:
    doc = Document()

    for section in doc.sections:
        section.top_margin    = Cm(2.0)
        section.bottom_margin = Cm(2.0)
        section.left_margin   = Cm(2.2)
        section.right_margin  = Cm(2.2)

    # Portada
    _p(doc, "Sistema de Finanzas TMS", size=28, bold=True, color=COLOR_TITLE,
       align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Documentación Funcional Detallada", size=17, bold=True, color=COLOR_H1,
       align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Qué hace cada sección, qué verás en pantalla y cómo usarla",
       size=12, color=COLOR_SUBTLE, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Abril 2026", size=10, color=COLOR_SUBTLE,
       align=WD_ALIGN_PARAGRAPH.CENTER)
    doc.add_paragraph()

    # Introducción
    _h(doc, "Cómo Leer Este Documento", level=1)
    _p(doc,
       "Este documento recorre cada sección del sidebar de la aplicación y describe su "
       "funcionalidad con el siguiente formato:", size=11)
    _bullet(doc, "¿Para qué sirve? — objetivo de negocio de la sección.")
    _bullet(doc, "Qué verá el usuario en pantalla — elementos visuales y layout.")
    _bullet(doc, "Acciones disponibles — botones y comportamientos.")
    _bullet(doc, "Filtros y segmentación — cuando aplica.")
    _bullet(doc, "Campos capturados — cuando aplica a formularios.")
    _bullet(doc, "Flujos típicos paso a paso — cómo hacer las tareas más comunes.")
    _bullet(doc, "Notas operativas, Tips y Advertencias.")
    doc.add_paragraph()

    _p(doc,
       "Las secciones están agrupadas exactamente como aparecen en la barra lateral del "
       "sistema (de arriba hacia abajo): Panel General, Empresa, Planeación Estratégica, "
       "Financials, Activos y Contratos, Cumplimiento, Personal, Inversionistas, "
       "Configuración y Compras.", size=11)
    doc.add_page_break()

    # Tabla de Contenido
    _h(doc, "Contenido", level=1)
    for grupo in build_sections():
        _p(doc, grupo["grupo"], size=11, bold=True, color=COLOR_H1, space_after=2)
        for sec in grupo["secciones"]:
            _bullet(doc, sec["titulo"])
    doc.add_page_break()

    # Cuerpo
    for grupo in build_sections():
        _h(doc, grupo["grupo"], level=1)
        for sec in grupo["secciones"]:
            render_section(doc, sec)
        doc.add_page_break()

    # Cierre
    _p(doc, "— Fin del documento —", size=10, italic=True, color=COLOR_SUBTLE,
       align=WD_ALIGN_PARAGRAPH.CENTER)

    return doc


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc = build_document()
    doc.save(str(OUT_PATH))
    print(f"Documento funcional generado en: {OUT_PATH}")


if __name__ == "__main__":
    main()
