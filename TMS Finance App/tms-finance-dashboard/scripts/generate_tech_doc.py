#!/usr/bin/env python3
"""Generate a detailed technical Word document describing how the
TMS Finance Dashboard was built: architecture, stack, patterns,
data layer, IPC, security, testing, and deployment.

Output: ~/Desktop/TMS Finance App/Documentacion_Tecnica_Finanzas_TMS.docx
"""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor, Cm

OUT_PATH = Path.home() / "Desktop" / "TMS Finance App" / "Documentacion_Tecnica_Finanzas_TMS.docx"

COLOR_TITLE  = RGBColor(0x1B, 0x3A, 0x5C)
COLOR_H1     = RGBColor(0x2E, 0x75, 0xB6)
COLOR_H2     = RGBColor(0x7C, 0x3A, 0xED)
COLOR_H3     = RGBColor(0x1F, 0x29, 0x37)
COLOR_SUBTLE = RGBColor(0x6B, 0x72, 0x80)
COLOR_CODE   = RGBColor(0x0F, 0x76, 0x6E)
COLOR_WARN   = RGBColor(0xB9, 0x1C, 0x1C)


def _set_font(run, size=None, bold=None, color=None, name="Calibri", italic=None, mono=False):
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
    sizes = {0: 24, 1: 17, 2: 14, 3: 12}
    colors = {0: COLOR_TITLE, 1: COLOR_H1, 2: COLOR_H2, 3: COLOR_H3}
    return _p(
        doc, text,
        size=sizes.get(level, 12),
        bold=True,
        color=colors.get(level, COLOR_H3),
        space_after=6 if level <= 1 else 3,
    )


def _bullet(doc, text, *, level=0, mono=False):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Cm(0.6 + 0.6 * level)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    _set_font(r, size=10.5, mono=mono)
    return p


def _kv(doc, label, value):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.left_indent = Cm(0.3)
    r1 = p.add_run(f"{label}: ")
    _set_font(r1, size=10.5, bold=True, color=COLOR_H3)
    r2 = p.add_run(value)
    _set_font(r2, size=10.5)
    return p


def _code_block(doc, code):
    """Monospaced code block with subtle background via paragraph border."""
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.4)
    p.paragraph_format.space_after = Pt(6)
    r = p.add_run(code)
    _set_font(r, size=9.5, mono=True, color=COLOR_CODE)


