/**
 * employeeTermination.js — Employee Termination / Offboarding Workflow
 * Mirrors the newEmployee onboarding page structure.
 * Tabs: Dashboard | Active Terminations | Initiate Termination
 */
const EmployeeTerminationPage = (() => {
  let _records = [];
  let _activeTab = 'dashboard';
  let _selectedId = null;
  let _taskFilter  = 'all'; // all | pending | overdue | completed
  let _detailView  = 'checklist'; // checklist | workflow

  const _esc = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // ── Task templates (legally compliant) ───────────────────────────────────
  // Each task: { cat, area, name, resp, ref, daysOffset }
  // area  = workflow grouping (HR | Finance | Legal | IT | Operations | Manager)
  // ref   = legal citation shown as a tooltip

  const TASK_TEMPLATES = {

    // ── USA — FLSA · COBRA (ERISA §606) · WARN Act · ADA · FMLA ─────────────
    USA: [

      // ── HR Area ──────────────────────────────────────────────────────────
      { area: 'HR', cat: 'Pre-Termination',         name: 'WARN Act compliance assessed (60-day notice if RIF ≥50 employees)',           resp: 'HR',      ref: 'WARN Act, 29 U.S.C. §2102',                  daysOffset: -10 },
      { area: 'HR', cat: 'Pre-Termination',         name: 'ADA interactive process documented (if disability-related)',                  resp: 'HR',      ref: 'ADA, 42 U.S.C. §12112',                      daysOffset: -7  },
      { area: 'HR', cat: 'Pre-Termination',         name: 'FMLA coordination reviewed (if leave is active)',                            resp: 'HR',      ref: 'FMLA, 29 U.S.C. §2614',                      daysOffset: -5  },
      { area: 'HR', cat: 'Pre-Termination',         name: 'Termination letter prepared with effective date',                            resp: 'HR',      ref: 'Best Practice',                               daysOffset: -3  },
      { area: 'HR', cat: 'Pre-Termination',         name: 'Exit interview scheduled',                                                   resp: 'HR',      ref: 'Best Practice',                               daysOffset: -3  },
      { area: 'HR', cat: 'Separation',              name: 'Termination letter issued and acknowledged by employee',                     resp: 'HR',      ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'HR', cat: 'Separation',              name: 'HRIS status updated to Terminated (effective date recorded)',                 resp: 'HR',      ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'HR', cat: 'Separation',              name: 'Health / dental / vision benefits termination date confirmed',               resp: 'HR',      ref: 'ERISA §601',                                  daysOffset: 0   },
      { area: 'HR', cat: 'Separation',              name: 'Exit interview conducted',                                                   resp: 'HR',      ref: 'Best Practice',                               daysOffset: -1  },
      { area: 'HR', cat: 'Separation',              name: 'Exit interview notes documented and filed',                                  resp: 'HR',      ref: 'Best Practice',                               daysOffset: 2   },
      { area: 'HR', cat: 'Benefits Compliance',     name: 'COBRA election notice sent to employee and dependents',                      resp: 'HR',      ref: 'ERISA §606 — within 14 days of qualifying event', daysOffset: 14 },
      { area: 'HR', cat: 'Benefits Compliance',     name: '401(k) rollover / distribution options communicated',                       resp: 'HR',      ref: 'ERISA §204(d)',                               daysOffset: 7   },
      { area: 'HR', cat: 'Benefits Compliance',     name: 'Life insurance / AD&D conversion rights communicated',                      resp: 'HR',      ref: 'ERISA §502',                                  daysOffset: 1   },
      { area: 'HR', cat: 'Benefits Compliance',     name: 'Employment verification reference policy communicated to employee',          resp: 'HR',      ref: 'Best Practice',                               daysOffset: 1   },

      // ── Finance Area ─────────────────────────────────────────────────────
      { area: 'Finance', cat: 'Final Compensation', name: 'Final paycheck issued (incl. all earned wages — state deadline complied)',    resp: 'Finance', ref: 'FLSA §206; State Wage Payment Law',           daysOffset: 0   },
      { area: 'Finance', cat: 'Final Compensation', name: 'Accrued PTO payout processed per state law and company policy',             resp: 'Finance', ref: 'State-specific (e.g., CA Lab. Code §227.3)',   daysOffset: 0   },
      { area: 'Finance', cat: 'Final Compensation', name: 'Company credit card cancelled and balance settled',                         resp: 'Finance', ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'Finance', cat: 'Final Compensation', name: 'Final expense report submitted, audited, and reimbursed',                   resp: 'Finance', ref: 'FLSA — cannot withhold reimbursements',        daysOffset: 3   },
      { area: 'Finance', cat: 'Final Compensation', name: 'HSA / FSA balance handling confirmed (payout or rollover)',                 resp: 'Finance', ref: 'IRS Publication 969',                         daysOffset: 3   },
      { area: 'Finance', cat: 'Final Compensation', name: 'Severance payment issued per signed agreement (if applicable)',             resp: 'Finance', ref: 'OWBPA, 29 U.S.C. §626(f)',                    daysOffset: 14  },
      { area: 'Finance', cat: 'Final Compensation', name: '401(k) vesting schedule confirmed and documented',                         resp: 'Finance', ref: 'ERISA §203',                                  daysOffset: 7   },
      { area: 'Finance', cat: 'Final Compensation', name: 'W-2 noted for issuance by January 31 of following tax year',               resp: 'Finance', ref: 'IRC §6051',                                  daysOffset: 5   },

      // ── Legal Area ───────────────────────────────────────────────────────
      { area: 'Legal', cat: 'Legal Compliance',     name: 'Litigation hold check — no pending EEOC charges or lawsuits',              resp: 'Legal',   ref: 'Best Practice / Fed. R. Civ. P. 37',          daysOffset: -5  },
      { area: 'Legal', cat: 'Legal Compliance',     name: 'WARN Act notice verified or exemption documented',                         resp: 'Legal',   ref: 'WARN Act, 29 U.S.C. §2102',                  daysOffset: -3  },
      { area: 'Legal', cat: 'Legal Compliance',     name: 'Separation agreement drafted (OWBPA 21-day review if employee ≥40)',       resp: 'Legal',   ref: 'OWBPA, 29 U.S.C. §626(f)(1)(F)',             daysOffset: 0   },
      { area: 'Legal', cat: 'Legal Compliance',     name: 'Non-compete / NDA obligations reminded in writing',                        resp: 'Legal',   ref: 'State contract law',                          daysOffset: 1   },
      { area: 'Legal', cat: 'Legal Compliance',     name: 'OWBPA 7-day revocation period confirmed (if employee ≥40)',                resp: 'Legal',   ref: 'OWBPA, 29 U.S.C. §626(f)(1)(G)',             daysOffset: 7   },
      { area: 'Legal', cat: 'Legal Compliance',     name: 'Signed separation agreement filed in employee record',                     resp: 'Legal',   ref: 'Best Practice',                               daysOffset: 30  },
      { area: 'Legal', cat: 'Legal Compliance',     name: 'Employment records retained per federal retention schedule',               resp: 'Legal',   ref: '29 C.F.R. §1627.3 (ADEA — 3 yrs min)',        daysOffset: 7   },

      // ── IT Area ──────────────────────────────────────────────────────────
      { area: 'IT', cat: 'Access Revocation',       name: 'All system accounts disabled on last day',                                  resp: 'IT',      ref: 'Security Best Practice',                      daysOffset: 0   },
      { area: 'IT', cat: 'Access Revocation',       name: 'Corporate email auto-reply set and forwarding configured',                  resp: 'IT',      ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'IT', cat: 'Access Revocation',       name: 'VPN / remote access revoked',                                              resp: 'IT',      ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'IT', cat: 'Access Revocation',       name: 'MFA / authenticator tokens removed from corporate accounts',               resp: 'IT',      ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'IT', cat: 'Access Revocation',       name: 'Microsoft 365 / cloud licenses reassigned or removed',                    resp: 'IT',      ref: 'Best Practice',                               daysOffset: 1   },
      { area: 'IT', cat: 'Access Revocation',       name: 'Shared passwords and service account credentials rotated',                 resp: 'IT',      ref: 'NIST SP 800-53 — AC-2',                       daysOffset: 1   },
      { area: 'IT', cat: 'Access Revocation',       name: 'Data backup completed and files transferred to manager',                   resp: 'IT',      ref: 'Best Practice',                               daysOffset: 3   },
      { area: 'IT', cat: 'Access Revocation',       name: 'Software license audit completed and licenses reclaimed',                  resp: 'IT',      ref: 'Best Practice',                               daysOffset: 5   },
      { area: 'IT', cat: 'Asset Recovery',          name: 'Laptop / hardware returned and inventoried',                               resp: 'IT',      ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'IT', cat: 'Asset Recovery',          name: 'Mobile device unenrolled from MDM or remotely wiped (if applicable)',     resp: 'IT',      ref: 'Best Practice',                               daysOffset: 3   },

      // ── Operations Area ──────────────────────────────────────────────────
      { area: 'Operations', cat: 'Physical Security', name: 'Security badge / key card deactivated and physically collected',         resp: 'Operations', ref: 'Best Practice',                            daysOffset: 0   },
      { area: 'Operations', cat: 'Physical Security', name: 'Parking permit cancelled',                                               resp: 'Operations', ref: 'Best Practice',                            daysOffset: 0   },
      { area: 'Operations', cat: 'Physical Security', name: 'Company vehicle returned and damage inspection completed (if applicable)',resp: 'Operations', ref: 'Best Practice',                            daysOffset: 0   },
      { area: 'Operations', cat: 'Physical Security', name: 'Uniform / PPE returned or written off in inventory',                     resp: 'Operations', ref: 'Best Practice',                            daysOffset: 1   },
      { area: 'Operations', cat: 'Physical Security', name: 'Office keys / door codes changed',                                       resp: 'Operations', ref: 'Best Practice',                            daysOffset: 1   },

      // ── Manager Area ─────────────────────────────────────────────────────
      { area: 'Manager', cat: 'Knowledge Transfer',  name: 'Succession plan initiated for the role',                                   resp: 'Manager', ref: 'Best Practice',                               daysOffset: -10 },
      { area: 'Manager', cat: 'Knowledge Transfer',  name: 'Responsibilities transitioned to successor or team',                       resp: 'Manager', ref: 'Best Practice',                               daysOffset: -5  },
      { area: 'Manager', cat: 'Knowledge Transfer',  name: 'Open projects documented and formally handed off',                         resp: 'Manager', ref: 'Best Practice',                               daysOffset: -3  },
      { area: 'Manager', cat: 'Knowledge Transfer',  name: 'Performance documentation filed before departure',                         resp: 'Manager', ref: 'Best Practice',                               daysOffset: -1  },
      { area: 'Manager', cat: 'Knowledge Transfer',  name: 'Key clients / vendors notified of change (if customer-facing)',            resp: 'Manager', ref: 'Best Practice',                               daysOffset: 0   },
      { area: 'Manager', cat: 'Knowledge Transfer',  name: 'Direct reports notified and transition plan shared (if people manager)',   resp: 'Manager', ref: 'Best Practice',                               daysOffset: 0   },
    ],

    // ── Mexico — Ley Federal del Trabajo (LFT) · IMSS · INFONAVIT · SAT ─────
    MEX: [

      // ── RH Area ──────────────────────────────────────────────────────────
      { area: 'RH', cat: 'Pre-Terminación',          name: 'Entrevista de salida programada',                                           resp: 'RH',      ref: 'Buena Práctica',                              daysOffset: -3  },
      { area: 'RH', cat: 'Pre-Terminación',          name: 'Tipo de terminación verificado: renuncia voluntaria, rescisión con/sin causa', resp: 'RH',  ref: 'Art. 46–53 LFT',                             daysOffset: -3  },
      { area: 'RH', cat: 'Baja Formal',              name: 'Carta de renuncia o aviso de rescisión firmada por el trabajador',          resp: 'RH',      ref: 'Art. 47 y 53 LFT',                            daysOffset: 0   },
      { area: 'RH', cat: 'Baja Formal',              name: 'HRIS actualizado con fecha y motivo de baja',                              resp: 'RH',      ref: 'Buena Práctica',                              daysOffset: 0   },
      { area: 'RH', cat: 'Baja Formal',              name: 'Entrevista de salida realizada',                                           resp: 'RH',      ref: 'Buena Práctica',                              daysOffset: -1  },
      { area: 'RH', cat: 'Baja Formal',              name: 'Notas de entrevista de salida archivadas en expediente',                    resp: 'RH',      ref: 'Art. 804 LFT',                                daysOffset: 2   },
      { area: 'RH', cat: 'Seguridad Social',         name: 'Movimiento de baja tramitado ante el IMSS (dentro de 5 días hábiles)',     resp: 'RH',      ref: 'Art. 15 LSS; Art. 57 RCSS',                   daysOffset: 5   },
      { area: 'RH', cat: 'Seguridad Social',         name: 'Aviso de baja ante INFONAVIT (subcuenta de vivienda)',                     resp: 'RH',      ref: 'Art. 29 Ley INFONAVIT',                       daysOffset: 5   },
      { area: 'RH', cat: 'Seguridad Social',         name: 'Notificación a FONACOT si el trabajador tiene crédito activo',             resp: 'RH',      ref: 'Art. 7 Ley Orgánica INFONACOT',               daysOffset: 5   },
      { area: 'RH', cat: 'Seguridad Social',         name: 'Constancia de semanas cotizadas al IMSS entregada al trabajador',         resp: 'RH',      ref: 'Art. 15-A LSS',                               daysOffset: 7   },
      { area: 'RH', cat: 'Documentación',            name: 'Carta de recomendación elaborada y entregada (si procede)',                resp: 'RH',      ref: 'Art. 132 frac. XVII LFT',                     daysOffset: 7   },
      { area: 'RH', cat: 'Documentación',            name: 'Expediente completo archivado (mínimo 5 años)',                            resp: 'RH',      ref: 'Art. 804 LFT',                                daysOffset: 7   },

      // ── Nómina/Finanzas Area ─────────────────────────────────────────────
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Días efectivamente trabajados del último período calculados y pagados',  resp: 'Nómina',  ref: 'Art. 88 LFT',                                 daysOffset: 0   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Aguinaldo proporcional calculado y liquidado (15 días de salario/año)', resp: 'Nómina',  ref: 'Art. 87 LFT',                                 daysOffset: 0   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Vacaciones proporcionales calculadas (6+ días/año — tabla Art. 76 LFT)',resp: 'Nómina',  ref: 'Art. 76 LFT',                                 daysOffset: 0   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Prima vacacional calculada (25% mínimo sobre vacaciones proporcionales)',resp: 'Nómina',  ref: 'Art. 80 LFT',                                 daysOffset: 0   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Prima de antigüedad calculada (12 días de salario por año laborado)',   resp: 'Nómina',  ref: 'Art. 162 LFT',                                daysOffset: 0   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Indemnización por rescisión sin causa: 3 meses salario + 20 días/año (si aplica)', resp: 'Nómina', ref: 'Art. 50 y 48 LFT',              daysOffset: 0   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Finiquito o liquidación pagado al trabajador',                          resp: 'Finanzas', ref: 'Art. 53 y 50 LFT',                           daysOffset: 3   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'CFDI de nómina por liquidación/finiquito timbrado ante el SAT',        resp: 'Nómina',  ref: 'Art. 29-A CFF; Reglas SAT',                   daysOffset: 3   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Retención de ISR sobre liquidación calculada (exención Art. 93 LISR)', resp: 'Nómina',  ref: 'Art. 93 frac. XIII LISR',                     daysOffset: 3   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Acuse de recibo de pago firmado por el trabajador',                    resp: 'Finanzas', ref: 'Art. 804 LFT',                               daysOffset: 3   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Reembolso de gastos pendientes procesado',                             resp: 'Finanzas', ref: 'Art. 132 frac. VIII LFT',                    daysOffset: 5   },
      { area: 'Nómina/Finanzas', cat: 'Cálculo y Pago', name: 'Tarjeta corporativa cancelada (si aplica)',                             resp: 'Finanzas', ref: 'Buena Práctica',                             daysOffset: 0   },

      // ── Legal Area ───────────────────────────────────────────────────────
      { area: 'Legal', cat: 'Cumplimiento Legal',    name: 'Verificación: no existe demanda laboral activa ante STPS / JCA',          resp: 'Legal',   ref: 'Art. 519 LFT — prescripción 2 meses',         daysOffset: -3  },
      { area: 'Legal', cat: 'Cumplimiento Legal',    name: 'Convenio de terminación laboral firmado ante JCA o STPS (mayor certeza jurídica)', resp: 'Legal', ref: 'Art. 33 LFT',                         daysOffset: 3   },
      { area: 'Legal', cat: 'Cumplimiento Legal',    name: 'Cláusula de confidencialidad / NDA recordada por escrito',                resp: 'Legal',   ref: 'Art. 134 frac. XIII LFT',                     daysOffset: 1   },
      { area: 'Legal', cat: 'Cumplimiento Legal',    name: 'Resguardo del expediente completo del trabajador (mínimo 5 años)',        resp: 'Legal',   ref: 'Art. 804 LFT',                                daysOffset: 7   },
      { area: 'Legal', cat: 'Cumplimiento Legal',    name: 'Verificación de plazo de prescripción para posible demanda (2 meses renuncia; 2 años Art. 518)',  resp: 'Legal', ref: 'Art. 518–519 LFT',     daysOffset: 15  },

      // ── TI Area ──────────────────────────────────────────────────────────
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'Todas las cuentas de sistema desactivadas el día de la baja',             resp: 'TI',      ref: 'Buena Práctica — Seguridad',                  daysOffset: 0   },
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'Correo corporativo desactivado y redirección configurada',                resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 0   },
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'VPN y acceso remoto revocados',                                          resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 0   },
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'Tokens MFA eliminados de cuentas corporativas',                          resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 0   },
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'Credenciales compartidas y cuentas de servicio rotadas',                 resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 1   },
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'Respaldo y traspaso de archivos al gerente completado',                  resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 3   },
      { area: 'TI', cat: 'Revocación de Accesos',   name: 'Licencias de software auditadas y reasignadas',                         resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 5   },
      { area: 'TI', cat: 'Devolución de Activos',   name: 'Equipo de cómputo devuelto e inventariado',                             resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 0   },
      { area: 'TI', cat: 'Devolución de Activos',   name: 'Dispositivo móvil corporativo borrado / desinscrito del MDM (si aplica)',resp: 'TI',      ref: 'Buena Práctica',                              daysOffset: 3   },

      // ── Operaciones Area ─────────────────────────────────────────────────
      { area: 'Operaciones', cat: 'Seguridad Física', name: 'Gafete / tarjeta de acceso desactivada y recuperada',                   resp: 'Operaciones', ref: 'Buena Práctica',                          daysOffset: 0   },
      { area: 'Operaciones', cat: 'Seguridad Física', name: 'Vehículo de empresa devuelto e inspeccionado (si aplica)',              resp: 'Operaciones', ref: 'Buena Práctica',                          daysOffset: 0   },
      { area: 'Operaciones', cat: 'Seguridad Física', name: 'Uniformes / EPP devueltos o dados de baja en inventario',               resp: 'Operaciones', ref: 'Buena Práctica',                          daysOffset: 1   },
      { area: 'Operaciones', cat: 'Seguridad Física', name: 'Llaves de oficina / códigos de acceso cambiados',                       resp: 'Operaciones', ref: 'Buena Práctica',                          daysOffset: 1   },

      // ── Gerente Area ─────────────────────────────────────────────────────
      { area: 'Gerente', cat: 'Transferencia de Conocimiento', name: 'Plan de sucesión para el puesto iniciado',                     resp: 'Gerente', ref: 'Buena Práctica',                              daysOffset: -10 },
      { area: 'Gerente', cat: 'Transferencia de Conocimiento', name: 'Responsabilidades transferidas al sucesor o al equipo',        resp: 'Gerente', ref: 'Buena Práctica',                              daysOffset: -5  },
      { area: 'Gerente', cat: 'Transferencia de Conocimiento', name: 'Proyectos abiertos documentados y entregados formalmente',     resp: 'Gerente', ref: 'Buena Práctica',                              daysOffset: -3  },
      { area: 'Gerente', cat: 'Transferencia de Conocimiento', name: 'Documentación de desempeño archivada antes de la baja',        resp: 'Gerente', ref: 'Art. 804 LFT',                               daysOffset: -1  },
      { area: 'Gerente', cat: 'Transferencia de Conocimiento', name: 'Clientes / proveedores clave notificados del cambio (si aplica)',resp: 'Gerente',ref: 'Buena Práctica',                              daysOffset: 0   },
      { area: 'Gerente', cat: 'Transferencia de Conocimiento', name: 'Reportes directos notificados y plan de transición compartido (si puesto de liderazgo)', resp: 'Gerente', ref: 'Buena Práctica',    daysOffset: 0   },
    ],
  };

  // Workflow area definitions per country
  const AREA_META = {
    USA: [
      { key: 'HR',         label: 'Human Resources',  color: '#2E75B6', icon: '👥' },
      { key: 'Finance',    label: 'Finance',           color: '#10B981', icon: '💵' },
      { key: 'Legal',      label: 'Legal',             color: '#8B5CF6', icon: '⚖️'  },
      { key: 'IT',         label: 'IT',                color: '#F59E0B', icon: '💻' },
      { key: 'Operations', label: 'Operations',        color: '#6B7280', icon: '🏭' },
      { key: 'Manager',    label: 'Manager',           color: '#0891B2', icon: '🧑‍💼' },
    ],
    MEX: [
      { key: 'RH',             label: 'Recursos Humanos', color: '#2E75B6', icon: '👥' },
      { key: 'Nómina/Finanzas',label: 'Nómina / Finanzas',color: '#10B981', icon: '💵' },
      { key: 'Legal',          label: 'Legal',             color: '#8B5CF6', icon: '⚖️'  },
      { key: 'TI',             label: 'TI',                color: '#F59E0B', icon: '💻' },
      { key: 'Operaciones',    label: 'Operaciones',       color: '#6B7280', icon: '🏭' },
      { key: 'Gerente',        label: 'Gerente',           color: '#0891B2', icon: '🧑‍💼' },
    ],
  };

  // ── Helpers ───────────────────────────────────────────────────────────────

  function _dateStr(d) {
    if (!d) return '—';
    const dt = new Date(d);
    return isNaN(dt) ? d : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function _addDays(base, n) {
    const d = new Date(base);
    d.setDate(d.getDate() + n);
    return d.toISOString().split('T')[0];
  }

  function _buildTasks(lastDay, country) {
    const templates = TASK_TEMPLATES[country] || [];
    return templates.map((t, i) => ({
      id:          `task_${i}`,
      area:        t.area,
      category:    t.cat,
      name:        t.name,
      responsible: t.resp,
      ref:         t.ref || '',
      dueDate:     _addDays(lastDay, t.daysOffset),
      status:      'pending',
      notes:       '',
    }));
  }

  function _taskStats(tasks) {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const today = new Date().toISOString().split('T')[0];
    const overdue = tasks.filter(t => t.status !== 'completed' && t.dueDate < today).length;
    return { total, completed, overdue, pending: total - completed };
  }

  function _termBadge(type) {
    const map = {
      voluntary:    { label: 'Voluntary',    color: '#3B82F6' },
      involuntary:  { label: 'Involuntary',  color: '#EF4444' },
      layoff:       { label: 'Layoff',       color: '#F59E0B' },
      retirement:   { label: 'Retirement',   color: '#10B981' },
      contract_end: { label: 'Contract End', color: '#8B5CF6' },
    };
    const b = map[type] || { label: type || 'Unknown', color: '#6B7280' };
    return `<span style="background:${b.color}20;color:${b.color};border:1px solid ${b.color}40;padding:2px 8px;border-radius:12px;font-size:10px;font-weight:700">${_esc(b.label)}</span>`;
  }

  // ── Persistence ───────────────────────────────────────────────────────────

  async function _load() {
    try { _records = await API.getTerminations(); }
    catch { _records = []; }
  }

  async function _saveRecord(rec) {
    try { await API.saveTermination(rec); }
    catch (e) { console.error('saveTermination failed:', e); }
  }

  // ── Main load ─────────────────────────────────────────────────────────────

  let _activeEmployees = [];

  async function load() {
    const el = document.getElementById('employeeTerminationContent');
    if (!el) return;
    el.innerHTML = '<div style="padding:40px;text-align:center;color:#9CA3AF">Loading...</div>';
    const [, allEmps] = await Promise.all([_load(), API.getEmployees().catch(() => [])]);
    _activeEmployees = (allEmps || []).filter(e => (e.status || 'Active') === 'Active')
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
    _render(el);
  }

  function _render(el) {
    el = el || document.getElementById('employeeTerminationContent');
    if (!el) return;

    const tabs = [
      { id: 'dashboard',  label: 'Dashboard' },
      { id: 'active',     label: `Active (${_records.filter(r => r.status !== 'completed').length})` },
      { id: 'initiate',   label: '+ Initiate Termination' },
    ];

    el.innerHTML = `
      <div style="display:flex;gap:4px;margin-bottom:20px;background:#F1F5F9;padding:4px;border-radius:10px;width:fit-content">
        ${tabs.map(t => `
          <button onclick="window.EmployeeTerminationPage._tab('${t.id}')"
            style="padding:7px 18px;border-radius:7px;border:none;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;transition:all .15s;
            ${_activeTab===t.id ? 'background:#fff;color:#1E3A5F;box-shadow:0 1px 4px rgba(0,0,0,.1)' : 'background:transparent;color:#6B7280'}">
            ${_esc(t.label)}
          </button>`).join('')}
      </div>
      <div id="etTabContent"></div>`;

    _renderTab();
  }

  function _tab(id) { _activeTab = id; _selectedId = null; _renderTab(); }

  function _renderTab() {
    const el = document.getElementById('etTabContent');
    if (!el) return;
    if (_activeTab === 'dashboard') _renderDashboard(el);
    else if (_activeTab === 'active') _renderActive(el);
    else if (_activeTab === 'initiate') _renderInitiateForm(el);
    else if (_activeTab === 'detail') _renderDetail(el);
  }

  // ── Dashboard ─────────────────────────────────────────────────────────────

  function _renderDashboard(el) {
    const active    = _records.filter(r => r.status !== 'completed');
    const completed = _records.filter(r => r.status === 'completed');
    const today = new Date().toISOString().split('T')[0];

    let overdueTasks = 0;
    active.forEach(r => {
      overdueTasks += (r.tasks || []).filter(t => t.status !== 'completed' && t.dueDate < today).length;
    });

    if (_records.length === 0) {
      el.innerHTML = `
        <div style="text-align:center;padding:60px 20px">
          <div style="font-size:48px;margin-bottom:12px">📋</div>
          <div style="font-size:16px;font-weight:700;color:#1E3A5F;margin-bottom:6px">No Terminations Recorded</div>
          <div style="font-size:13px;color:#6B7280;margin-bottom:20px">Use the "Initiate Termination" tab to begin an offboarding workflow.</div>
          <button onclick="window.EmployeeTerminationPage._tab('initiate')" style="padding:10px 24px;border-radius:8px;border:none;background:#2E75B6;color:#fff;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit">Initiate Termination</button>
        </div>`;
      return;
    }

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:24px">
        ${[
          { label: 'Active Offboardings', value: active.length,    color: '#2E75B6' },
          { label: 'Completed',           value: completed.length, color: '#10B981' },
          { label: 'Overdue Tasks',       value: overdueTasks,     color: overdueTasks > 0 ? '#EF4444' : '#10B981' },
          { label: 'Total Processed',     value: _records.length,  color: '#6B7280' },
        ].map(k => `
          <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px">
            <div style="font-size:11px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">${k.label}</div>
            <div style="font-size:28px;font-weight:700;color:${k.color}">${k.value}</div>
          </div>`).join('')}
      </div>

      ${active.length > 0 ? `
        <div style="font-size:13px;font-weight:700;color:#1E3A5F;margin-bottom:12px">In Progress</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;margin-bottom:24px">
          ${active.map(r => _recordCard(r)).join('')}
        </div>` : ''}

      ${completed.length > 0 ? `
        <div style="font-size:13px;font-weight:700;color:#1E3A5F;margin-bottom:12px">Completed</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px">
          ${completed.map(r => _recordCard(r)).join('')}
        </div>` : ''}`;
  }

  function _recordCard(r) {
    const stats = _taskStats(r.tasks || []);
    const pct = stats.total ? Math.round(stats.completed / stats.total * 100) : 0;
    return `
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;cursor:pointer"
           onclick="window.EmployeeTerminationPage._openDetail('${_esc(r.id)}')">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <div style="width:36px;height:36px;border-radius:50%;background:#FEF2F2;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;color:#EF4444;flex-shrink:0">
            ${_esc((r.employee_name || '?').charAt(0).toUpperCase())}
          </div>
          <div style="min-width:0">
            <div style="font-size:13px;font-weight:700;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${_esc(r.employee_name)}</div>
            <div style="font-size:11px;color:#6B7280">${_esc(r.department || '')} · ${_esc(r.entity || '')}</div>
          </div>
          <div style="margin-left:auto">${_termBadge(r.termination_type)}</div>
        </div>
        <div style="font-size:11px;color:#6B7280;margin-bottom:6px">Last Day: <strong style="color:#374151">${_dateStr(r.last_day)}</strong></div>
        <div style="background:#F3F4F6;border-radius:4px;height:6px;margin-bottom:4px">
          <div style="height:6px;border-radius:4px;background:${pct===100?'#10B981':'#2E75B6'};width:${pct}%;transition:width .3s"></div>
        </div>
        <div style="font-size:10px;color:#6B7280">${stats.completed}/${stats.total} tasks · ${stats.overdue > 0 ? `<span style="color:#EF4444">${stats.overdue} overdue</span>` : 'on track'}</div>
      </div>`;
  }

  // ── Active list ───────────────────────────────────────────────────────────

  function _renderActive(el) {
    const list = _records.filter(r => r.status !== 'completed');
    if (list.length === 0) {
      el.innerHTML = `<div style="text-align:center;padding:60px;color:#9CA3AF;font-size:13px">No active offboardings.</div>`;
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const filterBtns = [
      { id: 'all', label: 'All' },
      { id: 'pending', label: 'Pending' },
      { id: 'overdue', label: 'Overdue' },
      { id: 'completed', label: 'Completed' },
    ];

    el.innerHTML = `
      <div style="display:flex;gap:6px;margin-bottom:16px">
        ${filterBtns.map(f => `
          <button onclick="window.EmployeeTerminationPage._setFilter('${f.id}')"
            style="padding:6px 14px;border-radius:6px;border:1px solid ${_taskFilter===f.id?'#2E75B6':'#D1D5DB'};
            background:${_taskFilter===f.id?'#EFF6FF':'#fff'};color:${_taskFilter===f.id?'#2E75B6':'#6B7280'};
            font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">${f.label}</button>`).join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${list.map(r => {
          const stats = _taskStats(r.tasks || []);
          const pct = stats.total ? Math.round(stats.completed / stats.total * 100) : 0;
          return `
            <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;display:flex;align-items:center;gap:16px">
              <div style="width:40px;height:40px;border-radius:50%;background:#FEF2F2;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;color:#EF4444;flex-shrink:0">
                ${_esc((r.employee_name || '?').charAt(0).toUpperCase())}
              </div>
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:2px">
                  <span style="font-size:13px;font-weight:700;color:#111827">${_esc(r.employee_name)}</span>
                  ${_termBadge(r.termination_type)}
                </div>
                <div style="font-size:11px;color:#6B7280">${_esc(r.department||'')} · Last day: ${_dateStr(r.last_day)}</div>
                <div style="background:#F3F4F6;border-radius:4px;height:5px;margin-top:6px">
                  <div style="height:5px;border-radius:4px;background:${pct===100?'#10B981':'#2E75B6'};width:${pct}%"></div>
                </div>
              </div>
              <div style="text-align:right;flex-shrink:0">
                <div style="font-size:12px;color:#6B7280">${stats.completed}/${stats.total}</div>
                ${stats.overdue > 0 ? `<div style="font-size:10px;color:#EF4444">${stats.overdue} overdue</div>` : ''}
                <button onclick="window.EmployeeTerminationPage._openDetail('${_esc(r.id)}')"
                  style="margin-top:6px;padding:5px 12px;border-radius:6px;border:none;background:#2E75B6;color:#fff;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit">
                  View Checklist
                </button>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  function _setFilter(f) { _taskFilter = f; _renderTab(); }

  // ── Initiate form ─────────────────────────────────────────────────────────

  const _ENTITY_MAP = {
    TMS:    'Trade Management Solutions LP',
    QHEUSA: 'QHE Logistics Inc.',
    QHEMEX: 'QHE Logistios Mexico S. de R.L. de C.V.',
  };

  function _renderInitiateForm(el) {
    const empOptions = _activeEmployees.length
      ? _activeEmployees.map(e => `<option value="${_esc(e.id)}">${_esc(e.full_name)}</option>`).join('')
      : '<option value="" disabled>No active employees found</option>';

    el.innerHTML = `
      <div style="max-width:680px">
        <div style="background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:28px">
          <div style="font-size:15px;font-weight:700;color:#1E3A5F;margin-bottom:20px">Initiate Employee Termination</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">

            <!-- Employee selector -->
            <div style="grid-column:span 2">
              ${_field('Employee *', `<select id="etEmpSelect" onchange="window.EmployeeTerminationPage._onEmpSelect()">
                <option value="">— Select an active employee —</option>
                ${empOptions}
              </select>`)}
              <div id="etEntityDisplay" style="display:none;margin-top:6px;font-size:12px;color:#2E75B6;font-weight:600;padding:5px 10px;background:#EFF6FF;border-radius:6px;border:1px solid #BFDBFE"></div>
            </div>

            <!-- Auto-filled from employee file -->
            <div>${_field('Employee ID', '<input id="etEmpId" type="text" placeholder="—">')}</div>
            <div>${_field('Entity', `<select id="etEntity">
              <option value="TMS">Trade Management Solutions LP</option>
              <option value="QHEUSA">QHE Logistics Inc.</option>
              <option value="QHEMEX">QHE Logistios Mexico S. de R.L. de C.V.</option>
            </select>`)}</div>
            <div>${_field('Department', '<input id="etDept" type="text" placeholder="—">')}</div>
            <div>${_field('Position / Title', '<input id="etTitle" type="text" placeholder="—">')}</div>
            <div>${_field('Manager / Supervisor', '<input id="etManager" type="text" placeholder="—">')}</div>
            <div>${_field('Work Location', '<input id="etWorkLocation" type="text" placeholder="—">')}</div>
            <div>${_field('Email', '<input id="etEmail" type="email" placeholder="—">')}</div>
            <div>${_field('Phone', '<input id="etPhone" type="text" placeholder="—">')}</div>
            <div>${_field('Hire Date', '<input id="etHireDate" type="date">')}</div>
            <div>${_field('Employment Type', '<input id="etEmploymentType" type="text" placeholder="—">')}</div>
            <div>${_field('Annual Salary', '<input id="etSalary" type="text" placeholder="—">')}</div>
            <div>${_field('Pay Type', '<input id="etPayType" type="text" placeholder="—">')}</div>

            <!-- Divider -->
            <div style="grid-column:span 2;border-top:1px solid #E5E7EB;margin:4px 0"></div>

            <!-- Termination-specific -->
            <div>${_field('Last Day of Work *', '<input id="etLastDay" type="date">')}</div>
            <div>${_field('Termination Type *', `<select id="etType">
              <option value="">— Select —</option>
              <option value="voluntary">Voluntary (Resignation)</option>
              <option value="involuntary">Involuntary (Terminated)</option>
              <option value="layoff">Layoff / Reduction in Force</option>
              <option value="retirement">Retirement</option>
              <option value="contract_end">Contract End</option>
            </select>`)}</div>
            <div style="grid-column:span 2">${_field('Country', `<select id="etCountry" style="width:200px">
              <option value="USA">USA</option>
              <option value="MEX">Mexico</option>
            </select>`)}</div>
            <div style="grid-column:span 2">
              ${_field('Reason / Notes', '<textarea id="etNotes" rows="3" placeholder="Brief reason or context for termination record..."></textarea>')}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px">
            <button onclick="window.EmployeeTerminationPage._tab('dashboard')"
              style="padding:9px 22px;border-radius:8px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">
              Cancel
            </button>
            <button onclick="window.EmployeeTerminationPage._submitForm()"
              style="padding:9px 22px;border-radius:8px;border:none;background:#EF4444;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">
              Generate Offboarding Checklist
            </button>
          </div>
        </div>
      </div>`;
  }

  function _field(label, inputHtml) {
    const inputStyled = inputHtml.replace(
      /<(input|select|textarea)/,
      `<$1 style="width:100%;padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px;font-family:inherit;box-sizing:border-box;background:#fff" `
    );
    return `<div>
      <label style="font-size:11px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:4px">${label}</label>
      ${inputStyled}
    </div>`;
  }

  function _onEmpSelect() {
    const sel = document.getElementById('etEmpSelect');
    const display = document.getElementById('etEntityDisplay');
    if (!sel || !sel.value) {
      if (display) display.style.display = 'none';
      return;
    }

    const emp = _activeEmployees.find(e => e.id === sel.value);
    if (!emp) return;

    const entity = emp.entity || 'TMS';
    const entityLabel = _ENTITY_MAP[entity] || entity;

    // Resolve supervisor name from employee list
    const supervisorName = emp.supervisor
      ? (_activeEmployees.find(e => e.id === emp.supervisor)?.full_name || emp.supervisor)
      : '';

    // Format salary
    const salaryVal = emp.annual_2025 || emp.annual_2024 || emp.salary || '';
    const salaryDisplay = salaryVal ? Number(salaryVal).toLocaleString('en-US', { style: 'currency', currency: entity === 'QHEMEX' ? 'MXN' : 'USD', maximumFractionDigits: 0 }) : '';

    const _set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    _set('etEmpId',          emp.employee_id || '');
    _set('etDept',           emp.department || '');
    _set('etTitle',          emp.position || emp.title || '');
    _set('etManager',        supervisorName);
    _set('etWorkLocation',   emp.work_location || '');
    _set('etEmail',          emp.email || '');
    _set('etPhone',          emp.phone || '');
    _set('etHireDate',       emp.hire_date || '');
    _set('etEmploymentType', emp.employment_type || '');
    _set('etSalary',         salaryDisplay);
    _set('etPayType',        emp.pay_type || '');

    document.getElementById('etEntity').value = entity;

    if (display) {
      display.textContent = entityLabel;
      display.style.display = '';
    }

    const countryEl = document.getElementById('etCountry');
    if (countryEl) countryEl.value = entity === 'QHEMEX' ? 'MEX' : 'USA';
  }

  async function _submitForm() {
    const sel     = document.getElementById('etEmpSelect');
    const empId   = sel?.value || '';
    const emp     = _activeEmployees.find(e => e.id === empId);
    const name    = emp?.full_name?.trim() || '';
    const lastDay = document.getElementById('etLastDay')?.value || '';
    const type    = document.getElementById('etType')?.value || '';
    if (!name)    { alert('Please select an employee.'); return; }
    if (!lastDay) { alert('Last day of work is required.'); return; }
    if (!type)    { alert('Please select a termination type.'); return; }

    const _get = id => document.getElementById(id)?.value.trim() || '';
    const country = _get('etCountry') || 'USA';
    const rec = {
      id:               'term_' + Date.now(),
      employee_name:    name,
      employee_ref_id:  empId,
      employee_id:      _get('etEmpId'),
      entity:           _get('etEntity') || 'TMS',
      department:       _get('etDept'),
      position:         _get('etTitle'),
      manager:          _get('etManager'),
      work_location:    _get('etWorkLocation'),
      email:            _get('etEmail'),
      phone:            _get('etPhone'),
      hire_date:        _get('etHireDate'),
      employment_type:  _get('etEmploymentType'),
      salary:           _get('etSalary'),
      pay_type:         _get('etPayType'),
      last_day:         lastDay,
      termination_type: type,
      country,
      notes:            _get('etNotes'),
      status:           'active',
      initiated_date:   new Date().toISOString().split('T')[0],
      tasks:            _buildTasks(lastDay, country),
    };

    await _saveRecord(rec);
    _records.unshift(rec);
    App.showToast(`Offboarding checklist created for ${name}`);
    _selectedId = rec.id;
    _activeTab = 'detail';
    _render();
  }

  // ── Detail / Checklist ────────────────────────────────────────────────────

  function _openDetail(id) {
    _selectedId  = id;
    _activeTab   = 'detail';
    _detailView  = 'checklist';
    _taskFilter  = 'all';
    _render();
  }

  function _renderDetail(el) {
    const rec = _records.find(r => r.id === _selectedId);
    if (!rec) { el.innerHTML = '<div style="padding:40px;color:#9CA3AF">Record not found.</div>'; return; }

    const stats = _taskStats(rec.tasks || []);
    const pct   = stats.total ? Math.round(stats.completed / stats.total * 100) : 0;
    const country = rec.country || 'USA';

    el.innerHTML = `
      <!-- Header -->
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <button onclick="window.EmployeeTerminationPage._tab('dashboard')"
          style="padding:6px 14px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;color:#374151">
          ← Back
        </button>
        <div style="flex:1;min-width:0">
          <div style="font-size:15px;font-weight:700;color:#1E3A5F">${_esc(rec.employee_name)} — Offboarding</div>
          <div style="font-size:12px;color:#6B7280">${_esc(rec.department||'')} · ${_esc(_ENTITY_MAP[rec.entity]||rec.entity||'')} · Last Day: ${_dateStr(rec.last_day)} · ${_termBadge(rec.termination_type)}</div>
        </div>
        ${rec.status !== 'completed' ? `
          <div style="display:flex;gap:8px;flex-shrink:0">
            <button onclick="window.EmployeeTerminationPage._cancelTermination('${_esc(rec.id)}')"
              style="padding:8px 16px;border-radius:8px;border:1px solid #FCA5A5;background:#FEF2F2;color:#DC2626;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">
              Cancel Termination
            </button>
            <button onclick="window.EmployeeTerminationPage._markComplete('${_esc(rec.id)}')"
              style="padding:8px 16px;border-radius:8px;border:none;background:#10B981;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">
              ✓ Mark Complete
            </button>
          </div>` : `<span style="background:#D1FAE5;color:#059669;padding:5px 14px;border-radius:8px;font-size:12px;font-weight:700;flex-shrink:0">✓ Completed</span>`}
      </div>

      <!-- Progress bar -->
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px 18px;margin-bottom:16px;display:flex;align-items:center;gap:16px">
        <div style="flex:1">
          <div style="background:#F3F4F6;border-radius:6px;height:8px">
            <div style="height:8px;border-radius:6px;background:${pct===100?'#10B981':'#2E75B6'};width:${pct}%;transition:width .3s"></div>
          </div>
        </div>
        <div style="font-size:13px;font-weight:700;color:#111827;white-space:nowrap">${stats.completed}/${stats.total} tasks</div>
        ${stats.overdue > 0 ? `<div style="font-size:12px;color:#EF4444;white-space:nowrap">⚠ ${stats.overdue} overdue</div>` : ''}
        <div style="font-size:13px;font-weight:700;color:${pct===100?'#10B981':'#2E75B6'};white-space:nowrap">${pct}%</div>
      </div>

      <!-- Sub-tabs: Checklist | Workflow | Notifications -->
      <div style="display:flex;gap:4px;margin-bottom:16px;background:#F1F5F9;padding:4px;border-radius:8px;width:fit-content">
        ${[['checklist','📋 Checklist'],['workflow','⚙️ Workflow by Area'],['notifications','✉ Notifications']].map(([v,l]) => `
          <button onclick="window.EmployeeTerminationPage._setDetailView('${v}')"
            style="padding:6px 16px;border-radius:6px;border:none;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;transition:all .15s;
            ${_detailView===v?'background:#fff;color:#1E3A5F;box-shadow:0 1px 4px rgba(0,0,0,.1)':'background:transparent;color:#6B7280'}">
            ${l}
          </button>`).join('')}
      </div>

      <!-- Sub-tab content -->
      <div id="etDetailContent"></div>`;

    if (_detailView === 'workflow') {
      _renderWorkflow(rec, country, document.getElementById('etDetailContent'));
    } else if (_detailView === 'notifications') {
      _renderNotifications(rec, document.getElementById('etDetailContent'));
    } else {
      _renderChecklist(rec, document.getElementById('etDetailContent'));
    }
  }

  function _setDetailView(v) { _detailView = v; _renderTab(); }

  // ── Checklist sub-tab ─────────────────────────────────────────────────────

  function _renderChecklist(rec, el) {
    const today = new Date().toISOString().split('T')[0];
    const byCategory = {};
    (rec.tasks || []).forEach(t => {
      if (!byCategory[t.category]) byCategory[t.category] = [];
      byCategory[t.category].push(t);
    });
    const filterFn = t => {
      if (_taskFilter === 'pending')   return t.status !== 'completed' && t.dueDate >= today;
      if (_taskFilter === 'overdue')   return t.status !== 'completed' && t.dueDate < today;
      if (_taskFilter === 'completed') return t.status === 'completed';
      return true;
    };

    el.innerHTML = `
      <div style="display:flex;gap:6px;margin-bottom:16px">
        ${['all','pending','overdue','completed'].map(f => `
          <button onclick="window.EmployeeTerminationPage._setFilter('${f}')"
            style="padding:5px 12px;border-radius:6px;border:1px solid ${_taskFilter===f?'#2E75B6':'#D1D5DB'};
            background:${_taskFilter===f?'#EFF6FF':'#fff'};color:${_taskFilter===f?'#2E75B6':'#6B7280'};
            font-size:11px;font-weight:600;cursor:pointer;font-family:inherit;text-transform:capitalize">${f}</button>`).join('')}
      </div>
      ${Object.entries(byCategory).map(([cat, tasks]) => {
        const visible = tasks.filter(filterFn);
        if (!visible.length) return '';
        const catDone = tasks.filter(t => t.status === 'completed').length;
        return `
          <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;margin-bottom:12px;overflow:hidden">
            <div style="padding:10px 16px;background:#F8FAFC;border-bottom:1px solid #E5E7EB;display:flex;align-items:center;gap:8px">
              <span style="font-size:12px;font-weight:700;color:#1E3A5F">${_esc(cat)}</span>
              <span style="font-size:10px;color:#6B7280;margin-left:auto">${catDone}/${tasks.length}</span>
            </div>
            ${visible.map(t => _taskRow(rec, t, today)).join('')}
          </div>`;
      }).join('')}`;
  }

  function _taskRow(rec, t, today) {
    const isOverdue = t.status !== 'completed' && t.dueDate < today;
    const docs = t.documents || [];
    const docList = docs.map(d => `
      <div style="display:flex;align-items:center;gap:6px;padding:3px 0">
        <span style="font-size:11px;color:#2E75B6;cursor:pointer;text-decoration:underline;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
              onclick="window.EmployeeTerminationPage._openDoc('${_esc(d.path)}')" title="${_esc(d.path)}">
          📄 ${_esc(d.name)}
        </span>
        <span style="font-size:10px;color:#9CA3AF;white-space:nowrap">${_esc(d.uploaded_at||'')}</span>
        <button onclick="window.EmployeeTerminationPage._deleteDoc('${_esc(rec.id)}','${_esc(t.id)}','${_esc(d.name)}')"
          style="background:none;border:none;cursor:pointer;color:#EF4444;font-size:12px;padding:0;flex-shrink:0" title="Remove">✕</button>
      </div>`).join('');
    return `
      <div style="border-bottom:1px solid #F3F4F6">
        <div style="padding:11px 16px;display:flex;align-items:center;gap:12px">
          <input type="checkbox" ${t.status==='completed'?'checked':''} onchange="window.EmployeeTerminationPage._toggleTask('${_esc(rec.id)}','${_esc(t.id)}')"
            style="width:16px;height:16px;cursor:pointer;accent-color:#10B981;flex-shrink:0">
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;color:${t.status==='completed'?'#9CA3AF':'#111827'};${t.status==='completed'?'text-decoration:line-through':''}">
              ${_esc(t.name)}
            </div>
            <div style="font-size:10px;color:#9CA3AF;margin-top:2px">
              ${_esc(t.responsible)}${t.ref ? ` · <span title="${_esc(t.ref)}" style="color:#C4B5FD;cursor:help">${_esc(t.ref)}</span>` : ''}
            </div>
          </div>
          <div style="font-size:11px;color:${isOverdue?'#EF4444':t.status==='completed'?'#10B981':'#6B7280'};white-space:nowrap;flex-shrink:0">
            ${isOverdue?'⚠ ':t.status==='completed'?'✓ ':''}${_dateStr(t.dueDate)}
          </div>
          <button onclick="window.EmployeeTerminationPage._uploadDoc('${_esc(rec.id)}','${_esc(t.id)}')"
            style="padding:4px 10px;border-radius:5px;border:1px solid #D1D5DB;background:#F9FAFB;font-size:11px;cursor:pointer;font-family:inherit;color:#374151;white-space:nowrap;flex-shrink:0">
            📎 Upload${docs.length?` (${docs.length})`:''}
          </button>
        </div>
        ${docs.length?`<div style="padding:4px 16px 10px 44px">${docList}</div>`:''}
      </div>`;
  }

  // ── Workflow sub-tab ──────────────────────────────────────────────────────

  function _renderWorkflow(rec, country, el) {
    const today  = new Date().toISOString().split('T')[0];
    const areas  = AREA_META[country] || AREA_META.USA;
    const tasks  = rec.tasks || [];

    el.innerHTML = `
      <div style="font-size:11px;color:#6B7280;margin-bottom:16px">
        Each area is responsible for completing their assigned tasks before or on the employee's last day.
        Use <strong>Notify Area</strong> to send a task summary email to the responsible team.
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px">
        ${areas.map(a => {
          const areaTasks  = tasks.filter(t => t.area === a.key);
          const done       = areaTasks.filter(t => t.status === 'completed').length;
          const overdue    = areaTasks.filter(t => t.status !== 'completed' && t.dueDate < today).length;
          const pct        = areaTasks.length ? Math.round(done / areaTasks.length * 100) : 0;
          const areaStatus = pct === 100 ? 'complete' : overdue > 0 ? 'overdue' : 'in-progress';
          const statusStyle = {
            complete:    'background:#D1FAE5;color:#059669',
            overdue:     'background:#FEE2E2;color:#DC2626',
            'in-progress':'background:#DBEAFE;color:#1D4ED8',
          }[areaStatus];

          const pendingTasks = areaTasks.filter(t => t.status !== 'completed');

          return `
            <div style="background:#fff;border:1px solid ${a.color}33;border-radius:12px;overflow:hidden">
              <div style="padding:14px 16px;background:${a.color}0D;border-bottom:1px solid ${a.color}22;display:flex;align-items:center;gap:10px">
                <span style="font-size:20px">${a.icon}</span>
                <div style="flex:1">
                  <div style="font-size:13px;font-weight:700;color:#1E3A5F">${_esc(a.label)}</div>
                  <div style="font-size:10px;color:#6B7280">${done}/${areaTasks.length} tasks complete</div>
                </div>
                <span style="font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px;${statusStyle}">
                  ${pct === 100 ? '✓ Done' : overdue > 0 ? `⚠ ${overdue} overdue` : `${pct}%`}
                </span>
              </div>

              <!-- Progress bar -->
              <div style="padding:10px 16px 0">
                <div style="background:#F3F4F6;border-radius:4px;height:5px">
                  <div style="height:5px;border-radius:4px;background:${pct===100?'#10B981':a.color};width:${pct}%;transition:width .3s"></div>
                </div>
              </div>

              <!-- Pending tasks list -->
              <div style="padding:10px 16px;max-height:220px;overflow-y:auto">
                ${areaTasks.length === 0 ? `<div style="font-size:12px;color:#9CA3AF;text-align:center;padding:8px 0">No tasks assigned</div>` :
                  areaTasks.map(t => {
                    const od = t.status !== 'completed' && t.dueDate < today;
                    return `
                      <div style="display:flex;align-items:flex-start;gap:8px;padding:5px 0;border-bottom:1px solid #F3F4F6">
                        <input type="checkbox" ${t.status==='completed'?'checked':''} onchange="window.EmployeeTerminationPage._toggleTask('${_esc(rec.id)}','${_esc(t.id)}')"
                          style="margin-top:2px;width:14px;height:14px;cursor:pointer;accent-color:#10B981;flex-shrink:0">
                        <div style="flex:1;min-width:0">
                          <div style="font-size:11px;color:${t.status==='completed'?'#9CA3AF':'#374151'};${t.status==='completed'?'text-decoration:line-through':''}">
                            ${_esc(t.name)}
                          </div>
                          ${t.ref ? `<div style="font-size:9px;color:#C4B5FD;margin-top:1px" title="${_esc(t.ref)}">${_esc(t.ref)}</div>` : ''}
                        </div>
                        <div style="font-size:10px;color:${od?'#EF4444':t.status==='completed'?'#10B981':'#9CA3AF'};white-space:nowrap;flex-shrink:0">
                          ${od?'⚠ ':''}${_dateStr(t.dueDate)}
                        </div>
                      </div>`;
                  }).join('')}
              </div>

              <!-- Notify button -->
              <div style="padding:10px 16px;border-top:1px solid #F3F4F6">
                <button onclick="window.EmployeeTerminationPage._notifyArea('${_esc(rec.id)}','${_esc(a.key)}')"
                  style="width:100%;padding:7px;border-radius:7px;border:1px solid ${a.color};background:${a.color}0D;
                  color:${a.color};font-size:11px;font-weight:700;cursor:pointer;font-family:inherit">
                  ✉ Notify ${_esc(a.label)}
                </button>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  function _notifyArea(recId, areaKey) {
    const rec = _records.find(r => r.id === recId);
    if (!rec) return;
    const country = rec.country || 'USA';
    const areas   = AREA_META[country] || AREA_META.USA;
    const area    = areas.find(a => a.key === areaKey);
    const tasks   = (rec.tasks || []).filter(t => t.area === areaKey && t.status !== 'completed');
    const today   = new Date().toISOString().split('T')[0];

    const isMex  = country === 'MEX';
    const subject = isMex
      ? `Proceso de Baja — ${rec.employee_name} — Tareas para ${area?.label || areaKey}`
      : `Offboarding Action Required — ${rec.employee_name} — Tasks for ${area?.label || areaKey}`;

    const intro = isMex
      ? `Estimado equipo de ${area?.label || areaKey},\n\nSe ha iniciado el proceso de baja para ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}).\nÚltimo día laboral: ${rec.last_day}.\n\nSe requiere completar las siguientes tareas:`
      : `Dear ${area?.label || areaKey} Team,\n\nAn offboarding process has been initiated for ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}).\nLast day of work: ${rec.last_day}.\n\nPlease complete the following tasks:`;

    const taskLines = tasks.length
      ? tasks.map((t, i) => `  ${i+1}. ${t.name} — Due: ${t.dueDate}${t.ref ? ` [${t.ref}]` : ''}${t.dueDate < today ? ' *** OVERDUE ***' : ''}`).join('\n')
      : (isMex ? '  (Sin tareas pendientes)' : '  (No pending tasks)');

    const closing = isMex
      ? `\n\nPor favor confirme la finalización de cada tarea en el sistema.\n\nGracias,\nRecursos Humanos`
      : `\n\nPlease confirm completion of each task in the system.\n\nThank you,\nHuman Resources`;

    const body = `${intro}\n\n${taskLines}${closing}`;

    // Open mailto — recipient left blank for user to fill in
    const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    try {
      API.open_mailto('', subject, body).catch(() => { window.location.href = mailto; });
    } catch { window.location.href = mailto; }
  }

  async function _toggleTask(recId, taskId) {
    const rec = _records.find(r => r.id === recId);
    if (!rec) return;
    const task = (rec.tasks || []).find(t => t.id === taskId);
    if (!task) return;
    task.status = task.status === 'completed' ? 'pending' : 'completed';
    await _saveRecord(rec);
    _renderTab();
  }

  async function _markComplete(recId) {
    const rec = _records.find(r => r.id === recId);
    if (!rec) return;
    rec.status = 'completed';
    rec.completed_date = new Date().toISOString().split('T')[0];
    await _saveRecord(rec);
    App.showToast(`Offboarding for ${rec.employee_name} marked complete`);
    _activeTab = 'dashboard';
    _render();
  }

  async function _cancelTermination(recId) {
    const rec = _records.find(r => r.id === recId);
    if (!rec) return;
    if (!confirm(`Cancel the termination process for ${rec.employee_name}?\n\nThis will remove the offboarding record and the employee will remain active.`)) return;
    try {
      await API.deleteTermination(recId);
      _records = _records.filter(r => r.id !== recId);
      App.showToast(`Termination cancelled — ${rec.employee_name} remains active`);
      _activeTab = 'dashboard';
      _render();
    } catch (e) {
      App.showError('Failed to cancel termination: ' + e.message);
    }
  }

  // ── Notifications sub-tab ────────────────────────────────────────────────

  function _renderNotifications(rec, el) {
    const isMex = (rec.country || 'USA') === 'MEX';
    const contacts = rec.contacts || {};

    const contactFields = isMex ? [
      { key: 'employee',  label: 'Correo del Empleado',        placeholder: 'empleado@correo.com',   value: rec.email || '' },
      { key: 'manager',   label: 'Correo del Gerente',          placeholder: 'gerente@empresa.com',   value: contacts.manager || '' },
      { key: 'rh',        label: 'Correo de RH',               placeholder: 'rh@empresa.com',        value: contacts.rh || '' },
      { key: 'nomina',    label: 'Correo de Nómina/Finanzas',  placeholder: 'nomina@empresa.com',    value: contacts.nomina || '' },
      { key: 'legal',     label: 'Correo de Legal',            placeholder: 'legal@empresa.com',     value: contacts.legal || '' },
      { key: 'ti',        label: 'Correo de TI',               placeholder: 'ti@empresa.com',        value: contacts.ti || '' },
      { key: 'operaciones', label: 'Correo de Operaciones',    placeholder: 'operaciones@empresa.com', value: contacts.operaciones || '' },
    ] : [
      { key: 'employee',   label: 'Employee Email',     placeholder: 'employee@company.com',   value: rec.email || '' },
      { key: 'manager',    label: 'Manager Email',      placeholder: 'manager@company.com',    value: contacts.manager || '' },
      { key: 'hr',         label: 'HR Email',           placeholder: 'hr@company.com',         value: contacts.hr || '' },
      { key: 'finance',    label: 'Finance Email',      placeholder: 'finance@company.com',    value: contacts.finance || '' },
      { key: 'legal',      label: 'Legal Email',        placeholder: 'legal@company.com',      value: contacts.legal || '' },
      { key: 'it',         label: 'IT Email',           placeholder: 'it@company.com',         value: contacts.it || '' },
      { key: 'operations', label: 'Operations Email',   placeholder: 'operations@company.com', value: contacts.operations || '' },
    ];

    const templates = isMex ? [
      { type: 'employee',    icon: '👤', label: 'Notificación al Empleado',        desc: 'Confirma la fecha de baja, finiquito/liquidación y próximos pasos.' },
      { type: 'manager',     icon: '🧑‍💼', label: 'Aviso al Gerente',              desc: 'Informa la baja e incluye tareas de transferencia de conocimiento.' },
      { type: 'rh',          icon: '👥', label: 'Checklist para RH',              desc: 'Lista completa de tareas de RH: baja IMSS, INFONAVIT, documentación.' },
      { type: 'nomina',      icon: '💵', label: 'Instrucciones a Nómina/Finanzas',desc: 'Cálculo de finiquito, liquidación, CFDI y pagos pendientes.' },
      { type: 'legal',       icon: '⚖️', label: 'Aviso a Legal',                  desc: 'Convenio de terminación, prescripciones y resguardo del expediente.' },
      { type: 'ti',          icon: '💻', label: 'Instrucciones a TI',             desc: 'Revocación de accesos, entrega de equipo y respaldo de datos.' },
      { type: 'operaciones', icon: '🏭', label: 'Aviso a Operaciones',            desc: 'Gafete, vehículo, uniformes y seguridad física.' },
      { type: 'all',         icon: '📢', label: 'Notificación General (Todos)',    desc: 'Resumen de baja enviado a todos los involucrados.', wide: true },
    ] : [
      { type: 'employee',   icon: '👤', label: 'Employee Notification',        desc: 'Confirms last day, final paycheck, COBRA notice and next steps.' },
      { type: 'manager',    icon: '🧑‍💼', label: 'Manager Notice',              desc: 'Notifies the manager and lists knowledge transfer tasks.' },
      { type: 'hr',         icon: '👥', label: 'HR Checklist',                 desc: 'Full HR offboarding checklist — benefits, COBRA, documentation.' },
      { type: 'finance',    icon: '💵', label: 'Finance Instructions',         desc: 'Final paycheck, accrued PTO, severance, expense report.' },
      { type: 'legal',      icon: '⚖️', label: 'Legal Compliance Notice',      desc: 'WARN Act, separation agreement, NDA reminder, record retention.' },
      { type: 'it',         icon: '💻', label: 'IT Access Revocation',         desc: 'System access, equipment return and data backup tasks.' },
      { type: 'operations', icon: '🏭', label: 'Operations Notice',            desc: 'Badge, vehicle, PPE return and physical security tasks.' },
      { type: 'all',        icon: '📢', label: 'All Stakeholders',             desc: 'General departure announcement sent to all areas.', wide: true },
    ];

    el.innerHTML = `
      <!-- Contact directory -->
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:20px;margin-bottom:20px">
        <div style="font-size:13px;font-weight:700;color:#1E3A5F;margin-bottom:4px">
          ${isMex ? '📇 Directorio de Contactos' : '📇 Contact Directory'}
        </div>
        <div style="font-size:11px;color:#9CA3AF;margin-bottom:14px">
          ${isMex ? 'Guarda los correos para pre-llenar los destinatarios automáticamente.' : 'Save emails to auto-fill recipients when composing notifications.'}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${contactFields.map(f => `
            <div>
              <label style="font-size:10px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:3px">${f.label}</label>
              <input id="etContact_${f.key}" type="email" value="${_esc(f.value)}" placeholder="${f.placeholder}"
                style="width:100%;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit;box-sizing:border-box">
            </div>`).join('')}
        </div>
        <div style="margin-top:14px;text-align:right">
          <button onclick="window.EmployeeTerminationPage._saveContacts('${_esc(rec.id)}')"
            style="padding:7px 20px;border-radius:7px;border:none;background:#2E75B6;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">
            ${isMex ? 'Guardar Contactos' : 'Save Contacts'}
          </button>
        </div>
      </div>

      <!-- Email templates -->
      <div style="font-size:13px;font-weight:700;color:#1E3A5F;margin-bottom:12px">
        ${isMex ? '✉ Plantillas de Correo' : '✉ Email Templates'}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px">
        ${templates.map(t => `
          <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;display:flex;flex-direction:column;gap:10px${t.wide?';grid-column:1/-1':''}">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:22px">${t.icon}</span>
              <div>
                <div style="font-size:13px;font-weight:700;color:#1E3A5F">${t.label}</div>
                <div style="font-size:11px;color:#6B7280;margin-top:2px">${t.desc}</div>
              </div>
            </div>
            <button onclick="window.EmployeeTerminationPage._sendEmail('${_esc(rec.id)}','${t.type}')"
              style="width:100%;padding:8px;border-radius:7px;border:none;background:#2E75B6;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">
              ${isMex ? 'Abrir en cliente de correo' : 'Open in Email Client'}
            </button>
          </div>`).join('')}
      </div>`;
  }

  async function _saveContacts(recId) {
    const rec = _records.find(r => r.id === recId);
    if (!rec) return;
    const keys = ['employee','manager','hr','rh','finance','nomina','legal','it','ti','operations','operaciones'];
    rec.contacts = rec.contacts || {};
    keys.forEach(k => {
      const el = document.getElementById(`etContact_${k}`);
      if (el) rec.contacts[k] = el.value.trim();
    });
    // Also sync employee email back to top-level field
    const empEl = document.getElementById('etContact_employee');
    if (empEl && empEl.value.trim()) rec.email = empEl.value.trim();
    await _saveRecord(rec);
    App.showToast('Contacts saved');
  }

  async function _sendEmail(recId, type) {
    const rec = _records.find(r => r.id === recId);
    if (!rec) return;
    const isMex     = (rec.country || 'USA') === 'MEX';
    const contacts  = rec.contacts || {};
    const tasks     = rec.tasks || [];
    const today     = new Date().toISOString().split('T')[0];
    const entity    = _ENTITY_MAP[rec.entity] || rec.entity || '';
    const stats     = _taskStats(tasks);

    // Helper: build a task list for a given area
    const areaList = (areaKey) => tasks
      .filter(t => t.area === areaKey && t.status !== 'completed')
      .map(t => `  • ${t.name} — ${isMex ? 'Fecha' : 'Due'}: ${t.dueDate}${t.dueDate < today ? (isMex ? ' *** VENCIDA ***' : ' *** OVERDUE ***') : ''}`)
      .join('\n') || (isMex ? '  (Sin tareas pendientes)' : '  (No pending tasks)');

    const allPending = tasks
      .filter(t => t.status !== 'completed')
      .map(t => `  • [${t.area}] ${t.name} — ${isMex ? 'Fecha' : 'Due'}: ${t.dueDate}${t.dueDate < today ? (isMex ? ' *** VENCIDA ***' : ' *** OVERDUE ***') : ''}`)
      .join('\n') || (isMex ? '  (Sin tareas pendientes)' : '  (No pending tasks)');

    // ── USA templates ─────────────────────────────────────────────────────
    const usaTemplates = {
      employee: {
        to: rec.email || contacts.employee || '',
        subject: `Your Employment End Date — ${rec.last_day}`,
        body: `Dear ${rec.employee_name},

We are writing to confirm that your last day of employment with ${entity} will be ${rec.last_day}.

FINAL PAYCHECK
Your final paycheck, including all earned wages${rec.employment_type === 'Salaried' ? ' and any accrued PTO per company policy' : ''}, will be issued in accordance with applicable state law.

BENEFITS
• Health, dental, and vision coverage will end on your last day of employment.
• You will receive a COBRA election notice within 14 days, which will allow you to continue coverage.
• For 401(k) information, please contact HR regarding your rollover options.

COMPANY PROPERTY
Please ensure all company property (laptop, badge, keys, credit card, etc.) is returned on or before your last day.

REMAINING OBLIGATIONS
Please be reminded that your non-disclosure and non-compete agreements remain in effect following your separation.

If you have any questions, please do not hesitate to reach out to HR.

Sincerely,
Human Resources
${entity}`,
      },

      manager: {
        to: contacts.manager || '',
        subject: `Employee Departure — ${rec.employee_name} — Last Day ${rec.last_day}`,
        body: `Dear ${rec.manager || 'Manager'},

Please be advised that ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) will be leaving ${entity}. Their last day of employment is ${rec.last_day}.

KNOWLEDGE TRANSFER TASKS FOR YOU:
${areaList('Manager')}

Please ensure:
  • All projects, files, and responsibilities are properly transitioned before the last day.
  • Key clients and vendors are notified as appropriate.
  • The team is informed of the transition plan.

If ${rec.employee_name} manages direct reports, please coordinate with HR on next steps for their team.

For questions, please contact HR.

Thank you,
Human Resources
${entity}`,
      },

      hr: {
        to: contacts.hr || '',
        subject: `HR Offboarding Checklist — ${rec.employee_name} — Last Day ${rec.last_day}`,
        body: `HR Offboarding Summary
${'='.repeat(45)}

Employee:         ${rec.employee_name}
Position:         ${rec.position || '—'}
Department:       ${rec.department || '—'}
Entity:           ${entity}
Last Day:         ${rec.last_day}
Termination Type: ${rec.termination_type || '—'}
Hire Date:        ${rec.hire_date || '—'}
Manager:          ${rec.manager || '—'}
Email:            ${rec.email || '—'}
Country:          ${rec.country || '—'}

OVERALL PROGRESS: ${stats.completed}/${stats.total} tasks complete

HR TASKS REMAINING:
${areaList('HR')}

CRITICAL COMPLIANCE ITEMS:
  • COBRA notice must be sent within 14 days (ERISA §606)
  • Final paycheck must comply with state wage payment law (FLSA)
  • WARN Act compliance must be verified if mass layoff (29 U.S.C. §2102)
  • HRIS must be updated to Terminated status on last day

Generated: ${today}
HR Management System — ${entity}`,
      },

      finance: {
        to: contacts.finance || '',
        subject: `Final Pay & Benefits Action Required — ${rec.employee_name} — Last Day ${rec.last_day}`,
        body: `Dear Finance Team,

Please be advised that ${rec.employee_name} (${rec.position || ''}) will be leaving ${entity} on ${rec.last_day}.

FINANCE TASKS REQUIRED:
${areaList('Finance')}

KEY LEGAL REQUIREMENTS:
  • Final paycheck must include all earned wages (FLSA §206) — state deadline applies.
  • Accrued PTO payout per state law and company policy.
  • Expense reports must be reimbursed — cannot be withheld from final pay.
  • Severance payment per signed agreement (if applicable).
  • W-2 to be issued by January 31 of the following tax year (IRC §6051).

Annual Salary on File: ${rec.salary || '—'}
Pay Type: ${rec.pay_type || '—'}
Hire Date: ${rec.hire_date || '—'}

Please confirm completion of all finance tasks by ${rec.last_day}.

Thank you,
Human Resources
${entity}`,
      },

      legal: {
        to: contacts.legal || '',
        subject: `Legal Compliance — Termination of ${rec.employee_name} — ${rec.last_day}`,
        body: `Dear Legal Team,

A termination has been initiated for ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) from ${entity}.

Last Day: ${rec.last_day}
Termination Type: ${rec.termination_type || '—'}
Hire Date: ${rec.hire_date || '—'}

LEGAL TASKS REQUIRED:
${areaList('Legal')}

COMPLIANCE CHECKLIST:
  • WARN Act (29 U.S.C. §2102): Verify 60-day notice if RIF ≥50 employees.
  • OWBPA (29 U.S.C. §626): If employee is 40+, ensure 21-day review + 7-day revocation on separation agreement.
  • Litigation hold: Confirm no pending EEOC charges or lawsuits.
  • Non-compete/NDA: Send written reminder of post-employment obligations.
  • Record retention: Per 29 C.F.R. §1627.3, retain for minimum 3 years.

Please advise HR of any legal concerns before the last day.

Thank you,
Human Resources
${entity}`,
      },

      it: {
        to: contacts.it || '',
        subject: `IT Access Revocation — ${rec.employee_name} — Effective ${rec.last_day}`,
        body: `Dear IT Team,

${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) will be leaving ${entity} on ${rec.last_day}.

Please complete the following IT tasks on or before the last day:

IT TASKS REQUIRED:
${areaList('IT')}

SECURITY REQUIREMENTS (NIST SP 800-53 AC-2):
  • ALL system accounts must be disabled on the last day — no exceptions.
  • Shared passwords and service account credentials must be rotated immediately.
  • MFA tokens must be removed from all corporate accounts.
  • VPN and remote access must be revoked on the last day.

Equipment to recover: laptop, mobile device (if applicable).
Work Location: ${rec.work_location || '—'}

Please confirm completion by end of day ${rec.last_day}.

Thank you,
Human Resources
${entity}`,
      },

      operations: {
        to: contacts.operations || '',
        subject: `Operations Offboarding — ${rec.employee_name} — Last Day ${rec.last_day}`,
        body: `Dear Operations Team,

${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) will be leaving ${entity} on ${rec.last_day}.

OPERATIONS TASKS REQUIRED:
${areaList('Operations')}

Please ensure:
  • Security badge is deactivated and physically collected on the last day.
  • Company vehicle is returned and inspected (if applicable).
  • All uniforms and PPE are returned or written off in inventory.
  • Office access codes and keys are changed.

Work Location: ${rec.work_location || '—'}

Thank you,
Human Resources
${entity}`,
      },

      all: {
        to: [rec.email, contacts.manager, contacts.hr, contacts.finance, contacts.legal, contacts.it, contacts.operations].filter(Boolean).join(', '),
        subject: `Offboarding Notification — ${rec.employee_name} — Last Day ${rec.last_day}`,
        body: `To All Teams,

Please be advised that ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) will be leaving ${entity}.

Last Day: ${rec.last_day}
Termination Type: ${rec.termination_type || '—'}
Manager: ${rec.manager || '—'}

OVERALL PROGRESS: ${stats.completed}/${stats.total} tasks complete (${stats.overdue > 0 ? `⚠ ${stats.overdue} overdue` : 'on track'})

ALL PENDING TASKS BY AREA:
${allPending}

Each team is responsible for completing their assigned tasks by the due dates listed above. Please direct any questions to HR.

Thank you,
Human Resources
${entity}`,
      },
    };

    // ── Mexico templates ──────────────────────────────────────────────────
    const mexTemplates = {
      employee: {
        to: rec.email || contacts.employee || '',
        subject: `Confirmación de Fecha de Baja — ${rec.last_day}`,
        body: `Estimado/a ${rec.employee_name},

Por medio del presente le confirmamos que su último día laboral en ${entity} será el ${rec.last_day}.

FINIQUITO / LIQUIDACIÓN
Su pago final será calculado e incluirá las prestaciones correspondientes conforme a la Ley Federal del Trabajo:
  • Días trabajados del período
  • Aguinaldo proporcional (Art. 87 LFT)
  • Vacaciones proporcionales (Art. 76 LFT)
  • Prima vacacional (Art. 80 LFT)
  • Prima de antigüedad (Art. 162 LFT)
  ${rec.termination_type === 'involuntary' ? '• Indemnización constitucional: 3 meses + 20 días/año (Art. 50 LFT)' : ''}

SEGURIDAD SOCIAL
Su baja ante el IMSS e INFONAVIT será tramitada dentro de los 5 días hábiles posteriores a su fecha de baja (Art. 15 LSS).
Se le entregará la constancia de semanas cotizadas.

BIENES DE LA EMPRESA
Le solicitamos devolver todos los bienes de la empresa (equipo de cómputo, gafete, llaves, tarjeta corporativa) en o antes de su último día.

OBLIGACIONES DE CONFIDENCIALIDAD
Le recordamos que las cláusulas de confidencialidad firmadas permanecen vigentes tras la terminación de la relación laboral.

Ante cualquier duda, favor de comunicarse con Recursos Humanos.

Atentamente,
Recursos Humanos
${entity}`,
      },

      manager: {
        to: contacts.manager || '',
        subject: `Baja de Colaborador — ${rec.employee_name} — Último Día ${rec.last_day}`,
        body: `Estimado/a ${rec.manager || 'Gerente'},

Le informamos que ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) causará baja en ${entity}. Su último día laboral es el ${rec.last_day}.

TAREAS DE TRANSFERENCIA DE CONOCIMIENTO A SU CARGO:
${areaList('Gerente')}

Por favor asegúrese de:
  • Que todos los proyectos, archivos y responsabilidades sean transferidos antes del último día.
  • Notificar a clientes y proveedores clave según corresponda.
  • Informar al equipo sobre el plan de transición.

Si ${rec.employee_name} tiene reportes directos, coordine con RH los siguientes pasos para su equipo.

Ante cualquier duda, comuníquese con Recursos Humanos.

Gracias,
Recursos Humanos
${entity}`,
      },

      rh: {
        to: contacts.rh || '',
        subject: `Checklist de Baja RH — ${rec.employee_name} — Último Día ${rec.last_day}`,
        body: `Resumen de Proceso de Baja
${'='.repeat(45)}

Empleado:          ${rec.employee_name}
Puesto:            ${rec.position || '—'}
Departamento:      ${rec.department || '—'}
Empresa:           ${entity}
Último Día:        ${rec.last_day}
Tipo de Baja:      ${rec.termination_type || '—'}
Fecha de Ingreso:  ${rec.hire_date || '—'}
Gerente:           ${rec.manager || '—'}
Correo:            ${rec.email || '—'}

PROGRESO GENERAL: ${stats.completed}/${stats.total} tareas completadas

TAREAS DE RH PENDIENTES:
${areaList('RH')}

PUNTOS CRÍTICOS DE CUMPLIMIENTO:
  • Baja IMSS: dentro de 5 días hábiles (Art. 15 LSS)
  • Aviso INFONAVIT: dentro de 5 días hábiles (Art. 29 Ley INFONAVIT)
  • CFDI de nómina por liquidación: timbrar ante SAT (Art. 29-A CFF)
  • Expediente: resguardar mínimo 5 años (Art. 804 LFT)
  • HRIS: actualizar a Baja el día de la terminación

Generado: ${today}
Sistema de RH — ${entity}`,
      },

      nomina: {
        to: contacts.nomina || '',
        subject: `Cálculo de Finiquito/Liquidación — ${rec.employee_name} — Baja ${rec.last_day}`,
        body: `Estimado equipo de Nómina / Finanzas,

Se ha iniciado el proceso de baja para ${rec.employee_name} (${rec.position || ''}) en ${entity}. Último día laboral: ${rec.last_day}.

TAREAS DE NÓMINA/FINANZAS REQUERIDAS:
${areaList('Nómina/Finanzas')}

CONCEPTOS A CALCULAR (Ley Federal del Trabajo):
  • Días trabajados del período (Art. 88 LFT)
  • Aguinaldo proporcional — 15 días de salario por año (Art. 87 LFT)
  • Vacaciones proporcionales — tabla Art. 76 LFT
  • Prima vacacional — 25% mínimo sobre vacaciones (Art. 80 LFT)
  • Prima de antigüedad — 12 días de salario por año (Art. 162 LFT)
  ${rec.termination_type === 'involuntary' ? '• Indemnización: 3 meses de salario + 20 días por año de servicio (Art. 50 y 48 LFT)' : ''}

OBLIGACIONES FISCALES:
  • Retención de ISR sobre liquidación (Art. 93 frac. XIII LISR — exención parcial)
  • CFDI de nómina por concepto de liquidación/finiquito timbrado ante SAT

Salario registrado: ${rec.salary || '—'}
Tipo de pago: ${rec.pay_type || '—'}
Fecha de ingreso: ${rec.hire_date || '—'}

Favor de confirmar el pago antes del ${rec.last_day} o en el plazo de ley correspondiente.

Gracias,
Recursos Humanos
${entity}`,
      },

      legal: {
        to: contacts.legal || '',
        subject: `Cumplimiento Legal — Baja de ${rec.employee_name} — ${rec.last_day}`,
        body: `Estimado equipo de Legal,

Se ha iniciado el proceso de baja para ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) en ${entity}.

