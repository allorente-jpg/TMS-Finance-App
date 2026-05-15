/**
 * orgChart.js — Organizational Chart
 *
 * Uses d3-org-chart (bumbeishvili/org-chart) — MIT licensed, offline-bundled.
 * Requires (in order): d3.min.js → d3-flextree.js → d3-org-chart.min.js
 *
 * Views:
 *   🌳 Hierarchy  — interactive d3-org-chart (compact, collapsible, pan/zoom)
 *   🏢 By Entity  — cards grouped by entity → department
 */
const OrgChartPage = (() => {
  let _employees = [];
  let _chart     = null;   // d3-org-chart instance
  let _view      = 'tree';
  let _filter    = 'all';  // 'all' | 'TMS' | 'QHEUSA' | 'QHEMEX'

  const _esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // ── Colour palette ────────────────────────────────────────────────────────
  const EC = {
    TMS:    { bg: '#EFF6FF', border: '#2563EB', text: '#1E40AF', sub: '#3B82F6' },
    QHEUSA: { bg: '#F0FDF4', border: '#16A34A', text: '#15803D', sub: '#22C55E' },
    QHEMEX: { bg: '#F5F3FF', border: '#7C3AED', text: '#6D28D9', sub: '#8B5CF6' },
  };

  const DC = {
    Executive: '#1E3A5F', Finance: '#B45309', IT: '#6D28D9',
    Operations: '#0369A1', Sales: '#15803D', Marketing: '#BE185D',
    Warehouse: '#475569', Administration: '#4B5563', Traffic: '#C2410C',
    FFWD: '#0F766E', Security: '#991B1B',
  };

  // ── Load ──────────────────────────────────────────────────────────────────
  async function load() {
    try { _employees = await API.getEmployees(); } catch { _employees = []; }
    _render();
  }

  // ── Data preparation ──────────────────────────────────────────────────────
  function _visibleEmps() {
    const active    = _employees.filter(e => (e.status || 'Active') === 'Active');
    const filtered  = _filter === 'all' ? active : active.filter(e => (e.entity || 'TMS') === _filter);
    const validIds  = new Set(filtered.map(e => e.id));

    // d3-org-chart needs flat array with {id, parentId}
    return filtered.map(e => ({
      ...e,
      // Only link to parent if parent is also visible
      parentId: (e.supervisor && validIds.has(e.supervisor)) ? e.supervisor : null,
    }));
  }

  // ── Card template ─────────────────────────────────────────────────────────
  function _cardHtml(d) {
    const e      = d.data;
    const entity = e.entity || 'TMS';
    const ec     = EC[entity] || EC.TMS;
    const dept   = e.department || '';
    const dc     = DC[dept] || '#64748B';
    const elabel = entity === 'QHEUSA' ? 'QHE USA' : entity === 'QHEMEX' ? 'QHE MEX' : entity;
    const initials = (e.full_name || '?').split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase();

    return `
      <div style="
        font-family: Inter, system-ui, sans-serif;
        background: ${ec.bg};
        border: 1.5px solid ${ec.border};
        border-radius: 10px;
        width: ${d.width}px;
        height: ${d.height}px;
        box-sizing: border-box;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      ">
        <!-- Dept colour bar -->
        <div style="height:4px;background:${dc};flex-shrink:0"></div>
        <!-- Body -->
        <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;flex:1;min-height:0">
          <!-- Avatar -->
          <div style="
            width:36px;height:36px;border-radius:50%;
            background:${ec.border};color:white;
            display:flex;align-items:center;justify-content:center;
            font-size:13px;font-weight:700;flex-shrink:0;
            letter-spacing:0.5px;
          ">${initials}</div>
          <!-- Text -->
          <div style="overflow:hidden;min-width:0;flex:1">
            <div style="
              font-size:11px;font-weight:700;color:#1E293B;
              white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
              line-height:1.3;margin-bottom:2px;
            " title="${_esc(e.full_name)}">${_esc(e.full_name)}</div>
            <div style="
              font-size:10px;color:#64748B;
              white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
              line-height:1.3;margin-bottom:4px;
            " title="${_esc(e.position||'')}">${_esc(e.position || '—')}</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              ${dept ? `<span style="font-size:9px;font-weight:600;padding:1px 6px;border-radius:8px;background:${dc}22;color:${dc}">${_esc(dept)}</span>` : ''}
              <span style="font-size:9px;font-weight:600;padding:1px 6px;border-radius:8px;background:${ec.border}22;color:${ec.border}">${elabel}</span>
            </div>
          </div>
        </div>
      </div>`;
  }

  // ── Tree view ─────────────────────────────────────────────────────────────
  function _renderTree(container) {
    const data = _visibleEmps();

    const OrgChart = window.d3 && window.d3.OrgChart;
    if (!OrgChart) {
      container.innerHTML = `<div style="padding:40px;color:#EF4444">
        d3-org-chart not loaded.</div>`;
      return;
    }

    _chart = new OrgChart()
      .container(container)
      .data(data)
      .nodeWidth(() => 220)
      .nodeHeight(() => 80)
      .compactMarginBetween(() => 12)
      .compactMarginPair(() => 20)
      .siblingsMargin(() => 12)
      .childrenMargin(() => 40)
      .compact(true)
      .nodeContent(d => _cardHtml(d))
      // Link style
      .linkUpdate(function() {
        d3.select(this)
          .attr('stroke', '#CBD5E1')
          .attr('stroke-width', 1.5);
      })
      .render()
      .fit();
  }

  // ── Main render ───────────────────────────────────────────────────────────
  function _render() {
    const c = document.getElementById('orgChartContent');
    if (!c) return;

    _chart = null;

    const active  = _employees.filter(e => (e.status || 'Active') === 'Active');
    const tms     = active.filter(e => (e.entity || 'TMS') === 'TMS').length;
    const qheusa  = active.filter(e => e.entity === 'QHEUSA').length;
    const qhemex  = active.filter(e => e.entity === 'QHEMEX').length;

    const filterBtn = (val, label) =>
      `<button class="oc-btn${_filter === val ? ' oc-btn-active' : ''}"
        onclick="window.OrgChartPage.setFilter('${val}')">${label}</button>`;

    c.innerHTML = `
    ${_css()}
    <div class="oc-controls">
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="oc-btn${_view === 'tree' ? ' oc-btn-active' : ''}"
          onclick="window.OrgChartPage.setView('tree')">🌳 Hierarchy</button>
        <button class="oc-btn${_view === 'entity' ? ' oc-btn-active' : ''}"
          onclick="window.OrgChartPage.setView('entity')">🏢 By Entity</button>
      </div>

      ${_view === 'tree' ? `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${filterBtn('all', 'All')}
        ${filterBtn('TMS', 'TMS')}
        ${filterBtn('QHEUSA', 'QHE USA')}
        ${filterBtn('QHEMEX', 'QHE MEX')}
      </div>
      <div style="display:flex;gap:4px">
        <button class="oc-btn" onclick="window.OrgChartPage.expandAll()"   title="Expand all">Expand All</button>
        <button class="oc-btn" onclick="window.OrgChartPage.collapseAll()" title="Collapse all">Collapse All</button>
        <button class="oc-btn" onclick="window.OrgChartPage.fit()"         title="Fit to screen">⊞ Fit</button>
        <button class="oc-btn" onclick="window.OrgChartPage.exportSvg()"   title="Export SVG">⬇ SVG</button>
      </div>
      ` : ''}

      <div style="display:flex;gap:14px;font-size:11px;align-items:center;margin-left:auto;flex-wrap:wrap">
        <span style="display:flex;align-items:center;gap:4px">
          <span class="oc-dot" style="background:#2563EB"></span><strong>TMS</strong> ${tms}
        </span>
        <span style="display:flex;align-items:center;gap:4px">
          <span class="oc-dot" style="background:#16A34A"></span><strong>QHE USA</strong> ${qheusa}
        </span>
        <span style="display:flex;align-items:center;gap:4px">
          <span class="oc-dot" style="background:#7C3AED"></span><strong>QHE MEX</strong> ${qhemex}
        </span>
        <span style="color:#6B7280">${active.length} active</span>
      </div>
    </div>

    <div id="ocBody" style="
      background: white;
      border: 1px solid #E5E7EB;
      border-radius: 10px;
      ${_view === 'tree' ? 'height: calc(100vh - 220px); min-height: 500px; overflow: hidden;' : 'padding: 20px;'}
    ">
      ${_view === 'tree' ? '' : _renderByEntityHtml(active)}
    </div>`;

    if (_view === 'tree') {
      _renderTree(document.getElementById('ocBody'));
    }
  }

  // ── Controls ──────────────────────────────────────────────────────────────
  function expandAll()   { if (_chart) _chart.expandAll().fit(); }
  function collapseAll() { if (_chart) _chart.collapseAll().fit(); }
  function fit()         { if (_chart) _chart.fit(); }

  function exportSvg() {
    if (_chart) _chart.exportImg({ full: true, scale: 2 });
  }

  // ── By Entity view ────────────────────────────────────────────────────────
  function _renderByEntityHtml(active) {
    const entities = [
      { key: 'TMS',    label: 'Trade Management Solutions LP', icon: '💰', filter: e => (e.entity || 'TMS') === 'TMS' },
      { key: 'QHEUSA', label: 'QHE Logistics Inc.',            icon: '🚛', filter: e => e.entity === 'QHEUSA' },
      { key: 'QHEMEX', label: 'QHE Logistics Mexico',          icon: '🇲🇽', filter: e => e.entity === 'QHEMEX' },
    ];
    const idMap = Object.fromEntries(active.map(e => [e.id, e]));
    let html = '';

    entities.forEach(ent => {
      const emps = active.filter(ent.filter);
      if (!emps.length) return;
      const ec = EC[ent.key];
      const byDept = {};
      emps.forEach(e => {
        const d = e.department || 'Other';
        (byDept[d] = byDept[d] || []).push(e);
      });

      html += `
      <div style="margin-bottom:28px">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;
                    padding:10px 16px;background:${ec.bg};border-radius:8px;border:1.5px solid ${ec.border}">
          <span style="font-size:20px">${ent.icon}</span>
          <div>
            <div style="font-size:13px;font-weight:800;color:${ec.text}">${ent.label}</div>
            <div style="font-size:10px;color:${ec.sub};font-weight:600">${emps.length} active · ${Object.keys(byDept).length} depts</div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">`;

      Object.entries(byDept).sort(([a], [b]) => a.localeCompare(b)).forEach(([dept, dEmps]) => {
        const dc = DC[dept] || '#6B7280';
        dEmps.sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
        html += `
          <div style="background:white;border:1.5px solid #E5E7EB;border-radius:8px;overflow:hidden;
                      min-width:180px;flex:1;max-width:260px;box-shadow:0 1px 4px rgba(0,0,0,0.05)">
            <div style="background:${dc};padding:7px 12px;display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:11px;font-weight:800;color:white;text-transform:uppercase;letter-spacing:0.4px">${_esc(dept)}</span>
              <span style="font-size:10px;color:white;opacity:0.85;background:rgba(255,255,255,0.2);
                           padding:1px 7px;border-radius:8px">${dEmps.length}</span>
            </div>
            <div>`;
        dEmps.forEach(e => {
          const supName = e.supervisor ? (idMap[e.supervisor]?.full_name || '') : '';
          html += `
              <div style="padding:8px 12px;border-bottom:1px solid #F1F5F9">
                <div style="font-size:11px;font-weight:700;color:#1E293B;margin-bottom:1px">${_esc(e.full_name)}</div>
                <div style="font-size:10px;color:#64748B;margin-bottom:${supName ? '3px' : '0'}">${_esc(e.position || '—')}</div>
                ${supName ? `<div style="font-size:9px;color:#94A3B8">↑ ${_esc(supName)}</div>` : ''}
              </div>`;
        });
        html += `</div></div>`;
      });

      html += `</div></div><div style="border-top:2px solid #F1F5F9;margin-bottom:28px"></div>`;
    });
    return html;
  }

  // ── Styles ────────────────────────────────────────────────────────────────
  function _css() {
    return `<style>
      .oc-controls {
        display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
        background: white; border: 1px solid #E5E7EB; border-radius: 10px;
        padding: 12px 16px; margin-bottom: 14px;
      }
      .oc-btn {
        padding: 5px 12px; border-radius: 6px; border: 1.5px solid #D1D5DB;
        font-size: 11px; font-weight: 600; cursor: pointer;
        font-family: inherit; background: #fff; color: #374151;
        white-space: nowrap;
      }
      .oc-btn:hover   { background: #F3F4F6; }
      .oc-btn-active  { background: #2563EB !important; color: #fff !important; border-color: #2563EB !important; }
      .oc-dot         { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
    </style>`;
  }

  // ── Public API ────────────────────────────────────────────────────────────
  function setView(v)   { _view = v; _render(); }
  function setFilter(f) { _filter = f; _render(); }

  return { load, setView, setFilter, expandAll, collapseAll, fit, exportSvg };
})();

window.OrgChartPage = OrgChartPage;
