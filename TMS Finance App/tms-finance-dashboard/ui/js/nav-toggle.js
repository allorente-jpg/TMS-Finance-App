/**
 * nav-toggle.js — sidebar expand/collapse helpers.
 *
 * Exposed on window so the `onclick` attributes in index.html's
 * sidebar sections and sub-headers can call them. Previously defined
 * inline at the bottom of index.html; moved here so the only inline
 * <script> block in the entry HTML is gone and a stricter CSP can be
 * applied in a future cleanup.
 */
window._navToggle = function (el) {
  var g = el.nextElementSibling;
  if (!g || !g.classList.contains('nav-group')) return;
  var isOpen = g.classList.toggle('open');
  var arrow = el.querySelector('.sec-arrow');
  if (arrow) arrow.textContent = isOpen ? '\u25BE' : '\u25B8';
};

window._subToggle = function (el) {
  var g = el.nextElementSibling;
  if (!g || !g.classList.contains('nav-subgroup')) return;
  var isOpen = g.classList.toggle('open');
  var arrow = el.querySelector('.sub-arrow');
  if (arrow) arrow.textContent = isOpen ? '\u25BE' : '\u25B8';
};