Último Día: ${rec.last_day}
Tipo de Baja: ${rec.termination_type || '—'}
Fecha de Ingreso: ${rec.hire_date || '—'}

TAREAS LEGALES REQUERIDAS:
${areaList('Legal')}

PUNTOS CRÍTICOS DE CUMPLIMIENTO (LFT):
  • Art. 33 LFT: Convenio de terminación ante JCA o STPS recomendado para mayor certeza jurídica.
  • Art. 519 LFT: Verificar que no existan demandas activas — prescripción 2 meses (renuncia) / 2 años general (Art. 518).
  • Art. 804 LFT: Resguardo de expediente completo por mínimo 5 años.
  • Cláusula de confidencialidad: recordar por escrito las obligaciones post-empleo.

Favor de informar a RH de cualquier riesgo legal antes del último día.

Gracias,
Recursos Humanos
${entity}`,
      },

      ti: {
        to: contacts.ti || '',
        subject: `Revocación de Accesos TI — ${rec.employee_name} — Efectivo ${rec.last_day}`,
        body: `Estimado equipo de TI,

${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) causará baja en ${entity} el ${rec.last_day}.

Por favor complete las siguientes tareas el día de la baja o antes:

TAREAS DE TI REQUERIDAS:
${areaList('TI')}

REQUISITOS DE SEGURIDAD:
  • Todas las cuentas de sistema deben desactivarse el día de la baja — sin excepción.
  • Las credenciales compartidas y de cuentas de servicio deben rotarse de inmediato.
  • Los tokens MFA deben eliminarse de todas las cuentas corporativas.
  • VPN y acceso remoto deben revocarse el último día.

