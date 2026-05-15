#!/usr/bin/env python3
"""Generate the end-user manual for the TMS Finance Dashboard.

Produces a hands-on, step-by-step Word manual covering every sidebar
section with: propósito, prerrequisitos, cómo llegar, recorrido de pantalla,
procedimientos numerados, errores comunes, tips, preguntas frecuentes y
glosario final.

Output: ~/Desktop/TMS Finance App/Manual_Usuario_Final_Finanzas_TMS.docx
"""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor, Cm

OUT_PATH = Path.home() / "Desktop" / "TMS Finance App" / "Manual_Usuario_Final_Finanzas_TMS.docx"

COLOR_TITLE  = RGBColor(0x1B, 0x3A, 0x5C)
COLOR_H1     = RGBColor(0x2E, 0x75, 0xB6)
COLOR_H2     = RGBColor(0x7C, 0x3A, 0xED)
COLOR_H3     = RGBColor(0x1F, 0x29, 0x37)
COLOR_SUBTLE = RGBColor(0x6B, 0x72, 0x80)
COLOR_OK     = RGBColor(0x16, 0x65, 0x34)
COLOR_WARN   = RGBColor(0xB9, 0x1C, 0x1C)
COLOR_INFO   = RGBColor(0x0F, 0x76, 0x6E)


def _font(run, size=None, bold=None, color=None, italic=None, name="Calibri", mono=False):
    run.font.name = "Consolas" if mono else name
    if size is not None: run.font.size = Pt(size)
    if bold is not None: run.font.bold = bold
    if italic is not None: run.font.italic = italic
    if color is not None: run.font.color.rgb = color


def _p(doc, text, *, size=11, bold=False, italic=False, color=None, align=None,
       space_after=4, mono=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if align is not None: p.alignment = align
    r = p.add_run(text)
    _font(r, size=size, bold=bold, italic=italic, color=color, mono=mono)
    return p


def _h(doc, text, *, level=1):
    sizes = {0: 24, 1: 17, 2: 13.5, 3: 12}
    colors = {0: COLOR_TITLE, 1: COLOR_H1, 2: COLOR_H2, 3: COLOR_H3}
    return _p(doc, text, size=sizes.get(level, 11), bold=True,
              color=colors.get(level, COLOR_H3),
              space_after=6 if level <= 1 else 3)


def _bullet(doc, text, *, level=0):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Cm(0.6 + 0.6 * level)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    _font(r, size=10.5)


def _num(doc, text):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    _font(r, size=10.5)


def _kv(doc, label, value):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.3)
    p.paragraph_format.space_after = Pt(2)
    r1 = p.add_run(f"{label}: ")
    _font(r1, size=10.5, bold=True, color=COLOR_H3)
    r2 = p.add_run(value)
    _font(r2, size=10.5)


def _callout(doc, kind, body):
    palette = {
        "tip":   ("💡 Tip",         COLOR_OK),
        "warn":  ("⚠️ Advertencia", COLOR_WARN),
        "info":  ("ℹ️ Nota",        COLOR_INFO),
        "faq":   ("❓ FAQ",          COLOR_H2),
        "error": ("🛠 Error común",  COLOR_WARN),
    }
    icon, c = palette.get(kind, ("ℹ️", COLOR_INFO))
    _p(doc, icon, size=10.5, bold=True, color=c, space_after=1)
    _p(doc, body, size=10.5, italic=True, color=COLOR_SUBTLE, space_after=8)


def _ruta(doc, text):
    _p(doc, "Cómo llegar", size=11, bold=True, color=COLOR_H3, space_after=1)
    _p(doc, text, size=10.5, italic=True, color=COLOR_SUBTLE, space_after=6, mono=True)


def _paso(doc, text):
    _num(doc, text)


# ─────────────────────────────────────────────────────────────────────────────
# Content for every section
# ─────────────────────────────────────────────────────────────────────────────

def sec(doc, *, id_, titulo, objetivo, ruta, requisitos=None, pantalla=None,
        acciones=None, procedimientos=None, errores=None, tips=None, faqs=None,
        roles=None):
    """Render a complete section."""
    _h(doc, f"{id_} {titulo}", level=2)
    _p(doc, "Objetivo", size=11, bold=True, color=COLOR_H3, space_after=1)
    _p(doc, objetivo, size=10.5)

    _ruta(doc, ruta)

    if requisitos:
        _p(doc, "Antes de empezar", size=11, bold=True, color=COLOR_H3, space_after=1)
        for r in requisitos:
            _bullet(doc, r)

    if roles:
        _p(doc, "Quién lo usa", size=11, bold=True, color=COLOR_H3, space_after=1)
        for r in roles:
            _bullet(doc, r)

    if pantalla:
        _p(doc, "Recorrido de pantalla", size=11, bold=True, color=COLOR_H3, space_after=1)
        for item in pantalla:
            _bullet(doc, item)

    if acciones:
        _p(doc, "Qué puedes hacer", size=11, bold=True, color=COLOR_H3, space_after=1)
        for a in acciones:
            _bullet(doc, a)

    if procedimientos:
        _p(doc, "Procedimientos paso a paso", size=11, bold=True, color=COLOR_H3, space_after=1)
        for proc in procedimientos:
            _p(doc, proc["titulo"], size=11, bold=True, color=COLOR_H2, space_after=2)
            for paso in proc["pasos"]:
                _paso(doc, paso)
            if proc.get("resultado"):
                _p(doc, f"Resultado esperado: {proc['resultado']}",
                   size=10.5, italic=True, color=COLOR_SUBTLE, space_after=6)

    if errores:
        _p(doc, "Errores comunes y cómo resolverlos", size=11, bold=True, color=COLOR_H3, space_after=1)
        for e in errores:
            _callout(doc, "error", e)

    if tips:
        for t in tips:
            _callout(doc, "tip", t)

    if faqs:
        _p(doc, "Preguntas frecuentes", size=11, bold=True, color=COLOR_H3, space_after=1)
        for q, a in faqs:
            _p(doc, f"P: {q}", size=10.5, bold=True, color=COLOR_H3, space_after=1)
            _p(doc, f"R: {a}", size=10.5, space_after=6)

    doc.add_paragraph()


# ─────────────────────────────────────────────────────────────────────────────
# Build the document
# ─────────────────────────────────────────────────────────────────────────────