def build_document() -> Document:
    doc = Document()

    for section in doc.sections:
        section.top_margin    = Cm(2.0)
        section.bottom_margin = Cm(2.0)
        section.left_margin   = Cm(2.2)
        section.right_margin  = Cm(2.2)

    # ── Portada ─────────────────────────────────────────────────────────
    _p(doc, "Sistema de Finanzas TMS", size=28, bold=True, color=COLOR_TITLE, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Documentación Técnica de Construcción", size=17, bold=True, color=COLOR_H1, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Arquitectura, stack, patrones y operación", size=12, color=COLOR_SUBTLE, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    _p(doc, "Abril 2026", size=10, color=COLOR_SUBTLE, align=WD_ALIGN_PARAGRAPH.CENTER)
    doc.add_paragraph()

    # ── 1. Resumen Ejecutivo ────────────────────────────────────────────
    _h(doc, "1. Resumen Ejecutivo", level=1)
    _p(doc,
       "El Sistema de Finanzas TMS es una aplicación de escritorio local construida con un "
       "enfoque de 'single-user, offline-first'. Se ejecuta como un ejecutable nativo en macOS "
       "(pywebview envolviendo WebKit), con toda la lógica de negocio en Python y una interfaz "
       "de usuario implementada en JavaScript vanilla + HTML/CSS. La persistencia es 100% local "
       "en SQLite, con respaldos automáticos y bitácora de auditoría. No depende de servicios "
       "en la nube; los archivos fuente (CSV de QuickBooks, PDFs de RESULTADOS, archivos de "
       "cumplimiento) se leen directamente del disco del usuario.")
    _p(doc, "Premisas clave de diseño:", size=11, bold=True)
    for b in [
        "La información financiera sensible nunca sale de la máquina del usuario.",
        "Un solo archivo SQLite centraliza todo el estado; es portátil y respaldable.",
        "El núcleo de negocio es Python puro; la UI es desechable y reemplazable.",
        "Cada cambio relevante queda registrado en audit_log para trazabilidad.",
        "Pipeline ETL reproducible: las CSVs crudas se transforman de forma determinista.",
        "Cobertura de pruebas automatizadas: todo método nuevo de la API lleva pytest.",
    ]:
        _bullet(doc, b)

    doc.add_page_break()

    # ── 2. Arquitectura ─────────────────────────────────────────────────
    _h(doc, "2. Arquitectura General", level=1)
    _p(doc,
       "El sistema sigue una arquitectura de tres capas dentro del mismo proceso:")

    _h(doc, "2.1 Capa de Presentación (Frontend)", level=2)
    for b in [
        "HTML estático (ui/index.html) con todas las páginas pre-declaradas y mostradas/ocultas por CSS class 'active'.",
        "JavaScript vanilla modular: un archivo por página bajo ui/js/pages/.",
        "Cada módulo define un IIFE que expone su API en window.<NombrePage>.",
        "ui/js/main.js actúa como router: al hacer click en la sidebar, ejecuta la función load() del módulo.",
        "ui/js/api.js es una capa delgada de Promises que redirige las llamadas a window.pywebview.api.*.",
        "Gráficas con Plotly (CDN) y charts custom; mapas con Leaflet cuando aplica.",
        "Sin framework frontend (React/Vue); se prioriza simplicidad, baja superficie de dependencias y rapidez de carga.",
    ]:
        _bullet(doc, b)

    _h(doc, "2.2 Puente (IPC)", level=2)
    for b in [
        "pywebview expone la clase Python API a JavaScript como window.pywebview.api.",
        "Cada método de api/data_api.py se puede invocar desde JS con return asíncrono (Promise).",
        "Las llamadas son serializadas como JSON; los objetos deben ser serializables (dict, list, str, int, float, bool, None).",
        "api.js mantiene una cola interna hasta que el evento 'pywebviewready' dispare (fallback con setInterval).",
        "Errores Python bubble-up como rejections en JS; se capturan en main.js y se muestran con App.showError().",
    ]:
        _bullet(doc, b)

    _h(doc, "2.3 Capa de Lógica de Negocio (Backend Python)", level=2)
    for b in [
        "api/data_api.py: clase API con decoradores @requires_permission y métodos públicos.",
        "utils/db.py: acceso a SQLite (schema, migraciones idempotentes, backups, auditoría).",
        "utils/config_manager.py: wrappers de alto nivel sobre kv_store (load_employees, save_employees, etc.).",
        "utils/data_loader.py: parseo de CSV QuickBooks con mapeo de cuentas al COA interno.",
        "utils/aggregator.py: cálculo de P&L, COGS, OPEX, ventas por LOB y cliente.",
        "utils/auth.py: hashing PBKDF2-SHA256 y decorator @requires_permission.",
        "utils/oc_pdf.py: generación de PDFs de Órdenes de Compra.",
    ]:
        _bullet(doc, b)

    _h(doc, "2.4 Capa de Persistencia", level=2)
    for b in [
        "SQLite 3 en modo WAL (~/.tms-finance/tms_finance.db).",
        "Esquema mixto: tablas normalizadas (ordenes_compra, vendors, transactions, minority_report) + tablas tipo blob (employees, contractors, kv_store).",
        "Respaldos rotativos automáticos en ~/.tms-finance/backups/ (últimos 10).",
        "Tabla audit_log inmutable con ts, operation, table_name, record_id, detail.",
        "Logging rotativo en ~/.tms-finance/logs/app.log (5 MB × 5 archivos).",
        "Documentos subidos por módulo en ~/.tms-finance/<modulo>_docs/.",
    ]:
        _bullet(doc, b)

    doc.add_page_break()

    # ── 3. Stack Tecnológico ────────────────────────────────────────────
    _h(doc, "3. Stack Tecnológico", level=1)

    _h(doc, "3.1 Runtime y Lenguajes", level=2)
    _kv(doc, "Python", "3.11 (tipado con from __future__ import annotations).")
    _kv(doc, "JavaScript", "ES2020 vanilla (sin transpilador, sin bundler).")
    _kv(doc, "HTML/CSS", "HTML5 + CSS3 con variables y layout Flex/Grid.")
    _kv(doc, "SQL", "SQLite 3 (WAL, foreign keys ON).")

    _h(doc, "3.2 Librerías Python Principales", level=2)
    libs = [
        ("pywebview",     "WebKit nativo para empaquetar la app (macOS Cocoa)."),
        ("sqlite3",       "Biblioteca estándar; un wrapper thread-local en utils/db.py."),
        ("pandas",        "Manipulación de DataFrames para transactions, payroll y volumes."),
        ("openpyxl",      "Lectura/escritura de Excel (.xlsx)."),
        ("xlrd",          "Lectura de Excel legacy (.xls)."),
        ("pdfplumber",    "Parseo de PDFs RESULTADOS de QHE México."),
        ("reportlab",     "Generación de PDFs (Órdenes de Compra, Cierre de Mes, BOD)."),
        ("python-docx",   "Generación de este documento técnico y documentación de usuario."),
        ("PyPDF2",        "Fusión/manipulación de PDFs cuando se arma el paquete del BOD."),
        ("pytest",        "Suite de pruebas unitarias e integración ligera."),
        ("pytest-mock",   "Monkeypatching estructurado en fixtures."),
        ("hashlib (stdlib)", "PBKDF2-SHA256 para password hashing (200k iteraciones)."),
        ("shutil (stdlib)",  "Copia segura de archivos (upload de documentos)."),
    ]
    for name, desc in libs:
        _kv(doc, name, desc)

    _h(doc, "3.3 Librerías Frontend (CDN, sin build)", level=2)
    for b in [
        "Plotly.js — gráficas interactivas (barras, pie, scatter, horizontal bars).",
        "Chart.js — gráficas complementarias.",
        "Leaflet — mapas (Sales Heat Map en Hunter's Sales App; disponible para Finance si se requiere).",
    ]:
        _bullet(doc, b)

    _h(doc, "3.4 Herramientas de Desarrollo", level=2)
    for b in [
        "Git + GitHub CLI (gh) para versionado.",
        "Xcode Command Line Tools para compilar dependencias nativas.",
        "VS Code con Python + ESLint (lint manual, no pipeline de CI).",
        "pytest corrido manualmente: `python3 -m pytest tests/ -v`.",
    ]:
        _bullet(doc, b)

    doc.add_page_break()

    # ── 4. Estructura del Repositorio ───────────────────────────────────
    _h(doc, "4. Estructura del Repositorio", level=1)
    _code_block(doc,
        "tms-finance-dashboard/\n"
        "├── api/\n"
        "│   └── data_api.py            # Clase API expuesta a JS (5,000+ LOC)\n"
        "├── utils/\n"
        "│   ├── db.py                  # SQLite, schema, migraciones, backups\n"
        "│   ├── config_manager.py      # Wrappers sobre kv_store y JSON blobs\n"
        "│   ├── data_loader.py         # Parseo CSV QuickBooks\n"
        "│   ├── aggregator.py          # P&L, COGS, OPEX, LOB rollups\n"
        "│   ├── auth.py                # Password hashing + @requires_permission\n"
        "│   └── oc_pdf.py              # Generación PDF Órdenes de Compra\n"
        "├── config/\n"
        "│   ├── default_account_mapping.json   # COA: QB account → categoría interna\n"
        "│   ├── default_account_mapping.sql    # Seed para kv_store\n"
        "│   └── default_class_mapping.sql      # Seed para clases/LOB\n"
        "├── ui/\n"
        "│   ├── index.html             # Shell + todos los modales\n"
        "│   ├── css/style.css          # Estilos globales\n"
        "│   └── js/\n"
        "│       ├── main.js            # Router + spinner + toast\n"
        "│       ├── api.js             # Proxy JS → pywebview.api.*\n"
        "│       ├── charts.js          # Wrappers de Plotly\n"
        "│       ├── tables.js          # Helpers de formato (fmt, fmtPct)\n"
        "│       └── pages/             # 1 archivo por página (50+ módulos)\n"
        "├── tests/\n"
        "│   ├── conftest.py            # Fixtures comunes\n"
        "│   └── test_*.py              # Pruebas por módulo\n"
        "├── scripts/\n"
        "│   ├── generate_system_doc.py # Documentación de usuario\n"
        "│   └── generate_tech_doc.py   # Este documento\n"
        "├── smoke_test.py              # Regresión pipeline ETL\n"
        "└── main.py                    # Entry point (crea ventana pywebview)\n"
    )

    doc.add_page_break()

    # ── 5. Modelo de Datos ──────────────────────────────────────────────
    _h(doc, "5. Modelo de Datos", level=1)

    _h(doc, "5.1 Estrategia híbrida: normalizado + JSON blob", level=2)
    _p(doc,
       "Se combinan dos patrones según el caso de uso:")
    _bullet(doc, "Tablas normalizadas (con columnas por campo): cuando se filtra/consulta por atributos "
                 "específicos y el esquema es estable. Ejemplos: ordenes_compra, vendors, transactions, "
                 "minority_report, audit_log.")
    _bullet(doc, "Tablas blob (id + JSON data): cuando la estructura varía por entidad o evoluciona "
                 "rápido. Ejemplos: employees, contractors, contracts, insurance, new_hires, terminations.")
    _bullet(doc, "kv_store: clave-valor con JSON en la columna value. Para configuraciones y blobs únicos: "
                 "compliance, strategic_plan, performance, pto, budget_projections, allocations, etc.")

    _h(doc, "5.2 Helpers genéricos de db.py", level=2)
    _code_block(doc,
        "query(sql, params)          # SELECT → list[dict]\n"
        "get_by_id(table, record_id) # SELECT * WHERE id=?\n"
        "insert_raw(table, data)     # INSERT dinámico\n"
        "update_raw(table, id, data) # UPDATE dinámico\n"
        "get_all(table)              # para tablas JSON-blob\n"
        "upsert(table, id, record)   # INSERT OR REPLACE con JSON\n"
        "replace_all(table, records) # reemplaza todas las filas\n"
        "get_kv(key) / set_kv(k, v)  # kv_store\n"
        "audit(op, table, rec_id, detail) # audit_log inmutable\n"
    )

    _h(doc, "5.3 Migraciones idempotentes", level=2)
    _p(doc,
       "utils/db.py define _SCHEMA (CREATE TABLE IF NOT EXISTS …) y una función _migrate() que "
       "aplica ALTER TABLE ADD COLUMN envueltos en try/except 'duplicate column'. Esto permite "
       "evolucionar el esquema sin scripts externos. Ejemplos de columnas añadidas con _migrate():")
    _code_block(doc,
        "_ADDED_COLUMNS = [\n"
        "    ('ordenes_compra', 'applicant_id',   \"TEXT DEFAULT ''\"),\n"
        "    ('ordenes_compra', 'applicant_type', \"TEXT DEFAULT 'employee'\"),\n"
        "    ('ordenes_compra', 'approver_name',  \"TEXT DEFAULT ''\"),\n"
        "    ('ordenes_compra', 'approver_email', \"TEXT DEFAULT ''\"),\n"
        "    ('ordenes_compra', 'vendor_id',      \"TEXT DEFAULT ''\"),\n"
        "]\n"
    )

    _h(doc, "5.4 Auditoría", level=2)
    _p(doc,
       "Toda inserción/actualización/eliminación significativa llama db.audit(operation, table, "
       "record_id, detail). El módulo Audit Log expone filtros (fecha, usuario, operación, tabla) "
       "y exportación a CSV. El log es append-only; no hay API para borrar registros.")

    doc.add_page_break()

    # ── 6. Pipeline ETL ─────────────────────────────────────────────────
    _h(doc, "6. Pipeline ETL: de QuickBooks a P&L", level=1)
    _p(doc, "El pipeline es determinista y se valida con smoke_test.py contra valores esperados.")

    _p(doc, "Pasos:", size=11, bold=True)
    pasos = [
        "1) Usuario sube un CSV de QuickBooks via API.upload_files(). El archivo se copia a "
        "~/.tms-finance/imports/.",
        "2) utils/data_loader.parse_csv() lo lee con pandas, reconoce columnas TxnId/Type/Date/Num/"
        "Name/Memo/Account/Class/Clr/Amount y normaliza tipos.",
        "3) Se carga config/default_account_mapping.json (kv_store) que mapea cada 'Account' QB a "
        "una categoría interna (COGS-Transportation, OPEX-Rent, Exclude, etc.).",
        "4) Cuentas marcadas 'Exclude' se eliminan del DataFrame.",
        "5) Se aplica class_mapping para asignar Main LOB / Sub LOB a cada transacción.",
        "6) Las filas resultantes se insertan en la tabla transactions con fiscal_year, pl_category, "
        "display_label, customer_group, lob, sub_lob.",
        "7) utils/aggregator.calc_pnl(df) agrupa por categoría → estado de resultados por año.",
        "8) El smoke_test compara los agregados con valores hard-coded del 2024/2025 y falla con "
        "tolerancia cero si algo desvía.",
    ]
    for p in pasos:
        _bullet(doc, p)

    _p(doc, "Reclasificaciones TMS-01..08 de 2025:", size=11, bold=True)
    _p(doc,
       "El archivo '2025 Transactions Transaction Pro 2.csv' incluye Journal Entries de "
       "reclasificación (TMS-01 a TMS-08) que la herramienta procesa como movimientos normales "
       "al haber sido mapeados en default_account_mapping.json. Esto evita doble contabilización.")

    doc.add_page_break()

    # ── 7. Seguridad ────────────────────────────────────────────────────
    _h(doc, "7. Seguridad y Autorización", level=1)

    _h(doc, "7.1 Autenticación", level=2)
    for b in [
        "Usuarios en la tabla users con columna data (JSON) que incluye email, display_name, role, password_hash, password_salt.",
        "Hashing con hashlib.pbkdf2_hmac('sha256', password, salt, 200000).",
        "Sal única por usuario de 16 bytes aleatorios (os.urandom(16)).",
        "Función verify_password() usa hmac.compare_digest (constant-time).",
        "Usuario bootstrap/administrador: allorente@tms-lp.com.",
    ]:
        _bullet(doc, b)

    _h(doc, "7.2 Autorización por módulo", level=2)
    _p(doc,
       "El decorador @requires_permission(<modulo>) en utils/auth.py envuelve métodos de API. "
       "Verifica si el usuario actual tiene el permiso para ese módulo; de lo contrario, "
       "retorna {'success': False, 'error': 'Permission denied'}.")
    _code_block(doc,
        "@requires_permission('employeesNew')\n"
        "def save_employee(self, employee: dict) -> dict:\n"
        "    ...\n"
    )

    _h(doc, "7.3 Consideraciones", level=2)
    for b in [
        "No hay red: el ataque superficie se limita al equipo físico y sistema operativo.",
        "Los archivos de la aplicación (SQLite + uploads) residen en ~/.tms-finance/ bajo permisos de usuario.",
        "Se recomienda FileVault activo para cifrado en reposo del volumen.",
        "Backups automáticos preservan integridad ante corrupción de SQLite.",
    ]:
        _bullet(doc, b)

    doc.add_page_break()

    # ── 8. Patrones de Implementación ───────────────────────────────────
    _h(doc, "8. Patrones de Implementación Recurrentes", level=1)

    _h(doc, "8.1 Módulo de frontend típico", level=2)
    _code_block(doc,
        "const ModulePage = (() => {\n"
        "  let _state = null;\n"
        "  async function load() {\n"
        "    App.showSpinner();\n"
        "    try {\n"
        "      const data = await API.getModuleData();\n"
        "      _state = data;\n"
        "      render();\n"
        "    } catch (e) { App.showError(e.message); }\n"
        "    finally { App.hideSpinner(); }\n"
        "  }\n"
        "  function render() { /* construye innerHTML */ }\n"
        "  return { load, /* handlers... */ };\n"
        "})();\n"
        "window.ModulePage = ModulePage;\n"
    )

    _h(doc, "8.2 Método backend típico", level=2)
    _code_block(doc,
        "@requires_permission('module')\n"
        "def save_entity(self, data: dict) -> dict:\n"
        "    try:\n"
        "        if data.get('id'):\n"
        "            db.update_raw('table', data['id'], data)\n"
        "            db.audit('update', 'table', data['id'])\n"
        "        else:\n"
        "            data['id'] = str(uuid.uuid4())\n"
        "            db.insert_raw('table', data)\n"
        "            db.audit('insert', 'table', data['id'])\n"
        "        return {'success': True, 'id': data['id']}\n"
        "    except Exception as e:\n"
        "        logging.getLogger('tms_finance').exception('save_entity failed')\n"
        "        return {'success': False, 'error': str(e)}\n"
    )

    _h(doc, "8.3 Upload de documentos", level=2)
    _p(doc,
       "Todos los uploads siguen el mismo patrón (ver upload_employee_doc, upload_vendor_doc, "
       "upload_contract_doc, etc.):")
    _bullet(doc, "Abrir diálogo nativo con pywebview.active_window().create_file_dialog(OPEN_DIALOG, ...).")
    _bullet(doc, "Crear directorio destino: Path.home() / '.tms-finance' / '<modulo>_docs' / <entity_id>.")
    _bullet(doc, "Copiar el archivo con shutil.copy2; renombrar con sufijo timestamp si existe colisión.")
    _bullet(doc, "Persistir metadata (name, path, size, uploaded_at) en el registro correspondiente.")
    _bullet(doc, "Registrar db.audit('upload_doc', ...).")

    _h(doc, "8.4 Whitelisting de columnas", level=2)
    _p(doc,
       "Para evitar que claves inesperadas del frontend rompan INSERT/UPDATE dinámicos, "
       "los métodos críticos filtran el payload contra un set 'allowed' antes de tocar SQL.")
    _code_block(doc,
        "allowed = {'id', 'name', 'email', ... }\n"
        "payload = {k: v for k, v in data.items() if k in allowed}\n"
    )

    _h(doc, "8.5 Detección de idioma EN/ES (importador de Cumplimiento)", level=2)
    _p(doc,
       "Heurística de _detect_ctpat_language():")
    _bullet(doc, "Si el filename contiene acentos (á,é,í,ó,ú,ñ,ü) → 'es'.")
    _bullet(doc, "Sufijos explícitos '-en', '_en', ' english' → 'en'.")
    _bullet(doc, "Conteo de keywords en español vs inglés (ascii-folded); gana el mayor.")
    _bullet(doc, "Default a 'en' si hay empate o ambigüedad.")

    _h(doc, "8.6 Scoring por palabras clave (bulk imports)", level=2)
    _p(doc,
       "La importación masiva de C-TPAT/OEA usa una tabla de palabras clave ponderadas "
       "(filename match con peso completo + folder-path match con peso -2). Empates se "
       "rompen por filename más corto (los documentos maestros suelen tener nombres concisos).")

    doc.add_page_break()

    # ── 9. Pruebas ──────────────────────────────────────────────────────
    _h(doc, "9. Estrategia de Pruebas", level=1)

    _h(doc, "9.1 Base de datos aislada", level=2)
    _p(doc,
       "Un fixture autouse en cada test_*.py redirige las rutas de SQLite a tmp_path, "
       "resetea _initialized y llama init_db(). Esto garantiza que cada test corre contra "
       "una base limpia en memoria efímera del disco temporal de pytest.")
    _code_block(doc,
        "@pytest.fixture(autouse=True)\n"
        "def _isolate_db(tmp_path, monkeypatch):\n"
        "    from utils import db as db_mod\n"
        "    monkeypatch.setattr(db_mod, 'DB_PATH', tmp_path / 'test.db')\n"
        "    monkeypatch.setattr(db_mod, '_BASE', tmp_path)\n"
        "    monkeypatch.setattr(db_mod, 'LOG_DIR', tmp_path / 'logs')\n"
        "    monkeypatch.setattr(db_mod, 'BACKUP_DIR', tmp_path / 'backups')\n"
        "    monkeypatch.setattr(db_mod, '_initialized', False)\n"
        "    db_mod._local = threading.local()\n"
        "    db_mod.init_db()\n"
    )

    _h(doc, "9.2 Aislamiento de uploads", level=2)
    _p(doc,
       "Los tests de uploads redirigen HOME a tmp_path (monkeypatch.setenv('HOME', …)), ya que "
       "Path.home() lee $HOME en POSIX. Esto evita contaminar ~/.tms-finance/ del desarrollador.")

    _h(doc, "9.3 Cobertura actual", level=2)
    for name, desc in [
        ("test_aggregator.py",       "Cálculos P&L, COGS, OPEX contra fixtures CSV."),
        ("test_alerts.py",           "Umbrales configurables para alertas."),
        ("test_config_manager.py",   "CRUD de configuraciones (pre-migración)."),
        ("test_ctpat_import.py",     "Scoring de procedimientos + detección de idioma + E2E."),
        ("test_data_loader.py",      "Parseo CSV QB y mapeo de cuentas."),
        ("test_minority_report.py",  "Carga trimestral y agregados por Tier."),
        ("test_oea_import.py",       "Importación por categoría, preservación de ediciones."),
        ("test_purchase_orders.py",  "Niveles de autorización, solicitantes, routing por tipo."),
        ("test_tax_returns.py",      "Registro y eliminación de declaraciones."),
        ("test_user_passwords.py",   "Hashing PBKDF2 y verificación segura."),
        ("test_vendors.py",          "CRUD de proveedores, uploads, importación AP CSV."),
    ]:
        _kv(doc, name, desc)

    _p(doc, "Para ejecutar la suite completa:", size=11, bold=True)
    _code_block(doc, "cd tms-finance-dashboard && python3 -m pytest tests/ -v")

    _p(doc, "El smoke_test.py es una prueba de regresión E2E separada:", size=11)
    _code_block(doc,
        "python3 smoke_test.py \\\n"
        "  \"../2024 Transactions Transaction Pro.csv\" \\\n"
        "  \"../2025 Transactions Transaction Pro 2.csv\"\n"
    )

    doc.add_page_break()

    # ── 10. IPC y Bridge pywebview ──────────────────────────────────────
    _h(doc, "10. Detalles del Bridge Python ↔ JavaScript", level=1)

    _h(doc, "10.1 Inicio de la aplicación", level=2)
    _code_block(doc,
        "# main.py (simplificado)\n"
        "import webview\n"
        "from api.data_api import API\n"
        "from utils import db\n"
        "\n"
        "def main():\n"
        "    db.init_db()                            # schema + _migrate()\n"
        "    api = API()\n"
        "    window = webview.create_window(\n"
        "        'TMS Finance',\n"
        "        'ui/index.html',\n"
        "        js_api=api,\n"
        "        width=1400, height=900,\n"
        "    )\n"
        "    webview.start()                         # bloquea hasta cerrar\n"
    )

    _h(doc, "10.2 Protocolo de llamadas", level=2)
    for b in [
        "JS invoca window.pywebview.api.save_vendor({...}) → retorna Promise.",
        "Los argumentos se serializan como JSON; deben ser primitivos o contenedores.",
        "Python recibe los argumentos; si retorna un dict/list, JS lo recibe como objeto nativo.",
        "Excepciones Python se transforman en rejections (Promise catch).",
        "Logs Python: utils/db.py configura logger rotativo; la UI captura window.onerror y llama API.logError().",
    ]:
        _bullet(doc, b)

    _h(doc, "10.3 Diálogos nativos", level=2)
    for b in [
        "File dialog: window.create_file_dialog(OPEN_DIALOG, allow_multiple=False, file_types=(...)).",
        "Save dialog: para exportar Excel/PDF.",
        "Diálogos modales: renderizados como HTML en index.html (.modal-backdrop) y mostrados por JS.",
    ]:
        _bullet(doc, b)

    doc.add_page_break()

    # ── 11. Operación y Despliegue ──────────────────────────────────────
    _h(doc, "11. Operación y Despliegue", level=1)

    _h(doc, "11.1 Instalación en una nueva máquina macOS", level=2)
    _code_block(doc,
        "# 1) Clonar repo\n"
        "git clone git@github.com:<org>/tms-finance-dashboard.git\n"
        "cd tms-finance-dashboard\n"
        "\n"
        "# 2) Python (si no está)\n"
        "xcode-select --install     # compila dependencias nativas\n"
        "python3 -m venv .venv\n"
        "source .venv/bin/activate\n"
        "pip install -r requirements.txt\n"
        "\n"
        "# 3) Inicializar\n"
        "python3 main.py            # crea ~/.tms-finance y arranca la ventana\n"
    )

    _h(doc, "11.2 Primera configuración", level=2)
    for b in [
        "Al arrancar con DB vacía, la app crea tablas y seedea mapeos por defecto (default_account_mapping.sql).",
        "Primer inicio de sesión: allorente@tms-lp.com (usuario bootstrap).",
        "Cargar archivos iniciales: QuickBooks CSVs, Landstar CSV, RESULTADOS PDFs, Payroll Excel.",
        "Configurar tipos de cambio MXN→USD en QHE Mex Sales.",
        "Importar vendors desde el AP CSV con un clic en la sección Purchases → Vendors.",
    ]:
        _bullet(doc, b)

    _h(doc, "11.3 Respaldo y recuperación", level=2)
    for b in [
        "db.py genera ~/.tms-finance/backups/tms_finance_<timestamp>.db automáticamente.",
        "Rotación: se conservan los 10 más recientes.",
        "Restauración: detener la app, copiar el backup sobre tms_finance.db y reabrir.",
        "Se recomienda snapshot adicional vía Time Machine para el volumen completo.",
    ]:
        _bullet(doc, b)

    _h(doc, "11.4 Logs y diagnóstico", level=2)
    for b in [
        "Backend: ~/.tms-finance/logs/app.log (rotativo 5 MB × 5 archivos).",
        "Frontend: capturados por window.onerror + unhandledrejection, almacenados en kv_store (setting:error_log).",
        "Settings → Runtime Error Log muestra los últimos 200 errores de UI.",
        "Logs de Python usan logger 'tms_finance' con niveles DEBUG/INFO/WARNING/ERROR/CRITICAL.",
    ]:
        _bullet(doc, b)

    doc.add_page_break()

    # ── 12. Decisiones de Diseño y Trade-offs ───────────────────────────
    _h(doc, "12. Decisiones de Diseño y Trade-offs", level=1)

    decisiones = [
        ("Single-user local vs multi-user cloud",
         "Se eligió local por requisitos de confidencialidad financiera; elimina la necesidad "
         "de autenticación federada, hosting y compliance en la nube. Trade-off: no hay "
         "colaboración simultánea; se mitiga vía exportaciones y paquetes BOD."),
        ("SQLite vs Postgres",
         "SQLite es suficiente para el volumen esperado (< 10M filas) y entrega portabilidad "
         "y backup en un solo archivo. Trade-off: concurrencia limitada; WAL mitiga lecturas "
         "durante escrituras."),
        ("JS vanilla vs framework",
         "Cero build tooling, cero runtime overhead, fácil debugging en WebKit Inspector. "
         "Trade-off: más HTML manual y menos ergonomía que React; aceptable por el alcance."),
        ("Tablas JSON-blob vs normalizadas",
         "Para entidades con esquema evolutivo (employees, contracts), el blob reduce fricción "
         "de migración. Para entidades con búsqueda intensiva (vendors, ordenes_compra, transactions) "
         "se opta por normalizadas con índices. Trade-off: queries más complejas en blobs; "
         "se mitiga con helpers get_all/upsert."),
        ("PBKDF2 vs bcrypt/argon2",
         "PBKDF2-SHA256 200k iteraciones es parte de la stdlib (hashlib). Evita dependencia "
         "nativa adicional. Trade-off: argon2id sería más robusto, pero 200k PBKDF2 es "
         "suficiente para un app local sin exposición de red."),
        ("Estados de OC en español",
         "Los valores de la columna estatus en ordenes_compra se dejaron en español "
         "(borrador, pendiente_gerente, …) aún con UI traducida a inglés. Esto preserva "
         "datos históricos y evita una migración de valores enum. La UI mapea a labels en inglés."),
        ("Importación determinista vs heurística",
         "Para CSVs de QB se usa pipeline determinista con tolerancia cero (smoke_test). Para "
         "archivos de Cumplimiento se usa heurística por keywords + idioma, pues la taxonomía "
         "del sistema de archivos humano no es estricta. Trade-off: el usuario debe revisar "
         "asignaciones aproximadas en Compliance; en Finance no hay ambigüedad."),
    ]
    for titulo, descripcion in decisiones:
        _p(doc, titulo, size=11.5, bold=True, color=COLOR_H2, space_after=2)
        _p(doc, descripcion, size=10.5, space_after=8)

    doc.add_page_break()

    # ── 13. Roadmap Técnico (sugerencias) ───────────────────────────────
    _h(doc, "13. Roadmap Técnico Sugerido", level=1)

    items = [
        ("Migración a FastAPI + PWA",
         "Para soporte de iPad/móvil, envolver el backend Python como FastAPI y mover la UI a un PWA. "
         "Mantendría la lógica intacta; cambiaría el bridge por HTTP/JSON."),
        ("CI/CD con GitHub Actions",
         "Pipeline que ejecute pytest en cada push. Bloquear merge si falla. Lint con ruff + mypy. "
         "Empaquetar releases con py2app o briefcase."),
        ("Argon2id para passwords",
         "Reemplazar PBKDF2 con argon2-cffi para alinear con OWASP 2024."),
        ("Verificación de integridad de DB",
         "Script periódico que ejecuta PRAGMA integrity_check + backup forzado."),
        ("Tests E2E con Playwright (WebKit)",
         "Automatizar flujos UI críticos: cierre de mes, alta de vendor, aprobación de OC."),
        ("Telemetría anónima opt-in",
         "Contador local de uso por módulo para priorizar refactors."),
        ("Exportación a Google Drive",
         "Botón 'Sync backup to Drive' con OAuth local para respaldos fuera del equipo."),
    ]
    for t, d in items:
        _p(doc, t, size=11.5, bold=True, color=COLOR_H2, space_after=2)
        _p(doc, d, size=10.5, space_after=6)

    # Cierre
    doc.add_paragraph()
    _p(doc, "— Fin del documento —", size=10, italic=True, color=COLOR_SUBTLE,
       align=WD_ALIGN_PARAGRAPH.CENTER)

    return doc


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc = build_document()
    doc.save(str(OUT_PATH))
    print(f"Documento técnico generado en: {OUT_PATH}")


if __name__ == "__main__":
    main()
