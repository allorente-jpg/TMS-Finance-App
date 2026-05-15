/**
 * monthFilter.js — Shared month multi-select filter component
 *
 * Each page calls MonthFilter.init(containerId, reloadFn) once in its load().
 * MonthFilter renders toggle buttons. Clicking a button updates state and
 * calls the reloadFn. Pages call MonthFilter.getMonths() to get the array
 * (or null for all) and pass it to API calls.
 */
const MonthFilter = (() => {
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  // Per-container state
  const _containers = {};

  /**
   * Initialize a month filter in a container.
   * Safe to call multiple times — only builds on first call or if container was emptied.
   */
  function init(containerId, reloadFn) {
    if (!_containers[containerId]) {
      _containers[containerId] = { selected: null, reloadFn: reloadFn };
    } else {
      _containers[containerId].reloadFn = reloadFn;
    }

    const el = document.getElementById(containerId);
    if (!el) return;

    // Only build if empty
    if (!el.querySelector('[data-mf-cid]')) {
      _paint(containerId);
    }
  }

  function _paint(cid) {
    const el = document.getElementById(cid);
    if (!el) return;
    const sel = _containers[cid] ? _containers[cid].selected : null;

    const btns = [];

    // "All" button
    const allOn = !sel;
    btns.push(`<button data-mf-cid="${cid}" data-mf-m="all" onclick="MonthFilter.toggle('${cid}','all')" `
      + `style="padding:4px 10px;font-size:11px;font-weight:${allOn?700:500};border-radius:4px;`
      + `border:1px solid ${allOn?'#2563EB':'#D1D5DB'};`
      + `background:${allOn?'#EFF6FF':'#fff'};color:${allOn?'#2563EB':'#6B7280'};cursor:pointer">`
      + `All</button>`);

    // Month buttons
    MONTHS.forEach((label, i) => {
      const m = i + 1;
      const on = sel && sel.includes(m);
      btns.push(`<button data-mf-cid="${cid}" data-mf-m="${m}" onclick="MonthFilter.toggle('${cid}','${m}')" `
        + `style="padding:4px 8px;font-size:10px;font-weight:${on?700:500};border-radius:4px;`
        + `border:1px solid ${on?'#2563EB':'#D1D5DB'};`
        + `background:${on?'#EFF6FF':'#fff'};color:${on?'#2563EB':'#6B7280'};cursor:pointer">`
        + `${label}</button>`);
    });

    el.innerHTML = `<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">`
      + `<span style="font-size:11px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:0.3px;margin-right:4px">Period:</span>`
      + btns.join('')
      + `</div>`;
  }

  /**
   * Called from inline onclick on each button.
   */
  function toggle(cid, value) {
    const c = _containers[cid];
    if (!c) return;

    if (value === 'all') {
      c.selected = null;
    } else {
      const m = parseInt(value);
      if (!c.selected) {
        c.selected = [m];
      } else if (c.selected.includes(m)) {
        c.selected = c.selected.filter(x => x !== m);
        if (!c.selected.length) c.selected = null;
      } else {
        c.selected = [...c.selected, m].sort((a, b) => a - b);
      }
    }

    // Repaint buttons to reflect new state
    _paint(cid);

    // Trigger the page reload
    if (c.reloadFn) c.reloadFn();
  }

  /**
   * Get the currently selected months for a container.
   * Returns array like [1,3,6] or null (meaning all months).
   */
  function getMonths(cid) {
    return _containers[cid] ? _containers[cid].selected : null;
  }

  // Aliases for backward compat
  function render(cid, fn) { init(cid, fn); }
  function getSelected(cid) { return getMonths(cid); }

  return { init, render, toggle, getMonths, getSelected };
})();

window.MonthFilter = MonthFilter;