def build() -> Document:
    doc = Document()
    for s in doc.sections:
        s.top_margin = s.bottom_margin = Cm(2.0)
        s.left_margin = s.right_margin = Cm(2.2)

    # ── Portada ─────────────────────────────────────────────────────────
    _p(doc, "Sistema de Finanzas TMS", size=28, bold=True, color=COLOR_TITLE,
       align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Manual de Usuario Final", size=18, bold=True, color=COLOR_H1,
       align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Guía paso a paso para cada sección de la aplicación",
       size=12, color=COLOR_SUBTLE, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Abril 2026 · Versión viva del sistema",
       size=10, color=COLOR_SUBTLE, align=WD_ALIGN_PARAGRAPH.CENTER)
    doc.add_paragraph()

    # ── Introducción general ────────────────────────────────────────────
    _h(doc, "Bienvenida", level=1)
    _p(doc,
       "Este manual está escrito para ti, el usuario final. No importa si eres "
       "nuevo en el Sistema de Finanzas TMS o llevas tiempo usándolo — aquí "
       "encontrarás, sección por sección, exactamente qué hacer, dónde hacer "
       "clic y qué esperar.", size=11)
    _p(doc, "Estructura de cada capítulo:", size=11, bold=True, color=COLOR_H3, space_after=2)
    _bullet(doc, "Objetivo — qué se logra en esa sección.")
    _bullet(doc, "Cómo llegar — ruta desde el menú lateral.")
    _bullet(doc, "Antes de empezar — prerrequisitos o cargas previas necesarias.")
    _bullet(doc, "Recorrido de pantalla — dónde está cada cosa.")
    _bullet(doc, "Qué puedes hacer — resumen de acciones.")
    _bullet(doc, "Procedimientos paso a paso — flujos numerados.")
    _bullet(doc, "Errores comunes y cómo resolverlos — con la receta de fix.")
    _bullet(doc, "Tips y FAQs — atajos y dudas frecuentes.")
    doc.add_page_break()

    _h(doc, "1. Primeros Pasos", level=1)

    _h(doc, "1.1 Iniciar la aplicación", level=2)
    _paso(doc, "Abre Launchpad o el Finder y ejecuta 'TMS Finance'.")
    _paso(doc, "Espera a que la ventana cargue (verás el logo de la app).")
    _paso(doc, "Ingresa tu email y contraseña. El usuario bootstrap es allorente@tms-lp.com.")
    _paso(doc, "Al entrar, verás el Panel General (Dashboard).")
    _callout(doc, "info",
             "La aplicación funciona 100% local: todo vive en tu Mac, en la carpeta "
             "~/.tms-finance/. No requiere internet salvo para cargar librerías de "
             "gráficas la primera vez.")

    _h(doc, "1.2 Conocer la interfaz", level=2)
    _bullet(doc, "Barra lateral izquierda: menú de navegación agrupado por tema (Panel, Financials, Cumplimiento, etc.).")
    _bullet(doc, "Encabezado superior: título de la página activa, descripción y botones globales (Export, Import, Save cuando aplica).")
    _bullet(doc, "Área central: contenido de la sección activa.")
    _bullet(doc, "Barra de herramientas del módulo: filtros, botones de acción rápida.")
    _bullet(doc, "Toast en la parte inferior: confirmaciones ('Guardado', 'Importado', 'Eliminado').")
    _bullet(doc, "Modales: ventanas flotantes para alta/edición y flujos de aprobación.")

    _h(doc, "1.3 Convenciones globales", level=2)
    _bullet(doc, "Los colores verde/rojo en deltas YoY indican dirección positiva o negativa.")
    _bullet(doc, "Los campos con borde azul al seleccionar son editables; los grises en fondo gris claro son solo lectura.")
    _bullet(doc, "Los asteriscos (*) junto a una etiqueta indican campo obligatorio.")
    _bullet(doc, "Los botones con ⬇ importan datos; los botones con ⬆ o 'Export' descargan datos.")
    _bullet(doc, "Clic derecho no tiene menú contextual — todo se hace con clic izquierdo.")

    _callout(doc, "tip",
             "Presiona F12 si necesitas ver el inspector (solo para depuración avanzada). "
             "La mayoría de errores visuales se resuelven recargando la página con Cmd+R.")
    doc.add_page_break()

    # ── Capítulo 2: Panel General ───────────────────────────────────────
    _h(doc, "2. Panel General", level=1)
    sec(doc,
        id_="2.1",
        titulo="Dashboard (Panel Principal)",
        objetivo=("Tener en una sola vista los indicadores clave del grupo TMS: ventas YTD, "
                  "utilidad, AR, OCs pendientes y alertas de cumplimiento."),
        ruta="Sidebar → Dashboard",
        requisitos=["Haber cargado el último archivo de transacciones de QuickBooks para que los KPIs reflejen datos actuales."],
        pantalla=[
            "Fila de tarjetas KPI con el valor grande y su variación YoY en color.",
            "Gráfica de ingresos mensuales en el centro.",
            "Panel lateral de alertas con links directos a los módulos.",
        ],
        acciones=[
            "Clic en una tarjeta navega al módulo origen.",
            "Clic en una alerta navega al módulo que la generó.",
        ],
        procedimientos=[
            {
                "titulo": "Refrescar los KPIs después de una carga",
                "pasos": [
                    "Carga el nuevo archivo en Financials → Overview (Upload CSV).",
                    "Regresa a Dashboard haciendo clic en 'Dashboard' en el sidebar.",
                    "Verifica que las tarjetas muestren el valor actualizado.",
                ],
                "resultado": "Los KPIs reflejan el último archivo importado.",
            },
        ],
        tips=[
            "Si un KPI marca '—', significa que no hay dato para el año en curso. Carga el archivo fuente correspondiente y vuelve al Dashboard.",
        ],
    )
    doc.add_page_break()

    # ── Capítulo 3: Empresa ─────────────────────────────────────────────
    _h(doc, "3. Empresa", level=1)
    sec(doc,
        id_="3.1",
        titulo="Company Profile",
        objetivo="Mantener la ficha legal de cada entidad (TMS, Landstar, QHE México) y cargar sus documentos corporativos.",
        ruta="Sidebar → Empresa → Company",
        roles=["Contabilidad", "Legal", "Dirección General"],
        pantalla=[
            "Pestañas superiores: TMS / Landstar / QHE Mex.",
            "Formulario con datos fiscales, dirección y contactos.",
            "Panel inferior con lista de documentos subidos.",
        ],
        acciones=[
            "Editar Company Profile (modal con todos los campos).",
            "Upload Document (por entidad).",
            "Eliminar documento con la 'x' roja (requiere confirmación).",
        ],
        procedimientos=[
            {
                "titulo": "Actualizar la Constancia de Situación Fiscal de QHE México",
                "pasos": [
                    "Clic en la pestaña 'QHE Mex'.",
                    "Clic en 'Upload Document' en la sección Documentos.",
                    "Selecciona el PDF desde Finder.",
                    "Espera el toast 'Document uploaded'.",
                    "Verifica que aparezca en la lista con fecha y tamaño.",
                ],
                "resultado": "La nueva CSF queda en ~/.tms-finance/company_docs/qhemex/ y disponible para auditoría.",
            },
        ],
        errores=[
            "'File not found' al abrir documento: el archivo fue movido o borrado del disco. Re-subir.",
            "No puedes editar nombre de empresa: solo el usuario con rol Admin puede modificar campos fiscales.",
        ],
    )
    doc.add_page_break()

    # ── Capítulo 4: Planeación Estratégica ──────────────────────────────
    _h(doc, "4. Planeación Estratégica", level=1)

    sec(doc,
        id_="4.1",
        titulo="Strategic Plan",
        objetivo="Documentar y dar seguimiento al plan estratégico multianual: visión, pilares, objetivos y KPIs.",
        ruta="Sidebar → Planeación Estratégica → Strategic Plan",
        pantalla=[
            "Vista por pilar estratégico con tarjetas.",
            "Tabla de objetivos con columnas KPI, Baseline, Meta, Avance %, Estatus.",
            "Sección de documentos adjuntos (board decks).",
        ],
        acciones=[
            "Agregar pilar estratégico.",
            "Agregar objetivo con responsable (dropdown de empleados activos).",
            "Marcar objetivo como Completado / En Riesgo / En Pausa.",
            "Subir presentación de soporte.",
        ],
        procedimientos=[
            {
                "titulo": "Capturar un nuevo objetivo anual",
                "pasos": [
                    "Clic en '+ Add Objective' dentro del pilar correspondiente.",
                    "Captura título, descripción, KPI de medición.",
                    "Ingresa Baseline (punto de partida) y Meta.",
                    "Asigna responsable desde el dropdown.",
                    "Clic en Save.",
                    "Conforme avance el año, actualiza el campo 'Actual' — el % se calcula solo.",
                ],
            },
        ],
        tips=[
            "Usa nombres de KPI cortos y con unidad (ej. 'Revenue TMS (USD)'). Facilita la lectura en reportes.",
        ],
    )

    sec(doc,
        id_="4.2",
        titulo="Performance",
        objetivo="Evaluar el desempeño trimestral de empleados con KPIs, calificaciones y comentarios del supervisor.",
        ruta="Sidebar → Planeación Estratégica → Performance",
        pantalla=[
            "Lista de empleados a la izquierda (filtro por entidad).",
            "Panel derecho con KPIs del empleado seleccionado.",
            "Pestañas por periodo: Q1, Q2, Q3, Q4 y Anual.",
        ],
        procedimientos=[
            {
                "titulo": "Capturar evaluación trimestral",
                "pasos": [
                    "Selecciona al empleado en la lista izquierda.",
                    "Elige la pestaña del trimestre (ej. Q2).",
                    "Captura cada KPI: meta, valor real y calificación (1-5 o %).",
                    "Escribe comentarios en la última columna.",
                    "Clic en Save.",
                ],
            },
        ],
    )
    doc.add_page_break()

    # ── Capítulo 5: Financials (amplio) ─────────────────────────────────
    _h(doc, "5. Financials", level=1)
    _p(doc, "Este capítulo cubre el núcleo del sistema: importación de QuickBooks, "
            "reportes P&L, análisis de ventas y AR, planeación financiera y cierre de mes.",
       size=11)

    sec(doc,
        id_="5.1",
        titulo="Overview",
        objetivo="Ver la foto consolidada de ingresos, costos y utilidad con comparativo YoY y drill-down a transacciones.",
        ruta="Sidebar → Financials → Overview",
        requisitos=[
            "Archivo de transacciones QuickBooks cargado (CSV del año en curso).",
            "Account mapping configurado en Settings.",
        ],
        pantalla=[
            "Tarjetas KPI: Revenue, COGS, Gross Profit, OPEX, EBITDA, Net Income.",
            "Gráfica de barras mensuales.",
            "Tabla de las 20 cuentas QB más significativas.",
        ],
        procedimientos=[
            {
                "titulo": "Cargar un nuevo CSV de QuickBooks",
                "pasos": [
                    "Clic en 'Upload CSV' en la barra superior.",
                    "Selecciona el archivo de QuickBooks (formato Transaction Pro).",
                    "Espera el toast 'N transactions loaded'.",
                    "Revisa la tabla y verifica totales contra QB directamente.",
                ],
                "resultado": "Las transacciones se insertan en la tabla transactions con fiscal_year, pl_category, etc.",
            },
            {
                "titulo": "Ver detalle de una cuenta",
                "pasos": [
                    "Ubica la cuenta en la tabla de Overview.",
                    "Haz clic en el número (monto).",
                    "Se abre un modal con todas las transacciones.",
                    "Exporta con 'Export CSV' si necesitas análisis fuera de la app.",
                ],
            },
        ],
        errores=[
            "'No transactions for selected year': revisa el filtro de año o carga el archivo correspondiente.",
            "'Account not mapped — shown as Other': agrega la cuenta en Settings → Account Mapping y recarga.",
        ],
    )

    sec(doc,
        id_="5.2",
        titulo="P&L",
        objetivo="Ver el estado de resultados con columnas YoY y navegar cuenta por cuenta.",
        ruta="Sidebar → Financials → P&L",
        pantalla=[
            "Tabla con filas por cuenta y columnas por año + YoY $ / YoY %.",
            "Totales en negrita: Revenue, COGS, Gross Profit, OPEX, Net Income.",
            "Celdas verdes si YoY es positivo, rojas si es negativo.",
        ],
        procedimientos=[
            {
                "titulo": "Exportar el P&L a Excel",
                "pasos": [
                    "Selecciona los años a incluir con el filtro multi-select.",
                    "Clic en 'Export Excel'.",
                    "Elige la carpeta destino.",
                    "Abre el archivo para ver hojas separadas por bloque.",
                ],
            },
        ],
    )

    sec(doc,
        id_="5.3",
        titulo="Sales Breakdown",
        objetivo="Analizar ventas por cliente, Main LOB y Sub LOB con pestañas por unidad (TMS, Landstar, QHE Mex).",
        ruta="Sidebar → Financials → Sales Breakdown",
        pantalla=[
            "Barra superior con pestañas de entidad.",
            "Filtros multi-select de año/cuatrimestre/mes/cliente.",
            "Bloques: Revenue by Customer, Revenue by Main LOB, Revenue by Sub LOB.",
            "Waterfall de crecimiento/caída en Sub LOBs.",
        ],
        procedimientos=[
            {
                "titulo": "Ver las ventas TMS del trimestre seleccionando clientes específicos",
                "pasos": [
                    "Clic en la pestaña 'TMS Sales'.",
                    "En filtros, desmarca 'All Quarters' y deja solo Q1 (u otro).",
                    "En el dropdown 'Select Customer', desmarca 'All Customers' y marca los clientes deseados.",
                    "Observa cómo las tablas y gráficas se actualizan automáticamente.",
                ],
            },
        ],
    )

    sec(doc,
        id_="5.4",
        titulo="COGS",
        objetivo="Desglosar el costo de ventas en Transporte y Almacén con todas sus subcategorías.",
        ruta="Sidebar → Financials → COGS",
        acciones=[
            "Clic en subcategoría → abre cuentas QB que la alimentan.",
            "Exportar CSV con 'Export CSV'.",
        ],
    )

    sec(doc,
        id_="5.5",
        titulo="OPEX",
        objetivo="Analizar gastos operativos por subcategoría y detectar desviaciones YoY.",
        ruta="Sidebar → Financials → OPEX",
        procedimientos=[
            {
                "titulo": "Investigar un aumento anómalo",
                "pasos": [
                    "Ordena la tabla por 'YoY %' descendente.",
                    "Clic en la subcategoría con mayor aumento.",
                    "Revisa cuentas QB específicas.",
                    "Clic en una cuenta para ver transacciones y validar si son recurrentes o extraordinarias.",
                ],
            },
        ],
    )

    sec(doc,
        id_="5.6",
        titulo="AR Analysis",
        objetivo="Ver el aging de cuentas por cobrar por cliente y entidad.",
        ruta="Sidebar → Financials → AR Analysis",
        pantalla=[
            "Tarjetas: AR total, % > 60 días, % > 90 días.",
            "Tabla cliente / 0-30 / 31-60 / 61-90 / 90+.",
            "Gráfica de tendencia mensual de AR promedio.",
        ],
    )

    sec(doc,
        id_="5.7",
        titulo="Days to Invoice",
        objetivo="Medir el tiempo entre servicio y emisión de factura para detectar cuellos de botella de facturación.",
        ruta="Sidebar → Financials → Days to Invoice",
    )

    sec(doc,
        id_="5.8",
        titulo="Tax Returns",
        objetivo="Llevar registro de declaraciones fiscales con acuses adjuntos.",
        ruta="Sidebar → Financials → Tax Returns",
        procedimientos=[
            {
                "titulo": "Registrar una declaración presentada",
                "pasos": [
                    "Clic en '+ New Tax Return'.",
                    "Selecciona la empresa (TMS / Landstar / QHE Mex).",
                    "Elige tipo (Federal / Estatal / Municipal) y periodo.",
                    "Captura monto pagado y número de referencia.",
                    "Clic en Save.",
                    "Clic en 'Upload Acknowledgement' y sube el PDF del acuse.",
                ],
            },
        ],
    )

    sec(doc,
        id_="5.9",
        titulo="Balance Sheet",
        objetivo="Generar Balance General por año con saldos iniciales calibrados.",
        ruta="Sidebar → Financials → Balance Sheet",
        procedimientos=[
            {
                "titulo": "Calibrar saldos iniciales",
                "pasos": [
                    "Clic en 'Calibrate Opening Balances'.",
                    "Elige el primer año registrado.",
                    "Ingresa los saldos de cada cuenta al 1 de enero de ese año.",
                    "Clic en Save — la app recalculará balances subsecuentes.",
                ],
            },
        ],
    )

    sec(doc,
        id_="5.10",
        titulo="Business Volumes / LOB Volumes / OTR Loads / Customer Volumes",
        objetivo="Analizar volúmenes operativos (cargas, embarques, transacciones) desde distintos ángulos.",
        ruta="Sidebar → Financials → (Business Volumes | LOB Volumes | OTR Loads | Customer Volumes)",
        pantalla=[
            "Cada vista es similar: filtros de año/mes + gráfica + tabla.",
            "Customer Volumes trae multi-select de clientes.",
        ],
    )

    sec(doc,
        id_="5.11",
        titulo="LOB Financials",
        objetivo="Ver P&L separado por Main LOB (Warehouse, Traffic, FFWD) con reglas de asignación.",
        ruta="Sidebar → Financials → LOB Financials",
        pantalla=[
            "Pestañas: P&L, Warehouse, Traffic, FFWD.",
            "Cada pestaña repite la estructura del P&L con filtros.",
        ],
    )

    sec(doc,
        id_="5.12",
        titulo="Financial Planning (Presupuesto)",
        objetivo="Capturar el presupuesto anual por mes y comparar real vs presupuestado.",
        ruta="Sidebar → Financials → Financial Planning",
        procedimientos=[
            {
                "titulo": "Crear el presupuesto del año con base en el anterior",
                "pasos": [
                    "Entra a la sub-pestaña Overview.",
                    "Clic en 'Copy from Previous Year'.",
                    "Aplica ajuste porcentual si corresponde (ej. +10% en Revenue).",
                    "Ajusta líneas específicas manualmente.",
                    "Clic en Save.",
                ],
            },
        ],
    )

    sec(doc,
        id_="5.13",
        titulo="Month-End Closing",
        objetivo="Correr el cierre mensual con checklist, variance analysis y PDF del paquete.",
        ruta="Sidebar → Financials → Month-End Closing",
        pantalla=[
            "Selector de Mes / Año en la parte superior.",
            "Lista de tareas con responsables, fechas y estatus.",
            "Panel 'Variance Analysis' (Real vs Presupuesto).",
            "Botón 'Generate Closing Package (PDF)' al final.",
        ],
        procedimientos=[
            {
                "titulo": "Cerrar un mes contable",
                "pasos": [
                    "Selecciona Mes = mes-a-cerrar y Año correspondiente.",
                    "Revisa la lista de tareas y marca cada una conforme se vayan completando.",
                    "Abre 'Variance Analysis' y revisa desviaciones > 5%.",
                    "Añade comentarios en tareas donde hubo observaciones.",
                    "Clic en 'Generate Closing Package (PDF)' para exportar.",
                    "Clic en 'Lock Period' (requiere rol Admin) — queda snapshot inmutable.",
                ],
            },
        ],
        errores=[
            "'Cannot lock — unchecked mandatory tasks': completa o marca como 'No aplica' todas las tareas obligatorias.",
            "Budget no aparece: primero captura/copia el presupuesto en Financial Planning.",
        ],
    )
    doc.add_page_break()

    # ── Capítulo 6: Activos y Contratos ─────────────────────────────────
    _h(doc, "6. Activos y Contratos", level=1)

    sec(doc,
        id_="6.1",
        titulo="Asset Management",
        objetivo="Registrar activos fijos con valor, depreciación y documentos.",
        ruta="Sidebar → Activos y Contratos → Asset Management",
        procedimientos=[
            {
                "titulo": "Dar de alta un nuevo vehículo",
                "pasos": [
                    "Clic en '+ New Asset'.",
                    "Categoría: Vehicle.",
                    "Captura marca, modelo, año, placas, valor de adquisición y vida útil.",
                    "Clic en Save.",
                    "Sube la factura y fotos desde 'Upload Document'.",
                ],
            },
        ],
    )

    sec(doc,
        id_="6.2",
        titulo="Contracts",
        objetivo="Centralizar contratos con contraparte, vigencia y documentos anexos.",
        ruta="Sidebar → Activos y Contratos → Contracts",
        procedimientos=[
            {
                "titulo": "Registrar un contrato de arrendamiento",
                "pasos": [
                    "Clic en '+ New Contract'.",
                    "Selecciona tipo 'Lease'.",
                    "Captura contraparte, vigencia, monto y responsable interno.",
                    "Sube el contrato firmado y anexos.",
                    "Clic en Save.",
                ],
            },
        ],
        tips=[
            "Los contratos con vigencia vencida en < 60 días generan alerta en el Dashboard.",
        ],
    )

    sec(doc,
        id_="6.3",
        titulo="Insurance",
        objetivo="Administrar pólizas de seguros con prima, vigencia y aseguradora.",
        ruta="Sidebar → Activos y Contratos → Insurance",
    )
    doc.add_page_break()

    # ── Capítulo 7: Cumplimiento ────────────────────────────────────────
    _h(doc, "7. Cumplimiento", level=1)

    sec(doc,
        id_="7.1",
        titulo="CTPAT / OEA Compliance",
        objetivo="Gestionar el cumplimiento C-TPAT (54 requisitos CBP) segmentado por unidad de negocio: Oficina Corporativa, Almacén y Transporte.",
        ruta="Sidebar → Cumplimiento → Compliance → pestaña 'CTPAT Compliance'",
        requisitos=[
            "Tener la carpeta ~/Desktop/TMS Finance App/Compliance con procedimientos (pueden ser PDFs, Word, Excel).",
            "Conocer las 3 unidades de negocio (Corporate / Warehouse / Transportation).",
        ],
        roles=["Security Manager", "Compliance Officer", "Operaciones"],
        pantalla=[
            "Encabezado azul con KPIs de la Unidad de Negocio activa.",
            "Panel 'Compliance by Business Unit' con 3 barras de progreso clickeables.",
            "Selector de BU (Corporate / Warehouse / Transportation).",
            "Pestañas de secciones MSC filtradas por la BU activa.",
            "Detalle por requisito con Status, Responsable, Fechas, Document Control, Referencia CBP, Risk, Scope, Requirements, Evidence, Corrective Action, EN/ES docs y Control Testing.",
        ],
        procedimientos=[
            {
                "titulo": "Importar procedimientos en lote desde la carpeta Compliance",
                "pasos": [
                    "Asegúrate de que tus procedimientos estén en ~/Desktop/TMS Finance App/Compliance (puede tener subcarpetas).",
                    "Clic en '⬇ Import procedures from Compliance folder'.",
                    "Confirma el diálogo.",
                    "Espera a que termine (toast muestra cuántos se adjuntaron).",
                    "Verifica los documentos asignados en cada requisito MSC.",
                    "Ajusta manualmente si alguno quedó mal clasificado subiendo el documento correcto con 'Upload English' o 'Upload Espanol'.",
                ],
                "resultado": "Cada requisito queda con status=compliant y fechas de revisión auto-fijadas.",
            },
            {
                "titulo": "Registrar un control test (muestra de auditoría)",
                "pasos": [
                    "Abre el requisito deseado (ej. 5.3 Seal Log & Inventory).",
                    "Desplázate a la sección 'Control Testing'.",
                    "Clic en '+ Add Test Sample'.",
                    "Captura descripción, fecha, tester y resultado (Pass/Fail/Observation).",
                    "Sube la evidencia (foto, log, PDF).",
                    "El sistema guarda automáticamente al capturar.",
                ],
            },
            {
                "titulo": "Completar Document Control de un requisito",
                "pasos": [
                    "Abre el requisito.",
                    "Llena Doc ID, Versión, Effective Date, Expiration Date.",
                    "Elige Review Cycle (Monthly/Quarterly/Annual/Biennial).",
                    "Selecciona Author y Approved By del dropdown de empleados.",
                    "Captura Approval Date.",
                    "Clic en Save (o deja que autosave al salir del campo).",
                ],
            },
        ],
        errores=[
            "'No files matched': verifica que la carpeta Compliance exista y contenga archivos .pdf/.docx. Nombres genéricos como 'doc.pdf' no se reconocen; agrega palabras clave (ej. 'Seal Policy', 'Control de Sellos').",
            "Documento sube pero no aparece en la UI: recarga con Cmd+R.",
        ],
    )

    sec(doc,
        id_="7.2",
        titulo="OSHA Compliance",
        objetivo="Ejecutar checklist OSHA de seguridad laboral con evidencias.",
        ruta="Sidebar → Cumplimiento → OSHA Compliance",
    )

    sec(doc,
        id_="7.3",
        titulo="FDA Compliance",
        objetivo="Checklist FDA para mercancía regulada (principalmente DELL).",
        ruta="Sidebar → Cumplimiento → FDA Compliance",
    )

    sec(doc,
        id_="7.4",
        titulo="5S Compliance",
        objetivo="Auditorías 5S por zona del almacén con comparativo histórico.",
        ruta="Sidebar → Cumplimiento → 5S Compliance",
    )
    doc.add_page_break()

    # ── Capítulo 8: Personal ────────────────────────────────────────────
    _h(doc, "8. Personal y RRHH", level=1)

    sec(doc,
        id_="8.1",
        titulo="Employees",
        objetivo="Mantener expedientes de empleados USA y MEX con documentos por tipo.",
        ruta="Sidebar → Personal → Employees",
        procedimientos=[
            {
                "titulo": "Dar de alta un empleado",
                "pasos": [
                    "Clic en '+ New Employee'.",
                    "Captura nombre, email, entidad, puesto, departamento, supervisor, fecha de ingreso.",
                    "Clic en Save.",
                    "Abre el expediente recién creado.",
                    "Sube documentos por categoría (ID, contrato, certificaciones).",
                ],
            },
            {
                "titulo": "Cambiar el supervisor",
                "pasos": [
                    "Abre el expediente.",
                    "En el campo 'Supervisor', elige al nuevo supervisor desde el dropdown cross-entidad.",
                    "Clic en Save.",
                ],
            },
        ],
        tips=[
            "Solo empleados con status='Active' aparecen en dropdowns de solicitantes y aprobadores.",
        ],
    )

    sec(doc,
        id_="8.2",
        titulo="Org Chart",
        objetivo="Visualizar el organigrama jerárquico a partir del campo Supervisor.",
        ruta="Sidebar → Personal → Org Chart",
    )

    sec(doc,
        id_="8.3",
        titulo="Payroll",
        objetivo="Procesar y analizar la nómina semanal/mensual y los pagos a contratistas.",
        ruta="Sidebar → Personal → Payroll",
        procedimientos=[
            {
                "titulo": "Cargar archivo semanal de nómina",
                "pasos": [
                    "Clic en 'Upload Payroll'.",
                    "Selecciona el archivo Excel/CSV de la semana.",
                    "Revisa el resumen (filas procesadas, monto total).",
                    "Confirma.",
                ],
            },
        ],
    )

    sec(doc,
        id_="8.4",
        titulo="PTO",
        objetivo="Llevar el saldo y uso de vacaciones pagadas por empleado.",
        ruta="Sidebar → Personal → PTO",
    )

    sec(doc,
        id_="8.5",
        titulo="New Employee",
        objetivo="Ejecutar el onboarding con checklist estandarizado.",
        ruta="Sidebar → Personal → New Employee",
        procedimientos=[
            {
                "titulo": "Iniciar un onboarding",
                "pasos": [
                    "Clic en '+ New Onboarding'.",
                    "Selecciona al empleado recién creado.",
                    "Se despliegan las tareas por categoría (Contrato, Uniformes, Accesos, Capacitación, IT).",
                    "Marca cada tarea con responsable y fecha límite.",
                    "Sube evidencia cuando se completen.",
                ],
            },
        ],
    )

    sec(doc,
        id_="8.6",
        titulo="Employee Termination",
        objetivo="Ejecutar offboarding con checklist de entrega.",
        ruta="Sidebar → Personal → Employee Termination",
    )

    sec(doc,
        id_="8.7",
        titulo="Contractors",
        objetivo="Mantener el padrón de contratistas con estatus Active/Inactive.",
        ruta="Sidebar → Personal → Contractors",
        tips=[
            "Los contratistas Active aparecen en el dropdown de Solicitantes de Órdenes de Compra y van directo al Director de Finanzas al aprobar.",
        ],
    )
    doc.add_page_break()

    # ── Capítulo 9: Inversionistas ──────────────────────────────────────
    _h(doc, "9. Inversionistas y Reportes Ejecutivos", level=1)

    sec(doc,
        id_="9.1",
        titulo="Partner Distributions",
        objetivo="Calcular distribuciones a socios y llevar balance acumulado.",
        ruta="Sidebar → Inversionistas → Partner Distributions",
    )

    sec(doc,
        id_="9.2",
        titulo="Minority Report",
        objetivo="Capturar y reportar compras a proveedores minoritarios por trimestre (Tier 1 / Tier 2).",
        ruta="Sidebar → Inversionistas → Minority Report",
        procedimientos=[
            {
                "titulo": "Capturar un trimestre",
                "pasos": [
                    "Clic en '+ Add Quarter'.",
                    "Selecciona año y trimestre (1Q, 2Q, 3Q, 4Q).",
                    "Agrega entradas una por una con Tier, Vendor, Vendor Type (SBE/MBE/WBE), Amount.",
                    "Clic en Save.",
                    "Verifica el agregado por Tier en el panel superior.",
                ],
            },
        ],
    )

    sec(doc,
        id_="9.3",
        titulo="BOD Presentations",
        objetivo="Generar paquetes PDF para el Board of Directors con Balance, P&L y KPIs.",
        ruta="Sidebar → Inversionistas → BOD Presentations",
        procedimientos=[
            {
                "titulo": "Generar el paquete anual",
                "pasos": [
                    "Selecciona el año.",
                    "Clic en 'Preview Package'.",
                    "Revisa secciones en el modal.",
                    "Clic en 'Export to PDF'.",
                ],
            },
        ],
    )
    doc.add_page_break()

    # ── Capítulo 10: Configuración ──────────────────────────────────────
    _h(doc, "10. Configuración y Administración", level=1)

    sec(doc,
        id_="10.1",
        titulo="Settings",
        objetivo="Ajustar umbrales, ver el Runtime Error Log y restablecer mapeos.",
        ruta="Sidebar → Configuración → Settings",
        acciones=[
            "Editar umbrales de alertas (revenue %, cost % of sales).",
            "Ver/limpiar Runtime Error Log (últimos 200 errores de UI).",
            "Restablecer Account Mapping y Class Mapping a valores por defecto.",
        ],
        errores=[
            "Si el Runtime Error Log muestra muchos errores similares, copia el texto y envíalo al equipo de IT para análisis.",
        ],
    )

    sec(doc,
        id_="10.2",
        titulo="Users",
        objetivo="Administrar usuarios, roles y permisos.",
        ruta="Sidebar → Configuración → Users",
        procedimientos=[
            {
                "titulo": "Crear un usuario con rol específico",
                "pasos": [
                    "Clic en '+ New User'.",
                    "Captura email, nombre y contraseña temporal.",
                    "Selecciona rol (Admin / Finance / Compliance / Operations / Read-Only).",
                    "Marca los módulos a los que tendrá acceso.",
                    "Clic en Save.",
                    "Comparte la contraseña temporal de forma segura; el usuario deberá cambiarla al primer login.",
                ],
            },
            {
                "titulo": "Resetear contraseña",
                "pasos": [
                    "Busca al usuario en la lista.",
                    "Clic en 'Reset Password'.",
                    "Captura nueva contraseña temporal.",
                    "Clic en Save.",
                    "Envía la contraseña al usuario por canal seguro.",
                ],
            },
        ],
    )

    sec(doc,
        id_="10.3",
        titulo="Audit Log",
        objetivo="Consultar la bitácora de cambios del sistema.",
        ruta="Sidebar → Configuración → Audit Log",
        pantalla=[
            "Filtros: Fecha inicio/fin, usuario, operación (insert/update/delete/...), tabla.",
            "Tabla de resultados con ts, operation, table, record_id, detail.",
            "Botón 'Export CSV' para descargar.",
        ],
    )

    sec(doc,
        id_="10.4",
        titulo="Allocation Tables",
        objetivo="Configurar reglas de asignación de ingresos por Sub LOB.",
        ruta="Sidebar → Configuración → Allocation Tables",
        tips=[
            "Al modificar porcentajes, guarda y refresca LOB Financials para ver el impacto.",
        ],
    )

    sec(doc,
        id_="10.5",
        titulo="Cost Allocation",
        objetivo="Asignar costos compartidos (payroll, rent, utilities) a LOBs específicos.",
        ruta="Sidebar → Configuración → Cost Allocation",
    )
    doc.add_page_break()

    # ── Capítulo 11: Compras ────────────────────────────────────────────
    _h(doc, "11. Compras", level=1)

    sec(doc,
        id_="11.1",
        titulo="Purchase Orders",
        objetivo="Generar, enviar a aprobación y dar seguimiento a órdenes de compra con flujo por monto y tipo de solicitante.",
        ruta="Sidebar → Compras → Purchase Orders",
        requisitos=[
            "Tener al solicitante dado de alta como empleado Active o contratista Active.",
            "Tener al proveedor en el catálogo Vendors (o usar opción 'Other' para casos ad-hoc).",
        ],
        pantalla=[
            "Filtros de estatus: All / Draft / Pend. Supervisor / Pend. Finance Director / Approved / Rejected / Cancelled / Executed.",
            "Cards por OC con número, estatus, total, solicitante, proveedor, aprobaciones y acciones.",
            "Botón '+ New Purchase Order' arriba a la derecha.",
        ],
        procedimientos=[
            {
                "titulo": "Crear y enviar una OC nueva",
                "pasos": [
                    "Clic en '+ New Purchase Order'.",
                    "En el campo Applicant, selecciona tu nombre (empleado o contratista) del dropdown.",
                    "Verifica que Email y Department se hayan auto-rellenado.",
                    "Revisa el banner azul que indica al Approver (tu supervisor) o el mensaje morado si eres contratista.",
                    "En Vendor, elige al proveedor del dropdown. Si no existe, elige 'Other' y escribe el nombre.",
                    "Captura Request Date y Priority (Normal/Urgent).",
                    "Agrega items con '+ Add Item': descripción, cantidad, unidad, precio unitario.",
                    "Escribe la justificación en 'Justification'.",
                    "Clic en Save — la OC queda en Draft.",
                    "Regresa al listado, encuentra tu OC y clic en 'Submit for Approval'.",
                    "El sistema calcula el nivel y la manda al aprobador correspondiente.",
                ],
                "resultado": "Tu OC queda en estado Pend. Supervisor o Pend. Finance Director según monto y tipo.",
            },
            {
                "titulo": "Aprobar una OC como supervisor",
                "pasos": [
                    "Filtra por 'Pend. Supervisor'.",
                    "Abre la OC y revisa items, justificación y proveedor.",
                    "Clic en 'Approve (Supervisor)'.",
                    "Captura tu nombre y notas opcionales.",
                    "Confirma — si el monto ≥ $25,000 USD pasa a Pend. Finance Director; si no, queda Approved.",
                ],
            },
            {
                "titulo": "Rechazar una OC",
                "pasos": [
                    "Abre la OC en estado Pendiente.",
                    "Clic en 'Reject'.",
                    "Captura tu nombre y el motivo del rechazo (obligatorio).",
                    "Confirma — la OC queda Rejected y el solicitante puede editarla y volver a enviar.",
                ],
            },
            {
                "titulo": "Generar el PDF de una OC aprobada",
                "pasos": [
                    "Localiza la OC en estado Approved o Executed.",
                    "Clic en 'Generate PDF'.",
                    "Espera el toast 'PDF generated'.",
                    "Se abre automáticamente; usa el botón 'Open PDF' para reabrirlo después.",
                ],
            },
        ],
        errores=[
            "'Applicant is required': elige un solicitante del dropdown.",
            "'Add at least one item': agrega al menos una línea con descripción en Items.",
            "'Date is required': captura la fecha de solicitud.",
            "OC no pasa a Pend. Director aunque excede $25k: verifica que applicant_type sea 'employee'; si es 'contractor' va directo al Director.",
        ],
        tips=[
            "Las OC < $5,000 USD quedan auto-aprobadas al enviar (se marcan 'Approved' automáticamente).",
            "Cambiar al solicitante en una OC Draft recalcula el Approver y la ruta del flujo.",
        ],
    )

    sec(doc,
        id_="11.2",
        titulo="Vendors (Catálogo de Proveedores)",
        objetivo="Mantener el catálogo maestro de proveedores con datos fiscales, bancarios y documentos (W-9, CSF, contratos).",
        ruta="Sidebar → Compras → Vendors",
        pantalla=[
            "Buscador por nombre, tax ID, email o contacto.",
            "Filtro por estatus (All / Active / Inactive).",
            "Tabla con columnas Name, Tax ID, Contact, Email, Phone, Terms, Docs, Status.",
            "Botones '+ New Vendor' y '⬇ Import from AP (2025 CSV)'.",
        ],
        procedimientos=[
            {
                "titulo": "Importar proveedores del archivo de AP en un clic",
                "pasos": [
                    "Clic en '⬇ Import from AP (2025 CSV)'.",
                    "Confirma el diálogo.",
                    "El sistema lee Finance/TMS/2025 Transactions Transaction Pro 2.csv y extrae los nombres distintos con cuenta 'Accounts Payable'.",
                    "Revisa el toast que indica cuántos nuevos se insertaron y cuántos ya existían.",
                    "Abre cada vendor nuevo y complete los datos faltantes (Tax ID, email, etc.).",
                ],
            },
            {
                "titulo": "Dar de alta un vendor manualmente",
                "pasos": [
                    "Clic en '+ New Vendor'.",
                    "Captura Name (obligatorio); el resto de campos son opcionales pero recomendados.",
                    "Llena Tax ID, Tax Classification, Contact info, Address, Banking info y Payment Terms.",
                    "Clic en Save Vendor — el modal permanece abierto y habilita documentos.",
                    "Clic en '+ Upload Document' y sube W-9, Constancia, contratos, seguros.",
                ],
            },
            {
                "titulo": "Dar de baja un vendor",
                "pasos": [
                    "Busca el vendor en la lista.",
                    "Clic en 'Edit'.",
                    "Cambia Status a 'Inactive'.",
                    "Clic en Save.",
                    "Alternativa: clic en 'Delete' — solo si no tiene OCs asociadas (requiere confirmación).",
                ],
            },
        ],
        errores=[
            "'A vendor named X already exists': el sistema valida nombres únicos (case-insensitive). Usa otro nombre o edita el existente.",
            "'Vendor name is required': captura al menos el nombre.",
            "Documento no se ve en la lista: refresca con Cmd+R; si persiste, revisa ~/.tms-finance/vendor_docs/<id>/.",
        ],
        faqs=[
            ("¿Puedo sobreescribir los datos de un vendor al reimportar del CSV de AP?",
             "No — la importación respeta vendors manuales y solo agrega nombres nuevos. Para actualizar un vendor existente, edítalo directamente."),
            ("¿Qué pasa si borro un vendor que ya tiene OCs emitidas?",
             "Las OCs conservan el vendor_id y el proveedor_nombre en la tabla ordenes_compra, pero perderás el catálogo. Mejor marca el vendor como Inactive."),
            ("¿Dónde se guardan los documentos del vendor?",
             "En ~/.tms-finance/vendor_docs/<vendor_id>/ dentro de tu carpeta de usuario."),
        ],
    )
    doc.add_page_break()

    # ── Apéndice: Glosario ──────────────────────────────────────────────
    _h(doc, "Apéndice A. Glosario de Términos", level=1)
    glosario = [
        ("AR", "Accounts Receivable — cuentas por cobrar."),
        ("BOD", "Board of Directors — Consejo de Administración."),
        ("COGS", "Cost of Goods Sold — costo de ventas."),
        ("C-TPAT", "Customs-Trade Partnership Against Terrorism — programa voluntario de la CBP de USA."),
        ("CBP", "U.S. Customs and Border Protection."),
        ("EBITDA", "Earnings Before Interest, Taxes, Depreciation and Amortization."),
        ("FDA", "Food and Drug Administration — agencia regulatoria de EE.UU."),
        ("FFWD", "Freight Forwarding — agenciamiento de carga."),
        ("KPI", "Key Performance Indicator — indicador clave."),
        ("LOB", "Line of Business — línea de negocio."),
        ("LTL", "Less Than Truckload — carga parcial."),
        ("MSC", "Minimum Security Criteria — 11 dominios C-TPAT exigidos por CBP."),
        ("OC", "Orden de Compra."),
        ("OEA", "Operador Económico Autorizado — equivalente mexicano a C-TPAT."),
        ("OPEX", "Operating Expenses — gastos operativos."),
        ("OSHA", "Occupational Safety and Health Administration — USA."),
        ("OTR", "Over-The-Road — transporte terrestre de larga distancia."),
        ("P&L", "Profit & Loss — Estado de Resultados."),
        ("PDF", "Portable Document Format."),
        ("PO", "Purchase Order — Orden de Compra."),
        ("PTO", "Paid Time Off — vacaciones pagadas."),
        ("QB", "QuickBooks — software contable."),
        ("RFC", "Registro Federal de Contribuyentes (MX)."),
        ("SBE/MBE/WBE", "Small/Minority/Women-Owned Business Enterprise."),
        ("SOP", "Standard Operating Procedure."),
        ("TMS", "Trade Management Solutions (empresa) o Transportation Management System."),
        ("USD/MXN", "Dólar estadounidense / Peso mexicano."),
        ("YoY", "Year-over-Year — variación anual."),
        ("YTD", "Year-to-Date — acumulado del año."),
    ]
    for term, desc in glosario:
        _kv(doc, term, desc)

    doc.add_page_break()

    # ── Apéndice: Atajos y Convenciones ─────────────────────────────────
    _h(doc, "Apéndice B. Atajos y Convenciones Útiles", level=1)
    _bullet(doc, "Cmd+R: Recarga la página activa (útil si un modal se queda 'pegado').")
    _bullet(doc, "Cmd+Q: Sale de la aplicación (guarda estado antes, tu trabajo en progreso podría perderse).")
    _bullet(doc, "Clic en el logo del sidebar: regresa al Dashboard.")
    _bullet(doc, "Toast verde abajo: confirma que la acción tuvo éxito.")
    _bullet(doc, "Mensaje rojo arriba: error; lee el detalle antes de repetir la acción.")
    _bullet(doc, "Spinner azul en el centro: una operación está en curso — espera a que termine.")
    _bullet(doc, "Tablas con columnas 'YoY': verde = crecimiento, rojo = caída.")

    doc.add_page_break()

    # ── Apéndice: Respaldo y Recuperación ───────────────────────────────
    _h(doc, "Apéndice C. Respaldo y Recuperación", level=1)
    _p(doc, "La aplicación genera respaldos automáticos de tu base SQLite:", size=11)
    _bullet(doc, "Ruta: ~/.tms-finance/backups/tms_finance_<timestamp>.db")
    _bullet(doc, "Se conservan los últimos 10 respaldos.")
    _bullet(doc, "También todos los documentos subidos quedan bajo ~/.tms-finance/ (subcarpetas por módulo).")

    _h(doc, "Restaurar un respaldo manualmente", level=2)
    _paso(doc, "Cierra la aplicación (Cmd+Q).")
    _paso(doc, "Abre Finder y navega a ~/.tms-finance/backups/.")
    _paso(doc, "Identifica el respaldo que quieres restaurar por fecha en el nombre del archivo.")
    _paso(doc, "Copia ese archivo y reemplaza ~/.tms-finance/tms_finance.db.")
    _paso(doc, "Vuelve a abrir la aplicación.")

    _callout(doc, "warn",
             "Siempre conserva una copia del tms_finance.db actual antes de reemplazar con un respaldo anterior. "
             "Una vez sobreescrito, los cambios recientes se pierden.")

    _callout(doc, "info",
             "Se recomienda mantener Time Machine activo en el Mac y FileVault habilitado "
             "para cifrado en reposo de todo el volumen.")

    # Cierre
    doc.add_paragraph()
    _p(doc, "— Fin del manual —", size=10, italic=True, color=COLOR_SUBTLE,
       align=WD_ALIGN_PARAGRAPH.CENTER)
    _p(doc, "Para soporte técnico, contacta a allorente@tms-lp.com",
       size=10, color=COLOR_SUBTLE, align=WD_ALIGN_PARAGRAPH.CENTER)

    return doc


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc = build()
    doc.save(str(OUT_PATH))
    print(f"Manual de usuario generado en: {OUT_PATH}")


if __name__ == "__main__":
    main()
