/**
 * company.js — Company Profile page
 * Displays and edits company entity details, ownership, and key contacts.
 * Shows TMS LP main profile plus related entity profiles (QHE USA, QHE Mex, Trade Fleet).
 */
const CompanyPage = (() => {
  let _data = {};
  let _activeEntity = 'tms';

  const ENTITY_TABS = [
    { id: 'tms',         label: 'TMS LP',                  icon: '🏛️' },
    { id: 'qhe_usa',     label: 'QHE Logistics Inc.',      icon: '🏢' },
    { id: 'qhe_mex',     label: 'QHE Logistics Mexico',    icon: '🇲🇽' },
    { id: 'trade_fleet', label: 'Trade Fleet Trucking',    icon: '🚛' },
  ];

  function switchEntity(id) { _activeEntity = id; render(); }

  async function load() {
    window.App.showSpinner();
    try {
      _data = await API.getCompany();
      if (!_data || typeof _data !== 'object') _data = {};
      render();
    } catch (e) {
      window.App.showError('Failed to load company profile: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function _esc(str) {
    const d = document.createElement('div');
    d.textContent = str || '';
    return d.innerHTML;
  }

  function _field(label, value) {
    return `<div style="margin-bottom:4px">
      <div style="font-size:10px;font-weight:600;color:#94A3B8;text-transform:uppercase;letter-spacing:0.3px;margin-bottom:2px">${_esc(label)}</div>
      <div style="font-size:13px;color:#1E293B;font-weight:500">${_esc(value) || '<span style="color:#CBD5E1">\u2014</span>'}</div>
    </div>`;
  }

  function _renderEntityCard(ent, color, icon) {
    const addr = [ent.street, ent.city, ent.state, ent.zip].filter(Boolean).join(', ');
    const docs = ent.documents || [];
    let html = `<div style="background:#fff;border:1px solid #E2E8F0;border-top:4px solid ${color};border-radius:10px;padding:16px 20px;margin-bottom:16px">`;
    html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <span style="font-size:20px">${icon}</span>
      <div>
        <div style="font-size:15px;font-weight:800;color:#1E293B">${_esc(ent.legal_name)}</div>
        <div style="font-size:11px;color:#64748B">${_esc(ent.entity_type)}</div>
      </div>
    </div>`;
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px 16px">`;
    html += _field('State of Formation', ent.state_of_formation);
    html += _field('EIN / Tax ID', ent.ein);
    html += _field('Registered Agent', ent.registered_agent);
    html += _field('Franchise Tax Status', ent.franchise_tax_status);
    if (addr) html += _field('Address', addr);
    html += _field('Ownership', ent.ownership);
    html += `</div>`;
    if (ent.notes) {
      html += `<div style="margin-top:8px;font-size:11px;color:#64748B;background:#F8FAFC;padding:8px 12px;border-radius:6px">${_esc(ent.notes)}</div>`;
    }

    // ── Documents header + Attach button ─────────────────────
    html += `<div style="display:flex;align-items:center;justify-content:space-between;margin-top:14px;margin-bottom:6px">
      <div style="font-size:10px;font-weight:600;color:#94A3B8;text-transform:uppercase">Documents</div>
      <button onclick="window.CompanyPage.attachDoc('${_esc(ent.id)}')"
              style="padding:4px 10px;background:${color};color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer;font-family:inherit">
        + Attach
      </button>
    </div>`;
    if (docs.length) {
      html += `<div style="display:flex;flex-direction:column;gap:4px">`;
      docs.forEach(d => {
        const ext = (d.name.split('.').pop() || '').toLowerCase();
        const dIcon = ext === 'pdf' ? '&#x1F4C4;' : '&#x1F4CE;';
        const escapedPath = _esc(d.path).replace(/'/g, "\\'");
        const escapedName = _esc(d.name).replace(/'/g, "\\'");
        html += `<div style="display:flex;align-items:center;gap:6px;padding:4px 8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:4px;font-size:11px;color:#1E40AF">
          <span style="cursor:pointer" onclick="window.CompanyPage.openDoc('${escapedPath}')">${dIcon}</span>
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer" onclick="window.CompanyPage.openDoc('${escapedPath}')">${_esc(d.name)}</span>
          <span style="font-size:9px;color:#94A3B8;text-transform:uppercase;font-weight:600">${ext}</span>
          <span onclick="window.CompanyPage.deleteDoc('${_esc(ent.id)}','${escapedName}')"
                title="Delete this document"
                style="cursor:pointer;color:#DC2626;font-weight:700;padding:0 6px">&times;</span>
        </div>`;
      });
      html += `</div>`;
    } else {
      html += `<div style="font-size:11px;color:#94A3B8;font-style:italic">No documents attached</div>`;
    }
    html += `</div>`;
    return html;
  }

  function render() {
    const hasData = _data.legal_name;
    document.getElementById('companyEmpty').style.display = hasData ? 'none' : '';
    document.getElementById('companyDashboard').style.display = hasData ? '' : 'none';
    document.getElementById('companyEditBtn').style.display = hasData ? '' : 'none';
    if (!hasData) return;

    // ─── Entity Tab Bar ──────────────────────────────────
    const entContainer = document.getElementById('companyEntityProfiles');
    if (entContainer) {
      let tabHtml = `<div class="strat-year-tabs" style="margin-bottom:18px">`;
      ENTITY_TABS.forEach(t => {
        tabHtml += `<button class="strat-year-tab${t.id === _activeEntity ? ' active' : ''}"
          onclick="window.CompanyPage.switchEntity('${t.id}')">
          <span class="strat-year-num">${t.icon}</span>
          <span class="strat-year-label">${t.label}</span>
        </button>`;
      });
      tabHtml += `</div>`;
      entContainer.innerHTML = tabHtml;
      entContainer.style.display = '';
    }

    // ─── Hide/show TMS sections vs entity card ───────────
    const tmsSections = document.getElementById('companyTmsSections');
    const entityCardArea = document.getElementById('companyEntityCardArea');

    if (_activeEntity === 'tms') {
      if (tmsSections) tmsSections.style.display = '';
      if (entityCardArea) entityCardArea.innerHTML = '';
      if (entityCardArea) entityCardArea.style.display = 'none';
    } else {
      if (tmsSections) tmsSections.style.display = 'none';
      const ent = (_data.entities || []).find(e => e.id === _activeEntity);
      if (entityCardArea && ent) {
        const colors = { qhe_usa: '#2563EB', qhe_mex: '#16A34A', trade_fleet: '#D97706' };
        const icons = { qhe_usa: '🏢', qhe_mex: '🇲🇽', trade_fleet: '🚛' };
        entityCardArea.innerHTML = _renderEntityCard(ent, colors[ent.id] || '#6B7280', icons[ent.id] || '🏢');
        entityCardArea.style.display = '';
      }
      return;
    }

    // ─── TMS LP Entity grid ───────────────────────────────
    const eg = document.getElementById('companyEntityGrid');
    const addr = [_data.street, _data.city, _data.state, _data.zip].filter(Boolean).join(', ');
    eg.innerHTML = `
      ${_field('Legal Name', _data.legal_name)}
      ${_field('DBA / Trade Name', _data.dba)}
      ${_field('Entity Type', _data.entity_type)}
      ${_field('State of Formation', _data.state_of_formation)}
      ${_field('Formation Date', _data.formation_date ? new Date(_data.formation_date + 'T00:00:00').toLocaleDateString('en-US', {month:'long', day:'numeric', year:'numeric'}) : '')}
      ${_field('EIN / Tax ID', _data.ein)}
      ${_field('TX Taxpayer Number', _data.taxpayer_number)}
      ${_field('SOS File Number', _data.sos_file_number)}
      ${_field('Registered Agent', _data.registered_agent)}
      ${_field('Franchise Tax Status', _data.franchise_tax_status)}
      ${_field('Principal Address', addr)}
      ${_field('Phone', _data.phone)}
      ${_field('Website', _data.website)}
    `;

    // Ownership
    const og = document.getElementById('companyOwnershipGrid');
    let ownerHtml = '';

    if (_data.gp_name) {
      ownerHtml += `<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;margin-bottom:8px">
        <div style="width:36px;height:36px;background:#2563EB;border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:14px">GP</div>
        <div style="flex:1">
          <div style="font-size:13px;font-weight:600;color:#1E293B">${_esc(_data.gp_name)}</div>
          <div style="font-size:11px;color:#64748B">General Partner</div>
        </div>
        <div style="font-size:14px;font-weight:700;color:#2563EB">${_esc(_data.gp_interest || '')}</div>
      </div>`;
    }

    const lps = _data.limited_partners || [];
    lps.forEach(lp => {
      const parts = lp.split('\u2014').map(s => s.trim());
      const name = parts[0] || '';
      const interest = parts[1] || '';
      ownerHtml += `<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;margin-bottom:8px">
        <div style="width:36px;height:36px;background:#64748B;border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:14px">LP</div>
        <div style="flex:1">
          <div style="font-size:13px;font-weight:600;color:#1E293B">${_esc(name)}</div>
          <div style="font-size:11px;color:#64748B">Limited Partner</div>
        </div>
        <div style="font-size:14px;font-weight:700;color:#475569">${_esc(interest)}</div>
      </div>`;
    });
    og.innerHTML = ownerHtml || '<div style="color:#999;font-size:12px">No ownership data</div>';

    // Related entities
    const rg = document.getElementById('companyRelatedGrid');
    const entities = _data.related_entities || [];
    if (entities.length > 0) {
      rg.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:10px">${
        entities.map(e => {
          const parts = e.split('\u2014').map(s => s.trim());
          const name = parts[0] || '';
          const type = parts[1] || '';
          const details = parts[2] || '';
          return `<div style="padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px">
            <div style="font-size:13px;font-weight:600;color:#1E293B">${_esc(name)}</div>
            <div style="font-size:11px;color:#2563EB;font-weight:500;margin-top:2px">${_esc(type)}</div>
            ${details ? `<div style="font-size:11px;color:#64748B;margin-top:4px">${_esc(details)}</div>` : ''}
          </div>`;
        }).join('')
      }</div>`;
    } else {
      rg.innerHTML = '<div style="color:#999;font-size:12px">No related entities</div>';
    }

    // Key contacts
    const cg = document.getElementById('companyContactsGrid');
    const contacts = _data.contacts || [];
    if (contacts.length > 0) {
      cg.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px">${
        contacts.map(c => {
          const parts = c.split('\u2014').map(s => s.trim());
          const name = parts[0] || '';
          const role = parts[1] || '';
          const phone = parts[2] || '';
          const email = parts[3] || '';
          return `<div style="padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px">
            <div style="font-size:13px;font-weight:600;color:#1E293B">${_esc(name)}</div>
            <div style="font-size:11px;color:#2563EB;font-weight:500;margin-top:2px">${_esc(role)}</div>
            ${phone ? `<div style="font-size:11px;color:#64748B;margin-top:4px">${_esc(phone)}</div>` : ''}
            ${email ? `<div style="font-size:11px;color:#64748B">${_esc(email)}</div>` : ''}
          </div>`;
        }).join('')
      }</div>`;
    } else {
      cg.innerHTML = '<div style="color:#999;font-size:12px">No contacts</div>';
    }

    // Documents (TMS LP only)
    const dl = document.getElementById('companyDocsList');
    const docs = _data.documents || [];
    if (docs.length > 0) {
      dl.innerHTML = docs.map((d, idx) => {
        const ext = (d.name.split('.').pop() || '').toLowerCase();
        const icon = ext === 'pdf' ? '&#x1F4C4;' : '&#x1F4CE;';
        return `<div class="cp-doc-row" data-doc-idx="${idx}" style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;transition:background 0.15s" onmouseover="this.style.background='#EFF6FF'" onmouseout="this.style.background='#F8FAFC'">
          <span style="font-size:14px;cursor:pointer" data-action="open">${icon}</span>
          <span style="font-size:12px;color:#1E40AF;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer" title="${_esc(d.name)}" data-action="open">${_esc(d.name)}</span>
          <span style="font-size:10px;color:#94A3B8;text-transform:uppercase;font-weight:600">${ext}</span>
          <span data-action="delete" title="Delete this document"
                style="cursor:pointer;color:#DC2626;font-weight:700;font-size:14px;padding:0 6px">&times;</span>
        </div>`;
      }).join('');
      dl.querySelectorAll('.cp-doc-row').forEach(row => {
        const idx = parseInt(row.dataset.docIdx);
        row.querySelectorAll('[data-action="open"]').forEach(el => {
          el.addEventListener('click', () => openDoc(docs[idx].path));
        });
        const delBtn = row.querySelector('[data-action="delete"]');
        if (delBtn) {
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteDoc('tms', docs[idx].name);
          });
        }
      });
    } else {
      dl.innerHTML = '<div style="color:#999;font-size:12px">No documents attached</div>';
    }
  }

  async function attachDoc(entityId) {
    try {
      const result = await API.uploadCompanyDoc(entityId);
      if (result && result.cancelled) return;
      if (!result || result.success === false) {
        window.App.showError((result && result.error) || 'Upload failed');
        return;
      }
      window.App.showToast('Document attached');
      await load();
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function deleteDoc(entityId, filename) {
    const ok = confirm(`Delete "${filename}"? This removes the file from disk.`);
    if (!ok) return;
    try {
      const result = await API.deleteCompanyDoc(entityId, filename);
      if (!result || result.success === false) {
        window.App.showError((result && result.error) || 'Delete failed');
        return;
      }
      window.App.showToast('Document deleted');
      await load();
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    }
  }

  async function openDoc(filePath) {
    try {
      const result = await API.openContractDocument(filePath);
      if (!result.success) window.App.showError(result.error || 'Failed to open document');
    } catch (e) {
      window.App.showError('Failed to open document: ' + e.message);
    }
  }

  function toggleEdit() {
    _populateForm();
    document.getElementById('companyEditModal').classList.add('active');
  }

  function closeEdit() {
    document.getElementById('companyEditModal').classList.remove('active');
  }

  function _populateForm() {
    document.getElementById('cpLegalName').value = _data.legal_name || '';
    document.getElementById('cpDba').value = _data.dba || '';
    document.getElementById('cpEntityType').value = _data.entity_type || '';
    document.getElementById('cpStateOfFormation').value = _data.state_of_formation || '';
    document.getElementById('cpFormationDate').value = _data.formation_date || '';
    document.getElementById('cpEin').value = _data.ein || '';
    document.getElementById('cpTaxpayerNumber').value = _data.taxpayer_number || '';
    document.getElementById('cpSosFileNumber').value = _data.sos_file_number || '';
    document.getElementById('cpRegisteredAgent').value = _data.registered_agent || '';
    document.getElementById('cpFranchiseTaxStatus').value = _data.franchise_tax_status || '';
    document.getElementById('cpStreet').value = _data.street || '';
    document.getElementById('cpCity').value = _data.city || '';
    document.getElementById('cpState').value = _data.state || '';
    document.getElementById('cpZip').value = _data.zip || '';
    document.getElementById('cpPhone').value = _data.phone || '';
    document.getElementById('cpWebsite').value = _data.website || '';
    document.getElementById('cpGpName').value = _data.gp_name || '';
    document.getElementById('cpGpInterest').value = _data.gp_interest || '';
    document.getElementById('cpLimitedPartners').value = (_data.limited_partners || []).join('\n');
    document.getElementById('cpRelatedEntities').value = (_data.related_entities || []).join('\n');
    document.getElementById('cpContacts').value = (_data.contacts || []).join('\n');
    document.getElementById('cpNotes').value = _data.notes || '';
  }

  async function save() {
    const updated = {
      ..._data,
      legal_name: document.getElementById('cpLegalName').value.trim(),
      dba: document.getElementById('cpDba').value.trim(),
      entity_type: document.getElementById('cpEntityType').value.trim(),
      state_of_formation: document.getElementById('cpStateOfFormation').value.trim(),
      formation_date: document.getElementById('cpFormationDate').value,
      ein: document.getElementById('cpEin').value.trim(),
      taxpayer_number: document.getElementById('cpTaxpayerNumber').value.trim(),
      sos_file_number: document.getElementById('cpSosFileNumber').value.trim(),
      registered_agent: document.getElementById('cpRegisteredAgent').value.trim(),
      franchise_tax_status: document.getElementById('cpFranchiseTaxStatus').value.trim(),
      street: document.getElementById('cpStreet').value.trim(),
      city: document.getElementById('cpCity').value.trim(),
      state: document.getElementById('cpState').value.trim(),
      zip: document.getElementById('cpZip').value.trim(),
      phone: document.getElementById('cpPhone').value.trim(),
      website: document.getElementById('cpWebsite').value.trim(),
      gp_name: document.getElementById('cpGpName').value.trim(),
      gp_interest: document.getElementById('cpGpInterest').value.trim(),
      limited_partners: document.getElementById('cpLimitedPartners').value.trim().split('\n').filter(Boolean),
      related_entities: document.getElementById('cpRelatedEntities').value.trim().split('\n').filter(Boolean),
      contacts: document.getElementById('cpContacts').value.trim().split('\n').filter(Boolean),
      notes: document.getElementById('cpNotes').value.trim(),
    };

    window.App.showSpinner();
    try {
      const result = await API.saveCompany(updated);
      if (result.success) {
        closeEdit();
        window.App.showToast('Company profile saved');
        await load();
      } else {
        window.App.showError(result.error || 'Failed to save');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  window.CompanyPage = { load, toggleEdit, closeEdit, save, openDoc, switchEntity, attachDoc, deleteDoc };
  return { load };
})();
