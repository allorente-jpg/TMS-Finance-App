#!/usr/bin/env python3
"""Generate a detailed Word document describing every module of the
TMS Finance Dashboard (Sistema de Finanzas TMS).

Output: ~/Desktop/TMS Finance App/Documentacion_Sistema_Finanzas_TMS.docx
Run:    python3 scripts/generate_system_doc.py
"""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor, Cm

OUT_PATH = Path.home() / "Desktop" / "TMS Finance App" / "Documentacion_Sistema_Finanzas_TMS.docx"

# ─────────────────────────────────────────────────────────────────────────────
# Content model: each section maps to a sidebar group in the app.
# Entries are (nombre_modulo, proposito, datos_que_gestiona, caracteristicas,
# integraciones, archivos_relevantes).
# ─────────────────────────────────────────────────────────────────────────────

SECCIONES = [
    {
        "titulo": "1. Panel General (General Dashboard)",
        "resumen": (
            "Pantalla de aterrizaje al iniciar sesión. Consolida los indicadores "
            "ejecutivos más relevantes y sirve como punto de entrada a los demás módulos."
        ),
        "modulos": [
            {
                "nombre": "General Dashboard",
                "proposito": (
                    "Vista ejecutiva con KPIs de ingresos, márgenes, AR, cumplimiento y alertas."
                ),
                "datos": (
                    "Consume información agregada de P&L, ventas semanales, AR, presupuesto y "
                    "alertas de cumplimiento. No almacena datos propios."
                ),
                "caracteristicas": [
                    "Tarjetas de KPI con comparativo Year-over-Year.",
                    "Accesos directos a los módulos más usados.",
                    "Alertas de tareas vencidas (cierre de mes, auditorías, revisiones).",
                ],
                "archivos": ["ui/js/pages/generalDashboard.js"],
            },
        ],
    },
    {
        "titulo": "2. Empresa (Company Profile)",
        "resumen": (
            "Administración de las entidades legales (TMS, Landstar, QHE México) y carga "
            "de documentación corporativa."
        ),
        "modulos": [
            {
                "nombre": "Company",
                "proposito": "Ficha de cada entidad con datos fiscales, dirección, contactos y documentos legales.",
                "datos": (
                    "Tabla kv_store (key: company). Documentos almacenados en "
                    "~/.tms-finance/company_docs/<entity>/."
                ),
                "caracteristicas": [
                    "Edición por entidad con upload de Constancias de Situación Fiscal, W-9, actas.",
                    "Historial de cambios en audit_log.",
                    "Eliminación de documentos con auditoría.",
                ],
                "archivos": ["ui/js/pages/company.js", "api/data_api.py (get_company/save_company)"],
            },
        ],
    },
    {
        "titulo": "3. Planeación Estratégica",
        "resumen": (
            "Herramientas para fijar objetivos estratégicos y dar seguimiento al desempeño "
            "de equipos."
        ),
        "modulos": [
            {
                "nombre": "Strategic Plan",
                "proposito": "Captura la visión, misión, pilares estratégicos y metas anuales.",
                "datos": "kv_store key 'strategic_plan'. Documentos en ~/.tms-finance/strategic_docs/.",
                "caracteristicas": [
                    "Edición estructurada por pilar y objetivo.",
                    "Upload de documentos de soporte (presentaciones, board decks).",
                ],
                "archivos": ["ui/js/pages/strategic.js"],
            },
            {
                "nombre": "Performance",
                "proposito": "Tablero de desempeño por equipo y por meta, con evaluaciones periódicas.",
                "datos": "kv_store key 'performance'. Ligado a empleados activos.",
                "caracteristicas": [
                    "Captura de KPIs y metas por empleado/departamento.",
                    "Evaluaciones periódicas con calificaciones y notas.",
                ],
                "archivos": ["ui/js/pages/performance.js"],
            },
        ],
    },
    {
        "titulo": "4. Financials (Módulo Financiero Principal)",
        "resumen": (
            "Núcleo contable y de reportes: importación de QuickBooks, construcción de "
            "P&L/balance, análisis de ventas, COGS, OPEX, AR y cierre de mes."
        ),
        "modulos": [
            {
                "nombre": "Overview",
                "proposito": "Resumen consolidado mensual/anual con ventas, costos, utilidad y comparativos.",
                "datos": "Transacciones importadas desde QuickBooks (tabla transactions), mapeadas con default_account_mapping.json.",
                "caracteristicas": [
                    "Filtros por año, mes, trimestre.",
                    "Drill-down a transacciones individuales.",
                ],
                "archivos": ["ui/js/pages/overview.js", "ui/js/pages/overviewMain.js"],
            },
            {
                "nombre": "P&L (Estado de Resultados)",
                "proposito": "Estado de resultados por categoría con comparativos YoY.",
                "datos": "Agregado de transactions con utils/aggregator.py (calc_pnl, calc_pnl_by_account).",
                "caracteristicas": [
                    "Vista por año con columnas YoY $ y YoY %.",
                    "Exportación a Excel.",
                    "Click en cuenta abre detalle de transacciones.",
                ],
                "archivos": ["ui/js/pages/pnl.js", "ui/js/pages/pnlMain.js", "utils/aggregator.py"],
            },
            {
                "nombre": "Sales Breakdown (Desglose de Ventas)",
                "proposito": (
                    "Análisis de ventas por cliente, Main LOB y Sub LOB, con pestañas para "
                    "Consolidated / TMS / Landstar / QHE México."
                ),
                "datos": "Transacciones de ingresos + reglas LOB (lob_rules) + archivo Landstar CSV + RESULTADOS PDFs.",
                "caracteristicas": [
                    "Filtros multi-select de año/cuatrimestre/mes.",
                    "Filtro multi-select de clientes específicos.",
                    "Gráfica de crecimiento/caída por Sub LOB.",
                    "Conversión MXN→USD para QHE México.",
                ],
                "archivos": ["ui/js/pages/salesBreakdown.js", "ui/js/pages/sales.js", "ui/js/pages/salesLandstar.js"],
            },
            {
                "nombre": "COGS (Costo de Ventas)",
                "proposito": "Descomposición del costo de ventas por categoría (Transportation, Warehouse).",
                "datos": "Agregado con calc_cogs_detail. Incluye reclasificaciones (TMS-01..08).",
                "caracteristicas": [
                    "Subcategorías editables (Warehouse Supplies, Car & Truck Expense, etc.).",
                    "Tolerancia 0 en smoke_test.py para validar cambios.",
                ],
                "archivos": ["ui/js/pages/cogs.js"],
            },
            {
                "nombre": "OPEX (Gastos Operativos)",
                "proposito": "Análisis de gastos operativos con mapeo de cuentas QB al COA interno.",
                "datos": "calc_opex_detail sobre transactions.",
                "caracteristicas": [
                    "Tabla con subcategorías (Rent, Marketing, Professional Development, etc.).",
                    "Drill-down por cuenta QB.",
                ],
                "archivos": ["ui/js/pages/opex.js"],
            },
            {
                "nombre": "AR Analysis (Cuentas por Cobrar)",
                "proposito": "Seguimiento de facturación, días promedio de cobro y aging report.",
                "datos": "Derivado de transactions (clase = AR) + archivo CSV de AR importado.",
                "caracteristicas": [
                    "Aging buckets (0-30, 31-60, 61-90, 90+).",
                    "Reporte de Days to Pay y Days to Invoice.",
                    "Landstar losses (cargos rechazados).",
                    "QHE México AR separado.",
                ],
                "archivos": ["ui/js/pages/arAnalysis.js", "ui/js/pages/daysToInvoice.js"],
            },
            {
                "nombre": "Tax Returns (Declaraciones Fiscales)",
                "proposito": "Registro de declaraciones federales/estatales con documentos adjuntos por empresa y año.",
                "datos": "Tabla kv tax_returns. Documentos en ~/.tms-finance/tax_return_docs/.",
                "caracteristicas": [
                    "Upload de acuses y declaraciones.",
                    "Alerta por vencimientos próximos.",
                ],
                "archivos": ["ui/js/pages/taxReturns.js"],
            },
            {
                "nombre": "Balance Sheet (Balance General)",
                "proposito": "Construcción del balance por año con saldos iniciales y cierre.",
                "datos": "Saldos iniciales en bs_opening_balances + movimientos derivados de transactions.",
                "caracteristicas": [
                    "Calibración de saldos iniciales con valores específicos.",
                    "Preview del Balance para el BOD.",
                ],
                "archivos": ["ui/js/pages/balanceSheet.js"],
            },
            {
                "nombre": "Volumes (Volúmenes de Negocio)",
                "proposito": "Análisis de cargas/embarques por tipo de negocio y cliente.",
                "datos": "Archivo de volúmenes mensuales + clasificación por clase.",
                "caracteristicas": [
                    "Business Volumes agregados.",
                    "LOB Volumes por Main/Sub LOB.",
                    "OTR Loads (Over-The-Road).",
                    "Customer Volumes con filtro de clientes.",
                ],
                "archivos": [
                    "ui/js/pages/businessVolumes.js",
                    "ui/js/pages/lobVolumes.js",
                    "ui/js/pages/otrLoads.js",
                    "ui/js/pages/customerVolumes.js",
                ],
            },
            {
                "nombre": "LOB Financials (Financieros por Línea de Negocio)",
                "proposito": "Estados financieros desglosados por Main LOB con pestañas por unidad de negocio.",
                "datos": "Agrupación de transacciones por Main LOB con reglas configurables.",
                "caracteristicas": [
                    "Pestañas: P&L, Warehouse, Traffic, FFWD.",
                    "Reglas de asignación editables (lob_rules).",
                ],
                "archivos": ["ui/js/pages/lobFinancials.js"],
            },
            {
                "nombre": "Financial Planning (Presupuesto)",
                "proposito": "Proyecciones de ingresos, costos, AR y días de facturación.",
                "datos": "kv_store key 'budget_projections'.",
                "caracteristicas": [
                    "Sub-páginas: Overview, P&L, Sales, COGS, OPEX, AR, Days to Invoice.",
                    "Comparativo real vs. presupuestado.",
                ],
                "archivos": ["ui/js/pages/financialPlanning.js"],
            },
            {
                "nombre": "Month-End Closing (Cierre de Mes)",
                "proposito": "Checklist de tareas de cierre, comparativo P&L vs presupuesto y exportación a PDF.",
                "datos": "kv_store key 'month_end_closing' + snapshot de Balance Sheet por cierre.",
                "caracteristicas": [
                    "Tareas con responsable, fecha límite, estatus y notas.",
                    "Comparativo mes a mes vs. presupuesto.",
                    "Exportación del paquete de cierre en PDF.",
                    "Registro de error log para depuración.",
                ],
                "archivos": ["ui/js/pages/monthEndClosing.js"],
            },
        ],
    },
    {
        "titulo": "5. Activos y Contratos",
        "resumen": "Gestión de activos fijos, contratos vigentes y pólizas de seguros.",
        "modulos": [
            {
                "nombre": "Asset Management",
                "proposito": "Inventario de activos fijos (equipo, vehículos, inmuebles) con depreciación y documentos.",
                "datos": "Tabla assets. Documentos en ~/.tms-finance/asset_docs/.",
                "caracteristicas": [
                    "Alta/edición de activos con valor, fecha de adquisición, vida útil.",
                    "Upload de facturas, fotos y pólizas.",
                    "Eliminación con auditoría.",
                ],
                "archivos": ["ui/js/pages/assetManagement.js"],
            },
            {
                "nombre": "Contracts (Contratos)",
                "proposito": "Repositorio centralizado de contratos activos, sus vencimientos y anexos.",
                "datos": "Tabla contracts (JSON blob). Documentos en ~/.tms-finance/contract_docs/.",
                "caracteristicas": [
                    "Datos por contrato: contraparte, vigencia, responsable, monto.",
                    "Upload múltiple de documentos.",
                    "Alertas por proximidad de vencimiento.",
                ],
                "archivos": ["ui/js/pages/contracts.js"],
            },
            {
                "nombre": "Insurance (Seguros)",
                "proposito": "Pólizas de seguros (flota, inmuebles, responsabilidad civil, médicos).",
                "datos": "Tabla insurance. Documentos en ~/.tms-finance/insurance_docs/.",
                "caracteristicas": [
                    "Captura de cobertura, vigencia, aseguradora y prima.",
                    "Upload de pólizas y certificados.",
                ],
                "archivos": ["ui/js/pages/insurance.js"],
            },
        ],
    },
    {
        "titulo": "6. Cumplimiento (Compliance)",
        "resumen": (
            "Módulo dedicado a C-TPAT/OEA, OSHA, FDA y 5S. Permite capturar requisitos, "
            "cargar procedimientos bilingües (EN/ES) y documentar pruebas de control."
        ),
        "modulos": [
            {
                "nombre": "Compliance — CTPAT / OEA",
                "proposito": (
                    "Vista consolidada de los 11 dominios C-TPAT (MSC) segmentados por "
                    "unidad de negocio: Oficina Corporativa, Almacén y Transporte."
                ),
                "datos": "kv_store key 'compliance'. Documentos en ~/.tms-finance/compliance_docs/msc|oea/.",
                "caracteristicas": [
                    "Selector y chart de cumplimiento por Unidad de Negocio (Corporate / Warehouse / Transportation).",
                    "KPIs de total, cumplido, en proceso y pendiente por unidad.",
                    "Detalle por requerimiento con: Estatus, Responsable, Últimas/Próximas revisiones, Notas de Cumplimiento, Evidencia.",
                    "Document Control: Doc ID, Versión, Fecha Efectiva, Fecha de Expiración, Ciclo de Revisión, Autor, Aprobado por, Fecha de Aprobación.",
                    "Referencia C-TPAT / CBP, Nivel de Riesgo (Critical/High/Medium/Low), Frecuencia (Continuous/Daily/...).",
                    "Scope & Applicability, Compliance Requirements, Implementation Steps, Required Evidence, Corrective Action Plan.",
                    "Upload bilingüe (English / Español) por requisito.",
                    "Sección de Control Testing (muestras de auditoría con resultado Pass/Fail/Pending/Observation).",
                    "Botón '⬇ Import procedures from Compliance folder': ejecuta el importador masivo que escanea "
                    "/Users/<usuario>/Desktop/TMS Finance App/Compliance, reconoce procedimientos por palabras clave y "
                    "detecta idioma (ES/EN) para adjuntarlos automáticamente.",
                ],
                "archivos": [
                    "ui/js/pages/compliance.js",
                    "api/data_api.py (bulk_import_ctpat_procedures, bulk_import_oea_procedures)",
                    "tests/test_ctpat_import.py",
                    "tests/test_oea_import.py",
                ],
            },
            {
                "nombre": "OSHA Compliance",
                "proposito": "Checklist OSHA con ítems de seguridad laboral.",
                "datos": "Dentro del mismo kv 'compliance' (sección osha).",
                "caracteristicas": [
                    "Upload de manuales y evidencia.",
                    "Estatus por ítem y notas.",
                ],
                "archivos": ["ui/js/pages/oshaCompliance.js"],
            },
            {
                "nombre": "FDA Compliance",
                "proposito": "Checklist FDA para mercancía regulada (especialmente DELL / importaciones).",
                "datos": "Dentro del kv 'compliance' (sección fda).",
                "caracteristicas": [
                    "Estatus por ítem con responsable y evidencia.",
                ],
                "archivos": ["ui/js/pages/fdaCompliance.js"],
            },
            {
                "nombre": "5S Compliance",
                "proposito": "Checklist de metodología 5S para auditorías de almacén.",
                "datos": "Dentro del kv 'compliance' (sección 5s).",
                "caracteristicas": [
                    "Ítems por zona, evaluación periódica.",
                ],
                "archivos": ["ui/js/pages/fiveSCompliance.js"],
            },
        ],
    },
    {
        "titulo": "7. Personal y Recursos Humanos",
        "resumen": "Administración de empleados activos/inactivos, organigrama, nómina, PTO y contratistas.",
        "modulos": [
            {
                "nombre": "Employees (Empleados)",
                "proposito": "Expediente completo de cada empleado (USA/MEX).",
                "datos": "Tabla employees (JSON blob). Documentos en ~/.tms-finance/employee_docs/.",
                "caracteristicas": [
                    "Datos personales, entidad, puesto, departamento, supervisor.",
                    "Upload de documentos por tipo (identificación, contrato, certificaciones).",
                    "Soporte específico para expedientes de Ley Federal del Trabajo (MEX).",
                    "Segmentación por entidad y estatus (Active/Inactive).",
                ],
                "archivos": [
                    "ui/js/pages/employeesNew.js",
                    "ui/js/pages/employees.js",
                    "api/data_api.py (get_employees/save_employee/upload_employee_doc)",
                ],
            },
            {
                "nombre": "Org Chart (Organigrama)",
                "proposito": "Visualización jerárquica de la organización basada en el campo supervisor.",
                "datos": "Construido en runtime a partir de employees.",
                "caracteristicas": [
                    "Navegación por nodos.",
                    "Filtro por entidad.",
                ],
                "archivos": ["ui/js/pages/orgChart.js"],
            },
            {
                "nombre": "Payroll (Nómina)",
                "proposito": "Procesamiento y análisis de nómina semanal/mensual, con salarios y asignaciones.",
                "datos": "Archivos Payroll y Contractor Payments (Excel/CSV) importados a tabla contractor_payments + agregados.",
                "caracteristicas": [
                    "Top empleados por costo y top contratistas.",
                    "Análisis por ubicación (Landstar vs TMS).",
                    "Payroll allocations por departamento/LOB.",
                ],
                "archivos": ["ui/js/pages/payroll.js", "ui/js/pages/nomina.js"],
            },
            {
                "nombre": "PTO (Vacaciones / Paid Time Off)",
                "proposito": "Balance de PTO y registro de solicitudes.",
                "datos": "kv_store key 'pto'.",
                "caracteristicas": [
                    "Saldo anual por empleado.",
                    "Registro de días tomados y pendientes.",
                ],
                "archivos": ["ui/js/pages/pto.js"],
            },
            {
                "nombre": "New Employee (Alta de Nuevo Empleado)",
                "proposito": "Flujo de onboarding con checklist de tareas y documentos.",
                "datos": "Tabla new_hires. Documentos en ~/.tms-finance/new_hire_docs/.",
                "caracteristicas": [
                    "Tareas por paso (contrato, uniformes, accesos, capacitación).",
                    "Upload de documentos por tarea.",
                ],
                "archivos": ["ui/js/pages/newEmployee.js"],
            },
            {
                "nombre": "Employee Termination (Baja de Empleado)",
                "proposito": "Flujo de offboarding con checklist de entrega.",
                "datos": "Tabla terminations. Documentos en ~/.tms-finance/termination_docs/.",
                "caracteristicas": [
                    "Checklist: devolución de equipo, cierre de accesos, liquidación.",
                    "Upload de finiquitos y evidencias.",
                ],
                "archivos": ["ui/js/pages/employeeTermination.js"],
            },
            {
                "nombre": "Contractors (Contratistas)",
                "proposito": "Listado de contratistas independientes con estatus y datos de pago.",
                "datos": "Tabla contractors.",
                "caracteristicas": [
                    "Captura de métodos y conteos de pago.",
                    "Estatus Active/Inactive alimenta el dropdown de Solicitantes en Órdenes de Compra.",
                ],
                "archivos": ["ui/js/pages/contractors.js"],
            },
        ],
    },
    {
        "titulo": "8. Inversionistas y Reportes Ejecutivos",
        "resumen": "Herramientas para el Board y socios: distribuciones, reporte de minorías y presentaciones.",
        "modulos": [
            {
                "nombre": "Partner Distributions",
                "proposito": "Cálculo y seguimiento de distribuciones a socios.",
                "datos": "Derivado de transacciones de distribución y configuración de socios.",
                "caracteristicas": [
                    "Distribución por año y por socio.",
                    "Reconciliación con utilidades reportadas.",
                ],
                "archivos": ["ui/js/pages/partnerDistribution.js"],
            },
            {
                "nombre": "Minority Report",
                "proposito": "Reporte de participación de proveedores minoritarios (Tier 1 / Tier 2) por trimestre.",
                "datos": "Tabla minority_report (year, quarter, tier, vendor, vendor_type, amount).",
                "caracteristicas": [
                    "Carga trimestral con múltiples entradas.",
                    "Edición y eliminación de entradas.",
                    "Vista agregada por Tier y trimestre.",
                ],
                "archivos": [
                    "ui/js/pages/minorityReport.js",
                    "tests/test_minority_report.py",
                ],
            },
            {
                "nombre": "BOD Presentations (Presentaciones al Consejo)",
                "proposito": "Generación de paquetes de presentación para Board of Directors con datos y PDFs.",
                "datos": "Exporta a presentación con contenido del Balance, P&L y Strategic Plan.",
                "caracteristicas": [
                    "Exportación en un solo clic por año.",
                    "Vista previa antes de exportar.",
                ],
                "archivos": ["ui/js/pages/bodPresentations.js"],
            },
        ],
    },
    {
        "titulo": "9. Configuración y Administración",
        "resumen": "Ajustes globales, usuarios, bitácora y tablas de asignación.",
        "modulos": [
            {
                "nombre": "Settings (Ajustes)",
                "proposito": "Configuración general del sistema: umbrales, formatos, preferencias.",
                "datos": "kv_store (varios keys: thresholds, ui_prefs, error_log).",
                "caracteristicas": [
                    "Runtime Error Log: últimos 200 errores del frontend capturados.",
                    "Umbrales de alertas (revenue %, cost % of sales).",
                    "Restablecer a valores por defecto.",
                ],
                "archivos": ["ui/js/pages/settings.js"],
            },
            {
                "nombre": "Users (Usuarios)",
                "proposito": "Administración de usuarios con rol y permisos.",
                "datos": "Tabla users. Passwords con PBKDF2-SHA256 (200k iteraciones).",
                "caracteristicas": [
                    "Alta/edición/baja de usuarios.",
                    "Roles y permisos por módulo (@requires_permission).",
                    "Usuario bootstrap: allorente@tms-lp.com.",
                ],
                "archivos": [
                    "ui/js/pages/users.js",
                    "utils/auth.py",
                    "tests/test_user_passwords.py",
                ],
            },
            {
                "nombre": "Audit Log (Bitácora de Auditoría)",
                "proposito": "Registro inmutable de inserts/updates/deletes en tablas clave.",
                "datos": "Tabla audit_log (ts, operation, table_name, record_id, detail).",
                "caracteristicas": [
                    "Filtros por fecha, usuario, operación, tabla.",
                    "Exportación a CSV.",
                    "Todo cambio relevante deja registro automático.",
                ],
                "archivos": ["ui/js/pages/auditLog.js"],
            },
            {
                "nombre": "Allocation Tables (Tablas de Asignación)",
                "proposito": "Reglas de asignación de ingresos, costos y payroll a Main/Sub LOBs.",
                "datos": "kv_store keys 'allocations', 'payroll_allocations', 'sub_lob_revenue_shares'.",
                "caracteristicas": [
                    "Editor visual de reglas.",
                    "Cost Allocation por cuenta.",
                    "Revenue shares por Sub LOB.",
                ],
                "archivos": [
                    "ui/js/pages/allocation.js",
                    "ui/js/pages/costAllocation.js",
                ],
            },
        ],
    },
    {
        "titulo": "10. Compras (Purchases)",
        "resumen": (
            "Gestión de Órdenes de Compra con flujo de aprobación por monto y tipo de "
            "solicitante, y administración del catálogo maestro de proveedores."
        ),
        "modulos": [
            {
                "nombre": "Purchase Orders (Órdenes de Compra)",
                "proposito": (
                    "Generar, autorizar y dar seguimiento a órdenes de compra con control por nivel "
                    "de autorización según el monto y el tipo de solicitante."
                ),
                "datos": (
                    "Tabla ordenes_compra. Columnas clave: numero, fecha_solicitud, solicitante, "
                    "applicant_type (employee/contractor), approver_name/email, vendor_id, items_json, "
                    "subtotal/iva/total, estatus y aprobaciones (gerente/director)."
                ),
                "caracteristicas": [
                    "UI en inglés; valores de estatus se conservan en español para compatibilidad.",
                    "Dropdown de Solicitante poblado con empleados Activos + contratistas Activos.",
                    "Auto-rellenado de email y departamento al seleccionar solicitante.",
                    "Aprobador = supervisor del empleado; contratistas se enrutan directo al Director de Finanzas.",
                    "Niveles: <$5,000 auto; $5k-$25k Supervisor; ≥$25k Supervisor + Director; contratistas ≥$5k Director directo.",
                    "Dropdown de Proveedor desde el catálogo Vendors; opción 'Other' para proveedores ad-hoc.",
                    "Captura de items con cantidad, unidad, precio unitario, subtotal automático e IVA 16%.",
                    "Estados: Draft, Pend. Supervisor, Pend. Finance Director, Approved, Rejected, Executed, Cancelled.",
                    "Generación de PDF de la orden aprobada.",
                ],
                "archivos": [
                    "ui/js/pages/ordenesCompra.js",
                    "api/data_api.py (save_orden_compra, enviar_orden_compra, get_applicants)",
                    "tests/test_purchase_orders.py",
                ],
            },
            {
                "nombre": "Vendors (Catálogo de Proveedores)",
                "proposito": "Master file de proveedores con datos fiscales, bancarios, documentos y estatus.",
                "datos": (
                    "Tabla vendors (name, legal_name, tax_id, tax_classification, contact_name, email, "
                    "phone, website, address_*, bank_name/account/routing, payment_terms, currency, "
                    "status, source, notes, docs_json). Documentos en ~/.tms-finance/vendor_docs/."
                ),
                "caracteristicas": [
                    "Alta, edición, baja con nombre único (case-insensitive).",
                    "Clasificaciones fiscales: US 1099/Corp/LLC/Exempt, MX Persona Moral/Física/RIF, Foreign.",
                    "Datos bancarios (ACH/CLABE) y términos de pago (Net 30, COD, Prepay).",
                    "Upload de documentos W-9, Constancia de Situación Fiscal, contratos, seguros.",
                    "Botón 'Import from AP (2025 CSV)': importa automáticamente los nombres con cuenta "
                    "'Accounts Payable' del archivo 2025 Transactions Transaction Pro 2.csv, omitiendo duplicados.",
                    "Filtros por estatus (Active/Inactive) y búsqueda por nombre, RFC, email o contacto.",
                ],
                "archivos": [
                    "ui/js/pages/vendors.js",
                    "api/data_api.py (get_vendors/save_vendor/upload_vendor_doc/import_vendors_from_ap_csv)",
                    "tests/test_vendors.py",
                ],
            },
        ],
    },
]

