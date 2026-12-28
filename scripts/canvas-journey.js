/* ==========================================================================
   Vertical scroll-driven background stage (top -> bottom flow):
     Stage 0   · Matrix-style falling & fading CMY binary 0/1 streams
     Stage 1   · Minimal 4-layer vertical neural network fed from 3 CMY streams
     Stage 2   · Amino acid prediction field emerging strictly below the network
     Stage 2→3 · Bound amino acid letters coalesce directly into the ASCII fold
     Stage 3a  · Real-time Z-buffered 3D ASCII fold (real PDB 1Q2N coordinates)
     Stage 3b  · Top-to-bottom scanline morph into the smooth 3D 1Q2N ribbon

   Pure 2D Canvas, zero external JS deps, anchor-synced scroll mapping,
   pointer parallax, cached rotation/raster/geometry buffers, live DPR &
   prefers-reduced-motion listeners, and tab-visibility rAF cancellation.
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('journey-canvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  var motionMql = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduceMotion = !!(motionMql && motionMql.matches);
  var dprMql = null;

  var FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
  var FONT_BIN_HI = '500 13px ' + FONT_MONO;
  var FONT_BIN_LO = '400 10.5px ' + FONT_MONO;
  var FONT_DRIP = '600 12px ' + FONT_MONO;
  var FONT_AA_PEAK = '600 12.5px ' + FONT_MONO;
  var FONT_AA_DIM = '400 11.5px ' + FONT_MONO;
  var COALESCE_FONTS = {};
  (function initFontTable() {
    for (var s = 8; s <= 12; s += 0.5) {
      COALESCE_FONTS[s] = '600 ' + s + 'px ' + FONT_MONO;
    }
  })();

  var lastFont = '';
  function setFont(f) {
    if (f !== lastFont) {
      ctx.font = f;
      lastFont = f;
    }
  }

  /* ---- Utilities ---- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function rgba(rgb, a) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  }
  function mixRgb(a, b, t) {
    var k = clamp(t, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k)
    ];
  }
  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }
  function toBinary(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      out += str.charCodeAt(i).toString(2).padStart(8, '0');
    }
    return out;
  }

  /* ---- 3D Vector & spline helpers ---- */
  function v3Add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3Scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function v3Cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function v3Norm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function catmullRom(p0, p1, p2, p3, t) {
    var t2 = t * t;
    var t3 = t2 * t;
    var out = [0, 0, 0];
    for (var i = 0; i < 3; i++) {
      out[i] = 0.5 * (
        (2 * p1[i]) +
        (-p0[i] + p2[i]) * t +
        (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
        (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3
      );
    }
    return out;
  }

  var tmpPt = [0, 0];
  function cubicPtInto(x0, y0, x1, y1, x2, y2, x3, y3, t, out) {
    var it = 1 - t;
    var it2 = it * it;
    var t2 = t * t;
    out[0] = it2 * it * x0 + 3 * it2 * t * x1 + 3 * it * t2 * x2 + t2 * t * x3;
    out[1] = it2 * it * y0 + 3 * it2 * t * y1 + 3 * it * t2 * y2 + t2 * t * y3;
    return out;
  }

  var LIGHT_DIR = v3Norm([-0.42, -0.52, 0.74]);

  /* ---- Subtle cached film-grain texture ---- */
  (function initGrain() {
    var el = document.querySelector('.stage-grain');
    if (!el) return;
    var g = document.createElement('canvas');
    g.width = 128;
    g.height = 128;
    var gx = g.getContext('2d');
    if (!gx) return;
    var img = gx.createImageData(128, 128);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.floor(hash(i * 0.37) * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    gx.putImageData(img, 0, 0);
    el.style.backgroundImage = 'url(' + g.toDataURL('image/png') + ')';
  })();

  /* ---- Theme palettes (CMY on dark midnight navy / CMYK ink on archival paper) ---- */
  var PALETTES = {
    dark: {
      isDark: true,
      c: { base: [42, 216, 255], dark: [10, 102, 138], spec: [216, 250, 255] },
      m: { base: [242, 92, 181], dark: [130, 20, 88], spec: [255, 220, 242] },
      y: { base: [248, 198, 78], dark: [148, 98, 10], spec: [255, 245, 208] },
      ice: [228, 241, 255],
      dim: [96, 132, 186],
      loop: [176, 206, 240],
      edge: [5, 14, 36]
    },
    light: {
      isDark: false,
      c: { base: [0, 124, 156], dark: [0, 68, 90], spec: [128, 214, 236] },
      m: { base: [182, 28, 118], dark: [104, 12, 66], spec: [246, 172, 214] },
      y: { base: [178, 114, 4], dark: [104, 64, 0], spec: [244, 210, 128] },
      ice: [16, 32, 60],
      dim: [110, 128, 154],
      loop: [74, 92, 120],
      edge: [244, 241, 234]
    }
  };
  var pal = PALETTES[document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'];
  function chPal(ci) { return ci === 0 ? pal.c : ci === 1 ? pal.m : pal.y; }
  function helixChannel(hi) { return hi === 0 ? 0 : hi === 1 ? 2 : hi === 2 ? 1 : -1; }

  var BIN_POOL = [
    '00001101101000' + toBinary('CHEM'),
    '10001100000001' + toBinary('PEPT'),
    '01000010100010' + toBinary('1Q2N')
  ];
  var AA_ALPHABET = 'ACDEFGHIKLMNPQRSTVWY';
  var ASCII_RAMP = ' .:-=+*#%@';
  var Z_SEQ = 'VDNKFNKEQQNAFYEILHLPNLNEEQRNAFIQSLKDDPSQSANLLAEAKKLNDAQAPK';

  /* ---- Build smooth ribbon mesh from real PDB CA coordinates (data/protein.json) ---- */
  var proteinMesh = null;
  var viewCache = {};
  var rasterCache = {};

  function buildProteinMesh(data) {
    if (!data || !Array.isArray(data.residues) || data.residues.length < 4) return;
    var res = data.residues;
    var n = res.length;
    var sub = 8;

    var axes = [];
    for (var i = 0; i < n; i++) {
      var hi = res[i].h;
      if (hi < 0) {
        axes.push(res[i].p.slice());
        continue;
      }
      var sum = [0, 0, 0];
      var cnt = 0;
      for (var d = -2; d <= 2; d++) {
        var j = i + d;
        if (j >= 0 && j < n && res[j].h === hi) {
          var w = Math.abs(d) === 2 ? 0.65 : 1.0;
          sum[0] += res[j].p[0] * w;
          sum[1] += res[j].p[1] * w;
          sum[2] += res[j].p[2] * w;
          cnt += w;
        }
      }
      axes.push([sum[0] / cnt, sum[1] / cnt, sum[2] / cnt]);
    }

    var hWeight = [];
    for (var k = 0; k < n; k++) {
      if (res[k].h < 0) {
        hWeight.push(0);
      } else {
        var isEdge = (k === 0 || res[k - 1].h !== res[k].h || k === n - 1 || res[k + 1].h !== res[k].h);
        var isNear = !isEdge && (k <= 1 || res[k - 2].h !== res[k].h || k >= n - 2 || res[k + 2].h !== res[k].h);
        hWeight.push(isEdge ? 0.35 : isNear ? 0.78 : 1.0);
      }
    }

    var samples = [];
    for (var ri = 0; ri < n - 1; ri++) {
      var p0 = res[Math.max(0, ri - 1)].p;
      var p1 = res[ri].p;
      var p2 = res[ri + 1].p;
      var p3 = res[Math.min(n - 1, ri + 2)].p;
      var a0 = axes[Math.max(0, ri - 1)];
      var a1 = axes[ri];
      var a2 = axes[ri + 1];
      var a3 = axes[Math.min(n - 1, ri + 2)];
      var steps = ri === n - 2 ? sub : sub - 1;
      for (var s = 0; s <= steps; s++) {
        var t = s / sub;
        var pos = catmullRom(p0, p1, p2, p3, t);
        var ax = catmullRom(a0, a1, a2, a3, t);
        var hw = lerp(hWeight[ri], hWeight[ri + 1], t);
        var nearest = t < 0.5 ? res[ri] : res[ri + 1];
        samples.push({
          c: pos,
          ax: ax,
          hw: hw,
          h: hw > 0.18 ? (res[ri].h >= 0 ? res[ri].h : res[ri + 1].h) : -1,
          aa: nearest.aa
        });
      }
    }

    var prevR = [1, 0, 0];
    for (var si = 0; si < samples.length; si++) {
      var sm = samples[si];
      var prevC = samples[Math.max(0, si - 1)].c;
      var nextC = samples[Math.min(samples.length - 1, si + 1)].c;
      var T = v3Norm(v3Sub(nextC, prevC));
      var rawR = v3Sub(sm.c, sm.ax);
      rawR = v3Sub(rawR, v3Scale(T, v3Dot(rawR, T)));
      var rLen = Math.hypot(rawR[0], rawR[1], rawR[2]);
      var R;
      if (sm.hw > 0.15 && rLen > 0.004) {
        R = [rawR[0] / rLen, rawR[1] / rLen, rawR[2] / rLen];
      } else {
        var pr = v3Sub(prevR, v3Scale(T, v3Dot(prevR, T)));
        R = Math.hypot(pr[0], pr[1], pr[2]) > 0.01 ? v3Norm(pr) : v3Norm(v3Cross(T, [0, 0, 1]));
      }
      prevR = R;
      var Wv = v3Norm(v3Cross(R, T));
      var halfW = lerp(0.022, 0.072, smoothstep(0, 1, sm.hw));
      sm.r = R;
      sm.l = v3Sub(sm.c, v3Scale(Wv, halfW));
      sm.ri = v3Add(sm.c, v3Scale(Wv, halfW));
      sm.ax = null;
    }

    // Canonical surface anchors for smooth AA -> ASCII fold coalescence
    var foldAnchors = [];
    for (var ai = 0; ai < samples.length; ai++) {
      var sp = samples[ai];
      var ch = helixChannel(sp.h);
      if (ch >= 0) {
        if (ai % 2 === 0) {
          foldAnchors.push({ sIdx: ai, vFrac: 0.25, ch: ch, aa: sp.aa, yHint: sp.c[1] });
          foldAnchors.push({ sIdx: ai, vFrac: 0.75, ch: ch, aa: sp.aa, yHint: sp.c[1] });
        }
      } else if (ai % 3 === 0) {
        foldAnchors.push({ sIdx: ai, vFrac: 0.5, ch: -1, aa: sp.aa, yHint: sp.c[1] });
      }
    }
    foldAnchors.sort(function (a, b) { return a.yHint - b.yHint; });

    Z_SEQ = res.map(function (r) { return r.aa; }).join('');
    viewCache = {};
    proteinMesh = { samples: samples, foldAnchors: foldAnchors };
  }

  function getRasterBuf(key, total) {
    var b = rasterCache[key];
    if (!b || b.total !== total) {
      b = {
        total: total,
        z: new Float32Array(total),
        lum: new Float32Array(total),
        ch: new Int8Array(total),
        aa: new Array(total),
        glyph: new Array(total)
      };
      rasterCache[key] = b;
    }
    b.z.fill(-999);
    b.ch.fill(-2);
    return b;
  }

  function getViewBuf(key, n) {
    var v = viewCache[key];
    if (!v || v.n !== n) {
      var proj = new Array(n);
      for (var i = 0; i < n; i++) {
        proj[i] = { c: [0, 0, 0], l: [0, 0, 0], ri: [0, 0, 0], n: [0, 0, 0], h: -1, aa: '' };
      }
      var quads = new Array(n - 1);
      var order = new Array(n - 1);
      for (var j = 0; j < n - 1; j++) {
        quads[j] = {
          a: proj[j], b: proj[j + 1], z: 0, rowFrac: 0, ch: -1, isLoop: true,
          facing: 1, depthFade: 1, lum: 0.5, col: [0, 0, 0], aa: ''
        };
        order[j] = quads[j];
      }
      v = { n: n, proj: proj, quads: quads, order: order };
      viewCache[key] = v;
    }
    return v;
  }

  /* ---- Responsive viewport layout & vertical structures ---- */
  var W = 1280;
  var H = 800;
  var DPR = 1;
  var wing = 250;
  var narrow = false;
  var layoutW = 0;
  var layoutH = 0;

  var binaryCols = [];
  var neuralWings = [];
  var aaNodes = [];
  var anchors = { exp: 900, pub: 1800, proj: 2900, contact: 3900, max: 4200 };
  var wingFloorY = { '-1': -999, '0': -999, '1': -999 };

  function buildSceneLayout() {
    var cardHalf = Math.min(390, W * 0.45);
    wing = Math.max(0, W * 0.5 - cardHalf);
    narrow = W < 1160;
    if (narrow) {
      ptrX = 0;
      ptrY = 0;
    }

    // 1. Vertical Matrix-style binary rain columns
    binaryCols = [];
    var leftEdge = W * 0.5 - cardHalf;
    var rightEdge = W * 0.5 + cardHalf;

    function addCol(x, ch, side, layer, idx) {
      var phaseFrac = (idx * 0.6180339887) % 1;
      var trail = Math.floor(lerp(17, 32, hash(idx * 53 + 7)));
      var stepY = layer === 1 ? 16 : 14.5;
      var fades = new Float32Array(trail);
      for (var t = 0; t < trail; t++) {
        fades[t] = Math.pow(1 - t / trail, 1.38);
      }
      binaryCols.push({
        x: x,
        ch: ch,
        side: side,
        layer: layer,
        speed: lerp(52, 132, hash(idx * 37 + 5)) * (layer === 1 ? 1.0 : 0.72),
        offset: phaseFrac * (H + 380) + 140,
        trail: trail,
        fades: fades,
        stepY: stepY,
        span: H + trail * stepY + 80,
        bits: BIN_POOL[ch],
        seed: idx * 17.3
      });
    }

    var cid = 0;
    if (!narrow) {
      for (var lx = 20; lx < leftEdge - 10; lx += 17) {
        addCol(lx + (hash(cid * 11) - 0.5) * 6, cid % 3, -1, hash(cid * 19 + 3) > 0.28 ? 1 : 0, cid++);
      }
      for (var rx = rightEdge + 12; rx < W - 18; rx += 17) {
        addCol(rx + (hash(cid * 13) - 0.5) * 6, (cid + 1) % 3, 1, hash(cid * 23 + 9) > 0.28 ? 1 : 0, cid++);
      }
      for (var cx = leftEdge + 40; cx < rightEdge - 36; cx += 58) {
        addCol(cx + (hash(cid * 29) - 0.5) * 14, cid % 3, 0, 0, cid++);
      }
    } else {
      for (var mx = 18; mx < W - 16; mx += 32) {
        addCol(mx, cid % 3, 0, cid % 2 === 0 ? 1 : 0, cid++);
      }
    }

    // 2. Expanding fully-connected vertical neural network ([3, 6, 12] — doubles each layer)
    neuralWings = [];
    var usedBin = {};

    function buildMinimalNet(xMin, xMax, side, seedBase, layerSizes, mirrorColors) {
      var layers = [];
      var nLayers = layerSizes.length;
      var yTop = H * 0.20;
      var layerGap = H * 0.46;
      var l0Stagger = [-8, 6, -4];

      function pickChannel(count, ni) {
        var idx = mirrorColors ? (count - 1 - ni) : ni;
        return Math.min(2, Math.floor((idx * 3) / Math.max(1, count)));
      }

      for (var li = 0; li < nLayers; li++) {
        var count = layerSizes[li];
        var y = yTop + li * layerGap;
        var nodes = [];
        // Graduated inset so 3 inputs sit cleanly centered while 12 outputs span the full wing
        var padFrac = li === 0 ? 0.16 : (li === nLayers - 1 ? 0.0 : 0.07);
        var a = lerp(xMin, xMax, padFrac);
        var b = lerp(xMax, xMin, padFrac);
        var prevNx = -1e9;

        for (var ni = 0; ni < count; ni++) {
          var frac = count === 1 ? 0.5 : ni / (count - 1);
          var nx = lerp(a, b, frac);
          var chNode = pickChannel(count, ni);
          var anchorCol = null;

          // Bind Layer 0 monotonically within [xMin, xMax] so feeder streams never cross or invert
          if (li === 0 && binaryCols.length > 0) {
            var bestIdx = -1;
            var bestD = 1e9;
            for (var bi = 0; bi < binaryCols.length; bi++) {
              var bc = binaryCols[bi];
              if (usedBin[bi] || bc.side !== side) continue;
              if (bc.x < xMin - 8 || bc.x > xMax + 8) continue;
              if (ni > 0 && bc.x <= prevNx + 18) continue;
              var colPenalty = bc.ch === chNode ? 0 : 22;
              var dist = Math.abs(bc.x - nx) + colPenalty + (bc.layer === 1 ? 0 : 12);
              if (dist < bestD) { bestD = dist; bestIdx = bi; }
            }
            if (bestIdx >= 0) {
              usedBin[bestIdx] = true;
              anchorCol = binaryCols[bestIdx];
              anchorCol.layer = 1;
              anchorCol.ch = chNode;
              anchorCol.bits = BIN_POOL[chNode];
              nx = anchorCol.x;
            }
          }
          prevNx = nx;

          var node = {
            x: nx,
            y: y + (li === 0 ? l0Stagger[ni % 3] : 0),
            liveX: nx,
            liveY: y,
            ch: chNode,
            r: li === 0 ? 4.2 : (li === nLayers - 1 ? 2.4 : 3.0),
            phase: hash(seedBase + li * 67 + ni * 29) * Math.PI * 2,
            anchorCol: anchorCol
          };
          if (anchorCol) anchorCol.anchorNode = node;
          nodes.push(node);
        }
        layers.push(nodes);
      }

      // Fully connected bipartite wiring: every node in layer l connects to every node in layer l + 1
      var edges = [];
      for (var l = 0; l < nLayers - 1; l++) {
        var topL = layers[l];
        var botL = layers[l + 1];
        var isDense = topL.length * botL.length > 36;
        var baseAlpha = isDense ? 0.28 : 0.44;
        var minW = isDense ? 0.44 : 0.46;
        var topDen = Math.max(1, topL.length - 1);
        var botDen = Math.max(1, botL.length - 1);
        for (var ti = 0; ti < topL.length; ti++) {
          var na = topL[ti];
          var fa = ti / topDen;
          for (var bj = 0; bj < botL.length; bj++) {
            var nb = botL[bj];
            var fb = bj / botDen;
            var dist = Math.abs(fa - fb);
            var w = lerp(1.0, minW, Math.pow(dist, 0.78));
            edges.push({
              layerIdx: l,
              a: na,
              b: nb,
              ch: na.ch,
              alpha: baseAlpha * w,
              lw: isDense ? (0.45 + w * 0.35) : (0.65 + w * 0.55),
              pulseR: isDense ? 1.25 : 1.65,
              phase: hash(seedBase + l * 211 + ti * 37 + bj * 17),
              speed: 0.18 + hash(seedBase + l * 131 + ti * 23 + bj * 11) * 0.14,
              hasPulse: isDense ? (dist < 0.26 && (ti + bj) % 2 === 0) : ((ti + bj) % 2 === 0)
            });
          }
        }
      }
      neuralWings.push({ side: side, layers: layers, edges: edges });
    }

    if (!narrow) {
      var padX = clamp(wing * 0.075, 14, 28);
      buildMinimalNet(padX, leftEdge - padX * 0.72, -1, 100, [3, 6, 12], false);
      buildMinimalNet(rightEdge + padX * 0.72, W - padX, 1, 500, [3, 6, 12], true);
      buildMinimalNet(leftEdge + 60, rightEdge - 60, 0, 900, [3, 6, 12], false);
    } else {
      buildMinimalNet(24, W - 24, 0, 300, [3, 6, 12], false);
    }

    // 3. Amino acid prediction field — strictly emitted from the 12 final-layer output nodes, then bound to 1Q2N
    var outNodesBySide = { '-1': [], '0': [], '1': [] };
    for (var nw = 0; nw < neuralWings.length; nw++) {
      var wObj = neuralWings[nw];
      outNodesBySide[String(wObj.side)] = wObj.layers[wObj.layers.length - 1];
    }

    aaNodes = [];
    var cellW = narrow ? 24 : 19;
    var cellH = narrow ? 24 : 20;
    var cols = Math.ceil(W / cellW);
    var rows = Math.ceil(H / cellH);
    var aid = 0;
    for (var rr = 0; rr < rows; rr++) {
      for (var cc = 1; cc < cols - 1; cc++) {
        var ax = cc * cellW + cellW * 0.5;
        var ay = rr * cellH + cellH * 0.5;
        var side = narrow ? 0 : (ax < leftEdge ? -1 : ax > rightEdge ? 1 : 0);
        var inCenter = side === 0 && !narrow;
        var h = hash(rr * 173 + cc * 79 + 7);
        if (h < (inCenter ? 0.74 : 0.28)) continue;
        if (narrow && h < 0.56) continue;

        var pool = outNodesBySide[String(side)] || [];
        var srcNode = null;
        if (pool.length > 0) {
          var sBest = 0;
          var sDist = 1e9;
          for (var si = 0; si < pool.length; si++) {
            var sd = Math.abs(pool[si].x - ax) + hash(aid * 13 + si * 7) * 6;
            if (sd < sDist) { sDist = sd; sBest = si; }
          }
          srcNode = pool[sBest];
        }

        var isPeak = h > 0.78;
        aaNodes.push({
          x: ax,
          baseY: ay,
          side: side,
          inCenter: inCenter,
          srcNode: srcNode,
          aa: Z_SEQ[(rr * 3 + cc) % Z_SEQ.length] || AA_ALPHABET[aid % 20],
          ch: !isPeak ? -1 : (srcNode ? srcNode.ch : (cc + rr) % 3),
          isPeak: isPeak,
          conf: hash(rr * 61 + cc * 139 + 3),
          freq: 0.45 + hash(rr * 29 + cc * 97) * 0.9,
          phase: hash(rr * 113 + cc * 47) * Math.PI * 2,
          seed: aid * 19.7 + rr * 3.1,
          foldSlot: null,
          foldDelay: 0,
          swirlAmp: (hash(aid * 43 + 11) > 0.5 ? 1 : -1) * (10 + hash(aid * 29 + 5) * 26)
        });
        aid++;
      }
    }

    // Bind amino acid nodes on each wing to canonical 3D PDB 1Q2N ribbon anchors
    // using integer multiply-before-divide to avoid IEEE-754 truncation duplicates.
    if (proteinMesh && proteinMesh.foldAnchors && proteinMesh.foldAnchors.length > 0) {
      var fAnchors = proteinMesh.foldAnchors;
      var targetSides = narrow ? [0] : [-1, 1];
      for (var ts = 0; ts < targetSides.length; ts++) {
        var sKey = targetSides[ts];
        var wingPool = [];
        for (var k = 0; k < aaNodes.length; k++) {
          if (aaNodes[k].side === sKey) wingPool.push(aaNodes[k]);
        }
        if (wingPool.length === 0) continue;
        wingPool.sort(function (a, b) {
          return (a.baseY + (hash(a.seed) - 0.5) * 60) - (b.baseY + (hash(b.seed) - 0.5) * 60);
        });
        var bindCount = Math.min(wingPool.length, fAnchors.length);
        for (var bi2 = 0; bi2 < bindCount; bi2++) {
          var nodeIdx = Math.floor((bi2 * wingPool.length) / bindCount);
          var ancIdx = Math.floor((bi2 * fAnchors.length) / bindCount);
          var targetNd = wingPool[nodeIdx];
          var anc = fAnchors[ancIdx];
          targetNd.foldSlot = anc;
          targetNd.aa = anc.aa;
          targetNd.foldDelay = clamp(0.22 * (targetNd.baseY / Math.max(1, H)) + 0.14 * hash(targetNd.seed * 1.7), 0, 0.36);
        }
      }
    }
    // Sort non-peak before peak so ctx.font stays steady across each pass during ambient rendering
    aaNodes.sort(function (a, b) { return (a.isPeak ? 1 : 0) - (b.isPeak ? 1 : 0); });
  }

  function recalibrate() {
    var docH = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    var max = Math.max(0, docH - H);
    if (max <= 1) {
      anchors = { exp: 0, pub: 0, proj: 0, contact: 0, max: max };
      return;
    }
    function secY(id, fallback) {
      var el = document.getElementById(id);
      if (!el) return fallback * max;
      return clamp(el.getBoundingClientRect().top + (window.scrollY || 0) - H * 0.34, 0, max);
    }
    // Scale minimum gaps cleanly to max so 0 < aExp < aPub < aProj < aContact < max always holds
    var g0 = Math.min(120, max * 0.18);
    var g1 = Math.min(100, max * 0.18);
    var g2 = Math.min(100, max * 0.18);
    var g3 = Math.min(80, max * 0.16);
    var g4 = Math.min(120, max * 0.14);

    var aExp = clamp(secY('experience', 0.24), g0, max - (g1 + g2 + g3 + g4));
    var aPub = clamp(secY('publications', 0.50), aExp + g1, max - (g2 + g3 + g4));
    var aProj = clamp(secY('projects', 0.74), aPub + g2, max - (g3 + g4));
    var aContact = clamp(secY('contact', 0.90), aProj + g3, max - g4);
    anchors = { exp: aExp, pub: aPub, proj: aProj, contact: aContact, max: max };
  }

  function watchDpr() {
    if (!window.matchMedia) return;
    if (dprMql && dprMql.removeEventListener) {
      dprMql.removeEventListener('change', onDprChange);
    }
    dprMql = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    if (dprMql && dprMql.addEventListener) {
      dprMql.addEventListener('change', onDprChange, { once: true });
    }
  }

  function onDprChange() {
    resize(true);
    watchDpr();
  }

  function resize(skipInitialRender) {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    lastFont = '';

    var sameSize = layoutW > 0 && W === layoutW && H === layoutH;
    // Skip rebuilding layout on small mobile URL-bar height bounces; keep layoutH pinned to last rebuild
    var isUrlBarBounce = layoutW > 0 && W === layoutW && W < 1160 && Math.abs(H - layoutH) < 150;
    if (!sameSize && !isUrlBarBounce) {
      buildSceneLayout();
      layoutW = W;
      layoutH = H;
    }
    recalibrate();
    if (!skipInitialRender && reduceMotion) renderFrame(0, true);
  }

  /* ---- Map scrollY -> continuous stage coordinate u in [0, 4.0] ---- */
  function computeStagePos() {
    if (anchors.max <= 1) return 0;
    var y = clamp(window.scrollY || 0, 0, anchors.max);
    if (y >= anchors.max - 1) return 4.0;
    var pts = [
      [0, 0.0],
      [anchors.exp, 1.02],
      [anchors.pub, 2.12],
      [anchors.proj, 2.94],
      [anchors.contact, 3.68],
      [anchors.max, 4.0]
    ];
    for (var i = 0; i < pts.length - 1; i++) {
      var y0 = pts[i][0], u0 = pts[i][1];
      var y1 = pts[i + 1][0], u1 = pts[i + 1][1];
      if (y <= y1 || i === pts.length - 2) {
        var span = y1 - y0;
        var frac = span > 0.5 ? clamp((y - y0) / span, 0, 1) : 1;
        return lerp(u0, u1, frac);
      }
    }
    return 0;
  }

  /* ---- Precomputed 3x3 rotation matrix (6 trig calls/view instead of ~22k/frame) ---- */
  function buildRotMat(yaw, pitch, roll, out) {
    var cr = Math.cos(roll), sr = Math.sin(roll);
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    out[0] = cy * cr;
    out[1] = -cy * sr;
    out[2] = sy;
    out[3] = cp * sr + sp * sy * cr;
    out[4] = cp * cr - sp * sy * sr;
    out[5] = -sp * cy;
    out[6] = sp * sr - cp * sy * cr;
    out[7] = sp * cr + cp * sy * sr;
    out[8] = cp * cy;
    return out;
  }
  var rotMat = new Float64Array(9);

  function projectInto(pt, m, cx, cy, scale, out) {
    var x = pt[0], y = pt[1], z = pt[2];
    var rx = m[0] * x + m[1] * y + m[2] * z;
    var ry = m[3] * x + m[4] * y + m[5] * z;
    var rz = m[6] * x + m[7] * y + m[8] * z;
    var persp = 3.5 / Math.max(0.25, 3.5 - rz);
    out[0] = cx + rx * scale * persp;
    out[1] = cy + ry * scale * persp;
    out[2] = rz;
  }

  function rotateInto(pt, m, out) {
    var x = pt[0], y = pt[1], z = pt[2];
    out[0] = m[0] * x + m[1] * y + m[2] * z;
    out[1] = m[3] * x + m[4] * y + m[5] * z;
    out[2] = m[6] * x + m[7] * y + m[8] * z;
  }

  function drawGlowDot(x, y, r, rgb, alpha) {
    if (alpha <= 0.01) return;
    if (pal.isDark) {
      ctx.fillStyle = rgba(rgb, alpha * 0.14);
      ctx.beginPath();
      ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(rgb, alpha * 0.28);
      ctx.beginPath();
      ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(rgb, alpha);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ---- Shared upward glide so tall [3, 6, 12] network (yBot = 1.12*H) clears above y = -120 ---- */
  function getNetDriftY(u) {
    var baseH = layoutH || H;
    var travel = Math.max(baseH * 1.28, baseH * 1.12 + 150);
    return -smoothstep(0.80, 2.24, u) * travel;
  }

  function getNetEnv(u) {
    return smoothstep(0.14, 0.52, u) * (1 - smoothstep(1.98, 2.26, u));
  }

  function updateNeuralCoords(u, px, py) {
    var netDriftY = getNetDriftY(u);
    var headDock = smoothstep(0.12, 0.68, u);
    var netActive = getNetEnv(u) > 0.012;
    wingFloorY['-1'] = -999;
    wingFloorY['0'] = -999;
    wingFloorY['1'] = -999;

    for (var wi = 0; wi < neuralWings.length; wi++) {
      var net = neuralWings[wi];
      var ox = px * (net.side === 0 ? 0.12 : 0.26);
      var oy = py * (net.side === 0 ? 0.10 : 0.20) + netDriftY;
      var maxY = -999;
      for (var li = 0; li < net.layers.length; li++) {
        var layer = net.layers[li];
        for (var ni = 0; ni < layer.length; ni++) {
          var nd = layer[ni];
          nd.liveX = nd.x + ox;
          nd.liveY = (li === 0 ? lerp(nd.y - H * 0.10, nd.y, headDock) : nd.y) + oy;
          if (li === net.layers.length - 1 && nd.liveY > maxY) {
            maxY = nd.liveY;
          }
        }
      }
      if (netActive) {
        wingFloorY[String(net.side)] = maxY + 10;
      }
    }
  }

  /* ---- Stage 0: Vertical Matrix-style CMY binary rain + 3 anchored CMY feeder streams ---- */
  function drawBinaryMatrix(u, time, scrollY, px) {
    var freeAlpha = 1 - smoothstep(0.42, 0.94, u);
    var feederIn = smoothstep(0.10, 0.46, u);
    var feederOut = 1 - smoothstep(1.04, 1.42, u);
    var feederAlpha = feederIn * feederOut;
    if (freeAlpha <= 0.01 && feederAlpha <= 0.01) return;

    var mobScale = narrow ? 0.45 : 1.0;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (freeAlpha > 0.01) {
      for (var i = 0; i < binaryCols.length; i++) {
        var col = binaryCols[i];
        var colFade = col.anchorNode ? freeAlpha * (1 - feederIn * 0.85) : freeAlpha;
        if (colFade <= 0.01) continue;
        var cp = chPal(col.ch);
        var headY = ((col.offset + time * col.speed + scrollY * 0.28) % col.span) - 40;
        var cx = col.x + px * (col.side === 0 ? 0.12 : (col.layer === 1 ? 0.26 : 0.12));
        var layerAlpha = col.side === 0 ? 0.28 : (col.layer === 1 ? 0.96 : 0.58);
        setFont(col.layer === 1 ? FONT_BIN_HI : FONT_BIN_LO);
        var fades = col.fades;

        for (var t = 0; t < col.trail; t++) {
          var gy = headY - t * col.stepY;
          if (gy < -12 || gy > H + 12) continue;
          var vEdge = smoothstep(10, 92, gy) * smoothstep(H + 10, H - 88, gy);
          var isHead = t === 0;
          var a = colFade * layerAlpha * vEdge * fades[t] * mobScale;
          if (a <= 0.012) continue;

          var rowBucket = Math.floor(gy / col.stepY);
          var flipTick = reduceMotion ? 0 : Math.floor(time * (isHead ? 5.5 : 1.2) + col.seed + rowBucket * 0.37);
          var bit = col.bits[Math.abs(rowBucket + flipTick) % col.bits.length];

          if (isHead && col.layer === 1 && col.side !== 0) {
            drawGlowDot(cx, gy, 2.6, cp.base, a * 0.55);
            ctx.fillStyle = rgba(pal.isDark ? cp.spec : cp.dark, Math.min(1, a * 1.15));
          } else {
            ctx.fillStyle = rgba(cp.base, a * (bit === '1' ? 0.92 : 0.52));
          }
          ctx.fillText(bit, cx, gy);
        }
      }
    }

    if (feederAlpha > 0.01) {
      setFont(FONT_BIN_HI);
      for (var fi = 0; fi < binaryCols.length; fi++) {
        var fcol = binaryCols[fi];
        var nd = fcol.anchorNode;
        if (!nd) continue;
        var tipX = nd.liveX;
        var tipY = nd.liveY;
        if (tipY < 16) continue;
        var fcp = chPal(fcol.ch);
        var fLayerA = fcol.side === 0 ? 0.24 : 0.98;
        var maxSteps = Math.min(20, Math.ceil((tipY + 24) / 15.5) + 1);
        var scrollTick = reduceMotion ? 0 : Math.floor(time * (fcol.speed / 15.5));
        var topVis = smoothstep(24, 96, tipY);

        var lg = ctx.createLinearGradient(tipX, Math.max(0, tipY - 64), tipX, tipY - 4);
        lg.addColorStop(0, rgba(fcp.base, 0));
        lg.addColorStop(1, rgba(fcp.base, feederAlpha * fLayerA * topVis * 0.48 * mobScale));
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(tipX, Math.max(0, tipY - 64));
        ctx.lineTo(tipX, tipY - 4);
        ctx.stroke();

        for (var s = 0; s < maxSteps; s++) {
          var sy2 = tipY - 18 - s * 15.5;
          if (sy2 < -10 || sy2 > H + 10) continue;
          var topFade = smoothstep(-4, 72, sy2);
          var tailF = 1 - s / maxSteps;
          var fa = feederAlpha * fLayerA * topFade * tailF * mobScale;
          if (fa <= 0.014) continue;
          var fbit = fcol.bits[Math.abs(scrollTick - s + Math.floor(fcol.seed)) % fcol.bits.length];
          if (s === 0 && fcol.side !== 0) {
            ctx.fillStyle = rgba(pal.isDark ? fcp.spec : fcp.dark, Math.min(1, fa * 1.18));
          } else {
            ctx.fillStyle = rgba(fcp.base, fa * (fbit === '1' ? 0.94 : 0.56));
          }
          ctx.fillText(fbit, tipX, sy2);
        }
      }
    }

    ctx.restore();
    lastFont = '';
  }

  /* ---- Stage 1: Expanding fully-connected [3, 6, 12] vertical neural network ---- */
  function drawVerticalNeural(u, time) {
    var env = getNetEnv(u);
    if (env <= 0.01) return;

    var grow = smoothstep(0.14, 1.18, u);
    var mobScale = narrow ? 0.48 : 1.0;
    var themeAlpha = pal.isDark ? 1.0 : 0.90;
    var themeLw = pal.isDark ? 1.0 : 0.85;

    ctx.save();
    ctx.lineCap = 'round';

    for (var wi = 0; wi < neuralWings.length; wi++) {
      var net = neuralWings[wi];
      var wingBase = (net.side === 0 ? 0.14 : 0.94) * mobScale * themeAlpha;
      var nLayers = net.layers.length;
      var segStep = 1 / (nLayers - 1);

      for (var ei = 0; ei < net.edges.length; ei++) {
        var e = net.edges[ei];
        var lStart = e.layerIdx * segStep;
        var lDraw = clamp((grow - lStart) / segStep, 0, 1);
        if (lDraw <= 0.01) continue;

        var x0 = e.a.liveX, y0 = e.a.liveY;
        var x3 = e.b.liveX, y3 = e.b.liveY;
        if ((y0 < -40 && y3 < -40) || (y0 > H + 40 && y3 > H + 40)) continue;
        var midY = (y0 + y3) * 0.5;
        var fadeA = smoothstep(-24, 92, y0) * smoothstep(H + 16, H - 72, y0);
        var fadeB = smoothstep(-24, 92, y3) * smoothstep(H + 16, H - 72, y3);
        if (fadeA <= 0.005 && fadeB <= 0.005) continue;
        var ea = env * wingBase * e.alpha;
        var cpA = chPal(e.ch);
        var cpB = chPal(e.b.ch);

        if (cpA === cpB && Math.abs(fadeA - fadeB) <= 0.02) {
          ctx.strokeStyle = rgba(cpA.base, ea * fadeA);
        } else {
          var grad = ctx.createLinearGradient(x0, y0, x3, y3);
          grad.addColorStop(0, rgba(cpA.base, ea * fadeA));
          grad.addColorStop(1, rgba(cpB.base, ea * fadeB * 0.92));
          ctx.strokeStyle = grad;
        }

        ctx.lineWidth = e.lw * themeLw;
        ctx.beginPath();
        if (lDraw >= 0.995) {
          ctx.moveTo(x0, y0);
          ctx.bezierCurveTo(x0, midY, x3, midY, x3, y3);
        } else {
          for (var s = 0; s <= 20; s++) {
            cubicPtInto(x0, y0, x0, midY, x3, midY, x3, y3, (s / 20) * lDraw, tmpPt);
            if (s === 0) ctx.moveTo(tmpPt[0], tmpPt[1]);
            else ctx.lineTo(tmpPt[0], tmpPt[1]);
          }
        }
        ctx.stroke();

        if (lDraw > 0.78 && e.hasPulse && net.side !== 0) {
          var ptT = reduceMotion ? 0.5 : (time * e.speed + e.phase) % 1;
          cubicPtInto(x0, y0, x0, midY, x3, midY, x3, y3, ptT, tmpPt);
          var pFade = smoothstep(-10, 88, tmpPt[1]) * smoothstep(H + 10, H - 64, tmpPt[1]);
          var pA = env * wingBase * pFade * Math.sin(ptT * Math.PI) * 0.78;
          drawGlowDot(tmpPt[0], tmpPt[1], e.pulseR, pal.isDark ? cpA.spec : cpA.base, pA);
        }
      }

      for (var li = 0; li < nLayers; li++) {
        var nGate = li === 0
          ? smoothstep(0.0, 0.12, grow)
          : smoothstep(li * segStep - 0.08, li * segStep, grow);
        var layerA = env * nGate * wingBase;
        if (layerA <= 0.01) continue;
        var layer = net.layers[li];
        var isInput = li === 0;
        var isOutput = li === nLayers - 1;
        var ringPad = isInput ? 5.2 : (isOutput ? 2.4 : 3.2);
        var ringW = isInput ? 1.25 : (isOutput ? 1.0 : 0.95);
        var ringA = isInput ? 0.62 : (isOutput ? 0.56 : 0.34);
        var coreR = isInput ? 1.5 : (isOutput ? 1.1 : 0);
        for (var ni = 0; ni < layer.length; ni++) {
          var nd = layer[ni];
          if (nd.liveY < -28 || nd.liveY > H + 28) continue;
          var yFade = smoothstep(-18, 86, nd.liveY) * smoothstep(H + 16, H - 68, nd.liveY);
          var pulse = reduceMotion ? 0.9 : (0.80 + 0.20 * Math.sin(time * 2.0 + nd.phase));
          var na = layerA * yFade * pulse;
          if (na <= 0.01) continue;
          var ncp = chPal(nd.ch);

          if (net.side !== 0) {
            ctx.strokeStyle = rgba(ncp.base, na * ringA);
            ctx.lineWidth = ringW;
            ctx.beginPath();
            ctx.arc(nd.liveX, nd.liveY, nd.r + ringPad, 0, Math.PI * 2);
            ctx.stroke();
          }
          drawGlowDot(nd.liveX, nd.liveY, nd.r, ncp.base, na);
          if (pal.isDark && coreR > 0 && net.side !== 0) {
            ctx.fillStyle = rgba(ncp.spec, na * 0.85);
            ctx.beginPath();
            ctx.arc(nd.liveX, nd.liveY, coreR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    ctx.restore();
    lastFont = '';
  }

  /* ---- Compute live PDB 1Q2N view transforms & rasterized ASCII grid (shared with AA merge) ---- */
  function buildFoldTransforms(u, time, px, py) {
    var baseYaw = (reduceMotion ? 0.45 : time * 0.26) + px * 0.014 + (u - 2.95) * 0.70;
    var basePitch = 0.12 + (reduceMotion ? 0 : Math.sin(time * 0.19) * 0.08) - py * 0.008;
    var baseRoll = -0.06 + (reduceMotion ? 0 : Math.sin(time * 0.14) * 0.05);

    if (narrow) {
      var ns = clamp(Math.min(W, H) * 0.28, 96, 168);
      return [{
        key: 'n', side: 0, cellW: 7, cellH: 10, opScale: 0.48,
        tr: { cx: W * 0.5, cy: Math.max(H * 0.54, 62 + ns * 1.06), scale: ns, yaw: baseYaw, pitch: basePitch, roll: baseRoll }
      }];
    }
    var cardHalf = Math.min(390, W * 0.45);
    var rightEdge = W * 0.5 + cardHalf;
    var pScale = clamp(Math.min(wing * 0.56, Math.max(180, H - 80) * 0.40), 104, 226);
    var finaleT = smoothstep(3.6, 4.0, u);
    var finalScale = pScale * lerp(1, 1.06, finaleT);
    var pCx = Math.max(
      rightEdge + finalScale * 0.54 + 8,
      rightEdge + wing * 0.48 - finaleT * Math.min(18, wing * 0.05)
    );
    var pCy = Math.max(66 + finalScale * 1.06, H * 0.46);
    var sScale = pScale * 0.78;
    var sCx = Math.min(
      (W * 0.5 - cardHalf) - sScale * 0.54 - 8,
      wing * 0.48 + finaleT * Math.min(14, wing * 0.04)
    );
    var sCy = Math.max(66 + sScale * 1.06, H * 0.52);

    return [
      {
        key: 'p', side: 1, cellW: 8, cellH: 11, opScale: 0.94,
        tr: { cx: pCx, cy: pCy, scale: finalScale, yaw: baseYaw, pitch: basePitch, roll: baseRoll }
      },
      {
        key: 's', side: -1, cellW: 7, cellH: 10, opScale: 0.68,
        tr: { cx: sCx, cy: sCy, scale: sScale, yaw: -baseYaw * 0.72 + 1.15, pitch: basePitch + 0.42, roll: 0.22 }
      }
    ];
  }

  function prepareProteinView(spec, needAscii, needShade) {
    var tr = spec.tr;
    var samples = proteinMesh.samples;
    var n = samples.length;
    var vb = getViewBuf(spec.key, n);
    var proj = vb.proj;
    var quads = vb.quads;
    var m = buildRotMat(tr.yaw, tr.pitch, tr.roll, rotMat);

    for (var i = 0; i < n; i++) {
      var s = samples[i];
      var pi = proj[i];
      projectInto(s.c, m, tr.cx, tr.cy, tr.scale, pi.c);
      projectInto(s.l, m, tr.cx, tr.cy, tr.scale, pi.l);
      projectInto(s.ri, m, tr.cx, tr.cy, tr.scale, pi.ri);
      rotateInto(s.r, m, pi.n);
      pi.h = s.h;
      pi.aa = s.aa;
    }

    var ySpan = tr.scale * 2.24;
    var yMin = tr.cy - ySpan * 0.5;
    var yMax = tr.cy + ySpan * 0.5;
    var xMin = tr.cx - tr.scale * 1.15;
    var invYSpan = 1 / (ySpan || 1);
    var lx0 = LIGHT_DIR[0], ly0 = LIGHT_DIR[1], lz0 = LIGHT_DIR[2];

    if (needAscii || needShade) {
      for (var j = 0; j < n - 1; j++) {
        var a = proj[j];
        var b = proj[j + 1];
        var q = quads[j];
        var zAvg = (a.c[2] + b.c[2]) * 0.5;
        var yAvg = (a.c[1] + b.c[1]) * 0.5;
        var ch = helixChannel(a.h >= 0 ? a.h : b.h);
        var isLoop = ch < 0;
        var nx = a.n[0] + b.n[0], ny = a.n[1] + b.n[1], nz = a.n[2] + b.n[2];
        var nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        var facing = nz;
        var diff = clamp((nx * lx0 + ny * ly0 + nz * lz0) * 0.5 + 0.5, 0, 1);
        var depthFade = clamp(0.68 + zAvg * 0.34, 0.42, 1.0);
        q.z = zAvg;
        q.rowFrac = clamp((yAvg - yMin) * invYSpan, 0, 1);
        q.ch = ch;
        q.isLoop = isLoop;
        q.facing = facing;
        q.depthFade = depthFade;
        q.lum = isLoop ? (0.28 + depthFade * 0.32) : (facing >= 0 ? (0.38 + diff * 0.62) : (0.14 + diff * 0.24));
        q.aa = a.aa;

        if (needShade) {
          var col;
          if (isLoop) {
            col = pal.loop;
          } else {
            var cp = chPal(ch);
            if (facing >= 0) {
              col = mixRgb(cp.dark, cp.base, 0.35 + diff * 0.65);
              var spc = Math.pow(diff, 5.5) * 0.58;
              if (spc > 0.04) col = mixRgb(col, cp.spec, spc);
            } else {
              col = mixRgb(pal.edge, cp.dark, 0.58 + diff * 0.35);
            }
          }
          q.col = col;
        }
      }
    }

    var gw = Math.ceil((tr.scale * 2.3) / spec.cellW);
    var gh = Math.ceil(ySpan / spec.cellH);
    var buf = null;

    if (needAscii) {
      buf = getRasterBuf(spec.key, gw * gh);
      var zBuf = buf.z, lumBuf = buf.lum, chBuf = buf.ch, aaBuf = buf.aa;

      for (var k = 0; k < quads.length; k++) {
        var r = quads[k];
        if (r.isLoop) {
          for (var lt = 0; lt <= 2; lt++) {
            var lf = lt * 0.5;
            var gx = Math.floor((lerp(r.a.c[0], r.b.c[0], lf) - xMin) / spec.cellW);
            var gy = Math.floor((lerp(r.a.c[1], r.b.c[1], lf) - yMin) / spec.cellH);
            if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) {
              var idxL = gy * gw + gx;
              if (r.z > zBuf[idxL]) {
                zBuf[idxL] = r.z;
                lumBuf[idxL] = 0.22;
                chBuf[idxL] = -1;
                aaBuf[idxL] = ':';
              }
            }
          }
          continue;
        }
        for (var su = 0; su <= 1; su++) {
          var fu = su === 0 ? 0.25 : 0.75;
          var eLx = lerp(r.a.l[0], r.b.l[0], fu);
          var eLy = lerp(r.a.l[1], r.b.l[1], fu);
          var eRx = lerp(r.a.ri[0], r.b.ri[0], fu);
          var eRy = lerp(r.a.ri[1], r.b.ri[1], fu);
          for (var sv = 0; sv <= 4; sv++) {
            var fv = sv * 0.25;
            var agx = Math.floor((lerp(eLx, eRx, fv) - xMin) / spec.cellW);
            var agy = Math.floor((lerp(eLy, eRy, fv) - yMin) / spec.cellH);
            if (agx >= 0 && agx < gw && agy >= 0 && agy < gh) {
              var idx = agy * gw + agx;
              if (r.z > zBuf[idx]) {
                zBuf[idx] = r.z;
                lumBuf[idx] = r.lum;
                chBuf[idx] = r.ch;
                aaBuf[idx] = r.aa;
              }
            }
          }
        }
      }

      var gBuf = buf.glyph;
      for (var row = 0; row < gh; row++) {
        for (var col2 = 0; col2 < gw; col2++) {
          var ci = row * gw + col2;
          var chv = chBuf[ci];
          if (chv === -2) continue;
          if (chv === -1) {
            gBuf[ci] = (row + col2) % 2 === 0 ? ':' : '·';
          } else {
            var lv = lumBuf[ci];
            if (lv > 0.52 && (row * 5 + col2 * 3) % 2 === 0 && aaBuf[ci]) {
              gBuf[ci] = aaBuf[ci];
            } else {
              var rIdx = clamp(Math.floor(lv * (ASCII_RAMP.length - 1)), 1, ASCII_RAMP.length - 1);
              gBuf[ci] = ASCII_RAMP[rIdx];
            }
          }
        }
      }
    }

    return {
      spec: spec, proj: proj, quads: quads, order: vb.order,
      xMin: xMin, yMin: yMin, yMax: yMax, gw: gw, gh: gh, buf: buf
    };
  }

  /* ---- Stage 2: Amino acids strictly below the neural network, then merging into the ASCII fold ---- */
  function drawAminoAcids(u, time, px, viewBySide, coalesceT) {
    var streamIn = smoothstep(0.92, 1.12, u);
    if (streamIn <= 0.01) return;
    if (proteinMesh && coalesceT >= 0.999) return;

    var mobScale = narrow ? 0.5 : 1.0;
    var netEnv = getNetEnv(u);
    var netActive = netEnv > 0.012;
    // Keep soft ambient AA field if protein.json is absent so Stages 3a/3b never go blank
    var unboundFade = proteinMesh ? (1 - smoothstep(2.30, 2.74, u)) : 0.72;
    // Reach 1.0 as the 12 output nodes enter from below so every AA spawns strictly as an output passes it
    var fieldGate = smoothstep(0.92, 1.12, u);
    var effCoalesce = proteinMesh ? coalesceT : 0;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 1. Direct emission streams pouring downward out of all 12 final-layer CMY output nodes
    var dripEnv = smoothstep(0.96, 1.22, u) * (1 - smoothstep(1.94, 2.20, u));
    if (dripEnv > 0.01) {
      setFont(FONT_DRIP);
      var stemLen = lerp(22, 68, smoothstep(0.96, 1.55, u));
      for (var wi = 0; wi < neuralWings.length; wi++) {
        var net = neuralWings[wi];
        var outLayer = net.layers[net.layers.length - 1];
        var wA = dripEnv * (net.side === 0 ? 0.16 : 0.92) * mobScale;
        for (var oi = 0; oi < outLayer.length; oi++) {
          var on = outLayer[oi];
          if (on.liveY < -60 || on.liveY > H + 10) continue;
          var ocp = chPal(on.ch);
          var y0 = on.liveY + 4;
          var y1 = on.liveY + stemLen;
          if (y1 > 0 && y0 < H) {
            var stemVis = smoothstep(-10, 60, y0) * smoothstep(H + 10, H - 56, y0);
            var sg = ctx.createLinearGradient(on.liveX, y0, on.liveX, y1);
            sg.addColorStop(0, rgba(ocp.base, wA * 0.36 * stemVis));
            sg.addColorStop(1, rgba(ocp.base, 0));
            ctx.strokeStyle = sg;
            ctx.lineWidth = 0.95;
            ctx.beginPath();
            ctx.moveTo(on.liveX, y0);
            ctx.lineTo(on.liveX, y1);
            ctx.stroke();
          }

          for (var di = 0; di < 4; di++) {
            var prog = reduceMotion ? ((di + 0.35) / 4) : ((di / 4 + time * 0.38 + oi * 0.19) % 1);
            var dy = on.liveY + 14 + prog * (stemLen + 48);
            if (dy < 8 || dy > H - 10) continue;
            var dx = on.liveX + Math.sin(prog * Math.PI * 1.4 + oi) * prog * 6;
            var da = wA * Math.sin(prog * Math.PI) * smoothstep(8, 56, dy) * smoothstep(H + 4, H - 52, dy) * 0.88;
            if (da <= 0.015) continue;
            var chAA = Z_SEQ[Math.abs(oi * 7 + di * 3 + Math.floor(time * 0.8)) % Z_SEQ.length];
            ctx.fillStyle = rgba(prog < 0.32 && pal.isDark ? ocp.spec : ocp.base, da);
            ctx.fillText(chAA, dx, dy);
          }
        }
      }
    }

    // 2. Ambient amino acid field — every glyph emerges from its nearest output node, keeping breathe fade-in/out
    if (fieldGate > 0.01) {
      for (var i = 0; i < aaNodes.length; i++) {
        var nd = aaNodes[i];
        var hasSlot = !!nd.foldSlot;
        var isBound = !!(hasSlot && viewBySide[String(nd.side)]);
        if (!isBound && unboundFade <= 0.01) continue;

        var floorY = wingFloorY[String(nd.side)];
        var curtainY = netActive ? floorY : -240;
        var spawnGate = smoothstep(nd.baseY + 8, nd.baseY - 128, curtainY) * fieldGate;
        if (spawnGate <= 0.012) continue;

        var emitEase = 1 - Math.pow(1 - spawnGate, 2.4);
        var fieldX = nd.x + px * (nd.inCenter ? 0.12 : 0.20);
        var fieldY = nd.baseY + (reduceMotion ? 0 : Math.sin(time * 0.42 + nd.phase) * 6);
        var srcX = nd.srcNode ? nd.srcNode.liveX : fieldX;
        var srcY = nd.srcNode ? nd.srcNode.liveY + 10 : fieldY;
        var x = lerp(srcX, fieldX, Math.pow(emitEase, 1.2));
        var y = lerp(srcY, fieldY, emitEase);

        var curtainMask = netActive ? smoothstep(floorY - 2, floorY + 20, y) : 1.0;
        if (curtainMask <= 0.01) continue;

        var cycle = 0.5 + 0.5 * Math.sin(time * nd.freq + nd.phase);
        var breath = reduceMotion ? (0.38 + nd.conf * 0.52) : Math.pow(cycle, nd.isPeak ? 1.35 : 2.0);
        var birthVis = lerp(0.50 + 0.50 * breath, breath, smoothstep(0.28, 0.85, spawnGate));
        var baseOp = nd.inCenter ? 0.19 : (nd.isPeak ? 0.90 : 0.46);
        var vEdge = smoothstep(14, 84, y) * smoothstep(H + 6, H - 78, y);
        var a = smoothstep(0.0, 0.18, spawnGate) * curtainMask * birthVis * baseOp * vEdge * mobScale;

        // Keep slot-bound residues on their authentic 1Q2N letter so they never snap at coalesce onset
        var glyph = nd.aa;
        if (!nd.isPeak && !hasSlot && !reduceMotion && spawnGate > 0.72) {
          var epoch = Math.floor((time * nd.freq + nd.phase) / (Math.PI * 2));
          glyph = AA_ALPHABET[Math.abs(epoch * 7 + i) % AA_ALPHABET.length];
        }

        var parentCh = nd.srcNode ? nd.srcNode.ch : nd.ch;
        var ambRgb;
        if (nd.isPeak && nd.ch >= 0) {
          var cp0 = chPal(nd.ch);
          ambRgb = pal.isDark ? mixRgb(cp0.base, cp0.spec, 0.32) : cp0.base;
        } else if (spawnGate < 0.60 && parentCh >= 0) {
          ambRgb = mixRgb(chPal(parentCh).base, pal.dim, smoothstep(0.22, 0.60, spawnGate));
        } else {
          ambRgb = nd.conf > 0.72 ? pal.ice : pal.dim;
        }

        var drawRgb = ambRgb;
        var fontStr = nd.isPeak ? FONT_AA_PEAK : FONT_AA_DIM;
        var showConfBar = nd.isPeak && nd.ch >= 0 && !nd.inCenter && spawnGate > 0.78 && effCoalesce < 0.25 && a > 0.34;
        var drawHalo = pal.isDark && nd.isPeak && nd.ch >= 0 && a > 0.42 && effCoalesce < 0.4;

        if (effCoalesce > 0.005) {
          if (!isBound) {
            var pull = smoothstep(0.0, 0.85, effCoalesce);
            var wingMidX = nd.side < 0 ? wing * 0.48 : nd.side > 0 ? W - wing * 0.48 : W * 0.5;
            x = lerp(x, wingMidX, pull * 0.16);
            y = lerp(y, H * 0.5, pull * 0.10);
            a *= unboundFade;
          } else {
            var pv = viewBySide[String(nd.side)];
            var ft = smoothstep(nd.foldDelay, nd.foldDelay + 0.52, effCoalesce);
            if (ft > 0.005) {
              var slot = nd.foldSlot;
              var pr = pv.proj[slot.sIdx];
              var sx = lerp(pr.l[0], pr.ri[0], slot.vFrac);
              var sy = lerp(pr.l[1], pr.ri[1], slot.vFrac);
              var gx = clamp(Math.floor((sx - pv.xMin) / pv.spec.cellW), 0, pv.gw - 1);
              var gy = clamp(Math.floor((sy - pv.yMin) / pv.spec.cellH), 0, pv.gh - 1);
              var snapX = pv.xMin + (gx + 0.5) * pv.spec.cellW;
              var snapY = pv.yMin + (gy + 0.5) * pv.spec.cellH;
              var snapBlend = smoothstep(0.70, 1.0, ft);
              var tx = lerp(sx, snapX, snapBlend);
              var ty = lerp(sy, snapY, snapBlend);

              var dx = tx - x;
              var dy = ty - y;
              var dist = Math.hypot(dx, dy) || 1;
              var swirl = reduceMotion ? 0 : Math.sin(ft * Math.PI) * nd.swirlAmp * (1 - ft * 0.45);
              x = lerp(x, tx, ft) + (-dy / dist) * swirl;
              y = lerp(y, ty, ft) + (dx / dist) * swirl;

              var tRgb = slot.ch >= 0 ? chPal(slot.ch).base : pal.loop;
              var lockFlash = Math.sin(smoothstep(0.68, 0.98, ft) * Math.PI);
              if (slot.ch >= 0 && pal.isDark && lockFlash > 0.2) {
                tRgb = mixRgb(tRgb, chPal(slot.ch).spec, lockFlash * 0.55);
              }
              drawRgb = mixRgb(ambRgb, tRgb, smoothstep(0.06, 0.68, ft));

              var flightOp = (slot.ch >= 0 ? 0.88 : 0.48) * pv.spec.opScale;
              var handoffOut = 1 - smoothstep(0.84, 0.99, ft);
              a = lerp(a, flightOp, smoothstep(0.04, 0.35, ft)) * handoffOut;

              var fKey = clamp(Math.round(lerp(11.5, pv.spec.cellH - 1, smoothstep(0.25, 0.88, ft)) * 2) / 2, 8, 12);
              fontStr = COALESCE_FONTS[fKey] || FONT_AA_DIM;

              if (ft > 0.76 && pv.buf) {
                var cIdx = gy * pv.gw + gx;
                if (pv.buf.ch[cIdx] !== -2 && pv.buf.glyph[cIdx]) {
                  glyph = pv.buf.glyph[cIdx];
                }
              }
              showConfBar = false;
              drawHalo = false;
            }
          }
        }

        if (a <= 0.015) continue;
        if (drawHalo) {
          drawGlowDot(x, y, 2.0, chPal(nd.ch).base, a * 0.26);
        }
        setFont(fontStr);
        ctx.fillStyle = rgba(drawRgb, a);
        ctx.fillText(glyph, x, y);
        if (showConfBar) {
          ctx.fillStyle = rgba(chPal(nd.ch).base, a * 0.40 * (1 - effCoalesce * 4));
          ctx.fillRect(x - 4, y + 8, 8 * (0.45 + nd.conf * 0.55), 1.4);
        }
      }
    }

    ctx.restore();
    lastFont = '';
  }

  /* ---- Stage 3: Render PDB 1Q2N ASCII fold (crystallising from docking AAs) -> smooth 3D ribbon ---- */
  function cmpQuadZ(q1, q2) { return q1.z - q2.z; }

  function renderProteinView(pv, coalesceT, morphT, opacity) {
    if (!pv || opacity <= 0.01) return;
    var tr = pv.spec.tr;

    if (pal.isDark && coalesceT > 0.25) {
      var auraA = smoothstep(0.25, 0.9, coalesceT) * opacity;
      var aura = ctx.createRadialGradient(tr.cx, tr.cy, tr.scale * 0.08, tr.cx, tr.cy, tr.scale * 1.15);
      aura.addColorStop(0, 'rgba(42, 216, 255, ' + (0.085 * auraA).toFixed(3) + ')');
      aura.addColorStop(0.5, 'rgba(242, 92, 181, ' + (0.05 * auraA).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(4, 11, 31, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(tr.cx, tr.cy, tr.scale * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1. Smooth 3D ribbons wherever morphT > 0 (sorted far -> near via separate order array)
    if (morphT > 0.01) {
      var order = pv.order;
      order.sort(cmpQuadZ);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (var qi = 0; qi < order.length; qi++) {
        var q = order[qi];
        var localMorph = smoothstep(q.rowFrac * 0.62, q.rowFrac * 0.62 + 0.38, morphT);
        if (localMorph <= 0.01) continue;
        var qa = opacity * localMorph * q.depthFade;
        if (qa <= 0.01) continue;

        if (q.isLoop) {
          ctx.strokeStyle = rgba(q.col, qa * 0.72);
          ctx.lineWidth = Math.max(1.8, tr.scale * 0.022);
          ctx.beginPath();
          ctx.moveTo(q.a.c[0], q.a.c[1]);
          ctx.lineTo(q.b.c[0], q.b.c[1]);
          ctx.stroke();
        } else {
          var fillStr = rgba(q.col, qa);
          ctx.fillStyle = fillStr;
          ctx.beginPath();
          ctx.moveTo(q.a.l[0], q.a.l[1]);
          ctx.lineTo(q.a.ri[0], q.a.ri[1]);
          ctx.lineTo(q.b.ri[0], q.b.ri[1]);
          ctx.lineTo(q.b.l[0], q.b.l[1]);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = fillStr;
          ctx.lineWidth = 0.8;
          ctx.stroke();

          var cp2 = chPal(q.ch);
          ctx.strokeStyle = rgba(q.facing >= 0 ? cp2.spec : pal.edge, qa * (q.facing >= 0 ? 0.34 : 0.36));
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(q.a.l[0], q.a.l[1]);
          ctx.lineTo(q.b.l[0], q.b.l[1]);
          ctx.moveTo(q.a.ri[0], q.a.ri[1]);
          ctx.lineTo(q.b.ri[0], q.b.ri[1]);
          ctx.stroke();
        }
      }
      ctx.restore();
      lastFont = '';
    }

    // 2. Z-buffered 3D ASCII fold — cells materialise in sync with arriving bound amino acids
    if (morphT < 0.99 && pv.buf && coalesceT > 0.32) {
      var gw = pv.gw, gh = pv.gh;
      var chBuf = pv.buf.ch, lumBuf = pv.buf.lum, gBuf = pv.buf.glyph;
      var cellW = pv.spec.cellW, cellH = pv.spec.cellH;

      ctx.save();
      setFont(COALESCE_FONTS[cellH - 1] || ('600 ' + (cellH - 1) + 'px ' + FONT_MONO));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (var row = 0; row < gh; row++) {
        var rFrac = row / Math.max(1, gh - 1);
        var localMorph = smoothstep(rFrac * 0.62, rFrac * 0.62 + 0.38, morphT);
        var asciiVis = 1 - localMorph;
        if (asciiVis <= 0.02) continue;
        var flash = Math.sin(localMorph * Math.PI);
        var py = pv.yMin + (row + 0.5) * cellH;

        for (var col = 0; col < gw; col++) {
          var ci = row * gw + col;
          var chv = chBuf[ci];
          if (chv === -2) continue;

          var cellDelay = 0.36 + 0.22 * rFrac + 0.10 * hash(row * 37 + col * 17);
          var cellIn = smoothstep(cellDelay, cellDelay + 0.24, coalesceT);
          if (cellIn <= 0.015) continue;

          var lum = lumBuf[ci];
          var px = pv.xMin + (col + 0.5) * cellW;
          var dockFlash = Math.sin(cellIn * Math.PI) * 0.42;
          var peakFlash = Math.max(flash, dockFlash);

          var rgb;
          if (chv === -1) {
            rgb = pal.loop;
          } else {
            var cpal = chPal(chv);
            if (pal.isDark) {
              rgb = lum > 0.78 || peakFlash > 0.35
                ? mixRgb(cpal.base, cpal.spec, Math.max(peakFlash * 0.8, (lum - 0.7) * 2.0))
                : mixRgb(cpal.dark, cpal.base, clamp(lum * 1.25, 0.25, 1));
            } else {
              rgb = peakFlash > 0.45
                ? mixRgb(cpal.dark, cpal.spec, (peakFlash - 0.45) * 0.85)
                : mixRgb(cpal.base, cpal.dark, clamp(lum * 0.9, 0.15, 0.95));
            }
          }
          var ca = opacity * cellIn * asciiVis * (chv === -1 ? 0.58 : (0.52 + lum * 0.48) + peakFlash * 0.25);
          ctx.fillStyle = rgba(rgb, ca);
          ctx.fillText(gBuf[ci], px, py);
        }
      }
      ctx.restore();
      lastFont = '';
    }

    // 3. Subtle horizontal crystallisation scanline during the ASCII -> 3D ribbon morph
    if (morphT > 0.03 && morphT < 0.97) {
      var scanY = lerp(pv.yMin, pv.yMax, morphT);
      var scanA = opacity * Math.sin(morphT * Math.PI) * (pal.isDark ? 0.55 : 0.42);
      var sg = ctx.createLinearGradient(tr.cx - tr.scale, scanY, tr.cx + tr.scale, scanY);
      sg.addColorStop(0, rgba(pal.ice, 0));
      sg.addColorStop(0.25, rgba(pal.c.base, scanA));
      sg.addColorStop(0.5, rgba(pal.ice, scanA * 1.1));
      sg.addColorStop(0.75, rgba(pal.m.base, scanA));
      sg.addColorStop(1, rgba(pal.ice, 0));
      ctx.strokeStyle = sg;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tr.cx - tr.scale, scanY);
      ctx.lineTo(tr.cx + tr.scale, scanY);
      ctx.stroke();
    }
  }

  /* ---- Loop & state ---- */
  var uSmooth = 0;
  var ptrX = 0;
  var ptrY = 0;
  var ptrSmoothX = 0;
  var ptrSmoothY = 0;
  var elapsed = 0;
  var lastTs = 0;
  var rafId = 0;
  var reducedScrollRaf = 0;
  var onUpdateCb = null;
  var lastProgressKey = -1;

  function notifyUI() {
    if (!onUpdateCb) return;
    var rawP = anchors.max > 1 ? clamp((window.scrollY || 0) / anchors.max, 0, 1) : 0;
    var key = Math.round(rawP * 10000);
    if (key === lastProgressKey) return;
    lastProgressKey = key;
    onUpdateCb({ progress: rawP });
  }

  function renderFrame(dt, snap) {
    var uTarget = computeStagePos();
    var stepDt = clamp(dt, 0, 0.08);
    if (snap || reduceMotion) {
      uSmooth = uTarget;
      ptrSmoothX = ptrX;
      ptrSmoothY = ptrY;
    } else {
      var k = 1 - Math.exp(-stepDt * 7.5);
      uSmooth += (uTarget - uSmooth) * k;
      var pk = 1 - Math.exp(-stepDt * 4.0);
      ptrSmoothX += (ptrX - ptrSmoothX) * pk;
      ptrSmoothY += (ptrY - ptrSmoothY) * pk;
      elapsed += stepDt;
    }

    ctx.clearRect(0, 0, W, H);
    lastFont = '';
    var sy = window.scrollY || 0;

    updateNeuralCoords(uSmooth, ptrSmoothX, ptrSmoothY);

    var coalesceT = smoothstep(2.26, 2.94, uSmooth);
    var morphT = smoothstep(3.06, 3.74, uSmooth);
    var prepared = [];
    var viewBySide = {};
    if (proteinMesh && (coalesceT > 0.005 || morphT > 0.005)) {
      var specs = buildFoldTransforms(uSmooth, elapsed, ptrSmoothX, ptrSmoothY);
      var needAscii = morphT < 0.99 && coalesceT > 0.30;
      var needShade = morphT > 0.01;
      for (var vi = 0; vi < specs.length; vi++) {
        var pv = prepareProteinView(specs[vi], needAscii, needShade);
        prepared.push(pv);
        viewBySide[String(specs[vi].side)] = pv;
      }
    }

    drawBinaryMatrix(uSmooth, elapsed, sy, ptrSmoothX);
    drawVerticalNeural(uSmooth, elapsed);

    if (prepared.length > 0 && (coalesceT > 0.25 || morphT > 0.005)) {
      for (var ri = 0; ri < prepared.length; ri++) {
        renderProteinView(prepared[ri], coalesceT, morphT, prepared[ri].spec.opScale);
      }
    }

    drawAminoAcids(uSmooth, elapsed, ptrSmoothX, viewBySide, coalesceT);
    notifyUI();
  }

  function loop(ts) {
    if (document.hidden || reduceMotion) {
      rafId = 0;
      lastTs = 0;
      return;
    }
    var dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    renderFrame(dt, false);
    rafId = window.requestAnimationFrame(loop);
  }

  function stop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  }

  function start() {
    if (reduceMotion) {
      stop();
      renderFrame(0, true);
      return;
    }
    if (!rafId && !document.hidden) {
      lastTs = 0;
      renderFrame(0, true);
      rafId = window.requestAnimationFrame(loop);
    }
  }

  window.addEventListener('resize', function () { resize(false); }, { passive: true });
  window.addEventListener('scroll', function () {
    if (!reduceMotion || reducedScrollRaf) return;
    reducedScrollRaf = window.requestAnimationFrame(function () {
      reducedScrollRaf = 0;
      renderFrame(0, true);
    });
  }, { passive: true });

  window.addEventListener('pointermove', function (ev) {
    if (reduceMotion || narrow) return;
    ptrX = ((ev.clientX / Math.max(1, W)) - 0.5) * 24;
    ptrY = ((ev.clientY / Math.max(1, H)) - 0.5) * 20;
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  if (motionMql && motionMql.addEventListener) {
    motionMql.addEventListener('change', function (ev) {
      reduceMotion = !!ev.matches;
      start();
    });
  }

  document.addEventListener('ak:themechange', function (ev) {
    var mode = ev && ev.detail && ev.detail.mode === 'light' ? 'light' : 'dark';
    pal = PALETTES[mode];
    if (reduceMotion) renderFrame(0, true);
  });

  window.JourneyStage = {
    setProtein: function (data) {
      buildProteinMesh(data);
      buildSceneLayout();
      if (reduceMotion) renderFrame(0, true);
    },
    recalibrate: function () {
      recalibrate();
      lastProgressKey = -1;
      if (reduceMotion) renderFrame(0, true);
    },
    snap: function () {
      recalibrate();
      lastProgressKey = -1;
      renderFrame(0, true);
    },
    onUpdate: function (cb) {
      onUpdateCb = cb;
      lastProgressKey = -1;
      notifyUI();
    }
  };

  resize(true);
  watchDpr();
  start();
})();