Activos a recuperar: equipo de cómputo, dispositivo móvil corporativo (si aplica).
Ubicación de trabajo: ${rec.work_location || '—'}

Favor de confirmar la finalización al cierre del día ${rec.last_day}.

Gracias,
Recursos Humanos
${entity}`,
      },

      operaciones: {
        to: contacts.operaciones || '',
        subject: `Proceso de Baja — Operaciones — ${rec.employee_name} — Último Día ${rec.last_day}`,
        body: `Estimado equipo de Operaciones,

${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) causará baja en ${entity} el ${rec.last_day}.

TAREAS DE OPERACIONES REQUERIDAS:
${areaList('Operaciones')}

Por favor asegúrese de:
  • Recuperar y desactivar el gafete / tarjeta de acceso el día de la baja.
  • Recibir e inspeccionar el vehículo de empresa (si aplica).
  • Registrar la devolución de uniformes / EPP en el inventario.
  • Cambiar llaves de oficina y códigos de acceso físico.

Ubicación de trabajo: ${rec.work_location || '—'}

Gracias,
Recursos Humanos
${entity}`,
      },

      all: {
        to: [rec.email, contacts.manager, contacts.rh, contacts.nomina, contacts.legal, contacts.ti, contacts.operaciones].filter(Boolean).join(', '),
        subject: `Proceso de Baja — ${rec.employee_name} — Último Día ${rec.last_day}`,
        body: `A todos los equipos involucrados,