# ─────────────────────────────────────────────────────────────────────────────
# Document generation
# ─────────────────────────────────────────────────────────────────────────────

COLOR_TITLE   = RGBColor(0x1B, 0x3A, 0x5C)
COLOR_H1      = RGBColor(0x2E, 0x75, 0xB6)
COLOR_H2      = RGBColor(0x1F, 0x29, 0x37)
COLOR_ACCENT  = RGBColor(0x7C, 0x3A, 0xED)
COLOR_SUBTLE  = RGBColor(0x6B, 0x72, 0x80)


def _set_font(run, size=None, bold=None, color=None, name="Calibri"):
    run.font.name = name
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color


def _add_paragraph(doc, text, *, size=11, bold=False, color=None, align=None, space_after=4):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if align is not None:
        p.alignment = align
    r = p.add_run(text)
    _set_font(r, size=size, bold=bold, color=color)
    return p


def _add_heading(doc, text, *, level=1):
    sizes = {0: 22, 1: 16, 2: 13, 3: 12}
    colors = {0: COLOR_TITLE, 1: COLOR_H1, 2: COLOR_ACCENT, 3: COLOR_H2}
    return _add_paragraph(
        doc, text,
        size=sizes.get(level, 12),
        bold=True,
        color=colors.get(level, COLOR_H2),
        space_after=6 if level <= 1 else 3,
    )


