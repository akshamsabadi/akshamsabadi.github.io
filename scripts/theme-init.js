/* Always default to dark midnight-navy on first visit; honour explicit saved toggle only. */
(function () {
  'use strict';
  var saved = null;
  try {
    saved = window.localStorage.getItem('ak-theme');
  } catch (_) {
    saved = null;
  }
  var theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f1ea' : '#040b1f');
})();
