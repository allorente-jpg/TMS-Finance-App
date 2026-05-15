/**
 * compliance.js — Compliance & Procedures + Audit Management module
 * OEA (Operador Economico Autorizado) / C-TPAT / AEO compliance
 * Categories based on OEA/C-TPAT/AEO principles for logistics companies
 */
const CompliancePage = (() => {
  let _data = {};
  let _employees = [];
  let _dirty = false;
  let _selectedCategory = null;
  let _filter = 'all'; // all | compliant | non_compliant | in_progress
  let _activeTab = 'procedures'; // procedures | audits | osha
  let _selectedAudit = null; // audit id when viewing detail
  let _auditView = 'list'; // list | detail
  let _auditDetailTab = 'checklist'; // checklist | findings | summary
  let _findingFilter = 'all'; // all | open | in_progress | closed
  let _expandedProc = null; // 'catId:idx' when a procedure row is expanded

  const STATUSES = {
    compliant:      { label: 'Compliant',      bg: '#DCFCE7', color: '#166534', icon: '\u2713' },
    in_progress:    { label: 'In Progress',    bg: '#FEF9C3', color: '#854D0E', icon: '\u25D0' },
    non_compliant:  { label: 'Non-Compliant',  bg: '#FEE2E2', color: '#991B1B', icon: '\u2717' },
    not_applicable: { label: 'N/A',            bg: '#F3F4F6', color: '#6B7280', icon: '\u2014' },
  };

  const AUDIT_TYPES = {
    internal_self:     { label: 'Internal Self-Assessment', color: '#2E75B6', icon: '\uD83D\uDD0D' },
    internal_audit:    { label: 'Internal Audit',           color: '#7C3AED', icon: '\uD83D\uDCCB' },
    external_oea:      { label: 'OEA Validation Visit',     color: '#059669', icon: '\uD83C\uDFDB\uFE0F' },
    external_ctpat:    { label: 'C-TPAT Validation',        color: '#DC2626', icon: '\uD83C\uDDFA\uD83C\uDDF8' },
    external_customs:  { label: 'Customs Audit',            color: '#D97706', icon: '\uD83D\uDEC3' },
    surveillance:      { label: 'Surveillance / Follow-Up', color: '#0891B2', icon: '\uD83D\uDC41\uFE0F' },
    pre_certification: { label: 'Pre-Certification Review', color: '#4F46E5', icon: '\u2705' },
  };

  const AUDIT_STATUSES = {
    scheduled:   { label: 'Scheduled',   bg: '#DBEAFE', color: '#1E40AF' },
    in_progress: { label: 'In Progress', bg: '#FEF9C3', color: '#854D0E' },
    completed:   { label: 'Completed',   bg: '#DCFCE7', color: '#166534' },
    cancelled:   { label: 'Cancelled',   bg: '#F3F4F6', color: '#6B7280' },
  };

  const FINDING_TYPES = {
    non_conformity:  { label: 'Non-Conformity', bg: '#FEE2E2', color: '#991B1B' },
    observation:     { label: 'Observation',    bg: '#FEF9C3', color: '#854D0E' },
    opportunity:     { label: 'Opportunity for Improvement', bg: '#DBEAFE', color: '#1E40AF' },
    strength:        { label: 'Strength / Best Practice',    bg: '#DCFCE7', color: '#166534' },
  };

  const FINDING_SEVERITIES = {
    critical: { label: 'Critical', color: '#7F1D1D', bg: '#FCA5A5' },
    major:    { label: 'Major',    color: '#991B1B', bg: '#FEE2E2' },
    minor:    { label: 'Minor',    color: '#854D0E', bg: '#FEF9C3' },
    info:     { label: 'Info',     color: '#1E40AF', bg: '#DBEAFE' },
  };

  const FINDING_STATUSES = {
    open:        { label: 'Open',        bg: '#FEE2E2', color: '#991B1B' },
    in_progress: { label: 'In Progress', bg: '#FEF9C3', color: '#854D0E' },
    closed:      { label: 'Closed',      bg: '#DCFCE7', color: '#166534' },
    verified:    { label: 'Verified',    bg: '#DBEAFE', color: '#1E40AF' },
  };

  const CHECKLIST_RESULTS = {
    pass:        { label: 'Pass',        bg: '#DCFCE7', color: '#166534', icon: '\u2713' },
    fail:        { label: 'Fail',        bg: '#FEE2E2', color: '#991B1B', icon: '\u2717' },
    observation: { label: 'Observation', bg: '#FEF9C3', color: '#854D0E', icon: '!' },
    na:          { label: 'N/A',         bg: '#F3F4F6', color: '#6B7280', icon: '\u2014' },
    not_tested:  { label: 'Not Tested',  bg: '#F9FAFB', color: '#9CA3AF', icon: '?' },
  };

  // OEA compliance categories with default procedures
  const OEA_CATEGORIES = [
    {
      id: 'security_policy',
      name: 'Security Policy & Management',
      icon: '\uD83D\uDCCB',
      color: '#2E75B6',
      description: 'Corporate security policies, risk assessments, and management commitment',
      procedures: [
        { name: 'Written Security Policy', description: 'Documented corporate security policy signed by senior management', required: true },
        { name: 'Security Risk Assessment', description: 'Annual risk assessment identifying threats, vulnerabilities, and mitigation measures', required: true },
        { name: 'Security Organization Chart', description: 'Defined security roles, responsibilities, and chain of command', required: true },
        { name: 'Management Review', description: 'Periodic management review of security program effectiveness', required: true },
        { name: 'Corrective Action Procedures', description: 'Process for identifying and correcting security deficiencies', required: true },
      ],
      checklist: [
        'Security policy document exists and is signed by senior management',
        'Policy is dated within the last 12 months or has a current review date',
        'Policy covers all OEA/C-TPAT minimum security criteria',
        'Risk assessment completed within the last 12 months',
        'Risk assessment identifies threats specific to supply chain operations',
        'Mitigation measures documented for each identified risk',
        'Security roles and responsibilities clearly defined in writing',
        'Security coordinator/manager formally appointed',
        'Management review conducted at least annually with documented minutes',
        'Corrective action process documented with escalation procedures',
      ],
    },
    {
      id: 'physical_security',
      name: 'Physical Security',
      icon: '\uD83C\uDFE2',
      color: '#059669',
      description: 'Facility perimeter, access points, lighting, and physical barriers',
      procedures: [
        { name: 'Perimeter Security', description: 'Fencing, walls, and barriers around all warehouse and office facilities', required: true },
        { name: 'Lighting Standards', description: 'Adequate lighting at all entry/exit points, parking areas, and cargo handling zones', required: true },
        { name: 'Lock & Key Controls', description: 'Inventory of all locks, keys, and access devices with issuance records', required: true },
        { name: 'CCTV Surveillance', description: 'Camera coverage of all critical areas with minimum 30-day recording retention', required: true },
        { name: 'Alarm Systems', description: 'Intrusion detection and alarm systems at all facilities', required: false },
        { name: 'Guard Services', description: 'Security guard protocols, patrol schedules, and incident reporting', required: false },
      ],
      checklist: [
        'Perimeter fencing/walls in good condition with no gaps or breaches',
        'All entry/exit points identified and controlled',
        'Adequate lighting at all entry/exit points (verified at night)',
        'Parking areas and cargo zones well-lit',
        'Lock and key inventory is current and accurate',
        'Key issuance records maintained with signatures',
        'CCTV cameras operational at all critical points',
        'CCTV recordings retained for minimum 30 days',
        'Camera angles cover blind spots and loading areas',
        'Alarm system tested and operational',
        'Guard patrol logs maintained and reviewed',
        'Maintenance records for all security equipment current',
      ],
    },
    {
      id: 'access_controls',
      name: 'Access Controls',
      icon: '\uD83D\uDD11',
      color: '#7C3AED',
      description: 'Employee and visitor identification, badge systems, and restricted area management',
      procedures: [
        { name: 'Employee ID System', description: 'Photo identification badges for all employees with visible display requirement', required: true },
        { name: 'Visitor Management', description: 'Visitor registration, escort requirements, and badge tracking', required: true },
        { name: 'Restricted Area Designation', description: 'Clearly marked restricted areas with access limited to authorized personnel', required: true },
        { name: 'Vehicle Access Controls', description: 'Vehicle identification, registration, and parking area controls', required: true },
        { name: 'After-Hours Access Procedures', description: 'Controls for facility access outside normal business hours', required: true },
        { name: 'Terminated Employee Procedures', description: 'Immediate revocation of access upon termination or resignation', required: true },
      ],
      checklist: [
        'All employees have photo ID badges',
        'Employees visibly display badges at all times',
        'Visitor log maintained at all entry points',
        'Visitors escorted at all times in secure areas',
        'Visitor badges visually distinct from employee badges',
        'Restricted areas clearly marked with signage',
        'Access to restricted areas limited to authorized personnel only',
        'Vehicle entry/exit logged with driver identification',
        'After-hours access requires prior authorization',
        'After-hours entry/exit logged',
        'Terminated employee access revoked same day',
        'Badge return process documented for separations',
      ],
    },
    {
      id: 'personnel_security',
      name: 'Personnel Security',
      icon: '\uD83D\uDC64',
      color: '#DC2626',
      description: 'Background checks, screening, and employee security awareness',
      procedures: [
        { name: 'Pre-Employment Screening', description: 'Background verification for all new hires including criminal, employment, and reference checks', required: true },
        { name: 'Periodic Re-Screening', description: 'Recurring background checks for employees in sensitive positions', required: true },
        { name: 'Drug & Alcohol Policy', description: 'Written substance abuse policy with testing protocols', required: true },
        { name: 'Security Awareness Training', description: 'Annual security training for all employees covering threat recognition and reporting', required: true },
        { name: 'Confidentiality Agreements', description: 'NDA and confidentiality agreements for employees with access to sensitive information', required: true },
        { name: 'Grievance & Reporting', description: 'Anonymous mechanism for reporting security concerns or violations', required: false },
      ],
      checklist: [
        'Background checks completed for all new hires before start date',
        'Background check records on file for current employees',
        'Re-screening schedule established for sensitive positions',
        'Drug and alcohol policy document exists and is communicated',
        'Pre-employment drug testing conducted',
        'Random drug testing program in place (if applicable)',
        'Annual security awareness training conducted',
        'Training attendance records on file',
        'NDAs signed by employees with access to sensitive data',
        'Anonymous reporting mechanism available and communicated',
        'Grievance procedures documented and accessible',
      ],
    },
    {
      id: 'business_partners',
      name: 'Business Partner Security',
      icon: '\uD83E\uDD1D',
      color: '#0891B2',
      description: 'Carrier, supplier, and vendor security requirements and screening',
      procedures: [
        { name: 'Partner Security Criteria', description: 'Written security requirements communicated to all business partners', required: true },
        { name: 'Carrier Vetting', description: 'Due diligence screening of all carriers including insurance, authority, and safety records', required: true },
        { name: 'Subcontractor Controls', description: 'Security requirements and verification for subcontracted services', required: true },
        { name: 'Partner Compliance Monitoring', description: 'Periodic audits and reviews of business partner security practices', required: true },
        { name: 'New Partner Onboarding', description: 'Security evaluation process for new vendors, carriers, and partners', required: true },
        { name: 'Contract Security Clauses', description: 'Security requirements embedded in all partner contracts and agreements', required: false },
      ],
      checklist: [
        'Written security requirements shared with all business partners',
        'Carrier vetting process documented and followed',
        'Carrier insurance, authority, and safety records verified',
        'Subcontractors subject to same security requirements',
        'Annual review of business partner compliance',
        'New partner onboarding includes security evaluation',
        'Contracts include security clauses and right-to-audit',
        'Partner non-compliance escalation process documented',
        'Records of partner security assessments maintained',
      ],
    },
    {
      id: 'cargo_security',
      name: 'Cargo Security',
      icon: '\uD83D\uDCE6',
      color: '#D97706',
      description: 'Cargo handling, sealing, inspection, and chain of custody',
      procedures: [
        { name: 'Cargo Inspection Procedures', description: '7-point container inspection protocol before loading', required: true },
        { name: 'Seal Management', description: 'High-security seal program with verification, recording, and tamper-evidence protocols', required: true },
        { name: 'Chain of Custody', description: 'Documented chain of custody from receipt through delivery', required: true },
        { name: 'Cargo Discrepancy Reporting', description: 'Process for reporting and investigating cargo shortages, overages, or damage', required: true },
        { name: 'Warehouse Security Procedures', description: 'Cargo segregation, inventory controls, and storage area security', required: true },
        { name: 'Hazmat Handling', description: 'Procedures for handling, storing, and transporting hazardous materials', required: false },
        { name: 'Cross-Dock Procedures', description: 'Security protocols for cross-dock and transloading operations', required: false },
      ],
      checklist: [
        '7-point container inspection protocol documented',
        'Inspection records maintained for each shipment',
        'High-security seals (ISO 17712) used on all containers',
        'Seal numbers recorded and verified at origin and destination',
        'Seal log maintained with issuance and destruction records',
        'Chain of custody documentation complete for all shipments',
        'Cargo discrepancy reporting process documented',
        'Discrepancy investigations completed and recorded',
        'Warehouse inventory controls in place',
        'Cargo segregation procedures followed',
        'Hazmat handling procedures documented (if applicable)',
        'Cross-dock security procedures documented (if applicable)',
      ],
    },
    {
      id: 'conveyance_security',
      name: 'Conveyance & Transport Security',
      icon: '\uD83D\uDE9B',
      color: '#4F46E5',
      description: 'Vehicle inspection, tracking, driver protocols, and route security',
      procedures: [
        { name: 'Vehicle Inspection Protocol', description: 'Pre-trip and post-trip inspection checklists for all transport vehicles', required: true },
        { name: 'GPS Tracking', description: 'Real-time GPS tracking on all active transport vehicles', required: true },
        { name: 'Driver Verification', description: 'Driver identity verification, CDL validation, and authorization before dispatch', required: true },
        { name: 'Route Planning & Monitoring', description: 'Pre-approved routes with deviation alerts and monitoring', required: true },
        { name: 'En-Route Security', description: 'Procedures for rest stops, fuel stops, and overnight parking security', required: true },
        { name: 'Trailer Security', description: 'Trailer inventory, tracking, and parking lot security protocols', required: false },
        { name: 'Dash Cam & Telematics', description: 'Video monitoring and telematics data collection for all fleet vehicles', required: false },
      ],
      checklist: [
        'Pre-trip inspection checklist in use for all vehicles',
        'Post-trip inspection checklist in use',
        'Inspection records maintained and signed by driver',
        'GPS tracking operational on all active vehicles',
        'GPS monitoring reviewed for route deviations',
        'Driver identity verified before each dispatch',
        'CDL and driving record validated periodically',
        'Pre-approved routes established for regular lanes',
        'Route deviation alerts configured and monitored',
        'En-route security procedures communicated to drivers',
        'Trailer inventory current and reconciled',
        'Trailer parking area secured',
      ],
    },
    {
      id: 'information_security',
      name: 'Information & Cybersecurity',
      icon: '\uD83D\uDD12',
      color: '#BE185D',
      description: 'IT security, data protection, system access, and cyber threat management',
      procedures: [
        { name: 'IT Security Policy', description: 'Written information security policy covering all systems and data', required: true },
        { name: 'Access Management', description: 'Role-based system access with least-privilege principle and regular access reviews', required: true },
        { name: 'Password Policy', description: 'Strong password requirements with MFA for critical systems', required: true },
        { name: 'Data Backup & Recovery', description: 'Regular backup schedules with tested disaster recovery procedures', required: true },
        { name: 'Incident Response Plan', description: 'Cybersecurity incident response plan with defined roles and communication protocols', required: true },
        { name: 'Network Security', description: 'Firewall, antivirus, and intrusion detection/prevention systems', required: true },
        { name: 'Data Classification', description: 'Classification scheme for sensitive documents and data handling procedures', required: false },
        { name: 'Vendor IT Compliance', description: 'IT security requirements for third-party software and service providers', required: false },
      ],
      checklist: [
        'IT security policy document exists and is current',
        'Role-based access control implemented',
        'Access reviews conducted at least quarterly',
        'Strong password policy enforced system-wide',
        'MFA enabled for critical systems and admin accounts',
        'Data backups performed on schedule',
        'Disaster recovery plan tested within last 12 months',
        'Cybersecurity incident response plan documented',
        'IR team roles and contact info current',
        'Firewalls configured and rules reviewed',
        'Antivirus/endpoint protection deployed and updated',
        'Data classification scheme documented',
        'Third-party vendor IT requirements documented',
      ],
    },
    {
      id: 'training',
      name: 'Training & Awareness',
      icon: '\uD83C\uDF93',
      color: '#16A34A',
      description: 'Security training programs, certifications, and awareness campaigns',
      procedures: [
        { name: 'New Hire Security Orientation', description: 'Security awareness training within first week of employment', required: true },
        { name: 'Annual Refresher Training', description: 'Mandatory annual security training for all personnel', required: true },
        { name: 'Role-Specific Training', description: 'Specialized training for personnel in high-security roles (cargo, IT, management)', required: true },
        { name: 'Training Records', description: 'Documentation of all training activities with attendance and completion records', required: true },
        { name: 'Threat Awareness Program', description: 'Ongoing communication about current threats, smuggling methods, and indicators', required: true },
        { name: 'OEA/C-TPAT Specific Training', description: 'Training on OEA program requirements and customs-trade partnership expectations', required: false },
      ],
      checklist: [
        'New hire security orientation conducted within first week',
        'Orientation materials current and comprehensive',
        'Annual refresher training scheduled and conducted',
        'Attendance records on file for all training sessions',
        'Role-specific training provided for high-security roles',
        'Training content reviewed and updated annually',
        'Threat awareness communications distributed regularly',
        'OEA/C-TPAT specific training provided to relevant staff',
        'Training effectiveness evaluated (tests, surveys)',
        'Training calendar maintained for upcoming sessions',
      ],
    },
    {
      id: 'incident_management',
      name: 'Incident Management',
      icon: '\u26A0\uFE0F',
      color: '#EA580C',
      description: 'Security incident reporting, investigation, and resolution tracking',
      procedures: [
        { name: 'Incident Reporting Protocol', description: 'Clear process for reporting security incidents with defined escalation paths', required: true },
        { name: 'Investigation Procedures', description: 'Documented investigation methodology for security breaches and anomalies', required: true },
        { name: 'Incident Log', description: 'Centralized incident tracking system with status, resolution, and follow-up', required: true },
        { name: 'Root Cause Analysis', description: 'Process for identifying root causes and implementing preventive measures', required: true },
        { name: 'Government Notification', description: 'Procedures for notifying customs and government agencies of security incidents', required: true },
        { name: 'Business Continuity Plan', description: 'Continuity plan for maintaining operations during and after security events', required: false },
      ],
      checklist: [
        'Incident reporting protocol documented and communicated',
        'Escalation paths clearly defined with contact information',
        'All employees know how to report a security incident',
        'Investigation procedures documented',
        'Investigation team identified and trained',
        'Incident log maintained with all reported incidents',
        'Root cause analysis performed for all significant incidents',
        'Corrective actions documented and tracked to closure',
        'Government notification procedures documented',
        'Customs/CBP notification contacts current',
        'Business continuity plan tested within last 12 months',
      ],
    },
    {
      id: 'documentation',
      name: 'Documentation & Records',
      icon: '\uD83D\uDCC1',
      color: '#6366F1',
      description: 'Document control, record retention, and regulatory filing management',
      procedures: [
        { name: 'Document Control System', description: 'Version-controlled document management for all security policies and procedures', required: true },
        { name: 'Record Retention Policy', description: 'Defined retention periods for all security, customs, and trade documents', required: true },
        { name: 'Import/Export Documentation', description: 'Procedures for accurate customs declarations, classifications, and valuations', required: true },
        { name: 'Audit Trail', description: 'Complete audit trail for all security-relevant transactions and changes', required: true },
        { name: 'Regulatory Filing Compliance', description: 'Tracking of all regulatory filings, deadlines, and renewals', required: true },
        { name: 'SOP Library', description: 'Centralized library of Standard Operating Procedures accessible to all relevant personnel', required: false },
      ],
      checklist: [
        'Document control system in place with version tracking',
        'All security documents have version numbers and review dates',
        'Record retention schedule documented and followed',
        'Customs declarations accurate and complete',
        'Tariff classifications verified and documented',
        'Audit trail available for security-relevant changes',
        'Regulatory filing calendar maintained',
        'Filing deadlines tracked with reminders',
        'SOP library accessible to all relevant personnel',
        'SOPs reviewed and updated on schedule',
      ],
    },
    {
      id: 'audits',
      name: 'Internal Audits & Continuous Improvement',
      icon: '\uD83D\uDD0D',
      color: '#0D9488',
      description: 'Self-assessments, internal audits, and corrective action tracking',
      procedures: [
        { name: 'Annual Self-Assessment', description: 'Comprehensive annual self-assessment against OEA/C-TPAT minimum security criteria', required: true },
        { name: 'Internal Audit Program', description: 'Scheduled internal audits of all security areas with documented findings', required: true },
        { name: 'Corrective Action Tracking', description: 'System for tracking corrective actions from audits with deadlines and accountability', required: true },
        { name: 'KPI Monitoring', description: 'Security performance indicators tracked and reported to management', required: true },
        { name: 'Continuous Improvement Plan', description: 'Documented plan for ongoing security program enhancement', required: true },
        { name: 'External Audit Readiness', description: 'Preparation procedures for customs validation visits and external audits', required: false },
      ],
      checklist: [
        'Annual self-assessment completed and documented',
        'Self-assessment covers all OEA/C-TPAT criteria',
        'Internal audit schedule established for the year',
        'Internal audits conducted per schedule',
        'Audit findings documented with evidence',
        'Corrective action plans created for all findings',
        'CAPA deadlines set and tracked',
        'CAPA completion verified and documented',
        'KPIs defined and tracked monthly/quarterly',
        'KPI results reported to management',
        'Continuous improvement plan documented and updated',
        'External audit readiness checklist prepared',
      ],
    },
  ];

  // ─── Load ──────────────────────────────────────────────────────────────
  async function load() {
    window.App.showSpinner();
    try {
      const [compData, employees] = await Promise.all([
        API.getCompliance(),
        API.getEmployees(),
      ]);
      _data = compData && Object.keys(compData).length ? compData : _initDefaultData();
      // Back-fill OEA categories for blobs that only hold msc/audits/osha/fda/etc.
      // This keeps any user-edited procedures but seeds defaults for missing
      // categories so the Overview percentages and per-category bars render.
      if (!_data.categories || typeof _data.categories !== 'object') _data.categories = {};
      OEA_CATEGORIES.forEach(cat => {
        const existing = _data.categories[cat.id];
        if (!existing || !Array.isArray(existing.procedures) || existing.procedures.length === 0) {
          _data.categories[cat.id] = {
            procedures: cat.procedures.map(p => ({
              name: p.name,
              description: p.description,
              required: p.required,
              status: 'non_compliant',
              responsible: '',
              last_review: '',
              next_review: '',
              evidence: '',
              notes: '',
            })),
          };
        }
      });
      if (!_data.audits) _data.audits = [];
      _employees = (employees || []).filter(e => (e.status || 'Active') === 'Active')
        .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
      _dirty = false;
      _updateSaveBtn();
      if (!_selectedCategory) _selectedCategory = OEA_CATEGORIES[0].id;
      render();
    } catch (e) {
      window.App.showError('Failed to load compliance data: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function _initDefaultData() {
    const data = { categories: {}, audits: [] };
    OEA_CATEGORIES.forEach(cat => {
      data.categories[cat.id] = {
        procedures: cat.procedures.map(p => ({
          name: p.name,
          description: p.description,
          required: p.required,
          status: 'non_compliant',
          responsible: '',
          last_review: '',
          next_review: '',
          evidence: '',
          notes: '',
        })),
      };
    });
    return data;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // C-TPAT MINIMUM SECURITY CRITERIA (MSC) — Based on CBP Requirements
  // ═══════════════════════════════════════════════════════════════════════
  const MSC_SECTIONS = [
    { id: 'msc1', title: '1. Corporate Security', icon: '\uD83C\uDFE2', color: '#2E75B6', bu: 'corporate', items: [
      { ref: '1.1', title: 'Security Vision & Responsibility', desc: 'Senior management must demonstrate commitment to supply chain security and designate a qualified company representative responsible for security.' },
      { ref: '1.2', title: 'Risk Assessment', desc: 'Conduct and document a comprehensive risk assessment of the international supply chain, considering geographic, product, and transportation risks. Must be reviewed annually.' },
      { ref: '1.3', title: 'Written Security Policy', desc: 'Maintain a written and signed security policy statement with management commitment to C-TPAT security guidelines.' },
      { ref: '1.4', title: 'Security Procedures Manual', desc: 'Develop comprehensive written security procedures to implement the security policy, available to all relevant personnel.' },
      { ref: '1.5', title: 'Internal Assessment Program', desc: 'Conduct periodic internal assessments to verify compliance with C-TPAT security criteria. Maintain records of assessments and corrective actions.' },
    ]},
    { id: 'msc2', title: '2. Business Partners', icon: '\uD83E\uDD1D', color: '#059669', bu: 'corporate', items: [
      { ref: '2.1', title: 'Business Partner Requirements', desc: 'Written and verifiable processes for screening business partners (carriers, brokers, consolidators, and other parties) for security.' },
      { ref: '2.2', title: 'Carrier Selection', desc: 'Screen contracted carriers for compliance with C-TPAT security criteria before contracting. Verify carrier authority, insurance, and safety performance.' },
      { ref: '2.3', title: 'Driver Verification', desc: 'Verify driver identity before allowing access to facility and before dispatching cargo. Maintain records of driver identification.' },
      { ref: '2.4', title: 'Subcontracting Security', desc: 'Ensure subcontracted services meet equivalent security standards. Written agreements requiring C-TPAT compliance from subcontractors.' },
      { ref: '2.5', title: 'Point of Origin Screening', desc: 'For foreign suppliers, conduct screening to verify legitimacy and security practices of manufacturers and suppliers.' },
    ]},
    { id: 'msc3', title: '3. Cybersecurity', icon: '\uD83D\uDD12', color: '#BE185D', bu: 'corporate', items: [
      { ref: '3.1', title: 'Cybersecurity Policy', desc: 'Written cybersecurity policy protecting IT systems, networks, and data from unauthorized access, misuse, or sabotage.' },
      { ref: '3.2', title: 'System Protection', desc: 'Install and maintain firewalls, anti-malware, and intrusion detection systems. Regular patching and software updates required.' },
      { ref: '3.3', title: 'Access Controls', desc: 'Individual user accounts with strong passwords. Multi-factor authentication for critical systems. Access based on least-privilege principle.' },
      { ref: '3.4', title: 'Data Backup & Recovery', desc: 'Regular data backups stored securely. Documented and tested disaster recovery and business continuity plans.' },
      { ref: '3.5', title: 'Cyber Incident Response', desc: 'Documented incident response plan for cybersecurity breaches. Include notification procedures to CBP within 24 hours of discovery.' },
      { ref: '3.6', title: 'Awareness Training', desc: 'Annual cybersecurity awareness training for all employees with access to IT systems. Cover phishing, social engineering, and data handling.' },
    ]},
    { id: 'msc4', title: '4. Conveyance & Instruments of Int\'l Traffic', icon: '\uD83D\uDE9B', color: '#4F46E5', bu: 'transportation', items: [
      { ref: '4.1', title: 'Conveyance Inspection', desc: 'Written procedures for inspecting all conveyances (trucks, containers, trailers, railcars) prior to loading. Include 7-point inspection for containers.' },
      { ref: '4.2', title: 'Conveyance Tracking', desc: 'GPS or equivalent tracking technology on all conveyances transporting cargo internationally.' },
      { ref: '4.3', title: 'Conveyance Storage Security', desc: 'Secure parking and storage areas for empty and loaded conveyances. Prevent unauthorized access and tampering.' },
      { ref: '4.4', title: 'Instruments of International Traffic (IIT)', desc: 'Procedures to track, inspect, and secure all IIT (containers, chassis, trailers) in custody. Maintain accurate inventory records.' },
    ]},
    { id: 'msc5', title: '5. Seal Security', icon: '\uD83D\uDD10', color: '#D97706', bu: 'transportation', items: [
      { ref: '5.1', title: 'Seal Policy', desc: 'Written seal policy for affixing high-security seals meeting ISO 17712 standards on all loaded containers and trailers.' },
      { ref: '5.2', title: 'Seal Verification', desc: 'Procedures to verify seal integrity at all transfer points. Record seal numbers and inspect for tampering signs.' },
      { ref: '5.3', title: 'Seal Log & Inventory', desc: 'Maintain a seal log tracking issuance, use, and destruction. Secure storage of unused seals with controlled access.' },
      { ref: '5.4', title: 'Broken Seal Protocol', desc: 'Documented procedures for handling broken, tampered, or missing seals. Include investigation, notification, and re-sealing requirements.' },
    ]},
    { id: 'msc6', title: '6. Procedural Security', icon: '\uD83D\uDCCB', color: '#7C3AED', bu: 'warehouse', items: [
      { ref: '6.1', title: 'Cargo Handling & Shipping', desc: 'Written procedures for shipping and receiving cargo, including verification of cargo count, weight, and documentation accuracy.' },
      { ref: '6.2', title: 'Cargo Discrepancies', desc: 'Procedures for reporting and investigating shortages, overages, and other cargo discrepancies. Include CBP notification requirements.' },
      { ref: '6.3', title: 'Documentation Processing', desc: 'Controls to ensure accuracy and integrity of all shipping documentation (bills of lading, manifests, commercial invoices).' },
      { ref: '6.4', title: 'Manifest Procedures', desc: 'Timely and accurate filing of all required customs manifests and documentation prior to arrival/departure.' },
      { ref: '6.5', title: 'Agricultural Compliance', desc: 'Procedures to prevent contamination of cargo by agricultural pests, soil, or prohibited biological materials.' },
    ]},
    { id: 'msc7', title: '7. Physical Security', icon: '\uD83C\uDFE0', color: '#EA580C', bu: 'warehouse', items: [
      { ref: '7.1', title: 'Perimeter Security', desc: 'Adequate fencing, gates, and barriers at all facilities. Regular inspection and maintenance of perimeter security.' },
      { ref: '7.2', title: 'Gates & Guard Houses', desc: 'Controlled entry/exit points with guard presence or electronic monitoring. Vehicle and personnel identification checks.' },
      { ref: '7.3', title: 'Parking', desc: 'Designated parking areas separated from cargo handling and storage areas. Privately owned vehicles prohibited in cargo areas.' },
      { ref: '7.4', title: 'Building Structure', desc: 'Facility structures must resist unauthorized entry. Regular inspection of walls, doors, windows, and roofing for integrity.' },
      { ref: '7.5', title: 'Locking Devices', desc: 'Adequate locks on all doors, windows, gates, and storage areas. Key control program with issuance/return tracking.' },
      { ref: '7.6', title: 'Lighting', desc: 'Adequate lighting inside and outside facilities, especially at entry/exit points, cargo handling, and storage areas.' },
      { ref: '7.7', title: 'Alarm Systems & CCTV', desc: 'Intrusion detection alarm systems and CCTV coverage of critical areas. Minimum 30-day retention of recordings.' },
    ]},
    { id: 'msc8', title: '8. Physical Access Controls', icon: '\uD83D\uDD11', color: '#DC2626', bu: 'warehouse', items: [
      { ref: '8.1', title: 'Employee Identification', desc: 'Photo ID badges for all employees. Badges must be worn visibly at all times within the facility.' },
      { ref: '8.2', title: 'Visitor Controls', desc: 'Visitor registration, identification verification, badge issuance, and escort requirements. Maintain visitor logs.' },
      { ref: '8.3', title: 'Vendor/Contractor Access', desc: 'Access procedures for vendors, service providers, and temporary contractors. Background verification requirements.' },
      { ref: '8.4', title: 'Challenge Procedures', desc: 'Procedures for employees to challenge unidentified or unauthorized persons on premises.' },
      { ref: '8.5', title: 'Employee Termination', desc: 'Immediate revocation of access credentials, system access, and keys upon termination or resignation.' },
    ]},
    { id: 'msc9', title: '9. Personnel Security', icon: '\uD83D\uDC64', color: '#16A34A', bu: 'corporate', items: [
      { ref: '9.1', title: 'Pre-Employment Verification', desc: 'Background checks and employment verification for all new hires before granting access to supply chain operations.' },
      { ref: '9.2', title: 'Background Investigations', desc: 'Criminal background checks, reference verification, and where applicable, drug screening for all employees.' },
      { ref: '9.3', title: 'Personnel Reassessment', desc: 'Periodic reassessment of personnel in sensitive positions. Update background checks as required.' },
      { ref: '9.4', title: 'Personnel Termination', desc: 'Procedures for handling voluntary and involuntary terminations including exit interviews and access removal.' },
    ]},
    { id: 'msc10', title: '10. Education, Training & Awareness', icon: '\uD83C\uDF93', color: '#0891B2', bu: 'corporate', items: [
      { ref: '10.1', title: 'Security Awareness Program', desc: 'Ongoing security awareness program for all employees covering threat recognition, reporting procedures, and C-TPAT requirements.' },
      { ref: '10.2', title: 'New Hire Training', desc: 'Security orientation training for all new employees within the first week of employment.' },
      { ref: '10.3', title: 'Refresher Training', desc: 'Annual refresher training on security policies, procedures, and threat awareness. Document attendance and content.' },
      { ref: '10.4', title: 'Specialized Training', desc: 'Role-specific security training for personnel in cargo handling, IT, management, and high-security positions.' },
      { ref: '10.5', title: 'Threat Awareness', desc: 'Regular communication on current threats including terrorism, smuggling indicators, insider threats, and cybercrime.' },
    ]},
    { id: 'msc11', title: '11. Threat Awareness', icon: '\u26A0\uFE0F', color: '#991B1B', bu: 'corporate', items: [
      { ref: '11.1', title: 'Threat Recognition', desc: 'Training to recognize indicators of terrorism, smuggling (narcotics, weapons, human trafficking), and internal conspiracies.' },
      { ref: '11.2', title: 'Reporting Procedures', desc: 'Clear procedures for reporting suspicious activities to company security and law enforcement/CBP. Include anonymous reporting options.' },
      { ref: '11.3', title: 'Insider Threat Program', desc: 'Program to identify and mitigate insider threats. Monitor for behavioral indicators and provide confidential reporting channels.' },
      { ref: '11.4', title: 'CBP Notification', desc: 'Procedures to notify CBP of any security incidents, breaches, or suspicious activities within the supply chain.' },
    ]},
  ];

  let _mscSelectedSection = null;
  let _mscSelectedUnit = 'corporate';
  let _expandedTests = new Set();

  // Business-unit buckets for the C-TPAT MSC sections.
  const MSC_BUSINESS_UNITS = [
    { id: 'corporate',      label: 'Corporate Office',  icon: '\uD83C\uDFE2', color: '#1E40AF',
      blurb: 'Governance, HR, IT, business partners, training, threat awareness.' },
    { id: 'warehouse',      label: 'Warehouse',          icon: '\uD83C\uDFED', color: '#EA580C',
      blurb: 'Facility-based physical security, access controls, cargo handling.' },
    { id: 'transportation', label: 'Transportation',     icon: '\uD83D\uDE9B', color: '#4F46E5',
      blurb: 'Conveyance, GPS tracking, seal security — in-transit controls.' },
  ];

  function _escAttr(s) { return String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function _renderMscRequirements() {
    if (!_data.msc) _data.msc = {};

    let html = '';

    // Per-business-unit stat roll-up (always computed so the BU tab bar can
    // surface compliance % on each pill even while the user is focused on
    // another BU).
    const buStats = {};
    MSC_BUSINESS_UNITS.forEach(bu => { buStats[bu.id] = { total: 0, compliant: 0, inProgress: 0, tests: 0, pass: 0, fail: 0 }; });
    MSC_SECTIONS.forEach(sec => {
      const bucket = buStats[sec.bu];
      if (!bucket) return;
      sec.items.forEach(item => {
        bucket.total++;
        const d = (_data.msc[item.ref] || {});
        if (d.status === 'compliant') bucket.compliant++;
        else if (d.status === 'in_progress') bucket.inProgress++;
        (d.tests || []).forEach(t => {
          bucket.tests++;
          if (t.result === 'pass') bucket.pass++;
          else if (t.result === 'fail') bucket.fail++;
        });
      });
    });

    // Ensure the selected section actually belongs to the active BU; if not,
    // fall back to the first section in that BU.
    const buSections = MSC_SECTIONS.filter(s => s.bu === _mscSelectedUnit);
    if (!buSections.length) _mscSelectedUnit = 'corporate';
    const activeBuSections = MSC_SECTIONS.filter(s => s.bu === _mscSelectedUnit);
    if (!activeBuSections.some(s => s.id === _mscSelectedSection)) {
      _mscSelectedSection = activeBuSections[0] ? activeBuSections[0].id : null;
    }
    const activeBu = MSC_BUSINESS_UNITS.find(b => b.id === _mscSelectedUnit) || MSC_BUSINESS_UNITS[0];
    const buBucket = buStats[activeBu.id];
    const buPct = buBucket.total ? Math.round(buBucket.compliant / buBucket.total * 100) : 0;

    // ── Header with BU-scoped KPIs ────────────────────────────────────────
    html += `<div style="background:linear-gradient(135deg,#1B3A5C 0%,${activeBu.color} 100%);border-radius:12px;padding:20px 24px;margin-bottom:14px;color:#fff">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div style="font-size:11px;opacity:0.7;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:2px">C-TPAT Minimum Security Criteria (MSC) · ${activeBu.icon} ${activeBu.label}</div>
          <div style="font-size:16px;font-weight:800;margin-bottom:2px">${activeBu.label} — ${activeBu.icon}</div>
          <div style="font-size:11px;opacity:0.8;margin-bottom:12px">${activeBu.blurb}</div>
        </div>
        <button onclick="window.CompliancePage.bulkImportCtpat()" title="Scan the Finance App Compliance folder and auto-attach English/Spanish procedures to each requirement" style="background:#fff;color:#1B3A5C;border:none;border-radius:8px;padding:8px 14px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">⬇ Import procedures from Compliance folder</button>
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap">
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800">${buBucket.total}</span><div style="font-size:9px;opacity:0.7">${activeBu.label} Requirements</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800;color:#86EFAC">${buBucket.compliant}</span><div style="font-size:9px;opacity:0.7">Compliant</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800;color:#FDE68A">${buBucket.inProgress}</span><div style="font-size:9px;opacity:0.7">In Progress</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800;color:#FCA5A5">${buBucket.total - buBucket.compliant - buBucket.inProgress}</span><div style="font-size:9px;opacity:0.7">Pending</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800">${buPct}%</span><div style="font-size:9px;opacity:0.7">${activeBu.label} %</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px;border-left:3px solid rgba(255,255,255,0.3)"><span style="font-size:20px;font-weight:800">${buBucket.tests}</span><div style="font-size:9px;opacity:0.7">Test Samples</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800;color:#86EFAC">${buBucket.pass}</span><div style="font-size:9px;opacity:0.7">Tests Passed</div></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:8px 14px"><span style="font-size:20px;font-weight:800;color:#FCA5A5">${buBucket.fail}</span><div style="font-size:9px;opacity:0.7">Tests Failed</div></div>
      </div>
    </div>`;

    // ── Compliance by Business Unit (chart panel) ─────────────────────────
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px">Compliance by Business Unit</div>`;
    MSC_BUSINESS_UNITS.forEach(bu => {
      const b = buStats[bu.id];
      const p = b.total ? Math.round(b.compliant / b.total * 100) : 0;
      const compPct = b.total ? (b.compliant / b.total * 100) : 0;
      const progPct = b.total ? (b.inProgress / b.total * 100) : 0;
      html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;cursor:pointer" onclick="window.CompliancePage.selectMscUnit('${bu.id}')">
        <span style="font-size:16px;width:24px;text-align:center">${bu.icon}</span>
        <span style="font-size:11px;font-weight:700;color:#1F2937;width:180px">${bu.label}</span>
        <div style="flex:1;background:#E5E7EB;border-radius:3px;height:10px;overflow:hidden">
          <div style="display:flex;height:100%">
            <div style="background:${bu.color};width:${compPct}%"></div>
            <div style="background:#F59E0B;width:${progPct}%"></div>
          </div>
        </div>
        <span style="font-size:12px;font-weight:800;color:${p === 100 ? '#16A34A' : p >= 50 ? '#D97706' : '#DC2626'};width:44px;text-align:right">${p}%</span>
        <span style="font-size:10px;color:#6B7280;width:80px;text-align:right">${b.compliant}/${b.total} <span style="color:#9CA3AF">req</span></span>
      </div>`;
    });
    html += `<div style="display:flex;gap:12px;font-size:9px;color:#6B7280;margin-top:6px">
      <span><span style="display:inline-block;width:8px;height:8px;background:#16A34A;border-radius:2px;margin-right:4px"></span>Compliant</span>
      <span><span style="display:inline-block;width:8px;height:8px;background:#F59E0B;border-radius:2px;margin-right:4px"></span>In Progress</span>
      <span><span style="display:inline-block;width:8px;height:8px;background:#E5E7EB;border-radius:2px;margin-right:4px"></span>Pending</span>
    </div></div>`;

    // ── Business-unit selector (tab-style) ────────────────────────────────
    html += `<div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">`;
    MSC_BUSINESS_UNITS.forEach(bu => {
      const isActive = _mscSelectedUnit === bu.id;
      const b = buStats[bu.id];
      const p = b.total ? Math.round(b.compliant / b.total * 100) : 0;
      html += `<button onclick="window.CompliancePage.selectMscUnit('${bu.id}')"
        style="flex:1;min-width:220px;padding:12px 16px;border:2px solid ${isActive ? bu.color : '#E5E7EB'};border-radius:10px;background:${isActive ? bu.color + '14' : '#fff'};cursor:pointer;text-align:left;font-family:inherit">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:20px">${bu.icon}</span>
          <span style="font-size:13px;font-weight:700;color:${isActive ? bu.color : '#1F2937'}">${bu.label}</span>
          <span style="margin-left:auto;font-size:14px;font-weight:800;color:${p === 100 ? '#16A34A' : p >= 50 ? '#D97706' : '#9CA3AF'}">${p}%</span>
        </div>
        <div style="font-size:10px;color:#6B7280;margin-top:4px">${b.compliant}/${b.total} compliant · ${b.inProgress} in progress · ${b.total - b.compliant - b.inProgress} pending</div>
      </button>`;
    });
    html += `</div>`;

    // ── Section nav (filtered to the active BU) ───────────────────────────
    html += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">`;
    activeBuSections.forEach(sec => {
      const active = _mscSelectedSection === sec.id;
      const secItems = sec.items;
      const secCompliant = secItems.filter(i => (_data.msc[i.ref] || {}).status === 'compliant').length;
      html += `<button onclick="window.CompliancePage.selectMscSection('${sec.id}')"
        style="padding:6px 12px;font-size:10px;font-weight:${active?'700':'500'};border-radius:6px;
        border:2px solid ${active ? sec.color : '#E5E7EB'};background:${active ? sec.color + '15' : '#fff'};
        color:${active ? sec.color : '#6B7280'};cursor:pointer">
        <span style="margin-right:3px">${sec.icon}</span>${sec.title.split('.')[0]}.
        <span style="font-weight:700;margin-left:2px">${secCompliant}/${secItems.length}</span>
      </button>`;
    });
    html += `</div>`;

    // Selected section detail — always within the active BU.
    const sec = activeBuSections.find(s => s.id === _mscSelectedSection) || activeBuSections[0] || MSC_SECTIONS[0];
    html += `<div class="table-card"><div class="table-header" style="border-left:4px solid ${sec.color}">
      <div class="table-header-title">${sec.icon} ${sec.title}</div>
      <button onclick="window.CompliancePage.saveMsc()" class="save-btn" style="font-size:11px;padding:4px 12px">Save</button>
    </div>`;

    sec.items.forEach(item => {
      const d = _data.msc[item.ref] || {};
      const st = STATUSES[d.status] || STATUSES.non_compliant;
      const hasEN = d.doc_en && d.doc_en.path;
      const hasES = d.doc_es && d.doc_es.path;

      html += `<div style="border-bottom:1px solid #F3F4F6;padding:16px 20px">`;

      // Header row
      html += `<div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:10px">
        <div style="background:${sec.color};color:#fff;font-size:11px;font-weight:800;padding:4px 10px;border-radius:6px;min-width:40px;text-align:center">${item.ref}</div>
        <div style="flex:1">
          <div style="font-size:13px;font-weight:700;color:#1E293B">${item.title}</div>
          <div style="font-size:11px;color:#6B7280;margin-top:2px">${item.desc}</div>
        </div>
        <select style="padding:4px 8px;font-size:10px;border:2px solid ${st.bg};border-radius:6px;background:${st.bg};color:${st.color};font-weight:600;cursor:pointer;font-family:inherit"
          onchange="window.CompliancePage.updateMsc('${item.ref}','status',this.value)">
          ${Object.entries(STATUSES).map(([k, v]) => `<option value="${k}"${d.status === k ? ' selected' : ''}>${v.icon} ${v.label}</option>`).join('')}
        </select>
      </div>`;

      // Detail fields
      html += `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px">
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Responsible</div>
          <select style="width:100%;padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;background:#fff"
            onchange="window.CompliancePage.updateMsc('${item.ref}','responsible',this.value)">
            <option value="">— Unassigned —</option>
            ${_employees.map(e => (e.full_name || e.name || '')).filter(Boolean).map(n =>
              `<option value="${_esc(n)}"${d.responsible === n ? ' selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Last Review</div>
          <input type="date" value="${d.last_review || ''}" style="width:100%;padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit"
            onchange="window.CompliancePage.updateMsc('${item.ref}','last_review',this.value)">
        </div>
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Next Review</div>
          <input type="date" value="${d.next_review || ''}" style="width:100%;padding:3px 6px;font-size:11px;border:1px solid ${d.next_review && new Date(d.next_review) < new Date() ? '#DC2626' : '#E5E7EB'};border-radius:4px;font-family:inherit"
            onchange="window.CompliancePage.updateMsc('${item.ref}','next_review',this.value)">
        </div>
      </div>`;

      // Compliance notes & evidence
      html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Compliance Notes</div>
          <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
            placeholder="How this requirement is being met..."
            onchange="window.CompliancePage.updateMsc('${item.ref}','compliance_notes',this.value)">${_esc(d.compliance_notes || '')}</textarea>
        </div>
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Evidence / References</div>
          <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
            placeholder="Documents, records, or evidence proving compliance..."
            onchange="window.CompliancePage.updateMsc('${item.ref}','evidence',this.value)">${_esc(d.evidence || '')}</textarea>
        </div>
      </div>`;

      // ── Document Control (OEA-style) ─────────────────────────────────────
      html += `<div style="font-size:10px;font-weight:700;color:#374151;margin:8px 0 6px;text-transform:uppercase;letter-spacing:0.5px">Document Control</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:8px;margin-bottom:10px">
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Document ID / Code</div>
            <input type="text" value="${_esc(d.doc_id || '')}" placeholder="e.g. POL-SEC-001" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateMsc('${item.ref}','doc_id',this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Version</div>
            <input type="text" value="${_esc(d.doc_version || '')}" placeholder="e.g. 1.0" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateMsc('${item.ref}','doc_version',this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Effective Date</div>
            <input type="date" value="${d.effective_date || ''}" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateMsc('${item.ref}','effective_date',this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Expiration Date</div>
            <input type="date" value="${d.expiration_date || ''}" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateMsc('${item.ref}','expiration_date',this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Review Cycle</div>
            <select style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
              onchange="window.CompliancePage.updateMsc('${item.ref}','review_cycle',this.value)">
              <option value="">— Select —</option>
              ${['Monthly','Quarterly','Semi-Annual','Annual','Biennial'].map(c => `<option value="${c}"${d.review_cycle === c ? ' selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Author / Owner</div>
            <select style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
              onchange="window.CompliancePage.updateMsc('${item.ref}','author',this.value)">
              <option value="">— Select —</option>
              ${_employees.map(e => (e.full_name || e.name || '')).filter(Boolean).map(n =>
                `<option value="${_esc(n)}"${d.author === n ? ' selected' : ''}>${n}</option>`).join('')}
            </select>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Approved By</div>
            <select style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
              onchange="window.CompliancePage.updateMsc('${item.ref}','approved_by',this.value)">
              <option value="">— Select —</option>
              ${_employees.map(e => (e.full_name || e.name || '')).filter(Boolean).map(n =>
                `<option value="${_esc(n)}"${d.approved_by === n ? ' selected' : ''}>${n}</option>`).join('')}
            </select>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Approval Date</div>
            <input type="date" value="${d.approval_date || ''}" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateMsc('${item.ref}','approval_date',this.value)">
          </div>
        </div>`;

      // ── C-TPAT Reference / Risk / Frequency ─────────────────────────────
      html += `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px">
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">C-TPAT / CBP Reference</div>
            <input type="text" value="${_esc(d.ctpat_ref || ('MSC ' + item.ref))}" placeholder="e.g. MSC 4.1" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateMsc('${item.ref}','ctpat_ref',this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Risk Level</div>
            <select style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
              onchange="window.CompliancePage.updateMsc('${item.ref}','risk_level',this.value)">
              <option value="">— Select —</option>
              ${['Critical','High','Medium','Low'].map(l => `<option value="${l}"${d.risk_level === l ? ' selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Compliance Frequency</div>
            <select style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
              onchange="window.CompliancePage.updateMsc('${item.ref}','frequency',this.value)">
              <option value="">— Select —</option>
              ${['Continuous','Daily','Weekly','Monthly','Quarterly','Semi-Annual','Annual','As Needed'].map(f => `<option value="${f}"${d.frequency === f ? ' selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
        </div>`;

      // ── Scope & Applicability ────────────────────────────────────────────
      html += `<div style="margin-bottom:10px">
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Scope & Applicability</div>
          <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Departments, locations, operations this requirement applies to..."
            onchange="window.CompliancePage.updateMsc('${item.ref}','scope',this.value)">${_esc(d.scope || '')}</textarea>
        </div>`;

      // ── Compliance Requirements ──────────────────────────────────────────
      html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">What Must Be Complied With</div>
            <textarea rows="3" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Specific C-TPAT/CBP requirements to meet..."
              onchange="window.CompliancePage.updateMsc('${item.ref}','requirements',this.value)">${_esc(d.requirements || '')}</textarea>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Implementation Steps</div>
            <textarea rows="3" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Step-by-step actions to achieve and maintain compliance..."
              onchange="window.CompliancePage.updateMsc('${item.ref}','implementation_steps',this.value)">${_esc(d.implementation_steps || '')}</textarea>
          </div>
        </div>`;

      // ── Required Evidence & Corrective Action ───────────────────────────
      html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Required Evidence for Audit</div>
            <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Documents, records, photos, logs needed to prove compliance..."
              onchange="window.CompliancePage.updateMsc('${item.ref}','required_evidence',this.value)">${_esc(d.required_evidence || '')}</textarea>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Corrective Action Plan</div>
            <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Actions if non-compliant or deficiency found..."
              onchange="window.CompliancePage.updateMsc('${item.ref}','corrective_action',this.value)">${_esc(d.corrective_action || '')}</textarea>
          </div>
        </div>`;

      // Document upload EN/ES
      html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">`;
      // English doc
      html += `<div style="border:1px solid ${hasEN ? '#16A34A' : '#E5E7EB'};border-radius:6px;padding:8px 10px;background:${hasEN ? '#F0FDF4' : '#FAFAFA'}">
        <div style="display:flex;align-items:center;gap:4px;margin-bottom:4px">
          <span>\uD83C\uDDFA\uD83C\uDDF8</span><span style="font-size:10px;font-weight:600;color:#374151">English Document</span>
        </div>`;
      if (hasEN) {
        html += `<div style="display:flex;align-items:center;gap:4px">
          <span style="font-size:11px;color:#1E40AF;cursor:pointer;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
            onclick="window.CompliancePage.openDoc('${_esc(d.doc_en.path).replace(/'/g, "\\'")}')">${_esc(d.doc_en.name)}</span>
          <button onclick="window.CompliancePage.deleteMscDoc('${item.ref}','en')" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:11px">x</button>
        </div>`;
      } else {
        html += `<button onclick="window.CompliancePage.uploadMscDoc('${item.ref}','en')" style="font-size:10px;color:#2563EB;background:none;border:1px dashed #93C5FD;border-radius:4px;padding:4px 8px;cursor:pointer;width:100%">+ Upload English</button>`;
      }
      html += `</div>`;

      // Spanish doc
      html += `<div style="border:1px solid ${hasES ? '#16A34A' : '#E5E7EB'};border-radius:6px;padding:8px 10px;background:${hasES ? '#F0FDF4' : '#FAFAFA'}">
        <div style="display:flex;align-items:center;gap:4px;margin-bottom:4px">
          <span>\uD83C\uDDF2\uD83C\uDDFD</span><span style="font-size:10px;font-weight:600;color:#374151">Documento en Espa\u00F1ol</span>
        </div>`;
      if (hasES) {
        html += `<div style="display:flex;align-items:center;gap:4px">
          <span style="font-size:11px;color:#1E40AF;cursor:pointer;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
            onclick="window.CompliancePage.openDoc('${_esc(d.doc_es.path).replace(/'/g, "\\'")}')">${_esc(d.doc_es.name)}</span>
          <button onclick="window.CompliancePage.deleteMscDoc('${item.ref}','es')" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:11px">x</button>
        </div>`;
      } else {
        html += `<button onclick="window.CompliancePage.uploadMscDoc('${item.ref}','es')" style="font-size:10px;color:#2563EB;background:none;border:1px dashed #93C5FD;border-radius:4px;padding:4px 8px;cursor:pointer;width:100%">+ Upload Espa\u00F1ol</button>`;
      }
      html += `</div>`;

      html += `</div>`; // doc grid

      // ── Testing / Control Samples section ──────────────────────
      const tests = d.tests || [];
      const passCount = tests.filter(t => t.result === 'pass').length;
      const failCount = tests.filter(t => t.result === 'fail').length;
      const pendingTests = tests.filter(t => !t.result || t.result === 'pending').length;
      const isTestOpen = _expandedTests.has(item.ref);

      html += `<div style="border:1px solid #E5E7EB;border-radius:6px;overflow:hidden">`;
      // Toggle header
      html += `<div onclick="window.CompliancePage.toggleTestSection('${item.ref}')"
        style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#F9FAFB;cursor:pointer;user-select:none">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:10px;color:#9CA3AF">${isTestOpen ? '\u25BE' : '\u25B8'}</span>
          <span style="font-size:11px;font-weight:700;color:#374151">\uD83E\uDDEA Control Testing</span>
          <span style="font-size:10px;color:#6B7280">(${tests.length} sample${tests.length !== 1 ? 's' : ''})</span>
        </div>
        <div style="display:flex;gap:6px">
          ${passCount ? `<span style="font-size:9px;font-weight:600;padding:2px 8px;border-radius:10px;background:#D1FAE5;color:#065F46">${passCount} Pass</span>` : ''}
          ${failCount ? `<span style="font-size:9px;font-weight:600;padding:2px 8px;border-radius:10px;background:#FEE2E2;color:#991B1B">${failCount} Fail</span>` : ''}
          ${pendingTests ? `<span style="font-size:9px;font-weight:600;padding:2px 8px;border-radius:10px;background:#FEF3C7;color:#92400E">${pendingTests} Pending</span>` : ''}
        </div>
      </div>`;

      if (isTestOpen) {
        html += `<div style="padding:12px">`;

        // Existing test entries
        if (tests.length > 0) {
          html += `<table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px">
            <thead><tr style="background:#F3F4F6;border-bottom:1px solid #E5E7EB">
              <th style="padding:6px 8px;text-align:left;color:#6B7280;font-weight:600">Test Description</th>
              <th style="padding:6px 8px;text-align:center;color:#6B7280;font-weight:600;width:80px">Result</th>
              <th style="padding:6px 8px;text-align:center;color:#6B7280;font-weight:600;width:90px">Date</th>
              <th style="padding:6px 8px;text-align:left;color:#6B7280;font-weight:600;width:120px">Tested By</th>
              <th style="padding:6px 8px;text-align:left;color:#6B7280;font-weight:600">Sample / Evidence</th>
              <th style="padding:6px 8px;text-align:center;color:#6B7280;font-weight:600;width:70px">Actions</th>
            </tr></thead><tbody>`;

          tests.forEach((t, ti) => {
            const resultMap = {
              pass: { bg: '#D1FAE5', color: '#065F46', label: 'Pass' },
              fail: { bg: '#FEE2E2', color: '#991B1B', label: 'Fail' },
              pending: { bg: '#FEF3C7', color: '#92400E', label: 'Pending' },
              observation: { bg: '#DBEAFE', color: '#1E40AF', label: 'Obs.' },
            };
            const rs = resultMap[t.result] || resultMap.pending;
            const hasDoc = t.doc && t.doc.path;

            html += `<tr style="border-bottom:1px solid #F3F4F6">
              <td style="padding:6px 8px">
                <input type="text" value="${_escAttr(t.description || '')}" placeholder="Describe the test..."
                  style="width:100%;padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit"
                  onchange="window.CompliancePage.updateTest('${item.ref}',${ti},'description',this.value)">
              </td>
              <td style="padding:6px 8px;text-align:center">
                <select style="padding:2px 4px;font-size:10px;border:1px solid ${rs.bg};border-radius:4px;background:${rs.bg};color:${rs.color};font-weight:600;cursor:pointer;font-family:inherit"
                  onchange="window.CompliancePage.updateTest('${item.ref}',${ti},'result',this.value)">
                  <option value="pending"${t.result === 'pending' || !t.result ? ' selected' : ''}>Pending</option>
                  <option value="pass"${t.result === 'pass' ? ' selected' : ''}>Pass</option>
                  <option value="fail"${t.result === 'fail' ? ' selected' : ''}>Fail</option>
                  <option value="observation"${t.result === 'observation' ? ' selected' : ''}>Observation</option>
                </select>
              </td>
              <td style="padding:6px 8px;text-align:center">
                <input type="date" value="${t.date || ''}" style="padding:2px 4px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;width:100%"
                  onchange="window.CompliancePage.updateTest('${item.ref}',${ti},'date',this.value)">
              </td>
              <td style="padding:6px 8px">
                <select style="width:100%;padding:2px 4px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;background:#fff"
                  onchange="window.CompliancePage.updateTest('${item.ref}',${ti},'tested_by',this.value)">
                  <option value="">-- Select --</option>
                  ${_employees.map(e => (e.full_name || e.name || '')).filter(Boolean).map(n =>
                    `<option value="${_esc(n)}"${t.tested_by === n ? ' selected' : ''}>${n}</option>`).join('')}
                </select>
              </td>
              <td style="padding:6px 8px">
                ${hasDoc
                  ? `<div style="display:flex;align-items:center;gap:4px">
                      <span style="font-size:10px;color:#1E40AF;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1"
                        onclick="window.CompliancePage.openDoc('${_esc(t.doc.path).replace(/'/g, "\\'")}')">\uD83D\uDCCE ${_esc(t.doc.name || 'Document')}</span>
                      <button onclick="window.CompliancePage.removeTestDoc('${item.ref}',${ti})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px" title="Remove">x</button>
                    </div>`
                  : `<button onclick="window.CompliancePage.uploadTestDoc('${item.ref}',${ti})"
                      style="font-size:9px;color:#2563EB;background:none;border:1px dashed #93C5FD;border-radius:3px;padding:2px 8px;cursor:pointer">+ Upload Sample</button>`
                }
              </td>
              <td style="padding:6px 8px;text-align:center">
                <button onclick="window.CompliancePage.removeTest('${item.ref}',${ti})"
                  style="background:none;border:none;cursor:pointer;font-size:12px;color:#DC2626" title="Delete test">\uD83D\uDDD1\uFE0F</button>
              </td>
            </tr>`;

            // Notes row (collapsible inline)
            if (t.notes || t.result === 'fail') {
              html += `<tr style="border-bottom:1px solid #F9FAFB;background:#FAFBFC">
                <td colspan="6" style="padding:4px 8px">
                  <textarea rows="1" style="width:100%;font-size:10px;padding:3px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
                    placeholder="Test notes, observations, corrective actions..."
                    onchange="window.CompliancePage.updateTest('${item.ref}',${ti},'notes',this.value)">${_esc(t.notes || '')}</textarea>
                </td>
              </tr>`;
            }
          });
          html += `</tbody></table>`;
        }

        // Add test button
        html += `<button onclick="window.CompliancePage.addTest('${item.ref}')"
          style="font-size:10px;color:#2563EB;background:#EFF6FF;border:1px dashed #93C5FD;border-radius:4px;padding:5px 12px;cursor:pointer;font-weight:600">+ Add Test Sample</button>`;

        html += `</div>`; // padding wrapper
      }
      html += `</div>`; // testing section

      html += `</div>`; // item
    });

    html += `</div>`; // table-card
    return html;
  }

  // ─── Render ────────────────────────────────────────────────────────────
  function render() {
    const container = document.getElementById('complianceContent');
    if (!container) return;

    let html = _renderTabBar();
    if (_activeTab === 'procedures') {
      // Consolidated C-TPAT view: overall KPI + BU chart + full MSC detail
      // (which itself filters to the active business unit).
      html += _renderMscRequirements();
    } else {
      if (_auditView === 'detail' && _selectedAudit) {
        html += _renderAuditDetail();
      } else {
        html += _renderAuditDashboard();
        html += _renderAuditList();
      }
    }
    container.innerHTML = html;
  }

  function _renderTabBar() {
    const tabs = [
      { id: 'procedures', label: 'CTPAT Compliance', icon: '\uD83D\uDCCB' },
      { id: 'audits', label: 'Audit Management', icon: '\uD83D\uDD0D' },
    ];
    let html = `<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    tabs.forEach(t => {
      const active = _activeTab === t.id;
      html += `<button onclick="window.CompliancePage.switchTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${active ? '#2E75B6' : 'transparent'};background:${active ? '#EFF6FF' : 'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${active ? '700' : '500'};color:${active ? '#2E75B6' : '#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0;transition:all 0.15s">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    html += `</div>`;
    return html;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PROCEDURES TAB (existing)
  // ═══════════════════════════════════════════════════════════════════════

  function _renderOverview() {
    let totalProc = 0, compliant = 0, inProgress = 0, nonCompliant = 0, reqTotal = 0, reqCompliant = 0;

    OEA_CATEGORIES.forEach(cat => {
      const procs = (_data.categories?.[cat.id]?.procedures) || [];
      procs.forEach(p => {
        totalProc++;
        if (p.status === 'compliant') compliant++;
        else if (p.status === 'in_progress') inProgress++;
        else if (p.status === 'non_compliant') nonCompliant++;
        if (p.required) {
          reqTotal++;
          if (p.status === 'compliant') reqCompliant++;
        }
      });
    });

    const pct = totalProc ? Math.round(compliant / totalProc * 100) : 0;
    const reqPct = reqTotal ? Math.round(reqCompliant / reqTotal * 100) : 0;

    let html = `<div class="kpi-row" style="margin-bottom:20px">
      <div class="kpi-card green"><div class="kpi-label">Overall Compliance</div><div class="kpi-value">${pct}%</div>
        <div class="kpi-sub">${compliant}/${totalProc} procedures</div></div>
      <div class="kpi-card blue"><div class="kpi-label">Required Items</div><div class="kpi-value">${reqPct}%</div>
        <div class="kpi-sub">${reqCompliant}/${reqTotal} required</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">In Progress</div><div class="kpi-value">${inProgress}</div></div>
      <div class="kpi-card" style="border-left:4px solid #DC2626"><div class="kpi-label">Non-Compliant</div><div class="kpi-value" style="color:#DC2626">${nonCompliant}</div></div>
    </div>`;

    // Progress bar per category
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px;flex-wrap:wrap">
        <div style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">OEA Compliance by Category</div>
        <button onclick="window.CompliancePage.bulkImportOea()" title="Scan the Finance App Compliance folder and auto-attach English/Spanish procedures to every OEA requirement" style="background:#2E75B6;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">⬇ Import procedures from Compliance folder</button>
      </div>`;
    OEA_CATEGORIES.forEach(cat => {
      const procs = (_data.categories?.[cat.id]?.procedures) || [];
      const total = procs.length;
      const comp = procs.filter(p => p.status === 'compliant').length;
      const prog = procs.filter(p => p.status === 'in_progress').length;
      const catPct = total ? Math.round(comp / total * 100) : 0;

      html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;cursor:pointer" onclick="window.CompliancePage.selectCategory('${cat.id}')">
        <span style="font-size:14px;width:20px;text-align:center">${cat.icon}</span>
        <span style="font-size:11px;font-weight:600;color:#1F2937;width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cat.name}</span>
        <div style="flex:1;background:#E5E7EB;border-radius:3px;height:8px;overflow:hidden">
          <div style="display:flex;height:100%">
            <div style="background:${cat.color};width:${total ? comp/total*100 : 0}%"></div>
            <div style="background:#F59E0B;width:${total ? prog/total*100 : 0}%"></div>
          </div>
        </div>
        <span style="font-size:11px;font-weight:700;color:${catPct === 100 ? '#16A34A' : catPct >= 50 ? '#D97706' : '#DC2626'};width:40px;text-align:right">${catPct}%</span>
        <span style="font-size:10px;color:#9CA3AF;width:50px;text-align:right">${comp}/${total}</span>
      </div>`;
    });
    html += `</div>`;
    return html;
  }

  function _renderCategoryNav() {
    let html = `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px">`;
    OEA_CATEGORIES.forEach(cat => {
      const procs = (_data.categories?.[cat.id]?.procedures) || [];
      const comp = procs.filter(p => p.status === 'compliant').length;
      const total = procs.length;
      const isActive = cat.id === _selectedCategory;
      html += `<button onclick="window.CompliancePage.selectCategory('${cat.id}')"
        style="display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:2px solid ${isActive ? cat.color : '#E5E7EB'};background:${isActive ? cat.color + '10' : '#fff'};cursor:pointer;font-family:inherit;font-size:11px;font-weight:${isActive ? '700' : '500'};color:${isActive ? cat.color : '#6B7280'}">
        <span>${cat.icon}</span>
        <span>${cat.name.split(' ')[0]}</span>
        <span style="background:${comp === total ? '#DCFCE7' : '#FEE2E2'};color:${comp === total ? '#166534' : '#991B1B'};font-size:9px;padding:1px 5px;border-radius:8px;font-weight:700">${comp}/${total}</span>
      </button>`;
    });
    html += `</div>`;
    return html;
  }

  function _renderCategoryDetail() {
    const catDef = OEA_CATEGORIES.find(c => c.id === _selectedCategory);
    if (!catDef) return '';

    const catData = _data.categories?.[catDef.id] || { procedures: [] };
    const procs = catData.procedures || [];

    const filtered = _filter === 'all' ? procs
      : procs.filter(p => p.status === _filter);

    const allPeople = _employees.map(e => e.full_name).filter(Boolean);

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:20px">${catDef.icon}</span>
            <span style="font-size:16px;font-weight:700;color:#1F2937">${catDef.name}</span>
          </div>
          <div style="font-size:12px;color:#6B7280;margin-left:32px">${catDef.description}</div>
        </div>
        <button class="save-btn" style="font-size:11px;padding:6px 12px" onclick="window.CompliancePage.addProcedure('${catDef.id}')">+ Add Procedure</button>
      </div>`;

    // Filter tabs
    html += `<div style="display:flex;gap:6px;margin-bottom:16px">`;
    ['all', 'compliant', 'in_progress', 'non_compliant'].forEach(f => {
      const label = f === 'all' ? `All (${procs.length})` : `${STATUSES[f].label} (${procs.filter(p => p.status === f).length})`;
      html += `<button onclick="window.CompliancePage.setFilter('${f}')"
        style="padding:4px 12px;border-radius:6px;border:1px solid ${_filter === f ? '#2E75B6' : '#D1D5DB'};background:${_filter === f ? '#EFF6FF' : '#fff'};font-size:11px;font-weight:${_filter === f ? '700' : '500'};color:${_filter === f ? '#2E75B6' : '#6B7280'};cursor:pointer;font-family:inherit">${label}</button>`;
    });
    html += `</div>`;

    if (!filtered.length) {
      html += `<div style="text-align:center;padding:32px;color:#9CA3AF;font-size:13px">No procedures match the current filter.</div>`;
      html += `</div>`;
      return html;
    }

    // Procedures table
    html += `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="border-bottom:2px solid #E5E7EB">
        <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:24px"></th>
        <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Procedure</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:70px">Required</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:110px">Status</th>
        <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:130px">Responsible</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:90px">Last Review</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:90px">Next Review</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:70px">Docs</th>
        <th style="width:30px"></th>
      </tr></thead><tbody>`;

    filtered.forEach(proc => {
      const ri = procs.indexOf(proc);
      const st = STATUSES[proc.status] || STATUSES.non_compliant;
      const isOverdue = proc.next_review && new Date(proc.next_review) < new Date();
      const expandKey = catDef.id + ':' + ri;
      const isExpanded = _expandedProc === expandKey;
      const hasDocEN = proc.doc_en && proc.doc_en.path;
      const hasDocES = proc.doc_es && proc.doc_es.path;
      const docCount = (hasDocEN ? 1 : 0) + (hasDocES ? 1 : 0);

      html += `<tr style="border-bottom:${isExpanded ? 'none' : '1px solid #F3F4F6'}${proc.required ? '' : ';opacity:0.85'};cursor:pointer" onclick="window.CompliancePage.toggleProcedure('${catDef.id}', ${ri})">
        <td style="padding:8px 4px 8px 8px;font-size:10px;color:#9CA3AF;width:24px">${isExpanded ? '\u25BC' : '\u25B6'}</td>
        <td style="padding:8px">
          <div style="font-weight:600;color:#1F2937">${_esc(proc.name)}</div>
          <div style="font-size:10px;color:#9CA3AF;margin-top:2px">${_esc(proc.description || '')}</div>
        </td>
        <td style="text-align:center">${proc.required
          ? '<span style="background:#DBEAFE;color:#1E40AF;font-size:9px;padding:2px 6px;border-radius:4px;font-weight:700">REQ</span>'
          : '<span style="font-size:10px;color:#9CA3AF">Opt</span>'}</td>
        <td style="text-align:center" onclick="event.stopPropagation()">
          <select style="padding:3px 6px;font-size:10px;border:2px solid ${st.bg};border-radius:6px;background:${st.bg};color:${st.color};font-weight:600;cursor:pointer;font-family:inherit"
            onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'status', this.value)">
            ${Object.entries(STATUSES).map(([k, v]) => `<option value="${k}"${proc.status === k ? ' selected' : ''}>${v.icon} ${v.label}</option>`).join('')}
          </select>
        </td>
        <td onclick="event.stopPropagation()">
          <select style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
            onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'responsible', this.value)">
            <option value="">\u2014 Unassigned \u2014</option>
            ${allPeople.map(p => `<option value="${_esc(p)}"${proc.responsible === p ? ' selected' : ''}>${p}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center" onclick="event.stopPropagation()">
          <input type="date" value="${proc.last_review || ''}" style="font-size:10px;padding:2px 4px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;width:100%"
            onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'last_review', this.value)">
        </td>
        <td style="text-align:center" onclick="event.stopPropagation()">
          <input type="date" value="${proc.next_review || ''}" style="font-size:10px;padding:2px 4px;border:1px solid ${isOverdue ? '#DC2626' : '#E5E7EB'};border-radius:4px;font-family:inherit;width:100%;${isOverdue ? 'background:#FEE2E2;color:#DC2626;font-weight:600' : ''}"
            onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'next_review', this.value)">
        </td>
        <td style="text-align:center">
          ${docCount > 0
            ? `<span style="background:#DCFCE7;color:#166534;font-size:9px;padding:2px 6px;border-radius:4px;font-weight:700">${docCount}/2</span>`
            : '<span style="font-size:10px;color:#D1D5DB">\u2014</span>'}
        </td>
        <td onclick="event.stopPropagation()"><button onclick="window.CompliancePage.removeProcedure('${catDef.id}', ${ri})" style="background:none;border:none;cursor:pointer;font-size:12px;color:#DC2626" title="Remove">x</button></td>
      </tr>`;

      // ─── Expanded detail row ──────────────────────────────────────
      if (isExpanded) {
        html += `<tr><td colspan="9" style="padding:0;border-bottom:1px solid #E5E7EB">
          <div style="background:#F9FAFB;padding:16px 20px;border-top:1px dashed #D1D5DB">`;

        // ── Document Control section ────────────────────────────────
        html += `<div style="font-size:11px;font-weight:700;color:#374151;margin-bottom:10px;text-transform:uppercase;letter-spacing:0.5px">Document Control</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:10px;margin-bottom:16px">
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Document ID / Code</div>
              <input type="text" value="${_esc(proc.doc_id || '')}" placeholder="e.g. POL-SEC-001" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'doc_id', this.value)">
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Version</div>
              <input type="text" value="${_esc(proc.doc_version || '')}" placeholder="e.g. 1.0" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'doc_version', this.value)">
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Effective Date</div>
              <input type="date" value="${proc.effective_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'effective_date', this.value)">
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Expiration Date</div>
              <input type="date" value="${proc.expiration_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'expiration_date', this.value)">
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Review Cycle</div>
              <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'review_cycle', this.value)">
                <option value="">\u2014 Select \u2014</option>
                ${['Monthly','Quarterly','Semi-Annual','Annual','Biennial'].map(c => `<option value="${c}"${proc.review_cycle === c ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Author / Owner</div>
              <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'author', this.value)">
                <option value="">\u2014 Select \u2014</option>
                ${allPeople.map(p => `<option value="${_esc(p)}"${proc.author === p ? ' selected' : ''}>${p}</option>`).join('')}
              </select>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Approved By</div>
              <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'approved_by', this.value)">
                <option value="">\u2014 Select \u2014</option>
                ${allPeople.map(p => `<option value="${_esc(p)}"${proc.approved_by === p ? ' selected' : ''}>${p}</option>`).join('')}
              </select>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Approval Date</div>
              <input type="date" value="${proc.approval_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'approval_date', this.value)">
            </div>
          </div>`;

        // ── C-TPAT Reference & Risk ───────────────────────────────────
        html += `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:16px">
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">C-TPAT / CBP Reference</div>
              <input type="text" value="${_esc(proc.ctpat_ref || '')}" placeholder="e.g. MSC 4.1, CTPAT Criteria §5.2" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'ctpat_ref', this.value)">
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Risk Level</div>
              <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'risk_level', this.value)">
                <option value="">— Select —</option>
                ${['Critical','High','Medium','Low'].map(l => `<option value="${l}"${proc.risk_level === l ? ' selected' : ''}>${l}</option>`).join('')}
              </select>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Compliance Frequency</div>
              <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'frequency', this.value)">
                <option value="">— Select —</option>
                ${['Continuous','Daily','Weekly','Monthly','Quarterly','Semi-Annual','Annual','As Needed'].map(f => `<option value="${f}"${proc.frequency === f ? ' selected' : ''}>${f}</option>`).join('')}
              </select>
            </div>
          </div>`;

        // ── Description / Scope ─────────────────────────────────────
        html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Procedure Description</div>
              <textarea rows="3" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'description', this.value)">${_esc(proc.description || '')}</textarea>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Scope & Applicability</div>
              <textarea rows="3" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Define scope, applicable departments, locations..."
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'scope', this.value)">${_esc(proc.scope || '')}</textarea>
            </div>
          </div>`;

        // ── Compliance Requirements ─────────────────────────────────
        html += `<div style="font-size:11px;font-weight:700;color:#374151;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px">Compliance Requirements</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">What Must Be Complied With</div>
              <textarea rows="4" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Describe the specific C-TPAT/CBP requirements that must be met..."
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'requirements', this.value)">${_esc(proc.requirements || '')}</textarea>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Implementation Steps</div>
              <textarea rows="4" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Step-by-step actions to achieve and maintain compliance..."
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'implementation_steps', this.value)">${_esc(proc.implementation_steps || '')}</textarea>
            </div>
          </div>`;

        // ── Required Evidence & Corrective Action ───────────────────
        html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Required Evidence for Audit</div>
              <textarea rows="3" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Documents, records, photos, logs needed to prove compliance..."
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'required_evidence', this.value)">${_esc(proc.required_evidence || '')}</textarea>
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Corrective Action Plan</div>
              <textarea rows="3" style="width:100%;font-size:11px;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical" placeholder="Actions to take if non-compliant or deficiency found..."
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'corrective_action', this.value)">${_esc(proc.corrective_action || '')}</textarea>
            </div>
          </div>`;

        // ── Evidence / Notes ────────────────────────────────────────
        html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Evidence / References</div>
              <input type="text" value="${_esc(proc.evidence || '')}" placeholder="Document references, links, file names..." style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'evidence', this.value)">
            </div>
            <div>
              <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:3px">Notes</div>
              <input type="text" value="${_esc(proc.notes || '')}" placeholder="Additional notes..." style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
                onclick="event.stopPropagation()"
                onchange="window.CompliancePage.updateProcedure('${catDef.id}', ${ri}, 'notes', this.value)">
            </div>
          </div>`;

        // ── Document Upload: English & Spanish ──────────────────────
        html += `<div style="font-size:11px;font-weight:700;color:#374151;margin-bottom:10px;text-transform:uppercase;letter-spacing:0.5px">Policy / Procedure Documents</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">`;

        // English document
        html += _renderDocUploadCard(catDef.id, ri, 'en', 'English', '\uD83C\uDDFA\uD83C\uDDF8', proc.doc_en);

        // Spanish document
        html += _renderDocUploadCard(catDef.id, ri, 'es', 'Espa\u00F1ol', '\uD83C\uDDF2\uD83C\uDDFD', proc.doc_es);

        html += `</div>`;

        html += `</div></td></tr>`;
      }
    });

    html += `</tbody></table></div></div>`;
    return html;
  }

  function _renderDocUploadCard(catId, procIdx, lang, langLabel, flag, docData) {
    const hasDoc = docData && docData.path;
    const borderColor = hasDoc ? '#16A34A' : '#D1D5DB';
    const bgColor = hasDoc ? '#F0FDF4' : '#FAFAFA';

    let html = `<div style="border:2px dashed ${borderColor};border-radius:8px;padding:14px;background:${bgColor}" onclick="event.stopPropagation()">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:16px">${flag}</span>
        <span style="font-size:12px;font-weight:700;color:#1F2937">${langLabel} Version</span>
        ${hasDoc ? '<span style="font-size:9px;padding:2px 6px;border-radius:4px;background:#DCFCE7;color:#166534;font-weight:700">UPLOADED</span>' : '<span style="font-size:9px;padding:2px 6px;border-radius:4px;background:#FEE2E2;color:#991B1B;font-weight:600">MISSING</span>'}
      </div>`;

    if (hasDoc) {
      const fname = docData.original_name || docData.path.split('/').pop();
      const sizeKB = docData.size ? Math.round(docData.size / 1024) : 0;
      const uploadDate = docData.upload_date || '';
      html += `<div style="display:flex;align-items:center;gap:8px;padding:8px;background:#fff;border:1px solid #E5E7EB;border-radius:6px;margin-bottom:8px">
        <span style="font-size:16px">\uD83D\uDCC4</span>
        <div style="flex:1;min-width:0">
          <div style="font-size:11px;font-weight:600;color:#1F2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${_esc(fname)}</div>
          <div style="font-size:9px;color:#9CA3AF">${sizeKB > 0 ? sizeKB + ' KB' : ''}${uploadDate ? ' \u2022 Uploaded ' + uploadDate : ''}</div>
        </div>
        <button onclick="window.CompliancePage.openDocument('${_esc(docData.path)}')" style="background:#2E75B6;color:#fff;border:none;border-radius:4px;padding:4px 10px;font-size:10px;font-weight:600;cursor:pointer;font-family:inherit" title="Open document">Open</button>
        <button onclick="window.CompliancePage.uploadDocument('${catId}', ${procIdx}, '${lang}')" style="background:#F3F4F6;color:#6B7280;border:1px solid #D1D5DB;border-radius:4px;padding:4px 8px;font-size:10px;cursor:pointer;font-family:inherit" title="Replace document">Replace</button>
        <button onclick="window.CompliancePage.removeDocument('${catId}', ${procIdx}, '${lang}')" style="background:none;border:none;cursor:pointer;font-size:11px;color:#DC2626;padding:4px" title="Remove document">x</button>
      </div>`;

      // Document-level fields for uploaded docs
      html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Document Title</div>
          <input type="text" value="${_esc(docData.title || '')}" placeholder="Title..." style="padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateDocField('${catId}', ${procIdx}, '${lang}', 'title', this.value)">
        </div>
        <div>
          <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Document Description</div>
          <input type="text" value="${_esc(docData.doc_description || '')}" placeholder="Brief description..." style="padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateDocField('${catId}', ${procIdx}, '${lang}', 'doc_description', this.value)">
        </div>
      </div>`;
    } else {
      html += `<div style="text-align:center;padding:12px">
        <div style="font-size:11px;color:#9CA3AF;margin-bottom:8px">No document uploaded</div>
        <button onclick="window.CompliancePage.uploadDocument('${catId}', ${procIdx}, '${lang}')"
          style="background:#2E75B6;color:#fff;border:none;border-radius:6px;padding:6px 16px;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit">Upload ${langLabel} Document</button>
      </div>`;
    }

    html += `</div>`;
    return html;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // AUDIT TAB
  // ═══════════════════════════════════════════════════════════════════════

  function _renderAuditDashboard() {
    const audits = _data.audits || [];
    const completed = audits.filter(a => a.status === 'completed');
    const scheduled = audits.filter(a => a.status === 'scheduled');
    const inProg = audits.filter(a => a.status === 'in_progress');
    const allFindings = audits.flatMap(a => a.findings || []);
    const openFindings = allFindings.filter(f => f.status === 'open' || f.status === 'in_progress');
    const overdueFindings = allFindings.filter(f => (f.status === 'open' || f.status === 'in_progress') && f.due_date && new Date(f.due_date) < new Date());

    // Last completed audit score
    const lastCompleted = completed.sort((a, b) => (b.end_date || '').localeCompare(a.end_date || ''))[0];
    const lastScore = lastCompleted ? _calcAuditScore(lastCompleted) : null;

    let html = `<div class="kpi-row" style="margin-bottom:20px">
      <div class="kpi-card blue"><div class="kpi-label">Total Audits</div><div class="kpi-value">${audits.length}</div>
        <div class="kpi-sub">${completed.length} completed</div></div>
      <div class="kpi-card green"><div class="kpi-label">Last Audit Score</div><div class="kpi-value">${lastScore !== null ? lastScore + '%' : 'N/A'}</div>
        <div class="kpi-sub">${lastCompleted ? _esc(lastCompleted.name || 'Unnamed') : 'No audits completed'}</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">Open Findings</div><div class="kpi-value">${openFindings.length}</div>
        <div class="kpi-sub">${overdueFindings.length} overdue</div></div>
      <div class="kpi-card" style="border-left:4px solid #4F46E5"><div class="kpi-label">Upcoming</div><div class="kpi-value">${scheduled.length + inProg.length}</div>
        <div class="kpi-sub">${scheduled.length} scheduled, ${inProg.length} in progress</div></div>
    </div>`;

    // Upcoming / overdue audits timeline
    const upcoming = audits.filter(a => a.status === 'scheduled' || a.status === 'in_progress')
      .sort((a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || ''));
    if (upcoming.length) {
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:20px">
        <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px">Upcoming Audits</div>`;
      upcoming.forEach(a => {
        const at = AUDIT_TYPES[a.type] || AUDIT_TYPES.internal_audit;
        const as = AUDIT_STATUSES[a.status] || AUDIT_STATUSES.scheduled;
        const isOverdue = a.scheduled_date && new Date(a.scheduled_date) < new Date() && a.status === 'scheduled';
        html += `<div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid #F3F4F6;cursor:pointer" onclick="window.CompliancePage.openAudit('${a.id}')">
          <span style="font-size:18px">${at.icon}</span>
          <div style="flex:1">
            <div style="font-size:12px;font-weight:600;color:#1F2937">${_esc(a.name || 'Unnamed Audit')}</div>
            <div style="font-size:10px;color:#6B7280">${at.label} \u2022 ${a.lead_auditor ? _esc(a.lead_auditor) : 'No auditor assigned'}</div>
          </div>
          <span style="font-size:10px;padding:2px 8px;border-radius:4px;font-weight:600;background:${as.bg};color:${as.color}">${as.label}</span>
          <span style="font-size:11px;font-weight:600;color:${isOverdue ? '#DC2626' : '#6B7280'}">${a.scheduled_date || 'No date'}</span>
        </div>`;
      });
      html += `</div>`;
    }

    // Open findings summary
    if (openFindings.length) {
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:20px">
        <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px">Open Findings & Corrective Actions</div>`;
      openFindings.sort((a, b) => {
        const sev = { critical: 0, major: 1, minor: 2, info: 3 };
        return (sev[a.severity] || 3) - (sev[b.severity] || 3);
      }).slice(0, 10).forEach(f => {
        const ft = FINDING_TYPES[f.type] || FINDING_TYPES.observation;
        const fs = FINDING_SEVERITIES[f.severity] || FINDING_SEVERITIES.minor;
        const fst = FINDING_STATUSES[f.status] || FINDING_STATUSES.open;
        const isOverdue = f.due_date && new Date(f.due_date) < new Date();
        const catDef = OEA_CATEGORIES.find(c => c.id === f.category_id);
        html += `<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #F3F4F6">
          <span style="font-size:9px;padding:2px 6px;border-radius:4px;font-weight:700;background:${fs.bg};color:${fs.color}">${fs.label}</span>
          <span style="font-size:9px;padding:2px 6px;border-radius:4px;font-weight:600;background:${ft.bg};color:${ft.color}">${ft.label}</span>
          <div style="flex:1;font-size:11px;color:#1F2937">${_esc(f.description || '').substring(0, 80)}${(f.description || '').length > 80 ? '...' : ''}</div>
          <span style="font-size:10px;color:#6B7280">${catDef ? catDef.icon + ' ' + catDef.name.split(' ')[0] : ''}</span>
          <span style="font-size:9px;padding:2px 6px;border-radius:4px;font-weight:600;background:${fst.bg};color:${fst.color}">${fst.label}</span>
          <span style="font-size:10px;font-weight:600;color:${isOverdue ? '#DC2626' : '#6B7280'}">${f.due_date || ''}</span>
        </div>`;
      });
      html += `</div>`;
    }

    return html;
  }

  function _renderAuditList() {
    const audits = (_data.audits || []).sort((a, b) => (b.scheduled_date || '').localeCompare(a.scheduled_date || ''));
    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <div style="font-size:14px;font-weight:700;color:#1F2937">All Audits</div>
        <button class="save-btn" style="font-size:11px;padding:6px 14px" onclick="window.CompliancePage.createAudit()">+ New Audit</button>
      </div>`;

    if (!audits.length) {
      html += `<div style="text-align:center;padding:40px;color:#9CA3AF">
        <div style="font-size:32px;margin-bottom:8px">\uD83D\uDD0D</div>
        <div style="font-size:13px;font-weight:600">No audits yet</div>
        <div style="font-size:11px;margin-top:4px">Create your first OEA/C-TPAT audit to get started</div>
      </div></div>`;
      return html;
    }

    html += `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="border-bottom:2px solid #E5E7EB">
        <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Audit</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:130px">Type</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:90px">Status</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:90px">Date</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:80px">Score</th>
        <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:80px">Findings</th>
        <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase;width:120px">Lead Auditor</th>
        <th style="width:60px"></th>
      </tr></thead><tbody>`;

    audits.forEach(a => {
      const at = AUDIT_TYPES[a.type] || AUDIT_TYPES.internal_audit;
      const as = AUDIT_STATUSES[a.status] || AUDIT_STATUSES.scheduled;
      const score = a.status === 'completed' ? _calcAuditScore(a) : null;
      const findings = (a.findings || []).length;
      const openF = (a.findings || []).filter(f => f.status === 'open' || f.status === 'in_progress').length;

      html += `<tr style="border-bottom:1px solid #F3F4F6;cursor:pointer" onclick="window.CompliancePage.openAudit('${a.id}')">
        <td style="padding:8px">
          <div style="font-weight:600;color:#1F2937">${_esc(a.name || 'Unnamed Audit')}</div>
          <div style="font-size:10px;color:#9CA3AF;margin-top:2px">${_esc(a.scope || '')}</div>
        </td>
        <td style="text-align:center"><span style="font-size:10px;padding:2px 8px;border-radius:4px;background:${at.color}15;color:${at.color};font-weight:600">${at.icon} ${at.label.split(' ')[0]}</span></td>
        <td style="text-align:center"><span style="font-size:10px;padding:2px 8px;border-radius:4px;font-weight:600;background:${as.bg};color:${as.color}">${as.label}</span></td>
        <td style="text-align:center;font-size:11px;color:#6B7280">${a.scheduled_date || a.start_date || ''}</td>
        <td style="text-align:center">${score !== null
          ? `<span style="font-weight:700;color:${score >= 80 ? '#16A34A' : score >= 60 ? '#D97706' : '#DC2626'}">${score}%</span>`
          : '<span style="color:#9CA3AF">\u2014</span>'}</td>
        <td style="text-align:center">
          ${findings ? `<span style="font-weight:600">${findings}</span>${openF ? ` <span style="font-size:9px;padding:1px 4px;border-radius:4px;background:#FEE2E2;color:#991B1B;font-weight:700">${openF} open</span>` : ''}` : '<span style="color:#9CA3AF">0</span>'}
        </td>
        <td style="font-size:11px;color:#6B7280">${_esc(a.lead_auditor || '')}</td>
        <td style="text-align:right">
          <button onclick="event.stopPropagation();window.CompliancePage.deleteAudit('${a.id}')" style="background:none;border:none;cursor:pointer;font-size:11px;color:#DC2626;padding:4px" title="Delete audit">x</button>
        </td>
      </tr>`;
    });

    html += `</tbody></table></div></div>`;
    return html;
  }

  // ─── Audit Detail View ────────────────────────────────────────────────
  function _renderAuditDetail() {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) { _auditView = 'list'; return _renderAuditDashboard() + _renderAuditList(); }

    const as = AUDIT_STATUSES[audit.status] || AUDIT_STATUSES.scheduled;
    const score = _calcAuditScore(audit);
    const allPeople = _employees.map(e => e.full_name).filter(Boolean);

    let html = '';

    // Back button + header
    html += `<div style="margin-bottom:16px">
      <button onclick="window.CompliancePage.backToAuditList()" style="background:none;border:none;cursor:pointer;font-size:12px;color:#2E75B6;font-weight:600;font-family:inherit;padding:0">\u2190 Back to Audits</button>
    </div>`;

    // Audit header card
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px;margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px">
        <div style="flex:1">
          <input type="text" value="${_esc(audit.name || '')}" placeholder="Audit name..." style="font-size:16px;font-weight:700;color:#1F2937;border:none;border-bottom:2px solid transparent;padding:4px 0;width:100%;font-family:inherit;background:transparent"
            onfocus="this.style.borderBottom='2px solid #2E75B6'" onblur="this.style.borderBottom='2px solid transparent'"
            onchange="window.CompliancePage.updateAudit('name', this.value)">
          <input type="text" value="${_esc(audit.scope || '')}" placeholder="Audit scope (e.g. Full OEA compliance review)..." style="font-size:12px;color:#6B7280;border:none;padding:2px 0;width:100%;font-family:inherit;background:transparent;margin-top:4px"
            onchange="window.CompliancePage.updateAudit('scope', this.value)">
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
          ${score !== null ? `<div style="font-size:24px;font-weight:800;color:${score >= 80 ? '#16A34A' : score >= 60 ? '#D97706' : '#DC2626'}">${score}%</div>` : ''}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px">
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Type</div>
          <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit;background:#fff"
            onchange="window.CompliancePage.updateAudit('type', this.value)">
            ${Object.entries(AUDIT_TYPES).map(([k, v]) => `<option value="${k}"${audit.type === k ? ' selected' : ''}>${v.icon} ${v.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Status</div>
          <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit;background:${as.bg};color:${as.color};font-weight:600"
            onchange="window.CompliancePage.updateAudit('status', this.value)">
            ${Object.entries(AUDIT_STATUSES).map(([k, v]) => `<option value="${k}"${audit.status === k ? ' selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Lead Auditor</div>
          <select style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit;background:#fff"
            onchange="window.CompliancePage.updateAudit('lead_auditor', this.value)">
            <option value="">\u2014 Select Auditor \u2014</option>
            ${allPeople.map(p => `<option value="${_esc(p)}"${audit.lead_auditor === p ? ' selected' : ''}>${p}</option>`).join('')}
            <option value="__custom__"${!allPeople.includes(audit.lead_auditor) && audit.lead_auditor ? ' selected' : ''}>Other (external)</option>
          </select>
          ${!allPeople.includes(audit.lead_auditor) && audit.lead_auditor ? `<input type="text" value="${_esc(audit.lead_auditor)}" style="margin-top:4px;padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit" placeholder="External auditor name" onchange="window.CompliancePage.updateAudit('lead_auditor', this.value)">` : ''}
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Audit Team</div>
          <input type="text" value="${_esc(audit.audit_team || '')}" placeholder="Team members..." style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateAudit('audit_team', this.value)">
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Scheduled Date</div>
          <input type="date" value="${audit.scheduled_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateAudit('scheduled_date', this.value)">
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Start Date</div>
          <input type="date" value="${audit.start_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateAudit('start_date', this.value)">
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">End Date</div>
          <input type="date" value="${audit.end_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateAudit('end_date', this.value)">
        </div>
        <div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Reference #</div>
          <input type="text" value="${_esc(audit.reference || '')}" placeholder="Audit reference number..." style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%;font-family:inherit"
            onchange="window.CompliancePage.updateAudit('reference', this.value)">
        </div>
      </div>
    </div>`;

    // Sub-tabs: Checklist | Findings | Summary
    html += `<div style="display:flex;gap:4px;margin-bottom:16px">`;
    const detailTabs = [
      { id: 'checklist', label: 'Audit Checklist', count: (audit.checklist || []).length },
      { id: 'findings', label: 'Findings & CAPAs', count: (audit.findings || []).length },
      { id: 'summary', label: 'Summary & Report' },
    ];
    detailTabs.forEach(t => {
      const active = _auditDetailTab === t.id;
      html += `<button onclick="window.CompliancePage.setAuditDetailTab('${t.id}')"
        style="padding:8px 16px;border:1px solid ${active ? '#2E75B6' : '#D1D5DB'};border-radius:8px;background:${active ? '#EFF6FF' : '#fff'};font-size:12px;font-weight:${active ? '700' : '500'};color:${active ? '#2E75B6' : '#6B7280'};cursor:pointer;font-family:inherit">
        ${t.label}${t.count !== undefined ? ` (${t.count})` : ''}</button>`;
    });
    html += `</div>`;

    if (_auditDetailTab === 'checklist') {
      html += _renderAuditChecklist(audit);
    } else if (_auditDetailTab === 'findings') {
      html += _renderAuditFindings(audit);
    } else {
      html += _renderAuditSummary(audit);
    }

    return html;
  }

  // ─── Audit Checklist ──────────────────────────────────────────────────
  function _renderAuditChecklist(audit) {
    const checklist = audit.checklist || [];

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <div style="font-size:13px;font-weight:700;color:#1F2937">OEA/C-TPAT Audit Checklist</div>
        <div style="display:flex;gap:8px">
          <button class="save-btn" style="font-size:10px;padding:4px 10px" onclick="window.CompliancePage.populateChecklist()">Populate from OEA Criteria</button>
          <button class="save-btn" style="font-size:10px;padding:4px 10px" onclick="window.CompliancePage.addChecklistItem()">+ Add Item</button>
        </div>
      </div>`;

    if (!checklist.length) {
      html += `<div style="text-align:center;padding:32px;color:#9CA3AF">
        <div style="font-size:13px;font-weight:600">No checklist items</div>
        <div style="font-size:11px;margin-top:4px">Click "Populate from OEA Criteria" to generate the full audit checklist</div>
      </div></div>`;
      return html;
    }

    // Score summary bar
    const pass = checklist.filter(c => c.result === 'pass').length;
    const fail = checklist.filter(c => c.result === 'fail').length;
    const obs = checklist.filter(c => c.result === 'observation').length;
    const na = checklist.filter(c => c.result === 'na').length;
    const notTested = checklist.filter(c => c.result === 'not_tested' || !c.result).length;
    const tested = checklist.length - na - notTested;
    const scorePct = tested > 0 ? Math.round(pass / tested * 100) : 0;

    html += `<div style="display:flex;gap:12px;margin-bottom:16px;padding:10px;background:#F9FAFB;border-radius:8px">
      <span style="font-size:11px"><span style="color:#166534;font-weight:700">${pass}</span> Pass</span>
      <span style="font-size:11px"><span style="color:#991B1B;font-weight:700">${fail}</span> Fail</span>
      <span style="font-size:11px"><span style="color:#854D0E;font-weight:700">${obs}</span> Observations</span>
      <span style="font-size:11px"><span style="color:#6B7280;font-weight:700">${na}</span> N/A</span>
      <span style="font-size:11px"><span style="color:#9CA3AF;font-weight:700">${notTested}</span> Not Tested</span>
      <span style="flex:1"></span>
      <span style="font-size:12px;font-weight:700;color:${scorePct >= 80 ? '#16A34A' : scorePct >= 60 ? '#D97706' : '#DC2626'}">Score: ${scorePct}%</span>
    </div>`;

    // Group by category
    const grouped = {};
    checklist.forEach((item, idx) => {
      const catId = item.category_id || 'general';
      if (!grouped[catId]) grouped[catId] = [];
      grouped[catId].push({ ...item, _idx: idx });
    });

    Object.entries(grouped).forEach(([catId, items]) => {
      const catDef = OEA_CATEGORIES.find(c => c.id === catId);
      const catLabel = catDef ? `${catDef.icon} ${catDef.name}` : 'General';
      const catPass = items.filter(i => i.result === 'pass').length;
      const catTotal = items.filter(i => i.result !== 'na' && i.result !== 'not_tested' && i.result).length;
      const catPct = catTotal ? Math.round(catPass / catTotal * 100) : 0;

      html += `<div style="margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:8px;padding:8px;background:#F9FAFB;border-radius:6px;margin-bottom:4px">
          <span style="font-size:12px;font-weight:700;color:#374151">${catLabel}</span>
          <span style="flex:1"></span>
          <span style="font-size:10px;font-weight:700;color:${catPct >= 80 ? '#16A34A' : catPct >= 60 ? '#D97706' : '#DC2626'}">${catPct}% (${catPass}/${catTotal})</span>
        </div>`;

      items.forEach(item => {
        const r = CHECKLIST_RESULTS[item.result] || CHECKLIST_RESULTS.not_tested;
        html += `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #F3F4F6">
          <select style="padding:2px 4px;font-size:10px;border:2px solid ${r.bg};border-radius:4px;background:${r.bg};color:${r.color};font-weight:600;cursor:pointer;font-family:inherit;min-width:90px"
            onchange="window.CompliancePage.updateChecklistItem(${item._idx}, 'result', this.value)">
            ${Object.entries(CHECKLIST_RESULTS).map(([k, v]) => `<option value="${k}"${item.result === k ? ' selected' : ''}>${v.icon} ${v.label}</option>`).join('')}
          </select>
          <div style="flex:1;font-size:11px;color:#1F2937">${_esc(item.item || '')}</div>
          <input type="text" value="${_esc(item.evidence || '')}" placeholder="Evidence..." style="font-size:10px;padding:2px 6px;border:1px solid #E5E7EB;border-radius:4px;width:150px;font-family:inherit"
            onchange="window.CompliancePage.updateChecklistItem(${item._idx}, 'evidence', this.value)">
          <input type="text" value="${_esc(item.notes || '')}" placeholder="Notes..." style="font-size:10px;padding:2px 6px;border:1px solid #E5E7EB;border-radius:4px;width:120px;font-family:inherit"
            onchange="window.CompliancePage.updateChecklistItem(${item._idx}, 'notes', this.value)">
          <button onclick="window.CompliancePage.removeChecklistItem(${item._idx})" style="background:none;border:none;cursor:pointer;font-size:11px;color:#DC2626;padding:2px" title="Remove">x</button>
        </div>`;
      });
      html += `</div>`;
    });

    html += `</div>`;
    return html;
  }

  // ─── Audit Findings & CAPAs ───────────────────────────────────────────
  function _renderAuditFindings(audit) {
    const findings = audit.findings || [];
    const allPeople = _employees.map(e => e.full_name).filter(Boolean);

    const filtered = _findingFilter === 'all' ? findings
      : findings.filter(f => f.status === _findingFilter);

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <div style="font-size:13px;font-weight:700;color:#1F2937">Findings & Corrective Actions (CAPA)</div>
        <button class="save-btn" style="font-size:10px;padding:4px 10px" onclick="window.CompliancePage.addFinding()">+ Add Finding</button>
      </div>`;

    // Finding stats
    const open = findings.filter(f => f.status === 'open').length;
    const inProg = findings.filter(f => f.status === 'in_progress').length;
    const closed = findings.filter(f => f.status === 'closed' || f.status === 'verified').length;
    const critical = findings.filter(f => f.severity === 'critical').length;
    const major = findings.filter(f => f.severity === 'major').length;

    html += `<div style="display:flex;gap:12px;margin-bottom:12px;padding:10px;background:#F9FAFB;border-radius:8px;flex-wrap:wrap">
      <span style="font-size:11px"><span style="color:#991B1B;font-weight:700">${open}</span> Open</span>
      <span style="font-size:11px"><span style="color:#854D0E;font-weight:700">${inProg}</span> In Progress</span>
      <span style="font-size:11px"><span style="color:#166534;font-weight:700">${closed}</span> Closed/Verified</span>
      <span style="font-size:11px;border-left:1px solid #D1D5DB;padding-left:12px"><span style="color:#7F1D1D;font-weight:700">${critical}</span> Critical</span>
      <span style="font-size:11px"><span style="color:#991B1B;font-weight:700">${major}</span> Major</span>
    </div>`;

    // Filter
    html += `<div style="display:flex;gap:4px;margin-bottom:12px">`;
    ['all', 'open', 'in_progress', 'closed'].forEach(f => {
      const cnt = f === 'all' ? findings.length : findings.filter(fi => fi.status === f).length;
      const label = f === 'all' ? 'All' : (FINDING_STATUSES[f] || {}).label || f;
      html += `<button onclick="window.CompliancePage.setFindingFilter('${f}')"
        style="padding:3px 10px;border-radius:6px;border:1px solid ${_findingFilter === f ? '#2E75B6' : '#D1D5DB'};background:${_findingFilter === f ? '#EFF6FF' : '#fff'};font-size:10px;font-weight:${_findingFilter === f ? '700' : '500'};color:${_findingFilter === f ? '#2E75B6' : '#6B7280'};cursor:pointer;font-family:inherit">${label} (${cnt})</button>`;
    });
    html += `</div>`;

    if (!filtered.length) {
      html += `<div style="text-align:center;padding:24px;color:#9CA3AF;font-size:12px">No findings match the current filter.</div></div>`;
      return html;
    }

    filtered.forEach(f => {
      const ri = findings.indexOf(f);
      const ft = FINDING_TYPES[f.type] || FINDING_TYPES.observation;
      const fs = FINDING_SEVERITIES[f.severity] || FINDING_SEVERITIES.minor;
      const fst = FINDING_STATUSES[f.status] || FINDING_STATUSES.open;
      const isOverdue = f.due_date && (f.status === 'open' || f.status === 'in_progress') && new Date(f.due_date) < new Date();

      html += `<div style="border:1px solid ${isOverdue ? '#FCA5A5' : '#E5E7EB'};border-radius:8px;padding:14px;margin-bottom:10px;background:${isOverdue ? '#FFF5F5' : '#fff'}">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
          <span style="font-size:11px;font-weight:700;color:#374151">F-${String(ri + 1).padStart(3, '0')}</span>
          <select style="padding:2px 6px;font-size:10px;border:1px solid ${ft.bg};border-radius:4px;background:${ft.bg};color:${ft.color};font-weight:600;cursor:pointer;font-family:inherit"
            onchange="window.CompliancePage.updateFinding(${ri}, 'type', this.value)">
            ${Object.entries(FINDING_TYPES).map(([k, v]) => `<option value="${k}"${f.type === k ? ' selected' : ''}>${v.label}</option>`).join('')}
          </select>
          <select style="padding:2px 6px;font-size:10px;border:1px solid ${fs.bg};border-radius:4px;background:${fs.bg};color:${fs.color};font-weight:600;cursor:pointer;font-family:inherit"
            onchange="window.CompliancePage.updateFinding(${ri}, 'severity', this.value)">
            ${Object.entries(FINDING_SEVERITIES).map(([k, v]) => `<option value="${k}"${f.severity === k ? ' selected' : ''}>${v.label}</option>`).join('')}
          </select>
          <select style="padding:2px 6px;font-size:10px;border:1px solid ${fst.bg};border-radius:4px;background:${fst.bg};color:${fst.color};font-weight:600;cursor:pointer;font-family:inherit"
            onchange="window.CompliancePage.updateFinding(${ri}, 'status', this.value)">
            ${Object.entries(FINDING_STATUSES).map(([k, v]) => `<option value="${k}"${f.status === k ? ' selected' : ''}>${v.label}</option>`).join('')}
          </select>
          <select style="padding:2px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;background:#fff"
            onchange="window.CompliancePage.updateFinding(${ri}, 'category_id', this.value)">
            <option value="">\u2014 Category \u2014</option>
            ${OEA_CATEGORIES.map(c => `<option value="${c.id}"${f.category_id === c.id ? ' selected' : ''}>${c.icon} ${c.name}</option>`).join('')}
          </select>
          ${isOverdue ? '<span style="font-size:9px;padding:2px 6px;border-radius:4px;background:#DC2626;color:#fff;font-weight:700">OVERDUE</span>' : ''}
          <span style="flex:1"></span>
          <button onclick="window.CompliancePage.removeFinding(${ri})" style="background:none;border:none;cursor:pointer;font-size:11px;color:#DC2626;font-weight:600" title="Remove finding">x</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Finding Description</div>
            <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
              onchange="window.CompliancePage.updateFinding(${ri}, 'description', this.value)">${_esc(f.description || '')}</textarea>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Root Cause Analysis</div>
            <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
              onchange="window.CompliancePage.updateFinding(${ri}, 'root_cause', this.value)">${_esc(f.root_cause || '')}</textarea>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Corrective Action Plan</div>
            <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
              onchange="window.CompliancePage.updateFinding(${ri}, 'corrective_action', this.value)">${_esc(f.corrective_action || '')}</textarea>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Preventive Action</div>
            <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
              onchange="window.CompliancePage.updateFinding(${ri}, 'preventive_action', this.value)">${_esc(f.preventive_action || '')}</textarea>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:8px;margin-top:8px">
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Responsible</div>
            <select style="padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit;background:#fff"
              onchange="window.CompliancePage.updateFinding(${ri}, 'responsible', this.value)">
              <option value="">\u2014 Assign \u2014</option>
              ${allPeople.map(p => `<option value="${_esc(p)}"${f.responsible === p ? ' selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Due Date</div>
            <input type="date" value="${f.due_date || ''}" style="padding:3px 6px;font-size:10px;border:1px solid ${isOverdue ? '#DC2626' : '#E5E7EB'};border-radius:4px;width:100%;font-family:inherit;${isOverdue ? 'background:#FEE2E2;color:#DC2626' : ''}"
              onchange="window.CompliancePage.updateFinding(${ri}, 'due_date', this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Closed Date</div>
            <input type="date" value="${f.closed_date || ''}" style="padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateFinding(${ri}, 'closed_date', this.value)">
          </div>
          <div>
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Evidence / Reference</div>
            <input type="text" value="${_esc(f.evidence || '')}" placeholder="Document ref..." style="padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateFinding(${ri}, 'evidence', this.value)">
          </div>
          <div style="grid-column:span 2">
            <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Verification Notes</div>
            <input type="text" value="${_esc(f.verification_notes || '')}" placeholder="How was closure verified..." style="padding:3px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
              onchange="window.CompliancePage.updateFinding(${ri}, 'verification_notes', this.value)">
          </div>
        </div>
      </div>`;
    });

    html += `</div>`;
    return html;
  }

  // ─── Audit Summary & Report ───────────────────────────────────────────
  function _renderAuditSummary(audit) {
    const checklist = audit.checklist || [];
    const findings = audit.findings || [];
    const pass = checklist.filter(c => c.result === 'pass').length;
    const fail = checklist.filter(c => c.result === 'fail').length;
    const obs = checklist.filter(c => c.result === 'observation').length;
    const na = checklist.filter(c => c.result === 'na').length;
    const notTested = checklist.filter(c => !c.result || c.result === 'not_tested').length;
    const tested = checklist.length - na - notTested;
    const score = tested > 0 ? Math.round(pass / tested * 100) : 0;

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="font-size:13px;font-weight:700;color:#1F2937;margin-bottom:16px">Audit Summary & Report</div>`;

    // Score card
    html += `<div style="display:grid;grid-template-columns:200px 1fr;gap:20px;margin-bottom:20px">
      <div style="text-align:center;padding:20px;background:${score >= 80 ? '#F0FDF4' : score >= 60 ? '#FEFCE8' : '#FEF2F2'};border-radius:10px">
        <div style="font-size:42px;font-weight:800;color:${score >= 80 ? '#16A34A' : score >= 60 ? '#D97706' : '#DC2626'}">${score}%</div>
        <div style="font-size:11px;font-weight:600;color:#6B7280;margin-top:4px">Overall Score</div>
        <div style="font-size:10px;color:#9CA3AF;margin-top:2px">${pass}/${tested} items passed</div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:8px">Results Breakdown</div>
        <div style="display:flex;gap:16px;margin-bottom:16px;flex-wrap:wrap">
          <div style="text-align:center"><div style="font-size:20px;font-weight:700;color:#166534">${pass}</div><div style="font-size:10px;color:#6B7280">Pass</div></div>
          <div style="text-align:center"><div style="font-size:20px;font-weight:700;color:#991B1B">${fail}</div><div style="font-size:10px;color:#6B7280">Fail</div></div>
          <div style="text-align:center"><div style="font-size:20px;font-weight:700;color:#854D0E">${obs}</div><div style="font-size:10px;color:#6B7280">Observations</div></div>
          <div style="text-align:center"><div style="font-size:20px;font-weight:700;color:#6B7280">${na}</div><div style="font-size:10px;color:#6B7280">N/A</div></div>
          <div style="text-align:center"><div style="font-size:20px;font-weight:700;color:#9CA3AF">${notTested}</div><div style="font-size:10px;color:#6B7280">Not Tested</div></div>
        </div>

        <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:8px">Score by Category</div>`;

    // Category breakdown
    const grouped = {};
    checklist.forEach(item => {
      const catId = item.category_id || 'general';
      if (!grouped[catId]) grouped[catId] = { pass: 0, tested: 0, total: 0 };
      grouped[catId].total++;
      if (item.result !== 'na' && item.result !== 'not_tested' && item.result) {
        grouped[catId].tested++;
        if (item.result === 'pass') grouped[catId].pass++;
      }
    });

    OEA_CATEGORIES.forEach(cat => {
      const g = grouped[cat.id];
      if (!g) return;
      const catPct = g.tested > 0 ? Math.round(g.pass / g.tested * 100) : 0;
      html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span style="font-size:12px;width:16px">${cat.icon}</span>
        <span style="font-size:10px;width:160px;color:#6B7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cat.name}</span>
        <div style="flex:1;background:#E5E7EB;border-radius:3px;height:6px;overflow:hidden">
          <div style="background:${catPct >= 80 ? '#16A34A' : catPct >= 60 ? '#D97706' : '#DC2626'};width:${catPct}%;height:100%"></div>
        </div>
        <span style="font-size:10px;font-weight:700;color:${catPct >= 80 ? '#16A34A' : catPct >= 60 ? '#D97706' : '#DC2626'};width:35px;text-align:right">${catPct}%</span>
      </div>`;
    });

    html += `</div></div>`;

    // Findings summary
    if (findings.length) {
      const ncCount = findings.filter(f => f.type === 'non_conformity').length;
      const obsCount = findings.filter(f => f.type === 'observation').length;
      const oppCount = findings.filter(f => f.type === 'opportunity').length;
      const strCount = findings.filter(f => f.type === 'strength').length;
      const openF = findings.filter(f => f.status === 'open' || f.status === 'in_progress').length;
      const closedF = findings.filter(f => f.status === 'closed' || f.status === 'verified').length;

      html += `<div style="margin-top:16px;padding-top:16px;border-top:1px solid #E5E7EB">
        <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:8px">Findings Summary</div>
        <div style="display:flex;gap:16px;flex-wrap:wrap">
          <div style="text-align:center"><div style="font-size:18px;font-weight:700;color:#991B1B">${ncCount}</div><div style="font-size:10px;color:#6B7280">Non-Conformities</div></div>
          <div style="text-align:center"><div style="font-size:18px;font-weight:700;color:#854D0E">${obsCount}</div><div style="font-size:10px;color:#6B7280">Observations</div></div>
          <div style="text-align:center"><div style="font-size:18px;font-weight:700;color:#1E40AF">${oppCount}</div><div style="font-size:10px;color:#6B7280">Opportunities</div></div>
          <div style="text-align:center"><div style="font-size:18px;font-weight:700;color:#166534">${strCount}</div><div style="font-size:10px;color:#6B7280">Strengths</div></div>
          <div style="border-left:1px solid #D1D5DB;padding-left:16px;text-align:center"><div style="font-size:18px;font-weight:700;color:#DC2626">${openF}</div><div style="font-size:10px;color:#6B7280">Open</div></div>
          <div style="text-align:center"><div style="font-size:18px;font-weight:700;color:#16A34A">${closedF}</div><div style="font-size:10px;color:#6B7280">Closed</div></div>
        </div>
      </div>`;
    }

    // Executive summary textarea
    html += `<div style="margin-top:16px;padding-top:16px;border-top:1px solid #E5E7EB">
      <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:8px">Executive Summary</div>
      <textarea rows="4" style="width:100%;font-size:12px;padding:8px;border:1px solid #E5E7EB;border-radius:6px;font-family:inherit;resize:vertical" placeholder="Write an executive summary of the audit findings, conclusions, and recommendations..."
        onchange="window.CompliancePage.updateAudit('summary', this.value)">${_esc(audit.summary || '')}</textarea>
    </div>`;

    // Recommendations
    html += `<div style="margin-top:12px">
      <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:8px">Recommendations</div>
      <textarea rows="3" style="width:100%;font-size:12px;padding:8px;border:1px solid #E5E7EB;border-radius:6px;font-family:inherit;resize:vertical" placeholder="Key recommendations for improving compliance posture..."
        onchange="window.CompliancePage.updateAudit('recommendations', this.value)">${_esc(audit.recommendations || '')}</textarea>
    </div>`;

    // Auditor sign-off
    html += `<div style="margin-top:16px;padding-top:16px;border-top:1px solid #E5E7EB;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
      <div>
        <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Auditor Signature</div>
        <input type="text" value="${_esc(audit.auditor_signature || '')}" placeholder="Auditor name" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
          onchange="window.CompliancePage.updateAudit('auditor_signature', this.value)">
      </div>
      <div>
        <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Management Approval</div>
        <input type="text" value="${_esc(audit.management_approval || '')}" placeholder="Manager name" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
          onchange="window.CompliancePage.updateAudit('management_approval', this.value)">
      </div>
      <div>
        <div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Report Date</div>
        <input type="date" value="${audit.report_date || ''}" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;width:100%;font-family:inherit"
          onchange="window.CompliancePage.updateAudit('report_date', this.value)">
      </div>
    </div>`;

    html += `</div>`;
    return html;
  }

  // ─── Audit Score Calculation ──────────────────────────────────────────
  function _calcAuditScore(audit) {
    const checklist = audit.checklist || [];
    if (!checklist.length) return null;
    const na = checklist.filter(c => c.result === 'na').length;
    const notTested = checklist.filter(c => !c.result || c.result === 'not_tested').length;
    const tested = checklist.length - na - notTested;
    if (!tested) return null;
    const pass = checklist.filter(c => c.result === 'pass').length;
    return Math.round(pass / tested * 100);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // ACTIONS — Procedures (existing)
  // ═══════════════════════════════════════════════════════════════════════

  function selectCategory(catId) {
    _selectedCategory = catId;
    _filter = 'all';
    _activeTab = 'procedures';
    render();
  }

  function setFilter(f) {
    _filter = f;
    render();
  }

  function updateProcedure(catId, idx, field, value) {
    if (!_data.categories[catId]) return;
    _data.categories[catId].procedures[idx][field] = value;
    _markDirty();
    if (field === 'status') render();
  }

  function addProcedure(catId) {
    if (!_data.categories[catId]) _data.categories[catId] = { procedures: [] };
    _data.categories[catId].procedures.push({
      name: '',
      description: '',
      required: false,
      status: 'non_compliant',
      responsible: '',
      last_review: '',
      next_review: '',
      evidence: '',
      notes: '',
    });
    _markDirty();
    render();
  }

  function removeProcedure(catId, idx) {
    _data.categories[catId].procedures.splice(idx, 1);
    _expandedProc = null;
    _markDirty();
    render();
  }

  function toggleProcedure(catId, idx) {
    const key = catId + ':' + idx;
    _expandedProc = _expandedProc === key ? null : key;
    render();
  }

  async function uploadDocument(catId, procIdx, lang) {
    try {
      const result = await API.uploadComplianceDoc(catId, procIdx, lang);
      if (!result.success) {
        if (result.error !== 'No file selected') window.App.showError(result.error);
        return;
      }
      const proc = _data.categories[catId].procedures[procIdx];
      const docKey = lang === 'en' ? 'doc_en' : 'doc_es';
      proc[docKey] = {
        path: result.path,
        original_name: result.original_name,
        size: result.size,
        upload_date: new Date().toISOString().split('T')[0],
        title: '',
        doc_description: '',
      };
      _markDirty();
      render();
      window.App.showToast(`${lang === 'en' ? 'English' : 'Spanish'} document uploaded`);
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function openDocument(path) {
    try {
      const result = await API.openComplianceDoc(path);
      if (!result.success) window.App.showError(result.error);
    } catch (e) {
      window.App.showError('Failed to open document: ' + e.message);
    }
  }

  function removeDocument(catId, procIdx, lang) {
    const proc = _data.categories[catId].procedures[procIdx];
    const docKey = lang === 'en' ? 'doc_en' : 'doc_es';
    proc[docKey] = null;
    _markDirty();
    render();
  }

  function updateDocField(catId, procIdx, lang, field, value) {
    const proc = _data.categories[catId].procedures[procIdx];
    const docKey = lang === 'en' ? 'doc_en' : 'doc_es';
    if (!proc[docKey]) return;
    proc[docKey][field] = value;
    _markDirty();
  }

  // ═══════════════════════════════════════════════════════════════════════
  // ACTIONS — Audits
  // ═══════════════════════════════════════════════════════════════════════

  function switchTab(tab) {
    _activeTab = tab;
    if (tab === 'audits') {
      _auditView = 'list';
      _selectedAudit = null;
    }
    render();
  }

  function createAudit() {
    if (!_data.audits) _data.audits = [];
    const id = 'audit_' + Date.now();
    const today = new Date().toISOString().split('T')[0];
    _data.audits.push({
      id,
      name: '',
      type: 'internal_self',
      status: 'scheduled',
      scope: 'Full OEA/C-TPAT compliance review',
      lead_auditor: '',
      audit_team: '',
      scheduled_date: today,
      start_date: '',
      end_date: '',
      reference: '',
      scope_categories: OEA_CATEGORIES.map(c => c.id),
      checklist: [],
      findings: [],
      summary: '',
      recommendations: '',
      auditor_signature: '',
      management_approval: '',
      report_date: '',
    });
    _selectedAudit = id;
    _auditView = 'detail';
    _auditDetailTab = 'checklist';
    _markDirty();
    render();
  }

  function deleteAudit(id) {
    if (!_data.audits) return;
    const idx = _data.audits.findIndex(a => a.id === id);
    if (idx === -1) return;
    _data.audits.splice(idx, 1);
    if (_selectedAudit === id) {
      _selectedAudit = null;
      _auditView = 'list';
    }
    _markDirty();
    render();
  }

  function openAudit(id) {
    _selectedAudit = id;
    _auditView = 'detail';
    _auditDetailTab = 'checklist';
    render();
  }

  function backToAuditList() {
    _selectedAudit = null;
    _auditView = 'list';
    render();
  }

  function setAuditDetailTab(tab) {
    _auditDetailTab = tab;
    render();
  }

  function updateAudit(field, value) {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) return;
    audit[field] = value;
    _markDirty();
    if (field === 'status' || field === 'type') render();
  }

  // ─── Checklist Actions ────────────────────────────────────────────────

  function populateChecklist() {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) return;
    const scopeCats = audit.scope_categories || OEA_CATEGORIES.map(c => c.id);
    const existing = new Set((audit.checklist || []).map(c => c.category_id + '|' + c.item));

    OEA_CATEGORIES.filter(c => scopeCats.includes(c.id)).forEach(cat => {
      (cat.checklist || []).forEach(item => {
        const key = cat.id + '|' + item;
        if (!existing.has(key)) {
          audit.checklist.push({
            category_id: cat.id,
            item,
            result: 'not_tested',
            evidence: '',
            notes: '',
          });
        }
      });
    });
    _markDirty();
    render();
  }

  function addChecklistItem() {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) return;
    if (!audit.checklist) audit.checklist = [];
    audit.checklist.push({
      category_id: OEA_CATEGORIES[0].id,
      item: '',
      result: 'not_tested',
      evidence: '',
      notes: '',
    });
    _markDirty();
    render();
  }

  function updateChecklistItem(idx, field, value) {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit || !audit.checklist[idx]) return;
    audit.checklist[idx][field] = value;
    _markDirty();
    if (field === 'result') render();
  }

  function removeChecklistItem(idx) {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) return;
    audit.checklist.splice(idx, 1);
    _markDirty();
    render();
  }

  // ─── Finding Actions ──────────────────────────────────────────────────

  function addFinding() {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) return;
    if (!audit.findings) audit.findings = [];
    audit.findings.push({
      type: 'non_conformity',
      severity: 'major',
      category_id: '',
      description: '',
      root_cause: '',
      corrective_action: '',
      preventive_action: '',
      responsible: '',
      due_date: '',
      status: 'open',
      closed_date: '',
      evidence: '',
      verification_notes: '',
    });
    _markDirty();
    render();
  }

  function updateFinding(idx, field, value) {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit || !audit.findings[idx]) return;
    audit.findings[idx][field] = value;
    _markDirty();
    if (field === 'status' || field === 'type' || field === 'severity') render();
  }

  function removeFinding(idx) {
    const audit = (_data.audits || []).find(a => a.id === _selectedAudit);
    if (!audit) return;
    audit.findings.splice(idx, 1);
    _markDirty();
    render();
  }

  function setFindingFilter(f) {
    _findingFilter = f;
    render();
  }

  // ─── Helpers ───────────────────────────────────────────────────────────
  function _esc(str) {
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _markDirty() {
    _dirty = true;
    _updateSaveBtn();
  }

  function _updateSaveBtn() {
    const btn = document.getElementById('complianceSaveBtn');
    if (btn) {
      btn.disabled = !_dirty;
      btn.textContent = _dirty ? 'Save Changes' : 'Saved';
    }
  }

  async function save() {
    window.App.showSpinner();
    try {
      const result = await API.saveCompliance(_data);
      if (result.success) {
        _dirty = false;
        _updateSaveBtn();
        window.App.showToast('Compliance data saved');
      } else {
        window.App.showError(result.error || 'Save failed');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // OSHA COMPLIANCE TAB
  // ═══════════════════════════════════════════════════════════════════════

  const OSHA_CATEGORIES = [
    {
      id: 'osha_general', name: 'General Duty & Recordkeeping', icon: '📋', color: '#2E75B6',
      items: [
        { name: 'OSHA 300 Log — Log of Work-Related Injuries and Illnesses', required: true },
        { name: 'OSHA 300A — Summary of Work-Related Injuries (annual posting)', required: true },
        { name: 'OSHA 301 — Injury and Illness Incident Report', required: true },
        { name: 'Written Safety and Health Policy', required: true },
        { name: 'OSHA Poster (Job Safety and Health — It\'s the Law)', required: true },
        { name: 'Workplace Injury/Illness Reporting Procedures', required: true },
        { name: 'Annual OSHA 300A Summary Posting (Feb 1 – Apr 30)', required: true },
        { name: 'Electronic Submission of Injury Data (OSHA ITA Portal)', required: true },
      ],
    },
    {
      id: 'osha_hazcom', name: 'Hazard Communication (HazCom / GHS)', icon: '☠️', color: '#DC2626',
      items: [
        { name: 'Written Hazard Communication Program', required: true },
        { name: 'Safety Data Sheets (SDS) for all hazardous chemicals', required: true },
        { name: 'SDS Accessibility Plan (physical + electronic)', required: true },
        { name: 'Chemical Inventory List', required: true },
        { name: 'GHS-Compliant Container Labels', required: true },
        { name: 'HazCom Employee Training Records', required: true },
        { name: 'Contractor Notification of Chemical Hazards', required: false },
      ],
    },
    {
      id: 'osha_ppe', name: 'Personal Protective Equipment (PPE)', icon: '🦺', color: '#D97706',
      items: [
        { name: 'PPE Hazard Assessment (written certification)', required: true },
        { name: 'PPE Selection Documentation', required: true },
        { name: 'PPE Training Records (initial + refresher)', required: true },
        { name: 'PPE Inspection & Maintenance Log', required: true },
        { name: 'Respiratory Protection Program (if respirators used)', required: false },
        { name: 'Hearing Conservation Program (if noise > 85 dBA)', required: false },
      ],
    },
    {
      id: 'osha_emergency', name: 'Emergency Action & Fire Prevention', icon: '🔥', color: '#EF4444',
      items: [
        { name: 'Written Emergency Action Plan (EAP)', required: true },
        { name: 'Fire Prevention Plan', required: true },
        { name: 'Evacuation Routes & Maps (posted)', required: true },
        { name: 'Emergency Drill Records (fire, severe weather, spill)', required: true },
        { name: 'Fire Extinguisher Inspection Records (monthly + annual)', required: true },
        { name: 'Emergency Contact List & Chain of Command', required: true },
        { name: 'First Aid Kit Inspection Records', required: true },
        { name: 'AED Maintenance Records (if applicable)', required: false },
      ],
    },
    {
      id: 'osha_forklift', name: 'Powered Industrial Trucks (Forklifts)', icon: '🏗️', color: '#7C3AED',
      items: [
        { name: 'Forklift Operator Certification Records', required: true },
        { name: 'Operator Training Program (classroom + practical + evaluation)', required: true },
        { name: 'Refresher Training Records (every 3 years)', required: true },
        { name: 'Daily Pre-Shift Forklift Inspection Checklists', required: true },
        { name: 'Forklift Maintenance & Repair Log', required: true },
        { name: 'Pedestrian Safety Plan for Forklift Areas', required: true },
        { name: 'Load Capacity Charts (posted on each unit)', required: true },
      ],
    },
    {
      id: 'osha_lockout', name: 'Lockout/Tagout (LOTO)', icon: '🔒', color: '#059669',
      items: [
        { name: 'Written Lockout/Tagout Program', required: true },
        { name: 'Machine-Specific LOTO Procedures', required: true },
        { name: 'LOTO Training Records (authorized + affected employees)', required: true },
        { name: 'Annual LOTO Procedure Audit/Inspection Records', required: true },
        { name: 'LOTO Device Inventory', required: false },
      ],
    },
    {
      id: 'osha_electrical', name: 'Electrical Safety', icon: '⚡', color: '#0891B2',
      items: [
        { name: 'Electrical Safety Program', required: true },
        { name: 'Arc Flash Hazard Analysis', required: true },
        { name: 'Electrical Panel Labeling (circuit directory)', required: true },
        { name: 'GFI Protection Records (for wet/damp locations)', required: true },
        { name: 'Qualified Electrical Worker Training Records', required: true },
        { name: 'Electrical Equipment Inspection Log', required: false },
      ],
    },
    {
      id: 'osha_walking', name: 'Walking/Working Surfaces & Fall Protection', icon: '🪜', color: '#EA580C',
      items: [
        { name: 'Fall Protection Plan (for work at 4+ feet)', required: true },
        { name: 'Ladder Safety Program & Inspection Records', required: true },
        { name: 'Guardrail / Railing Inspection Records', required: true },
        { name: 'Loading Dock Safety Procedures', required: true },
        { name: 'Housekeeping & Aisle Maintenance Program', required: true },
        { name: 'Floor Opening & Hole Protection Plan', required: false },
        { name: 'Fall Protection Training Records', required: true },
      ],
    },
    {
      id: 'osha_ergonomics', name: 'Ergonomics & Material Handling', icon: '📦', color: '#16A34A',
      items: [
        { name: 'Ergonomic Assessment Program', required: false },
        { name: 'Manual Lifting Guidelines & Training Records', required: true },
        { name: 'Repetitive Motion Injury Prevention Plan', required: false },
        { name: 'Material Handling Equipment Training Records', required: true },
        { name: 'Workstation Assessment Records', required: false },
      ],
    },
    {
      id: 'osha_fleet', name: 'Fleet & Vehicle Safety', icon: '🚛', color: '#1B3A5C',
      items: [
        { name: 'Fleet Safety Program', required: true },
        { name: 'Driver Qualification Files (DOT requirements)', required: true },
        { name: 'Vehicle Pre-Trip / Post-Trip Inspection Records', required: true },
        { name: 'Driver Training & Certification Records', required: true },
        { name: 'Accident/Incident Investigation Reports', required: true },
        { name: 'Hours of Service (HOS) Compliance Records', required: true },
        { name: 'Drug & Alcohol Testing Program (DOT)', required: true },
        { name: 'Vehicle Maintenance & Repair Records', required: true },
      ],
    },
    {
      id: 'osha_training', name: 'Training & Documentation', icon: '🎓', color: '#4F46E5',
      items: [
        { name: 'New Employee Safety Orientation Records', required: true },
        { name: 'Job-Specific Safety Training Records', required: true },
        { name: 'Annual Safety Training Calendar', required: true },
        { name: 'Toolbox Talk / Safety Meeting Records', required: true },
        { name: 'Supervisor Safety Training Records', required: true },
        { name: 'Multi-Language Training Materials (if applicable)', required: false },
        { name: 'Training Effectiveness Evaluation Records', required: false },
      ],
    },
    {
      id: 'osha_medical', name: 'Medical & Health Programs', icon: '🏥', color: '#DB2777',
      items: [
        { name: 'Bloodborne Pathogen Exposure Control Plan', required: true },
        { name: 'First Aid/CPR Trained Personnel List', required: true },
        { name: 'Medical Surveillance Records (if required)', required: false },
        { name: 'Workplace Violence Prevention Program', required: false },
        { name: 'Heat Illness Prevention Plan', required: true },
        { name: 'COVID-19 / Infectious Disease Response Plan', required: false },
      ],
    },
  ];

  function _renderOsha() {
    const oshaData = _data.osha || {};
    let html = '';

    // Overview KPIs
    let totalItems = 0, completed = 0, inProgress = 0, notStarted = 0;
    OSHA_CATEGORIES.forEach(cat => {
      cat.items.forEach((item, idx) => {
        totalItems++;
        const status = (oshaData[cat.id] || {})[idx]?.status || 'not_started';
        if (status === 'compliant') completed++;
        else if (status === 'in_progress') inProgress++;
        else notStarted++;
      });
    });
    const pctComplete = totalItems ? Math.round(completed / totalItems * 100) : 0;

    html += `<div class="kpi-row">
      <div class="kpi-card green">
        <div class="kpi-label">Compliant</div>
        <div class="kpi-value">${completed} / ${totalItems}</div>
        <div class="kpi-sub">${pctComplete}% complete</div>
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">In Progress</div>
        <div class="kpi-value">${inProgress}</div>
      </div>
      <div class="kpi-card red">
        <div class="kpi-label">Not Started</div>
        <div class="kpi-value">${notStarted}</div>
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">Categories</div>
        <div class="kpi-value">${OSHA_CATEGORIES.length}</div>
        <div class="kpi-sub">OSHA regulatory areas</div>
      </div>
    </div>`;

    // Categories
    OSHA_CATEGORIES.forEach(cat => {
      const catData = oshaData[cat.id] || {};
      const catTotal = cat.items.length;
      const catComplete = cat.items.filter((_, i) => (catData[i]?.status || '') === 'compliant').length;
      const catPct = catTotal ? Math.round(catComplete / catTotal * 100) : 0;

      html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-left:4px solid ${cat.color};margin-bottom:16px">`;
      html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:20px">${cat.icon}</span>
          <span style="font-size:14px;font-weight:700;color:#1E293B">${cat.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:120px;background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden">
            <div style="width:${catPct}%;height:100%;background:${cat.color};border-radius:6px"></div>
          </div>
          <span style="font-size:12px;font-weight:700;color:${cat.color}">${catPct}%</span>
          <span style="font-size:10px;color:#6B7280">${catComplete}/${catTotal}</span>
        </div>
      </div>`;

      // Items table
      html += `<table style="width:100%;border-collapse:collapse">`;
      cat.items.forEach((item, idx) => {
        const itemData = catData[idx] || {};
        const status = itemData.status || 'not_started';
        const docs = itemData.documents || [];
        const notes = itemData.notes || '';
        const stColors = { compliant: '#16A34A', in_progress: '#D97706', not_started: '#9CA3AF', non_compliant: '#DC2626' };
        const stLabels = { compliant: 'Compliant', in_progress: 'In Progress', not_started: 'Not Started', non_compliant: 'Non-Compliant' };
        const stBgs = { compliant: '#DCFCE7', in_progress: '#FEF3C7', not_started: '#F3F4F6', non_compliant: '#FEE2E2' };

        html += `<tr style="border-top:1px solid #F3F4F6">
          <td style="padding:10px 8px;width:40%">
            <div style="font-size:12px;font-weight:600;color:#1E293B">${item.name}</div>
            ${item.required ? '<span style="font-size:9px;color:#DC2626;font-weight:600;text-transform:uppercase">Required</span>' : '<span style="font-size:9px;color:#6B7280">Recommended</span>'}
          </td>
          <td style="padding:10px 4px;width:150px">
            <select onchange="window.CompliancePage.updateOshaItem('${cat.id}',${idx},'status',this.value)"
              style="padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px;font-weight:600;color:${stColors[status]};background:${stBgs[status]};cursor:pointer">
              <option value="not_started" ${status === 'not_started' ? 'selected' : ''}>Not Started</option>
              <option value="in_progress" ${status === 'in_progress' ? 'selected' : ''}>In Progress</option>
              <option value="compliant" ${status === 'compliant' ? 'selected' : ''}>Compliant</option>
              <option value="non_compliant" ${status === 'non_compliant' ? 'selected' : ''}>Non-Compliant</option>
            </select>
          </td>
          <td style="padding:10px 4px;width:200px">
            <input type="text" value="${notes.replace(/"/g, '&quot;')}" placeholder="Notes..."
              onchange="window.CompliancePage.updateOshaItem('${cat.id}',${idx},'notes',this.value)"
              style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px">
          </td>
          <td style="padding:10px 4px;text-align:right">
            <div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">
              <button onclick="window.CompliancePage.uploadOshaDoc('${cat.id}',${idx})"
                style="padding:4px 10px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Upload</button>
              <span style="font-size:10px;color:#6B7280">${docs.length} file${docs.length !== 1 ? 's' : ''}</span>
            </div>`;

        // Document list
        if (docs.length > 0) {
          html += `<div style="margin-top:6px">`;
          docs.forEach((d, di) => {
            html += `<div style="display:flex;align-items:center;gap:4px;font-size:10px;padding:2px 0">
              <span style="color:#2563EB;cursor:pointer;text-decoration:underline;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                onclick="window.CompliancePage.openOshaDoc('${cat.id}',${idx},${di})">${d.name}</span>
              <button onclick="window.CompliancePage.deleteOshaDoc('${cat.id}',${idx},${di})"
                style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px;font-weight:700;padding:0 4px" title="Delete">✕</button>
            </div>`;
          });
          html += `</div>`;
        }

        html += `</td></tr>`;
      });
      html += `</table></div>`;
    });

    return html;
  }

  function updateOshaItem(catId, idx, field, value) {
    if (!_data.osha) _data.osha = {};
    if (!_data.osha[catId]) _data.osha[catId] = {};
    if (!_data.osha[catId][idx]) _data.osha[catId][idx] = {};
    _data.osha[catId][idx][field] = value;
    _dirty = true;
    render();
  }

  async function uploadOshaDoc(catId, idx) {
    try {
      const result = await API.uploadComplianceDoc(catId, idx, 'osha');
      if (!result.success) { if (result.error !== 'No file selected') window.App.showError(result.error); return; }
      if (!_data.osha) _data.osha = {};
      if (!_data.osha[catId]) _data.osha[catId] = {};
      if (!_data.osha[catId][idx]) _data.osha[catId][idx] = {};
      if (!_data.osha[catId][idx].documents) _data.osha[catId][idx].documents = [];
      _data.osha[catId][idx].documents.push({ name: result.original_name, path: result.path });
      _dirty = true;
      window.App.showToast('Document uploaded');
      render();
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  function openOshaDoc(catId, idx, docIdx) {
    const doc = ((_data.osha || {})[catId] || {})[idx]?.documents?.[docIdx];
    if (doc && doc.path) API.openComplianceDoc(doc.path);
  }

  async function deleteOshaDoc(catId, idx, docIdx) {
    const doc = ((_data.osha || {})[catId] || {})[idx]?.documents?.[docIdx];
    if (!doc) return;
    if (!confirm(`Delete "${doc.name}"?`)) return;
    try {
      if (doc.path) await API.deleteComplianceDoc(doc.path);
      _data.osha[catId][idx].documents.splice(docIdx, 1);
      _dirty = true;
      window.App.showToast('Document deleted');
      render();
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // FDA COMPLIANCE TAB
  // ═══════════════════════════════════════════════════════════════════════

  const FDA_CATEGORIES = [
    {
      id: 'fda_facility', name: 'Facility Registration & Renewal', icon: '🏭', color: '#2E75B6',
      items: [
        { name: 'FDA Facility Registration (Form FDA 2541)', required: true },
        { name: 'Biennial Registration Renewal (Oct 1 – Dec 31, even years)', required: true },
        { name: 'Unique Facility Identifier (UFI) / DUNS Number', required: true },
        { name: 'Registration Confirmation Receipt', required: true },
        { name: 'Registered Agent Designation (for foreign facilities)', required: false },
        { name: 'U.S. Agent Agreement Letter (if applicable)', required: false },
      ],
    },
    {
      id: 'fda_prior_notice', name: 'Prior Notice of Imported Food', icon: '📋', color: '#DC2626',
      items: [
        { name: 'Prior Notice Filing Procedures (FDA PNSI)', required: true },
        { name: 'Prior Notice Confirmation Records', required: true },
        { name: 'Automated Broker Interface (ABI) Filing Records', required: true },
        { name: 'FDA Prior Notice System Interface (PNSI) Access', required: true },
        { name: 'Prior Notice Timing Compliance (mode-specific deadlines)', required: true },
        { name: 'Refusal/Hold/Detention Records & Responses', required: true },
        { name: 'Article Description Accuracy Verification', required: true },
      ],
    },
    {
      id: 'fda_fsvp', name: 'Foreign Supplier Verification Program (FSVP)', icon: '🌐', color: '#059669',
      items: [
        { name: 'Written FSVP Plan for Each Imported Food', required: true },
        { name: 'Hazard Analysis per Food/Supplier', required: true },
        { name: 'Supplier Evaluation Records', required: true },
        { name: 'Supplier Verification Activity Records', required: true },
        { name: 'Corrective Action Records (non-compliant suppliers)', required: true },
        { name: 'Qualified Individual Designation', required: true },
        { name: 'FSVP Importer Identification at Entry', required: true },
        { name: 'Annual Supplier Re-evaluation Records', required: true },
      ],
    },
    {
      id: 'fda_fsma', name: 'FSMA Preventive Controls', icon: '🛡️', color: '#7C3AED',
      items: [
        { name: 'Written Food Safety Plan', required: true },
        { name: 'Hazard Analysis (biological, chemical, physical)', required: true },
        { name: 'Preventive Controls Documentation', required: true },
        { name: 'Monitoring Procedures & Records', required: true },
        { name: 'Corrective Actions & Corrections Records', required: true },
        { name: 'Verification Activities Records', required: true },
        { name: 'Recall Plan', required: true },
        { name: 'Supply-Chain Program (if applicable)', required: false },
        { name: 'Preventive Controls Qualified Individual (PCQI) Certificate', required: true },
        { name: 'Food Safety Plan Reanalysis Records (every 3 years)', required: true },
      ],
    },
    {
      id: 'fda_sanitary_transport', name: 'Sanitary Transportation (FSMA 204)', icon: '🚛', color: '#D97706',
      items: [
        { name: 'Written Sanitary Transportation Procedures', required: true },
        { name: 'Vehicle & Equipment Cleanliness Inspection Records', required: true },
        { name: 'Temperature Control During Transport Records', required: true },
        { name: 'Bulk Vehicle Previous Cargo Documentation', required: true },
        { name: 'Shipper/Carrier/Receiver Responsibility Agreements', required: true },
        { name: 'Employee Training Records (sanitary transport)', required: true },
        { name: 'Cross-Contamination Prevention Procedures', required: true },
        { name: 'Corrective Action Records (transport violations)', required: true },
      ],
    },
    {
      id: 'fda_traceability', name: 'Food Traceability (FSMA Rule 204)', icon: '🔍', color: '#0891B2',
      items: [
        { name: 'Traceability Plan (for foods on FDA Food Traceability List)', required: true },
        { name: 'Key Data Elements (KDEs) at Critical Tracking Events (CTEs)', required: true },
        { name: 'Traceability Lot Code Assignment Records', required: true },
        { name: 'Receiving Records (lot codes, source, date)', required: true },
        { name: 'Shipping Records (lot codes, destination, date)', required: true },
        { name: 'Transformation Records (if applicable)', required: false },
        { name: 'Electronic Sortable Spreadsheet Capability', required: true },
        { name: 'Records Retention (minimum 2 years)', required: true },
      ],
    },
    {
      id: 'fda_labeling', name: 'Labeling & Packaging Compliance', icon: '🏷️', color: '#EA580C',
      items: [
        { name: 'Nutrition Facts Panel Compliance (21 CFR 101)', required: true },
        { name: 'Ingredient List Compliance', required: true },
        { name: 'Allergen Labeling (FALCPA / FASTER Act)', required: true },
        { name: 'Country of Origin Labeling', required: true },
        { name: 'Net Weight / Quantity Statement', required: true },
        { name: 'Manufacturer/Distributor Name & Address', required: true },
        { name: 'Dietary Supplement Labeling (if applicable)', required: false },
        { name: 'Label Review & Approval Records', required: true },
        { name: 'Foreign Language Labeling Requirements (if bilingual)', required: false },
      ],
    },
    {
      id: 'fda_import_export', name: 'Import/Export & Customs', icon: '🚢', color: '#4F46E5',
      items: [
        { name: 'FDA Import Alert Monitoring', required: true },
        { name: 'Detention Without Physical Examination (DWPE) Response Plan', required: true },
        { name: 'Import Refusal Records & Corrective Actions', required: true },
        { name: 'Entry Bond Documentation', required: true },
        { name: 'Customs Broker Authorization Records', required: true },
        { name: 'FDA Voluntary Qualified Importer Program (VQIP) Status', required: false },
        { name: 'Third-Party Audit Certification (for VQIP)', required: false },
        { name: 'Country-Specific Import Requirements Tracking', required: true },
      ],
    },
    {
      id: 'fda_recalls', name: 'Recall & Market Withdrawal', icon: '⚠️', color: '#DC2626',
      items: [
        { name: 'Written Recall Plan & Procedures', required: true },
        { name: 'Recall Team Designation & Contact List', required: true },
        { name: 'Mock Recall Exercise Records (annual)', required: true },
        { name: 'Distribution Records for Traceability', required: true },
        { name: 'FDA Reportable Food Registry (RFR) Procedures', required: true },
        { name: 'Consumer Complaint Handling Procedures', required: true },
        { name: 'Recall Effectiveness Check Records', required: false },
        { name: 'Post-Recall Corrective Action Records', required: true },
      ],
    },
    {
      id: 'fda_cgmp', name: 'Current Good Manufacturing Practice (cGMP)', icon: '🔬', color: '#16A34A',
      items: [
        { name: 'Personnel Hygiene Program (21 CFR 110)', required: true },
        { name: 'Employee Health & Illness Reporting Policy', required: true },
        { name: 'Pest Control Program & Records', required: true },
        { name: 'Sanitation Standard Operating Procedures (SSOPs)', required: true },
        { name: 'Equipment Maintenance & Calibration Records', required: true },
        { name: 'Water Quality Testing Records', required: true },
        { name: 'Allergen Control Program', required: true },
        { name: 'Chemical Control Program (cleaning agents, lubricants)', required: true },
        { name: 'Warehouse Temperature & Humidity Monitoring Records', required: true },
        { name: 'Glass & Brittle Plastic Control Policy', required: false },
      ],
    },
    {
      id: 'fda_training', name: 'Training & Qualified Individuals', icon: '🎓', color: '#DB2777',
      items: [
        { name: 'PCQI (Preventive Controls Qualified Individual) Certificate', required: true },
        { name: 'FSVP Qualified Individual Training Records', required: true },
        { name: 'Food Defense Qualified Individual Designation', required: true },
        { name: 'Employee Food Safety Training Records', required: true },
        { name: 'GMP / Hygiene Training Records', required: true },
        { name: 'Allergen Awareness Training Records', required: true },
        { name: 'HACCP Training Records (if applicable)', required: false },
        { name: 'Training Effectiveness Assessment Records', required: false },
      ],
    },
    {
      id: 'fda_food_defense', name: 'Intentional Adulteration / Food Defense', icon: '🔒', color: '#1B3A5C',
      items: [
        { name: 'Written Food Defense Plan (IA Rule)', required: true },
        { name: 'Vulnerability Assessment', required: true },
        { name: 'Mitigation Strategies for Actionable Process Steps', required: true },
        { name: 'Monitoring Procedures for Mitigation Strategies', required: true },
        { name: 'Corrective Action Procedures', required: true },
        { name: 'Verification Activities Records', required: true },
        { name: 'Food Defense Plan Reanalysis (every 3 years)', required: true },
        { name: 'Food Defense Qualified Individual Designation', required: true },
      ],
    },
  ];

  function _renderFda() {
    const fdaData = _data.fda || {};
    let html = '';

    // Overview KPIs
    let totalItems = 0, completed = 0, inProgress = 0, notStarted = 0;
    FDA_CATEGORIES.forEach(cat => {
      cat.items.forEach((item, idx) => {
        totalItems++;
        const status = (fdaData[cat.id] || {})[idx]?.status || 'not_started';
        if (status === 'compliant') completed++;
        else if (status === 'in_progress') inProgress++;
        else notStarted++;
      });
    });
    const pctComplete = totalItems ? Math.round(completed / totalItems * 100) : 0;

    html += `<div class="kpi-row">
      <div class="kpi-card green">
        <div class="kpi-label">Compliant</div>
        <div class="kpi-value">${completed} / ${totalItems}</div>
        <div class="kpi-sub">${pctComplete}% complete</div>
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">In Progress</div>
        <div class="kpi-value">${inProgress}</div>
      </div>
      <div class="kpi-card red">
        <div class="kpi-label">Not Started</div>
        <div class="kpi-value">${notStarted}</div>
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">Categories</div>
        <div class="kpi-value">${FDA_CATEGORIES.length}</div>
        <div class="kpi-sub">FDA regulatory areas</div>
      </div>
    </div>`;

    // Categories
    FDA_CATEGORIES.forEach(cat => {
      const catData = fdaData[cat.id] || {};
      const catTotal = cat.items.length;
      const catComplete = cat.items.filter((_, i) => (catData[i]?.status || '') === 'compliant').length;
      const catPct = catTotal ? Math.round(catComplete / catTotal * 100) : 0;

      html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-left:4px solid ${cat.color};margin-bottom:16px">`;
      html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:20px">${cat.icon}</span>
          <span style="font-size:14px;font-weight:700;color:#1E293B">${cat.name}</span>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:120px;background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden">
            <div style="width:${catPct}%;height:100%;background:${cat.color};border-radius:6px"></div>
          </div>
          <span style="font-size:12px;font-weight:700;color:${cat.color}">${catPct}%</span>
          <span style="font-size:10px;color:#6B7280">${catComplete}/${catTotal}</span>
        </div>
      </div>`;

      html += `<table style="width:100%;border-collapse:collapse">`;
      cat.items.forEach((item, idx) => {
        const itemData = catData[idx] || {};
        const status = itemData.status || 'not_started';
        const docs = itemData.documents || [];
        const notes = itemData.notes || '';
        const stColors = { compliant: '#16A34A', in_progress: '#D97706', not_started: '#9CA3AF', non_compliant: '#DC2626' };
        const stBgs = { compliant: '#DCFCE7', in_progress: '#FEF3C7', not_started: '#F3F4F6', non_compliant: '#FEE2E2' };

        html += `<tr style="border-top:1px solid #F3F4F6">
          <td style="padding:10px 8px;width:40%">
            <div style="font-size:12px;font-weight:600;color:#1E293B">${item.name}</div>
            ${item.required ? '<span style="font-size:9px;color:#DC2626;font-weight:600;text-transform:uppercase">Required</span>' : '<span style="font-size:9px;color:#6B7280">Recommended</span>'}
          </td>
          <td style="padding:10px 4px;width:150px">
            <select onchange="window.CompliancePage.updateFdaItem('${cat.id}',${idx},'status',this.value)"
              style="padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px;font-weight:600;color:${stColors[status]};background:${stBgs[status]};cursor:pointer">
              <option value="not_started" ${status === 'not_started' ? 'selected' : ''}>Not Started</option>
              <option value="in_progress" ${status === 'in_progress' ? 'selected' : ''}>In Progress</option>
              <option value="compliant" ${status === 'compliant' ? 'selected' : ''}>Compliant</option>
              <option value="non_compliant" ${status === 'non_compliant' ? 'selected' : ''}>Non-Compliant</option>
            </select>
          </td>
          <td style="padding:10px 4px;width:200px">
            <input type="text" value="${notes.replace(/"/g, '&quot;')}" placeholder="Notes..."
              onchange="window.CompliancePage.updateFdaItem('${cat.id}',${idx},'notes',this.value)"
              style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px">
          </td>
          <td style="padding:10px 4px;text-align:right">
            <div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">
              <button onclick="window.CompliancePage.uploadFdaDoc('${cat.id}',${idx})"
                style="padding:4px 10px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Upload</button>
              <span style="font-size:10px;color:#6B7280">${docs.length} file${docs.length !== 1 ? 's' : ''}</span>
            </div>`;

        if (docs.length > 0) {
          html += `<div style="margin-top:6px">`;
          docs.forEach((d, di) => {
            html += `<div style="display:flex;align-items:center;gap:4px;font-size:10px;padding:2px 0">
              <span style="color:#2563EB;cursor:pointer;text-decoration:underline;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                onclick="window.CompliancePage.openFdaDoc('${cat.id}',${idx},${di})">${d.name}</span>
              <button onclick="window.CompliancePage.deleteFdaDoc('${cat.id}',${idx},${di})"
                style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px;font-weight:700;padding:0 4px" title="Delete">✕</button>
            </div>`;
          });
          html += `</div>`;
        }

        html += `</td></tr>`;
      });
      html += `</table></div>`;
    });

    return html;
  }

  function updateFdaItem(catId, idx, field, value) {
    if (!_data.fda) _data.fda = {};
    if (!_data.fda[catId]) _data.fda[catId] = {};
    if (!_data.fda[catId][idx]) _data.fda[catId][idx] = {};
    _data.fda[catId][idx][field] = value;
    _dirty = true;
    render();
  }

  async function uploadFdaDoc(catId, idx) {
    try {
      const result = await API.uploadComplianceDoc(catId, idx, 'fda');
      if (!result.success) { if (result.error !== 'No file selected') window.App.showError(result.error); return; }
      if (!_data.fda) _data.fda = {};
      if (!_data.fda[catId]) _data.fda[catId] = {};
      if (!_data.fda[catId][idx]) _data.fda[catId][idx] = {};
      if (!_data.fda[catId][idx].documents) _data.fda[catId][idx].documents = [];
      _data.fda[catId][idx].documents.push({ name: result.original_name, path: result.path });
      _dirty = true;
      window.App.showToast('Document uploaded');
      render();
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  function openFdaDoc(catId, idx, docIdx) {
    const doc = ((_data.fda || {})[catId] || {})[idx]?.documents?.[docIdx];
    if (doc && doc.path) API.openComplianceDoc(doc.path);
  }

  async function deleteFdaDoc(catId, idx, docIdx) {
    const doc = ((_data.fda || {})[catId] || {})[idx]?.documents?.[docIdx];
    if (!doc) return;
    if (!confirm(`Delete "${doc.name}"?`)) return;
    try {
      if (doc.path) await API.deleteComplianceDoc(doc.path);
      _data.fda[catId][idx].documents.splice(docIdx, 1);
      _dirty = true;
      window.App.showToast('Document deleted');
      render();
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    }
  }

  return {
    load, save, switchTab,
    // Procedures
    selectCategory, setFilter,
    updateProcedure, addProcedure, removeProcedure,
    toggleProcedure, uploadDocument, openDocument, removeDocument, updateDocField,
    // Audits
    createAudit, deleteAudit, openAudit, backToAuditList,
    setAuditDetailTab, updateAudit,
    populateChecklist, addChecklistItem, updateChecklistItem, removeChecklistItem,
    addFinding, updateFinding, removeFinding, setFindingFilter,
    // OSHA
    updateOshaItem, uploadOshaDoc, openOshaDoc, deleteOshaDoc,
    // FDA
    updateFdaItem, uploadFdaDoc, openFdaDoc, deleteFdaDoc,
    // MSC Requirements
    selectMscSection, selectMscUnit, updateMsc, saveMsc, uploadMscDoc, deleteMscDoc, openDoc,
    bulkImportCtpat, bulkImportOea,
    // MSC Testing
    toggleTestSection, addTest, updateTest, removeTest, uploadTestDoc, removeTestDoc,
  };

  // ═══════════════════════════════════════════════════════════════════════
  // MSC Requirements Functions
  // ═══════════════════════════════════════════════════════════════════════
  // ─── Testing Functions ──────────────────────────────────────────────────

  function toggleTestSection(ref) {
    if (_expandedTests.has(ref)) _expandedTests.delete(ref);
    else _expandedTests.add(ref);
    render();
  }

  function addTest(ref) {
    if (!_data.msc) _data.msc = {};
    if (!_data.msc[ref]) _data.msc[ref] = {};
    if (!_data.msc[ref].tests) _data.msc[ref].tests = [];
    _data.msc[ref].tests.push({
      description: '',
      result: 'pending',
      date: new Date().toISOString().slice(0, 10),
      tested_by: '',
      notes: '',
      doc: null,
    });
    _expandedTests.add(ref);
    _dirty = true;
    render();
  }

  function updateTest(ref, idx, field, value) {
    if (!_data.msc?.[ref]?.tests?.[idx]) return;
    _data.msc[ref].tests[idx][field] = value;
    _dirty = true;
    // Re-render only for result changes (to show/hide notes row)
    if (field === 'result') render();
  }

  async function removeTest(ref, idx) {
    if (!confirm('Delete this test sample?')) return;
    if (!_data.msc?.[ref]?.tests) return;
    const test = _data.msc[ref].tests[idx];
    // Remove associated document if any
    if (test && test.doc && test.doc.path) {
      try { await API.deleteComplianceDoc(test.doc.path); } catch (_) {}
    }
    _data.msc[ref].tests.splice(idx, 1);
    _dirty = true;
    await API.saveCompliance(_data);
    render();
  }

  async function uploadTestDoc(ref, idx) {
    try {
      const result = await API.uploadCtpatTestDoc(ref, idx);
      if (result && result.success && result.path) {
        if (!_data.msc?.[ref]?.tests?.[idx]) return;
        _data.msc[ref].tests[idx].doc = {
          name: result.name || result.original_name || result.path.split('/').pop(),
          path: result.path,
        };
        await API.saveCompliance(_data);
        _dirty = false;
        render();
        window.App.showToast('Test document uploaded');
      }
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function removeTestDoc(ref, idx) {
    if (!confirm('Remove this test document?')) return;
    if (!_data.msc?.[ref]?.tests?.[idx]) return;
    const doc = _data.msc[ref].tests[idx].doc;
    if (doc && doc.path) {
      try { await API.deleteComplianceDoc(doc.path); } catch (_) {}
    }
    _data.msc[ref].tests[idx].doc = null;
    await API.saveCompliance(_data);
    render();
  }

  function selectMscSection(secId) {
    _mscSelectedSection = (_mscSelectedSection === secId) ? secId : secId;
    // Keep the active BU in sync so clicking a section always shows its BU's
    // header/stats. This matters when one day we link to a section by ref.
    const sec = MSC_SECTIONS.find(s => s.id === secId);
    if (sec && sec.bu) _mscSelectedUnit = sec.bu;
    render();
  }

  function selectMscUnit(buId) {
    if (!MSC_BUSINESS_UNITS.some(b => b.id === buId)) return;
    _mscSelectedUnit = buId;
    // Snap the selected section to the first one in the newly picked BU so
    // the detail card isn't stranded on a section the nav no longer shows.
    const firstSec = MSC_SECTIONS.find(s => s.bu === buId);
    _mscSelectedSection = firstSec ? firstSec.id : null;
    render();
  }

  function updateMsc(ref, field, value) {
    if (!_data.msc) _data.msc = {};
    if (!_data.msc[ref]) _data.msc[ref] = {};
    _data.msc[ref][field] = value;
    _dirty = true;
  }

  async function saveMsc() {
    try {
      await API.saveCompliance(_data);
      window.App.showToast('MSC requirements saved');
      _dirty = false;
    } catch (e) {
      window.App.showError('Failed to save: ' + e.message);
    }
  }

  async function uploadMscDoc(ref, lang) {
    try {
      if (!_data.msc) _data.msc = {};
      if (!_data.msc[ref]) _data.msc[ref] = {};
      const result = await API.uploadComplianceDoc('msc', 0, lang);
      if (result && result.success && result.path) {
        const key = lang === 'en' ? 'doc_en' : 'doc_es';
        _data.msc[ref][key] = { name: result.name || result.path.split('/').pop(), path: result.path };
        await API.saveCompliance(_data);
        render();
        window.App.showToast('Document uploaded');
      }
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function deleteMscDoc(ref, lang) {
    if (!confirm('Remove this document?')) return;
    const key = lang === 'en' ? 'doc_en' : 'doc_es';
    if (_data.msc && _data.msc[ref]) {
      const doc = _data.msc[ref][key];
      if (doc && doc.path) {
        try { await API.deleteComplianceDoc(doc.path); } catch (_) {}
      }
      delete _data.msc[ref][key];
      await API.saveCompliance(_data);
      render();
    }
  }

  async function openDoc(path) {
    try {
      await API.openComplianceDoc(path);
    } catch (e) {
      window.App.showError('Failed to open: ' + e.message);
    }
  }

  async function bulkImportOea() {
    if (!confirm(
      'Scan the Finance App Compliance folder and auto-attach English/Spanish procedures to every OEA requirement?\n\n' +
      'Each category procedure will get the best-matching EN/ES document found in the library. ' +
      'Your notes and assigned owners are preserved.'
    )) return;
    window.App.showSpinner();
    try {
      const res = await API.bulkImportOeaProcedures();
      if (!res || !res.success) {
        window.App.showError((res && res.error) || 'Import failed');
        return;
      }
      window.App.showToast(
        `Attached ${res.files_attached} document(s) across ${res.procedures_filled} procedure(s) ` +
        `in ${res.categories_filled.length} categor${res.categories_filled.length === 1 ? 'y' : 'ies'}.`
      );
      await load();
    } catch (e) {
      window.App.showError('Import failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  async function bulkImportCtpat() {
    if (!confirm(
      'Scan the Finance App Compliance folder and auto-attach English/Spanish procedures to each C-TPAT requirement?\n\n' +
      'Existing uploads for each requirement will be overwritten by the best match found in the library. ' +
      'Your notes and assigned owners are preserved.'
    )) return;
    window.App.showSpinner();
    try {
      // Run both importers so the consolidated view has full coverage: the MSC
      // 11-section framework (CBP canonical) plus the OEA per-category data
      // that still backs evidence/notes/docs for non-MSC procedures.
      const [msc, oea] = await Promise.all([
        API.bulkImportCtpatProcedures(),
        API.bulkImportOeaProcedures(),
      ]);
      if (!msc || !msc.success) { window.App.showError((msc && msc.error) || 'MSC import failed'); return; }
      if (!oea || !oea.success) { window.App.showError((oea && oea.error) || 'OEA import failed'); return; }
      const totalAttached = (msc.files_attached || 0) + (oea.files_attached || 0);
      window.App.showToast(
        `Attached ${totalAttached} document(s): ${msc.files_attached} to ${msc.refs_filled.length} MSC requirement(s), ` +
        `${oea.files_attached} to ${oea.procedures_filled} OEA procedure(s).`
      );
      await load();
    } catch (e) {
      window.App.showError('Import failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }
})();

window.CompliancePage = CompliancePage;
