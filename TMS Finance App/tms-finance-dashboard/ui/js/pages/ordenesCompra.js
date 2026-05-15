/**
 * ordenesCompra.js — Purchase Order management with approval workflow.
 * UI is English; DB status values remain in Spanish for backward compatibility.
 */
(() => {
  let _data = [];
  let _filter = 'all';
  let _items = []; // temp items for the form
  let _applicants = []; // [{id,type,name,email,department,supervisor_name,supervisor_email}]
  let _vendors = [];    // [{id,name,email,phone,contact_name,tax_id,...}]
  let _currentApplicant = null;

  async function load() {
    const c = document.getElementById('ordenesCompraContent');
    if (!c) return;
    App.showSpinner();
    try {
      _data = await API.getOrdenesCompra();
      render(c);
    } catch (e) { App.showError('Error loading orders: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  function setFilter(f) { _filter = f; load(); }

  function render(c) {
    const filtered = _filter === 'all' ? _data : _data.filter(o => o.estatus === _filter);
    const counts = {};
    _data.forEach(o => { counts[o.estatus] = (counts[o.estatus] || 0) + 1; });

    const statusConfig = {
      borrador:           { bg: '#F1F5F9', color: '#475569', label: 'DRAFT' },
      pendiente_gerente:  { bg: '#FEF3C7', color: '#92400E', label: 'PEND. SUPERVISOR' },
      pendiente_director: { bg: '#FED7AA', color: '#9A3412', label: 'PEND. FINANCE DIRECTOR' },
      aprobada:           { bg: '#DCFCE7', color: '#166534', label: 'APPROVED' },
      rechazada:          { bg: '#FEE2E2', color: '#991B1B', label: 'REJECTED' },
      cancelada:          { bg: '#F1F5F9', color: '#94A3B8', label: 'CANCELLED' },
      ejecutada:          { bg: '#DBEAFE', color: '#1E40AF', label: 'EXECUTED' },
    };

    let html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px">
        <div style="font-size:18px;font-weight:700;color:#1E293B">Purchase Orders (${_data.length})</div>
        <button onclick="OrdenesCompraPage.openForm()" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ New Purchase Order</button>
      </div>
      <div style="display:flex;gap:4px;margin-bottom:14px;flex-wrap:wrap">
        <button onclick="OrdenesCompraPage.setFilter('all')" style="padding:4px 10px;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer;border:1px solid #E2E8F0;background:${_filter==='all'?'#2563EB':'#fff'};color:${_filter==='all'?'#fff':'#64748B'}">All (${_data.length})</button>
        ${Object.entries(statusConfig).map(([k,v]) => counts[k] ? `
          <button onclick="OrdenesCompraPage.setFilter('${k}')" style="padding:4px 10px;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer;border:1px solid #E2E8F0;background:${_filter===k?v.color:'#fff'};color:${_filter===k?'#fff':v.color}">${v.label} (${counts[k]})</button>
        ` : '').join('')}
      </div>
    `;

    if (filtered.length === 0) {
      html += '<div style="text-align:center;padding:40px;color:#94A3B8">No purchase orders.</div>';
    } else {
      html += '<div style="display:grid;gap:12px">';
      filtered.forEach(o => {
        const st = statusConfig[o.estatus] || statusConfig.borrador;
        const items = _parseItems(o.items_json);
        const levelLabel = o.total < 5000 ? 'Auto' : o.total < 25000 ? 'Supervisor' : 'Supervisor + Finance Director';
        const approverLine = o.approver_name
          ? `Approver: <strong>${_e(o.approver_name)}</strong>${o.approver_email ? ` · ${_e(o.approver_email)}` : ''}`
          : '';
        html += `
          <div style="background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:16px 20px">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
              <span style="font-size:14px;font-weight:700;color:#2563EB">${_e(o.numero)}</span>
              <span style="background:${st.bg};color:${st.color};padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600">${st.label}</span>
              ${o.prioridad === 'urgente' ? '<span style="background:#FEE2E2;color:#DC2626;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600">URGENT</span>' : ''}
              ${o.applicant_type === 'contractor' ? '<span style="background:#F3E8FF;color:#6B21A8;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600">CONTRACTOR</span>' : ''}
              <span style="flex:1"></span>
              <span style="font-size:18px;font-weight:800;color:#1E293B">$${_f(o.total)}</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;font-size:11px;color:#64748B;margin-bottom:6px">
              <div>Applicant: <strong style="color:#1E293B">${_e(o.solicitante_nombre)}</strong></div>
              <div>Department: <strong>${_e(o.area)}</strong></div>
              <div>Date: ${_e(o.fecha_solicitud)}</div>
              <div>Vendor: <strong>${_e(o.proveedor_nombre || '—')}</strong></div>
              <div>Level: <strong>${levelLabel}</strong></div>
              <div>Items: ${items.length}</div>
              ${approverLine ? `<div style="grid-column:span 3">${approverLine}</div>` : ''}
            </div>
            ${o.justificacion ? `<div style="font-size:10px;color:#94A3B8;margin-bottom:6px">Justification: ${_e(o.justificacion).slice(0,120)}${o.justificacion.length>120?'...':''}</div>` : ''}
            ${o.aprobacion_gerente_nombre ? `<div style="font-size:10px;color:#16A34A;margin-bottom:2px">Supervisor: ${_e(o.aprobacion_gerente_nombre)} (${o.aprobacion_gerente_fecha})</div>` : ''}
            ${o.aprobacion_director_nombre ? `<div style="font-size:10px;color:#16A34A;margin-bottom:2px">Finance Director: ${_e(o.aprobacion_director_nombre)} (${o.aprobacion_director_fecha})</div>` : ''}
            ${o.rechazo_nombre ? `<div style="font-size:10px;color:#DC2626;margin-bottom:2px">Rejected by: ${_e(o.rechazo_nombre)} — ${_e(o.rechazo_motivo)}</div>` : ''}
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
              ${o.estatus === 'borrador' ? `
                <button onclick="OrdenesCompraPage.enviar('${o.id}')" style="padding:4px 12px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Submit for Approval</button>
                <button onclick="OrdenesCompraPage.openForm('${o.id}')" style="padding:4px 10px;background:#F1F5F9;border:1px solid #E2E8F0;border-radius:4px;font-size:10px;cursor:pointer">Edit</button>
              ` : ''}
              ${o.estatus === 'pendiente_gerente' ? `
                <button onclick="OrdenesCompraPage.aprobarGerente('${o.id}')" style="padding:4px 12px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Approve (Supervisor)</button>
                <button onclick="OrdenesCompraPage.rechazar('${o.id}')" style="padding:4px 10px;background:#FEF2F2;border:1px solid #FECACA;border-radius:4px;font-size:10px;cursor:pointer;color:#DC2626">Reject</button>
              ` : ''}
              ${o.estatus === 'pendiente_director' ? `
                <button onclick="OrdenesCompraPage.aprobarDirector('${o.id}')" style="padding:4px 12px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Approve (Finance Director)</button>
                <button onclick="OrdenesCompraPage.rechazar('${o.id}')" style="padding:4px 10px;background:#FEF2F2;border:1px solid #FECACA;border-radius:4px;font-size:10px;cursor:pointer;color:#DC2626">Reject</button>
              ` : ''}
              ${o.estatus === 'aprobada' ? `
                <button onclick="OrdenesCompraPage.ejecutar('${o.id}')" style="padding:4px 12px;background:#1E40AF;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Mark as Executed</button>
              ` : ''}
              ${['aprobada','ejecutada'].includes(o.estatus) ? `
                <button onclick="OrdenesCompraPage.generarPdf('${o.id}')" style="padding:4px 12px;background:#7C3AED;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">${o.pdf_path ? 'Regenerate PDF' : 'Generate PDF'}</button>
                ${o.pdf_path ? `<button onclick="OrdenesCompraPage.abrirPdf('${_e(o.pdf_path).replace(/'/g,"\\'")}')" style="padding:4px 10px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Open PDF</button>` : ''}
              ` : ''}
              ${!['ejecutada','cancelada'].includes(o.estatus) ? `
                <button onclick="OrdenesCompraPage.cancelar('${o.id}')" style="padding:4px 8px;background:#FEF2F2;border:1px solid #FECACA;border-radius:4px;font-size:10px;cursor:pointer;color:#DC2626">Cancel</button>
              ` : ''}
            </div>
          </div>
        `;
      });
      html += '</div>';
    }
    c.innerHTML = html;
  }

  // ── Form ───────────────────────────────────────────────────
  async function openForm(id) {
    const existing = id ? _data.find(o => o.id === id) : null;
    const modal = document.getElementById('ocModal');
    if (!modal) return;

    // Load applicant + vendor lists (cached per session)
    try {
      if (!_applicants.length) _applicants = await API.getApplicants();
    } catch (_) { _applicants = []; }
    try {
      if (!_vendors.length) _vendors = await API.getVendors();
    } catch (_) { _vendors = []; }

    _populateApplicantDropdown(existing);
    _populateVendorDropdown(existing);

    document.getElementById('oc_id').value = existing ? existing.id : '';
    document.getElementById('oc_email').value = existing ? (existing.solicitante_email || '') : '';
    document.getElementById('oc_area').value = existing ? (existing.area || '') : '';
    document.getElementById('oc_fecha').value = existing ? existing.fecha_solicitud : new Date().toISOString().slice(0,10);
    document.getElementById('oc_prov_rfc').value = existing ? (existing.proveedor_rfc || '') : '';
    document.getElementById('oc_prov_contacto').value = existing ? (existing.proveedor_contacto || '') : '';
    document.getElementById('oc_prov_tel').value = existing ? (existing.proveedor_telefono || '') : '';
    document.getElementById('oc_prov_email').value = existing ? (existing.proveedor_email || '') : '';
    document.getElementById('oc_justificacion').value = existing ? (existing.justificacion || '') : '';
    document.getElementById('oc_prioridad').value = existing ? (existing.prioridad || 'normal') : 'normal';
    document.getElementById('oc_notas').value = existing ? (existing.notas || '') : '';
    document.getElementById('oc_approver_name').value = existing ? (existing.approver_name || '') : '';
    document.getElementById('oc_approver_email').value = existing ? (existing.approver_email || '') : '';
    document.getElementById('oc_applicant_type').value = existing ? (existing.applicant_type || 'employee') : 'employee';
    _refreshApproverNote();
    _items = existing ? _parseItems(existing.items_json) : [];
    if (_items.length === 0) _items.push({ descripcion: '', cantidad: 1, unidad: 'Piece', precio_unitario: 0, subtotal: 0 });
    _renderItems();
    modal.classList.add('active');
  }

  function _populateApplicantDropdown(existing) {
    const sel = document.getElementById('oc_solicitante');
    if (!sel) return;
    const groups = { employee: [], contractor: [] };
    _applicants.forEach(a => { (groups[a.type] || (groups[a.type] = [])).push(a); });

    let html = '<option value="">— Select applicant —</option>';
    if (groups.employee.length) {
      html += '<optgroup label="Active Employees">';
      groups.employee.forEach(a => {
        html += `<option value="${_e(a.key)}">${_e(a.name)}${a.department ? ' · ' + _e(a.department) : ''}</option>`;
      });
      html += '</optgroup>';
    }
    if (groups.contractor.length) {
      html += '<optgroup label="Active Contractors">';
      groups.contractor.forEach(a => {
        html += `<option value="${_e(a.key)}">${_e(a.name)}${a.department ? ' · ' + _e(a.department) : ''}</option>`;
      });
      html += '</optgroup>';
    }
    sel.innerHTML = html;

    _currentApplicant = null;
    if (existing && existing.solicitante_nombre) {
      const match = _applicants.find(a =>
        (existing.applicant_id && a.id === existing.applicant_id && a.type === existing.applicant_type) ||
        a.name === existing.solicitante_nombre
      );
      if (match) { sel.value = match.key; _currentApplicant = match; }
    }
  }

  function _populateVendorDropdown(existing) {
    const sel = document.getElementById('oc_proveedor');
    if (!sel) return;
    const sorted = [..._vendors].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    let html = '<option value="">— Select vendor —</option>';
    sorted.forEach(v => {
      html += `<option value="${_e(v.id)}">${_e(v.name)}${v.tax_id ? ' · ' + _e(v.tax_id) : ''}</option>`;
    });
    html += '<option value="__freeform__">Other (type below)</option>';
    sel.innerHTML = html;
    const freeformRow = document.getElementById('oc_vendor_freeform_row');
    const freeformInput = document.getElementById('oc_proveedor_freeform');

    if (existing && existing.proveedor_nombre) {
      const match = _vendors.find(v =>
        (existing.vendor_id && v.id === existing.vendor_id) ||
        (v.name || '').toLowerCase() === (existing.proveedor_nombre || '').toLowerCase()
      );
      if (match) {
        sel.value = match.id;
        if (freeformRow) freeformRow.style.display = 'none';
        if (freeformInput) freeformInput.value = '';
      } else {
        sel.value = '__freeform__';
        if (freeformRow) freeformRow.style.display = '';
        if (freeformInput) freeformInput.value = existing.proveedor_nombre;
      }
    } else {
      if (freeformRow) freeformRow.style.display = 'none';
      if (freeformInput) freeformInput.value = '';
    }
  }

  function onApplicantChange() {
    const sel = document.getElementById('oc_solicitante');
    const key = sel ? sel.value : '';
    _currentApplicant = _applicants.find(a => a.key === key) || null;
    const email = document.getElementById('oc_email');
    const area = document.getElementById('oc_area');
    const type = document.getElementById('oc_applicant_type');
    const approverName = document.getElementById('oc_approver_name');
    const approverEmail = document.getElementById('oc_approver_email');
    if (_currentApplicant) {
      if (email) email.value = _currentApplicant.email || '';
      if (area) area.value = _currentApplicant.department || '';
      if (type) type.value = _currentApplicant.type;
      // Contractors route directly to Finance Director; no individual approver name
      if (_currentApplicant.type === 'employee') {
        if (approverName) approverName.value = _currentApplicant.supervisor_name || '';
        if (approverEmail) approverEmail.value = _currentApplicant.supervisor_email || '';
      } else {
        if (approverName) approverName.value = '';
        if (approverEmail) approverEmail.value = '';
      }
    }
    _refreshApproverNote();
  }

  function onVendorChange() {
    const sel = document.getElementById('oc_proveedor');
    const row = document.getElementById('oc_vendor_freeform_row');
    if (!sel) return;
    if (sel.value === '__freeform__') {
      if (row) row.style.display = '';
      document.getElementById('oc_prov_rfc').value = '';
      document.getElementById('oc_prov_contacto').value = '';
      document.getElementById('oc_prov_tel').value = '';
      document.getElementById('oc_prov_email').value = '';
    } else {
      if (row) row.style.display = 'none';
      const v = _vendors.find(x => x.id === sel.value);
      if (v) {
        document.getElementById('oc_prov_rfc').value = v.tax_id || '';
        document.getElementById('oc_prov_contacto').value = v.contact_name || '';
        document.getElementById('oc_prov_tel').value = v.phone || '';
        document.getElementById('oc_prov_email').value = v.email || '';
      } else {
        document.getElementById('oc_prov_rfc').value = '';
        document.getElementById('oc_prov_contacto').value = '';
        document.getElementById('oc_prov_tel').value = '';
        document.getElementById('oc_prov_email').value = '';
      }
    }
  }

  function _refreshApproverNote() {
    const note = document.getElementById('oc_approver_note');
    if (!note) return;
    const type = document.getElementById('oc_applicant_type').value;
    const name = document.getElementById('oc_approver_name').value;
    if (type === 'contractor') {
      note.textContent = 'Contractor submissions are routed directly to the Finance Director (no supervisor step).';
      note.style.color = '#6B21A8';
    } else if (name) {
      note.textContent = `Approver (supervisor): ${name}`;
      note.style.color = '#1E40AF';
    } else {
      note.textContent = 'Pick an applicant to auto-fill the supervisor/approver.';
      note.style.color = '#94A3B8';
    }
  }

  function closeForm() {
    const modal = document.getElementById('ocModal');
    if (modal) modal.classList.remove('active');
  }

  function addItem() {
    _items.push({ descripcion: '', cantidad: 1, unidad: 'Piece', precio_unitario: 0, subtotal: 0 });
    _renderItems();
  }

  function removeItem(idx) {
    _items.splice(idx, 1);
    if (_items.length === 0) _items.push({ descripcion: '', cantidad: 1, unidad: 'Piece', precio_unitario: 0, subtotal: 0 });
    _renderItems();
  }

  function updateItem(idx, field, value) {
    _items[idx][field] = field === 'descripcion' || field === 'unidad' ? value : (parseFloat(value) || 0);
    _items[idx].subtotal = Math.round((_items[idx].cantidad || 0) * (_items[idx].precio_unitario || 0) * 100) / 100;
    _renderItems();
  }

  function _renderItems() {
    const container = document.getElementById('oc_items_container');
    if (!container) return;
    const subtotal = _items.reduce((s, i) => s + (i.subtotal || 0), 0);
    const iva = Math.round(subtotal * 0.16 * 100) / 100;
    const total = Math.round((subtotal + iva) * 100) / 100;
    const type = (document.getElementById('oc_applicant_type') || {}).value || 'employee';
    let level;
    if (total < 5000) level = 'No authorization required';
    else if (type === 'contractor') level = 'Finance Director';
    else if (total < 25000) level = 'Immediate supervisor';
    else level = 'Immediate supervisor + Finance Director';

    let html = `<table style="width:100%;font-size:11px;border-collapse:collapse;margin-bottom:8px">
      <thead><tr style="background:#F8FAFC;color:#64748B;font-weight:600">
        <th style="padding:4px 6px;text-align:left">Description</th>
        <th style="padding:4px 6px;width:60px">Qty</th>
        <th style="padding:4px 6px;width:70px">Unit</th>
        <th style="padding:4px 6px;width:90px">Unit Price</th>
        <th style="padding:4px 6px;width:90px">Subtotal</th>
        <th style="padding:4px 6px;width:30px"></th>
      </tr></thead><tbody>`;
    _items.forEach((item, idx) => {
      html += `<tr style="border-bottom:1px solid #F1F5F9">
        <td style="padding:3px 4px"><input value="${_e(item.descripcion)}" onchange="OrdenesCompraPage.updateItem(${idx},'descripcion',this.value)" style="width:100%;padding:4px;border:1px solid #D1D5DB;border-radius:3px;font-size:11px"></td>
        <td style="padding:3px 4px"><input type="number" value="${item.cantidad}" onchange="OrdenesCompraPage.updateItem(${idx},'cantidad',this.value)" style="width:100%;padding:4px;border:1px solid #D1D5DB;border-radius:3px;font-size:11px;text-align:right"></td>
        <td style="padding:3px 4px"><input value="${_e(item.unidad)}" onchange="OrdenesCompraPage.updateItem(${idx},'unidad',this.value)" style="width:100%;padding:4px;border:1px solid #D1D5DB;border-radius:3px;font-size:11px"></td>
        <td style="padding:3px 4px"><input type="number" step="0.01" value="${item.precio_unitario}" onchange="OrdenesCompraPage.updateItem(${idx},'precio_unitario',this.value)" style="width:100%;padding:4px;border:1px solid #D1D5DB;border-radius:3px;font-size:11px;text-align:right"></td>
        <td style="padding:3px 6px;text-align:right;font-weight:600">$${_f(item.subtotal)}</td>
        <td style="padding:3px 4px;text-align:center"><span onclick="OrdenesCompraPage.removeItem(${idx})" style="cursor:pointer;color:#DC2626;font-weight:700">&times;</span></td>
      </tr>`;
    });
    html += `</tbody></table>
      <button onclick="OrdenesCompraPage.addItem()" style="padding:4px 12px;background:#F1F5F9;border:1px solid #E2E8F0;border-radius:4px;font-size:10px;cursor:pointer;margin-bottom:10px">+ Add Item</button>
      <div style="display:flex;justify-content:flex-end;gap:16px;font-size:12px;margin-top:6px">
        <div>Subtotal: <strong>$${_f(subtotal)}</strong></div>
        <div>Tax (16%): <strong>$${_f(iva)}</strong></div>
        <div style="font-size:14px;font-weight:800;color:#2563EB">Total: $${_f(total)}</div>
      </div>
      <div style="text-align:right;font-size:10px;color:#64748B;margin-top:4px">Authorization level: <strong>${level}</strong></div>
    `;
    container.innerHTML = html;
  }

  async function save() {
    const subtotal = _items.reduce((s, i) => s + (i.subtotal || 0), 0);
    const iva = Math.round(subtotal * 0.16 * 100) / 100;
    const total = Math.round((subtotal + iva) * 100) / 100;
    const vendorSel = document.getElementById('oc_proveedor').value;
    const vendorFreeform = (document.getElementById('oc_proveedor_freeform') || {}).value || '';
    let vendor_id = '';
    let vendor_name = '';
    if (vendorSel === '__freeform__') {
      vendor_name = vendorFreeform.trim();
    } else if (vendorSel) {
      const v = _vendors.find(x => x.id === vendorSel);
      if (v) { vendor_id = v.id; vendor_name = v.name; }
    }

    const data = {
      solicitante_nombre: _currentApplicant ? _currentApplicant.name : '',
      solicitante_email:  document.getElementById('oc_email').value.trim(),
      area:               document.getElementById('oc_area').value.trim(),
      fecha_solicitud:    document.getElementById('oc_fecha').value,
      applicant_id:       _currentApplicant ? _currentApplicant.id : '',
      applicant_type:     document.getElementById('oc_applicant_type').value || 'employee',
      approver_name:      document.getElementById('oc_approver_name').value.trim(),
      approver_email:     document.getElementById('oc_approver_email').value.trim(),
      vendor_id:          vendor_id,
      proveedor_nombre:   vendor_name,
      proveedor_rfc:      document.getElementById('oc_prov_rfc').value.trim(),
      proveedor_contacto: document.getElementById('oc_prov_contacto').value.trim(),
      proveedor_telefono: document.getElementById('oc_prov_tel').value.trim(),
      proveedor_email:    document.getElementById('oc_prov_email').value.trim(),
      justificacion:      document.getElementById('oc_justificacion').value.trim(),
      prioridad:          document.getElementById('oc_prioridad').value,
      notas:              document.getElementById('oc_notas').value.trim(),
      items_json: JSON.stringify(_items),
      subtotal, iva, total,
    };
    if (!data.solicitante_nombre) { App.showError('Applicant is required'); return; }
    if (!data.fecha_solicitud) { App.showError('Date is required'); return; }
    if (_items.every(i => !i.descripcion)) { App.showError('Add at least one item'); return; }
    const id = document.getElementById('oc_id').value;
    if (id) data.id = id;
    App.showSpinner();
    try {
      const res = await API.saveOrdenCompra(data);
      if (res.success) { closeForm(); App.showToast(id ? 'Order updated' : `Order ${res.numero} created`); await load(); }
      else App.showError(res.error || 'Error');
    } catch (e) { App.showError('Error: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  // ── Actions ────────────────────────────────────────────────
  async function enviar(id) {
    if (!confirm('Submit this order for approval?')) return;
    try {
      const res = await API.enviarOrdenCompra(id);
      if (res.success) {
        const msg = res.estatus === 'aprobada'
          ? 'Order auto-approved (< $5,000)'
          : res.estatus === 'pendiente_director'
            ? 'Submitted — pending Finance Director'
            : 'Submitted — pending Supervisor';
        App.showToast(msg); await load();
      } else App.showError(res.error || 'Error');
    } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function aprobarGerente(id) {
    const oc = _data.find(o => o.id === id);
    const suggested = oc && oc.approver_name ? oc.approver_name : '';
    const nombre = prompt('Supervisor name:', suggested);
    if (!nombre) return;
    const notas = prompt('Notes (optional):', '') || '';
    try {
      const res = await API.aprobarOrdenGerente(id, nombre, notas);
      if (res.success) {
        App.showToast(res.estatus === 'aprobada' ? 'Order approved' : 'Approved by supervisor — pending Finance Director');
        await load();
      } else App.showError(res.error || 'Error');
    } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function aprobarDirector(id) {
    const nombre = prompt('Finance Director name:');
    if (!nombre) return;
    const notas = prompt('Notes (optional):', '') || '';
    try {
      const res = await API.aprobarOrdenDirector(id, nombre, notas);
      if (res.success) { App.showToast('Order approved by Finance Director'); await load(); }
      else App.showError(res.error || 'Error');
    } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function rechazar(id) {
    const nombre = prompt('Rejector name:');
    if (!nombre) return;
    const motivo = prompt('Rejection reason:');
    if (!motivo) return;
    try {
      await API.rechazarOrden(id, nombre, motivo);
      App.showToast('Order rejected'); await load();
    } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function ejecutar(id) {
    if (!confirm('Mark this order as executed by purchasing?')) return;
    try { await API.marcarOrdenEjecutada(id); App.showToast('Order executed'); await load(); }
    catch (e) { App.showError('Error: ' + e.message); }
  }

  async function cancelar(id) {
    if (!confirm('Cancel this purchase order?')) return;
    try { await API.cancelarOrden(id); App.showToast('Order cancelled'); await load(); }
    catch (e) { App.showError('Error: ' + e.message); }
  }

  async function generarPdf(id) {
    App.showSpinner();
    try {
      const res = await API.generarPdfOc(id);
      if (res.success) { App.showToast('PDF generated'); await API.abrirPdfOc(res.path); await load(); }
      else App.showError(res.error || 'Error');
    } catch (e) { App.showError('Error: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function abrirPdf(path) {
    try { await API.abrirPdfOc(path); } catch (e) { App.showError('Error: ' + e.message); }
  }

  function _parseItems(json) {
    try { return typeof json === 'string' ? JSON.parse(json) : (json || []); } catch { return []; }
  }
  function _e(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }
  function _f(n) { return (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  window.OrdenesCompraPage = {
    load, setFilter, openForm, closeForm, addItem, removeItem, updateItem,
    save, enviar, aprobarGerente, aprobarDirector, rechazar, ejecutar,
    cancelar, generarPdf, abrirPdf,
    onApplicantChange, onVendorChange,
  };
})();
