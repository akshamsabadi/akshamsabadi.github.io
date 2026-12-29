/* Inline SVG social icons. */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    var keys = Object.keys(attrs);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (attrs[k] !== undefined && attrs[k] !== null) {
        node.setAttribute(k, String(attrs[k]));
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function createSocialIcon(kind) {
    var svg = el('svg', {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.75',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    if (kind === 'linkedin') {
      el('rect', { x: '3', y: '3', width: '18', height: '18', rx: '3' }, svg);
      el('path', { d: 'M8 11v5M8 8v.01M12 16v-5M16 16v-3a2 2 0 0 0-4 0' }, svg);
    } else if (kind === 'github') {
      el('path', { d: 'M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21' }, svg);
    } else if (kind === 'scholar') {
      el('path', { d: 'M2 10l10-5 10 5-10 5-10-5z' }, svg);
      el('path', { d: 'M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5' }, svg);
      el('path', { d: 'M22 10v5' }, svg);
    } else if (kind === 'orcid') {
      el('circle', { cx: '12', cy: '12', r: '9' }, svg);
      el('path', { d: 'M9 10.5v5.5M9 7.8v.01M12.5 16v-8h2.1a3.2 3.2 0 0 1 0 6.4h-2.1' }, svg);
    } else {
      el('rect', { x: '3', y: '5', width: '18', height: '14', rx: '2' }, svg);
      el('path', { d: 'M3 7l9 6 9-6' }, svg);
    }
    return svg;
  }

  window.SiteIcons = {
    createSocialIcon: createSocialIcon
  };
})();