Se informa que ${rec.employee_name} (${rec.position || ''}, ${rec.department || ''}) causará baja en ${entity}.

Último Día: ${rec.last_day}
Tipo de Baja: ${rec.termination_type || '—'}
Gerente: ${rec.manager || '—'}

PROGRESO GENERAL: ${stats.completed}/${stats.total} tareas completadas (${stats.overdue > 0 ? `⚠ ${stats.overdue} vencidas` : 'sin retrasos'})

TAREAS PENDIENTES POR ÁREA:
${allPending}

Cada equipo es responsable de completar las tareas asignadas en las fechas indicadas. Dirijan sus dudas a Recursos Humanos.

Gracias,
Recursos Humanos
${entity}`,
      },
    };

    const templates = isMex ? mexTemplates : usaTemplates;
    const tmpl = templates[type];
    if (!tmpl) return;
    try {
      await API.open_mailto(tmpl.to || '', tmpl.subject, tmpl.body);
      App.showToast('Email client opened');
    } catch {
      const p = new URLSearchParams({ subject: tmpl.subject, body: tmpl.body });
      window.open(`mailto:${encodeURIComponent(tmpl.to||'')}?${p.toString()}`);
    }
  }

  async function _uploadDoc(recId, taskId) {
    App.showSpinner();
    try {
      const res = await API.uploadTerminationDoc(recId, taskId);
      if (res && res.success) {
        _records = await API.getTerminations();
        App.showToast('Document uploaded: ' + res.doc.name);
        _renderTab();
      }
    } catch (e) { App.showError('Upload failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function _openDoc(path) {
    try { await API.openTerminationDoc(path); }
    catch (e) { App.showError('Cannot open file: ' + e.message); }
  }

  async function _deleteDoc(recId, taskId, filename) {
    if (!confirm(`Remove "${filename}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteTerminationDoc(recId, taskId, filename);
      _records = await API.getTerminations();
      App.showToast('Document removed');
      _renderTab();
    } catch (e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  return { load, _tab, _setFilter, _setDetailView, _onEmpSelect, _submitForm, _openDetail, _toggleTask, _markComplete, _cancelTermination, _uploadDoc, _openDoc, _deleteDoc, _notifyArea, _saveContacts, _sendEmail };
})();

window.EmployeeTerminationPage = EmployeeTerminationPage;
