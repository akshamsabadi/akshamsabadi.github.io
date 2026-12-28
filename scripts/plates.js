/* ==========================================================================
   Bespoke SVG artwork — constructed strictly via DOM createElementNS
   (no innerHTML / outerHTML / string HTML parsing).
   ========================================================================== */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function txt(str, attrs, parent) {
    var node = el('text', attrs, parent);
    node.textContent = str;
    return node;
  }

  /* ---- 1. Featured paper SVG fallback plates (used only if an image is unavailable) ---- */
  function createPaperPlate(kind) {
    var svg = el('svg', { viewBox: '0 0 180 120', fill: 'none', 'aria-hidden': 'true' });

    if (kind === 'isodde') {
      // Interlocking receptor contour + ligand interaction graph
      var bg = el('g', { stroke: 'var(--rule)', 'stroke-width': '0.8' }, svg);
      for (var i = 0; i < 6; i++) {
        el('circle', { cx: 66, cy: 62, r: 22 + i * 11, opacity: (0.42 - i * 0.055).toFixed(2) }, bg);
      }
      el('path', {
        d: 'M 24 88 C 30 46, 56 24, 92 28 C 118 31, 130 46, 126 62 C 122 76, 102 74, 96 86 C 90 98, 56 106, 24 88 Z',
        stroke: 'var(--cyan)', 'stroke-width': '1.6', fill: 'var(--cyan-soft)'
      }, svg);
      el('path', {
        d: 'M 104 42 C 124 30, 152 38, 158 60 C 163 80, 144 98, 120 94 C 102 91, 96 76, 102 64 C 108 52, 92 50, 104 42 Z',
        stroke: 'var(--magenta)', 'stroke-width': '1.6', fill: 'var(--magenta-soft)'
      }, svg);
      // Interface contact dashed lines
      var links = [[86, 52, 112, 48], [94, 62, 118, 62], [88, 74, 114, 78], [76, 62, 102, 56]];
      links.forEach(function (l) {
        el('line', {
          x1: l[0], y1: l[1], x2: l[2], y2: l[3],
          stroke: 'var(--gold)', 'stroke-width': '1.2', 'stroke-dasharray': '2.5 2.5'
        }, svg);
        el('circle', { cx: l[0], cy: l[1], r: '2.4', fill: 'var(--cyan)' }, svg);
        el('circle', { cx: l[2], cy: l[3], r: '2.4', fill: 'var(--magenta)' }, svg);
      });
      // Small pairwise confidence matrix inset
      for (var r = 0; r < 5; r++) {
        for (var c = 0; c < 5; c++) {
          var v = Math.abs(r - c) <= 1 ? 0.72 : (r + c) % 3 === 0 ? 0.36 : 0.14;
          el('rect', {
            x: 136 + c * 6, y: 14 + r * 6, width: 4.6, height: 4.6, rx: '0.8',
            fill: r === c ? 'var(--gold)' : 'var(--cyan)', opacity: v
          }, svg);
        }
      }
      txt('INTERACTION', { x: 12, y: 18, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)', 'letter-spacing': '0.1em' }, svg);
    } else if (kind === 'bicyclic') {
      // Constrained bicyclic peptide: TBMB central aromatic scaffold + 2 macrocyclic loops
      // Left macrocyclic loop (cyan)
      el('path', {
        d: 'M 72 48 C 40 16, 18 46, 36 74 C 48 92, 72 90, 84 78',
        stroke: 'var(--cyan)', 'stroke-width': '3', 'stroke-linecap': 'round', fill: 'none'
      }, svg);
      // Right macrocyclic loop (magenta)
      el('path', {
        d: 'M 108 48 C 140 16, 162 46, 144 74 C 132 92, 108 90, 96 78',
        stroke: 'var(--magenta)', 'stroke-width': '3', 'stroke-linecap': 'round', fill: 'none'
      }, svg);
      // Residue beads along loops
      var beads = [
        [52, 34, 'var(--cyan)'], [34, 48, 'var(--cyan)'], [33, 68, 'var(--cyan)'], [48, 84, 'var(--cyan)'], [66, 86, 'var(--cyan)'],
        [128, 34, 'var(--magenta)'], [146, 48, 'var(--magenta)'], [147, 68, 'var(--magenta)'], [132, 84, 'var(--magenta)'], [114, 86, 'var(--magenta)']
      ];
      beads.forEach(function (b) {
        el('circle', { cx: b[0], cy: b[1], r: '3.6', fill: 'var(--plate-bg)', stroke: b[2], 'stroke-width': '1.6' }, svg);
      });
      // Central TBMB benzene ring (gold)
      el('polygon', {
        points: '90,46 102,53 102,67 90,74 78,67 78,53',
        fill: 'var(--gold-soft)', stroke: 'var(--gold)', 'stroke-width': '1.8', 'stroke-linejoin': 'round'
      }, svg);
      el('circle', { cx: 90, cy: 60, r: '6.5', stroke: 'var(--gold)', 'stroke-width': '1.1', opacity: '0.8' }, svg);
      // Three Cys-thioether arms + S nodes
      var arms = [[78, 53, 70, 47], [102, 53, 110, 47], [90, 74, 90, 84]];
      arms.forEach(function (a) {
        el('line', { x1: a[0], y1: a[1], x2: a[2], y2: a[3], stroke: 'var(--gold)', 'stroke-width': '1.8' }, svg);
        el('circle', { cx: a[2], cy: a[3], r: '5.2', fill: 'var(--plate-bg)', stroke: 'var(--gold)', 'stroke-width': '1.4' }, svg);
        txt('S', { x: a[2], y: a[3] + 2.6, 'text-anchor': 'middle', class: 'mono', 'font-size': '7', 'font-weight': '600', fill: 'var(--gold)' }, svg);
      });
      // Bridge to third Cys
      el('path', { d: 'M 84 78 Q 87 84 90 84 Q 93 84 96 78', stroke: 'var(--ink-secondary)', 'stroke-width': '1.4' }, svg);
      txt('BICYCLE · 3×CYS', { x: 12, y: 18, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)', 'letter-spacing': '0.1em' }, svg);
    } else if (kind === 'affibody') {
      // Three-helix bundle affibody captured on lateral-flow diagnostic strip
      el('rect', { x: 18, y: 88, width: 144, height: 14, rx: '3', fill: 'var(--surface-subtle)', stroke: 'var(--rule)' }, svg);
      el('line', { x1: 90, y1: 88, x2: 90, y2: 102, stroke: 'var(--magenta)', 'stroke-width': '3.2' }, svg);
      el('line', { x1: 128, y1: 88, x2: 128, y2: 102, stroke: 'var(--cyan)', 'stroke-width': '2', opacity: '0.65' }, svg);
      txt('T', { x: 90, y: 112, 'text-anchor': 'middle', class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)' }, svg);
      txt('C', { x: 128, y: 112, 'text-anchor': 'middle', class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)' }, svg);
      // 3 sleek parallel coiled alpha helices
      var hx = [
        { x: 64, color: 'var(--cyan)', h: 48, y0: 30 },
        { x: 90, color: 'var(--gold)', h: 52, y0: 26 },
        { x: 116, color: 'var(--magenta)', h: 48, y0: 30 }
      ];
      // Connecting turns
      el('path', { d: 'M 64 30 C 64 16, 90 16, 90 26', stroke: 'var(--ink-muted)', 'stroke-width': '1.5' }, svg);
      el('path', { d: 'M 90 78 C 90 88, 116 88, 116 78', stroke: 'var(--ink-muted)', 'stroke-width': '1.5' }, svg);
      hx.forEach(function (h) {
        var pts = [];
        for (var s = 0; s <= 40; s++) {
          var t = s / 40;
          var px = h.x + Math.sin(t * Math.PI * 7) * 7.2;
          var py = h.y0 + t * h.h;
          pts.push((s === 0 ? 'M ' : 'L ') + px.toFixed(1) + ' ' + py.toFixed(1));
        }
        el('path', { d: pts.join(' '), stroke: h.color, 'stroke-width': '2.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
      });
      txt('α3 AFFIBODY · LFA', { x: 12, y: 18, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)', 'letter-spacing': '0.1em' }, svg);
    } else {
      // Clean light-matte nanozyme emblem (awaiting user-supplied TOC/Fig. 1 image)
      svg.setAttribute('viewBox', '0 0 120 120');
      for (var r2 = 0; r2 < 3; r2++) {
        el('circle', {
          cx: 60, cy: 60, r: 24 + r2 * 12,
          stroke: r2 % 2 === 0 ? '#8d5a00' : '#006c88',
          'stroke-width': '1.2', 'stroke-dasharray': r2 === 1 ? '4 4' : undefined,
          opacity: (0.45 - r2 * 0.1).toFixed(2)
        }, svg);
      }
      el('polygon', {
        points: '60,38 79,49 79,71 60,82 41,71 41,49',
        fill: 'rgba(141, 90, 0, 0.12)', stroke: '#8d5a00', 'stroke-width': '2'
      }, svg);
      el('path', { d: 'M 60 38 L 60 82 M 41 49 L 79 71 M 79 49 L 41 71', stroke: '#8d5a00', 'stroke-width': '1', opacity: '0.55' }, svg);
      [[28, 42, '#006c88'], [92, 42, '#a61c6d'], [26, 78, '#006c88'], [94, 78, '#a61c6d'], [60, 18, '#8d5a00']].forEach(function (o) {
        el('circle', { cx: o[0], cy: o[1], r: '3.6', fill: o[2] }, svg);
      });
    }

    return svg;
  }

  /* ---- 2. Tool preview SVG plates (280 x 128) ---- */
  function createToolPlate(kind) {
    var svg = el('svg', { viewBox: '0 0 280 128', fill: 'none', 'aria-hidden': 'true' });

    if (kind === 'tool-lod') {
      // Shaded LOD zone
      el('rect', { x: 30, y: 18, width: 58, height: 88, fill: 'var(--gold-soft)', opacity: '0.55' }, svg);
      // Axes with broken-log hatch
      el('line', { x1: 30, y1: 18, x2: 30, y2: 106, stroke: 'var(--rule)', 'stroke-width': '1.1' }, svg);
      el('line', { x1: 30, y1: 106, x2: 52, y2: 106, stroke: 'var(--rule)', 'stroke-width': '1.1' }, svg);
      el('line', { x1: 60, y1: 106, x2: 262, y2: 106, stroke: 'var(--rule)', 'stroke-width': '1.1' }, svg);
      el('line', { x1: 50, y1: 110, x2: 54, y2: 102, stroke: 'var(--ink-muted)', 'stroke-width': '1.1' }, svg);
      el('line', { x1: 58, y1: 110, x2: 62, y2: 102, stroke: 'var(--ink-muted)', 'stroke-width': '1.1' }, svg);
      // LC / LD dashed thresholds
      el('line', { x1: 30, y1: 88, x2: 262, y2: 88, stroke: 'var(--gold)', 'stroke-width': '0.9', 'stroke-dasharray': '3 3', opacity: '0.8' }, svg);
      el('line', { x1: 88, y1: 18, x2: 88, y2: 106, stroke: 'var(--gold)', 'stroke-width': '0.9', 'stroke-dasharray': '3 3', opacity: '0.7' }, svg);
      txt('LOD', { x: 92, y: 29, class: 'mono', 'font-size': '8', fill: 'var(--gold)' }, svg);
      txt('Lc', { x: 248, y: 84, class: 'mono', 'font-size': '8', fill: 'var(--gold)' }, svg);

      // 3 smooth 4PL sigmoidal curves
      var curves = [
        { ec: 126, h: 1.45, color: 'var(--cyan)', yMax: 24 },
        { ec: 162, h: 1.2, color: 'var(--magenta)', yMax: 30 },
        { ec: 196, h: 1.65, color: 'var(--gold)', yMax: 36 }
      ];
      curves.forEach(function (cv) {
        var pts = [];
        for (var x = 60; x <= 258; x += 3) {
          var z = Math.pow(Math.max(0.01, (x - 50) / (cv.ec - 50)), cv.h * 2.1);
          var y = 100 - (100 - cv.yMax) * (z / (1 + z));
          pts.push((x === 60 ? 'M ' : 'L ') + x + ' ' + y.toFixed(1));
        }
        el('path', { d: pts.join(' '), stroke: cv.color, 'stroke-width': '2', 'stroke-linecap': 'round' }, svg);
        // Blank replicate
        el('circle', { cx: 40, cy: 99 + (cv.yMax - 30) * 0.25, r: '2.2', fill: cv.color, opacity: '0.85' }, svg);
        // Sampled replicate dots
        [78, 108, 138, 168, 198, 228].forEach(function (rx, idx) {
          var z2 = Math.pow((rx - 50) / (cv.ec - 50), cv.h * 2.1);
          var jitter = ((idx * 7 + cv.ec) % 5 - 2) * 1.1;
          var ry = 100 - (100 - cv.yMax) * (z2 / (1 + z2)) + jitter;
          el('circle', { cx: rx, cy: ry.toFixed(1), r: '2.1', fill: cv.color }, svg);
        });
      });
      txt('4PL / 5PL · AICc', { x: 184, y: 120, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)' }, svg);
      txt('log [C]', { x: 132, y: 120, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)' }, svg);
    } else {
      // F1 telemetry bump chart + lap beeswarm micro-strip
      for (var y = 26; y <= 78; y += 13) {
        el('line', { x1: 20, y1: y, x2: 260, y2: y, stroke: 'var(--rule)', 'stroke-width': '0.8' }, svg);
      }
      var traces = [
        { d: 'M 20 39 C 55 39, 70 26, 105 26 C 145 26, 165 39, 200 26 L 260 26', color: 'var(--cyan)', w: 2.2 },
        { d: 'M 20 26 C 55 26, 70 52, 105 39 C 145 39, 165 26, 200 39 L 260 39', color: 'var(--magenta)', w: 2.2 },
        { d: 'M 20 65 C 55 65, 70 39, 105 52 C 145 52, 165 52, 200 52 L 260 52', color: 'var(--gold)', w: 2 },
        { d: 'M 20 52 C 55 52, 70 65, 105 78 C 145 78, 165 65, 200 65 L 260 65', color: 'var(--ink-muted)', w: 1.3 },
        { d: 'M 20 78 C 55 78, 70 78, 105 65 C 145 65, 165 78, 200 78 L 260 78', color: 'var(--ink-muted)', w: 1.1 }
      ];
      traces.forEach(function (tr) {
        el('path', { d: tr.d, stroke: tr.color, 'stroke-width': tr.w, 'stroke-linecap': 'round' }, svg);
      });
      // Beeswarm lap-time dots along lower band
      el('line', { x1: 20, y1: 103, x2: 260, y2: 103, stroke: 'var(--rule)', 'stroke-width': '0.9' }, svg);
      for (var i2 = 0; i2 < 34; i2++) {
        var bx = 34 + ((i2 * 19) % 210);
        var by = 103 + (((i2 * 11) % 7) - 3) * 2.1;
        var bc = i2 % 5 === 0 ? 'var(--cyan)' : i2 % 5 === 1 ? 'var(--magenta)' : i2 % 5 === 2 ? 'var(--gold)' : 'var(--ink-muted)';
        el('circle', { cx: bx, cy: by, r: i2 % 5 < 3 ? '2.1' : '1.5', fill: bc, opacity: i2 % 5 < 3 ? '0.9' : '0.45' }, svg);
      }
      txt('POSITION · LAP 1–57', { x: 20, y: 17, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)' }, svg);
      txt('LAP TIME DISTRIBUTION', { x: 20, y: 120, class: 'mono', 'font-size': '7.5', fill: 'var(--ink-muted)' }, svg);
    }

    return svg;
  }

  /* ---- 3. Minimal social icons (24 x 24) ---- */
  function createSocialIcon(kind) {
    var svg = el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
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

  window.SitePlates = {
    createPaperPlate: createPaperPlate,
    createToolPlate: createToolPlate,
    createSocialIcon: createSocialIcon
  };
})();