def _add_bullet(doc, text, *, level=0):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Cm(0.6 + 0.6 * level)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text)
    _set_font(r, size=10.5)
    return p


def _add_label_value(doc, label, value):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.left_indent = Cm(0.3)
    r1 = p.add_run(f"{label}: ")
    _set_font(r1, size=10.5, bold=True, color=COLOR_H2)
    r2 = p.add_run(value)
    _set_font(r2, size=10.5)
    return p


def build_document() -> Document:
    doc = Document()

    # Page margins
    for section in doc.sections:
        section.top_margin    = Cm(2.0)
        section.bottom_margin = Cm(2.0)
        section.left_margin   = Cm(2.2)
        section.right_margin  = Cm(2.2)

    # ── Portada ──────────────────────────────────────────────────────────
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("Sistema de Finanzas TMS")
    _set_font(r, size=28, bold=True, color=COLOR_TITLE)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("Documentación Detallada de Módulos")
    _set_font(r, size=16, bold=True, color=COLOR_H1)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("TMS Finance Dashboard — Aplicación de escritorio local")
    _set_font(r, size=12, color=COLOR_SUBTLE)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Abril 2026 · Versión viva del sistema (python-docx)")
    _set_font(r, size=10, color=COLOR_SUBTLE)

    doc.add_paragraph()

    # ── Introducción ────────────────────────────────────────────────────
    _add_heading(doc, "Visión General", level=1)
    _add_paragraph(
        doc,
        "El Sistema de Finanzas TMS (TMS Finance Dashboard) es una aplicación de "
        "escritorio, de uso interno, construida sobre Python/pywebview con un "
        "front-end en JavaScript vanilla y almacenamiento local en SQLite "
        "(~/.tms-finance/tms_finance.db). Toda la información sensible permanece "
        "en la máquina del usuario; no hay servicios en la nube obligatorios.",
        size=11,
    )
    _add_paragraph(
        doc,
        "La arquitectura combina tres capas:",
        size=11, bold=True,
    )
    _add_bullet(doc, "Capa de datos: SQLite con tablas normalizadas (employees, contractors, vendors, "
                     "ordenes_compra, audit_log, etc.) y un kv_store para configuraciones y blobs JSON.")
    _add_bullet(doc, "Capa de lógica: módulo api/data_api.py con la clase API expuesta al bridge JS vía pywebview; "
                     "utilidades en utils/ (aggregator, data_loader, auth, db, config_manager).")
    _add_bullet(doc, "Capa de presentación: páginas en ui/js/pages/ invocadas desde una barra lateral con "
                     "navegación y dinámicamente cargadas en index.html.")

    _add_paragraph(doc, "Convenciones transversales del sistema:", size=11, bold=True)
    _add_bullet(doc, "Todo módulo con persistencia escribe en audit_log (operación, tabla, registro, detalle).")
    _add_bullet(doc, "Los documentos cargados por usuarios se almacenan bajo ~/.tms-finance/<modulo>_docs/.")
    _add_bullet(doc, "Las pruebas unitarias con pytest viven en tests/ y son requisito para cada método API nuevo.")
    _add_bullet(doc, "Las contraseñas se almacenan con hashing PBKDF2-SHA256 (200,000 iteraciones).")

    doc.add_page_break()

    # ── Tabla de Contenido (lista simple) ───────────────────────────────
    _add_heading(doc, "Contenido", level=1)
    for sec in SECCIONES:
        _add_bullet(doc, sec["titulo"])
    doc.add_page_break()

    # ── Secciones ───────────────────────────────────────────────────────
    for sec in SECCIONES:
        _add_heading(doc, sec["titulo"], level=1)
        _add_paragraph(doc, sec["resumen"], size=11, color=COLOR_SUBTLE)

        for mod in sec["modulos"]:
            _add_heading(doc, mod["nombre"], level=2)

            _add_label_value(doc, "Propósito", mod["proposito"])
            _add_label_value(doc, "Datos que gestiona", mod["datos"])

            _add_paragraph(doc, "Características principales", size=11, bold=True, color=COLOR_H2, space_after=2)
            for item in mod["caracteristicas"]:
                _add_bullet(doc, item)

            if mod.get("archivos"):
                _add_paragraph(doc, "Archivos relevantes", size=11, bold=True, color=COLOR_H2, space_after=2)
                for a in mod["archivos"]:
                    _add_bullet(doc, a)

            doc.add_paragraph()

        doc.add_page_break()

    # ── Apéndices ───────────────────────────────────────────────────────
    _add_heading(doc, "Apéndice A. Esquema de Base de Datos (resumen)", level=1)
    _add_paragraph(doc, "Ubicación del archivo SQLite: ~/.tms-finance/tms_finance.db. Respaldos automáticos "
                        "en ~/.tms-finance/backups/ (últimos 10).", size=10.5)
    tablas = [
        ("employees",       "Empleados (USA/MEX). JSON con datos personales + status + supervisor."),
        ("contractors",     "Contratistas independientes con estatus Active/Inactive."),
        ("contracts",       "Contratos corporativos con documentos adjuntos."),
        ("insurance",       "Pólizas de seguros."),
        ("users",           "Usuarios del sistema. Password hashed PBKDF2-SHA256."),
        ("new_hires",       "Alta de empleados con checklist de onboarding."),
        ("terminations",    "Baja de empleados con checklist de offboarding."),
        ("vendors",         "Catálogo maestro de proveedores (identidad, fiscal, banco, docs)."),
        ("ordenes_compra",  "Órdenes de Compra + flujo de aprobación (estados en español)."),
        ("minority_report", "Reporte trimestral de proveedores minoritarios."),
        ("transactions",    "Transacciones QuickBooks importadas (CSV)."),
        ("kv_store",        "Blobs JSON por clave: compliance, strategic_plan, performance, pto, etc."),
        ("audit_log",       "Bitácora inmutable de cambios a tablas clave."),
    ]
    for nombre, descripcion in tablas:
        _add_label_value(doc, nombre, descripcion)

    doc.add_page_break()
    _add_heading(doc, "Apéndice B. Tecnologías Utilizadas", level=1)
    for item in [
        "Python 3.11 con pywebview (WebKit nativo en macOS).",
        "SQLite 3 (WAL mode) para persistencia local.",
        "python-docx para generación de este documento.",
        "pandas + openpyxl/xlrd para exportación/importación Excel.",
        "pdfplumber para parsing de PDFs (RESULTADOS QHE México).",
        "Plotly (CDN) + Chart.js para gráficas en el frontend.",
        "Leaflet para mapas (Sales Heat Map cuando aplica).",
        "pytest + pytest-mock para pruebas unitarias e integración ligera.",
        "Pipeline de mapeo de cuentas QB: utils/data_loader.py + config/default_account_mapping.json.",
    ]:
        _add_bullet(doc, item)

    doc.add_page_break()
    _add_heading(doc, "Apéndice C. Flujos Destacados", level=1)

    _add_heading(doc, "C.1 Importación masiva de procedimientos C-TPAT / OEA", level=2)
    _add_paragraph(doc,
                   "El botón '⬇ Import procedures from Compliance folder' ejecuta dos "
                   "procesos en paralelo: bulk_import_ctpat_procedures() y "
                   "bulk_import_oea_procedures(). Ambos escanean recursivamente la carpeta "
                   "/Users/<usuario>/Desktop/TMS Finance App/Compliance, evalúan cada "
                   "archivo contra tablas de palabras clave (nombre + ruta de carpeta) y "
                   "detectan idioma (EN/ES) por acentos y términos. Copian los archivos a "
                   "~/.tms-finance/compliance_docs/ y actualizan el JSON de compliance con "
                   "metadata, estatus y fechas de revisión.", size=11)

    _add_heading(doc, "C.2 Importación de proveedores desde el CSV de AP", level=2)
    _add_paragraph(doc,
                   "import_vendors_from_ap_csv() lee '2025 Transactions Transaction Pro 2.csv' "
                   "ubicado en la carpeta de la app de Finanzas, filtra filas cuya cuenta "
                   "contiene 'Accounts Payable' y carga los nombres distintos como proveedores "
                   "nuevos con source='ap_import'. Los proveedores existentes (match case-insensitive "
                   "por nombre) se dejan intactos.", size=11)

    _add_heading(doc, "C.3 Flujo de aprobación de Órdenes de Compra", level=2)
    _add_paragraph(doc,
                   "El nivel de autorización se determina en _determinar_nivel(total, applicant_type):",
                   size=11)
    _add_bullet(doc, "Monto < $5,000 USD: auto-aprobada (estatus = 'aprobada').")
    _add_bullet(doc, "Empleado $5k-$25k: requiere supervisor (estatus = 'pendiente_gerente').")
    _add_bullet(doc, "Empleado ≥ $25k: supervisor primero, luego Director de Finanzas.")
    _add_bullet(doc, "Contratista ≥ $5k: directo a Director de Finanzas (sin paso de supervisor).")
    _add_bullet(doc, "Al enviar una orden en borrador, enviar_orden_compra() aplica el nivel según tipo de solicitante.")

    _add_heading(doc, "C.4 Cierre de Mes (Month-End Closing)", level=2)
    _add_paragraph(doc,
                   "Checklist configurable con tareas, responsables y fechas. Al ejecutar el "
                   "cierre se genera un PDF consolidado con P&L comparativo contra presupuesto "
                   "y balance del mes. Los snapshots se almacenan por mes/año para consulta.", size=11)

    doc.add_page_break()
    _add_heading(doc, "Apéndice D. Pruebas Automatizadas", level=1)
    _add_paragraph(doc,
                   "El proyecto sigue un estándar TDD ligero: cada método nuevo de api/data_api.py "
                   "viene acompañado de un test en tests/. Cobertura actual:", size=11)
    tests = [
        ("test_vendors.py",         "CRUD de proveedores, carga de documentos, importación AP CSV."),
        ("test_purchase_orders.py", "Niveles de autorización, solicitantes, routing por tipo."),
        ("test_ctpat_import.py",    "Scoring de procedimientos, detección de idioma, importación end-to-end."),
        ("test_oea_import.py",      "Importación por categoría/procedimiento, preservación de ediciones."),
        ("test_minority_report.py", "Carga por trimestre y recuperación agregada."),
        ("test_user_passwords.py",  "Hashing PBKDF2-SHA256 y verificación segura."),
        ("test_aggregator.py",      "Cálculos de P&L, COGS y OPEX (requiere CSVs de prueba)."),
        ("test_data_loader.py",     "Parseo de CSV QuickBooks y mapeo de cuentas."),
        ("test_tax_returns.py",     "Registro y eliminación de declaraciones fiscales."),
        ("test_alerts.py",          "Generación de alertas por umbrales configurables."),
    ]
    for nombre, desc in tests:
        _add_label_value(doc, nombre, desc)

    return doc


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc = build_document()
    doc.save(str(OUT_PATH))
    print(f"Documento generado en: {OUT_PATH}")


if __name__ == "__main__":
    main()
