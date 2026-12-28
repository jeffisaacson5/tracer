/* Blockflow in motion: the map and Formula Lens on one zoom.

   Zoomed out, every block is a small grid and the model calculates from left to right. Closer in, each block plays its own
   formula: input grids, the cells that move, the output grid. "Follow an item" travels one person, requisition or rate
   through every table and formula it reaches, and marks its part of every number.
   Everything is drawn on one canvas over the map, so 80 blocks cost one draw call list and no page elements. The map's own
   blocks stay underneath, invisible but still clickable. Numbers come from shared/trace-core.js; nothing here is typed in.

   API: window.BFMotion = { on(bool), follow(itemId?, end?), stop(), zoomTo(blockId), trace(), state } */
(function () {
  'use strict';
  if (window.BFMotion || !window.__blockflow || !window.__blockflow.cam || !window.TraceCore) return;
  var BF = window.__blockflow, CAM = BF.cam, SAMPLE = !BF.PROJECT && !!window.BF_MOTION;
  var vp = document.getElementById('viewport'), world = document.getElementById('world'), area = document.getElementById('stageArea'), app = document.getElementById('app');
  var RM = matchMedia('(prefers-reduced-motion: reduce)');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); }, lerp = function (a, b, t) { return a + (b - a) * t; };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, smooth = function (v, a, b) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var X = null; try { X = SAMPLE ? TraceCore.create({ blocks: BF.BLOCKS, data: window.BF_MOTION }) : null; } catch (e) { X = null; }
  var byId = {}; BF.BLOCKS.forEach(function (b) { byId[b.id] = b; });
  var depth = {};
  function depthOf(id, seen) { if (depth[id] != null) return depth[id]; if (seen[id]) return 0; seen[id] = 1; var m = 0; ((byId[id] || {}).deps || []).forEach(function (x) { if (byId[x]) m = Math.max(m, depthOf(x, seen) + 1); }); return depth[id] = m; }
  var maxDepth = 0; BF.BLOCKS.forEach(function (b) { maxDepth = Math.max(maxDepth, depthOf(b.id, {})); });
  var EDGES = []; BF.BLOCKS.forEach(function (b) { (b.deps || []).forEach(function (d) { if (byId[d]) EDGES.push([d, b.id, byId[d].type === 'dimension']); }); });

  var S = { on: false, A: 0, clock: 0, paused: false, speed: 1, off: {}, F: null, foc: 0, focT: 0, centre: null, hover: null };

  var wt8 = {}; function weightOf(e) { var k = e[0] + '>' + e[1]; return wt8[k] || (wt8[k] = FlowMarks.op(byId[e[1]], [byId[e[0]]]).weight); }

  /* ---------- colours ---------- */
  var PAL, dark;
  function palette() {
    var d = document.documentElement.getAttribute('data-theme') === 'dark'; if (PAL && d === dark) return PAL; dark = d;
    return PAL = d ? { card: '#262624', ink: '#FAF9F5', ink2: '#B0AEA5', ink3: '#8D8A82', line: 'rgba(250,249,245,.13)', empty: 'rgba(250,249,245,.05)', head: 'rgba(250,249,245,.05)', folder: 'rgba(250,249,245,.035)', edge: 'rgba(250,249,245,.20)', mute: [176, 174, 165], me: [217, 119, 87], onMe: '#141413', meInk: '#EBA58A', shadow: 'rgba(0,0,0,.5)' }
      : { card: '#FFFFFF', ink: '#1F1E1D', ink2: '#5F594F', ink3: '#7A7468', line: 'rgba(61,48,32,.15)', empty: 'rgba(61,48,32,.045)', head: 'rgba(61,48,32,.045)', folder: 'rgba(253,251,247,.55)', edge: 'rgba(61,48,32,.22)', mute: [148, 140, 126], me: [176, 79, 43], onMe: '#FFFDF9', meInk: '#8F3F22', shadow: 'rgba(61,48,32,.20)' };
  }
  var HUE = { metric: [122, 69, 209], dimension: [59, 120, 196], transaction: [63, 143, 107], table: [200, 69, 122], board: [107, 101, 92], frame: [107, 101, 92], app: [107, 101, 92], source: [107, 101, 92], wtable: [42, 143, 181], analysis: [217, 119, 87] };
  var HUED = { metric: [168, 137, 217], dimension: [106, 155, 204], transaction: [143, 168, 118], table: [196, 102, 134], wtable: [108, 196, 228] };
  var hue = function (t) { return (dark && HUED[t]) || HUE[t] || HUE.board; }, rgba = function (c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; };
  /* Pigment's own icons for its blocks; a plain glyph for everything outside it */
  var PLAIN = { source: 'M3 4.5c0-1.1 2.2-2 5-2s5 .9 5 2v7c0 1.1-2.2 2-5 2s-5-.9-5-2zM3 4.5c0 1.1 2.2 2 5 2s5-.9 5-2', wtable: 'M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 3.5v9', board: 'M2.5 3h11v10h-11zM2.5 6.5h11M7 6.5V13', frame: 'M2.5 3h11v10h-11zM6.5 6.5L5 8l1.5 1.5M9.5 6.5L11 8 9.5 9.5', app: 'M6 5H3.5v7.5H11V10M8 3h5v5M13 3L7.5 8.5', analysis: 'M8 2l1.4 4.6L14 8l-4.6 1.4L8 14l-1.4-4.6L2 8l4.6-1.4z' };
  var ICONS = {}; function icon(t) {
    if (ICONS[t]) return ICONS[t].ok ? ICONS[t] : null; var P = (window.TLWalk && TLWalk.ICON) || {}, s = P[t === 'transaction' ? 'list' : t], im = ICONS[t] = new Image(); im.onload = function () { im.ok = true; wake(); };
    if (!s) s = '<svg viewBox="0 0 16 16" fill="none"><path d="' + (PLAIN[t] || PLAIN.board) + '" stroke="rgb(' + hue(t).join(',') + ')" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    im.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" ')); return null;
  }

  /* ---------- canvas ---------- */
  var cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.className = 'bfm-cv'; cv.setAttribute('aria-hidden', 'true'); vp.appendChild(cv);
  var W = 0, H = 0, DPR = 1, hits = [];
  function size() { var w = vp.clientWidth, h = vp.clientHeight, r = Math.min(2, window.devicePixelRatio || 1); if (w === W && h === H && r === DPR) return; W = w; H = h; DPR = r; cv.width = Math.round(w * r); cv.height = Math.round(h * r); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
  var FONT = 'Inter,-apple-system,"Segoe UI",system-ui,sans-serif', mcache = new Map();
  function font(px, w) { cx.font = (w || 400) + ' ' + px.toFixed(1) + 'px ' + FONT; }
  function meas(t, px, w) { var k = (w || 400) + '|' + t, v = mcache.get(k); if (v == null) { font(20, w); v = cx.measureText(t).width / 20; if (mcache.size > 6000) mcache.clear(); mcache.set(k, v); } return v * px; }
  function clip(t, px, max, w) { if (meas(t, px, w) <= max) return t; var n = Math.max(1, Math.floor(t.length * max / meas(t, px, w)) - 1); return max < px * 1.6 ? '' : t.slice(0, n) + '…'; }
  function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, r); else cx.rect(x, y, w, h); }

  /* ---------- timing: every block has its own loop ---------- */
  function stepsOf(c) { if (!S.F || !c.steps) return c.steps || []; if (c._f && c._fi === S.F.item) return c._f; var k = c.steps.filter(function (s) { return s.mine; }); c._f = k.length ? k : c.steps; c._fi = S.F.item; return c._f; }
  var STEP = 3300, HOLD = 1500;
  function readMs(t) { return clamp(1700 + String(t || '').split(/\s+/).length * 175, 3000, 6800); }
  function lens(c) { var st = stepsOf(c); return st.map(function (s) { return S.F ? readMs(s.say) : STEP; }); }
  function phase(id, c) {
    var L = lens(c), tot = L.reduce(function (a, b) { return a + b; }, 0) + HOLD, t;
    if (S.F && S.F.ids[S.F.i] === id) t = clamp(S.F.t, 0, tot - 1);
    else if (S.F) t = tot - 1;
    else { t = (S.clock - (depth[id] % 5) * 260 + (S.off[id] || 0)) % tot; if (t < 0) t += tot; }
    if (!L.length) return { i: 0, p: 1, t: t, tot: tot };
    var i = 0; while (i < L.length - 1 && t >= L[i]) { t -= L[i]; i++; }
    return { i: i, p: clamp(t / L[i], 0, 1), tot: tot };
  }

  /* ---------- grids ---------- */
  function lay(gs, x, y, w, h, forced) { /* gs: [inputs..., output]; returns a box for each, side by side or inputs above the output */
    var nI = gs.length - 1, rowsMax = Math.max.apply(null, gs.map(function (g) { return g.rows.length + (g.more ? .7 : 0); })) || 1;
    function side(list, X0, Y0, w1, h1, gapLast) {
      var mr = Math.max.apply(null, list.map(function (g) { return g.rows.length + (g.more ? .7 : 0); })) || 1, tm = h1 / (mr + 1.9) >= 11 && h1 >= 62 && w1 >= 240, title = tm ? 15 : 0, ch = Math.min(27, (h1 - title) / (mr + (tm ? 1 : 0))), fs = clamp(ch * .5, 8.5, 12);
      var gap = list.map(function (_, k) { return k === list.length - 1 ? 0 : tm ? (gapLast && k === list.length - 2 ? 64 : 30) : clamp(w1 * .03, 3, 14); }), G = gap.reduce(function (a, b) { return a + b; }, 0);
      var labs = list.map(function (g, k) { if (!tm || (g.rows.length === 1 && g.rows[0].label === 'All')) return 0; if (k && list[k - 1].rows.length === g.rows.length && list[k - 1].rows.every(function (r, j) { return r.label === g.rows[j].label; })) return 0; var m = 0; g.rows.forEach(function (r) { m = Math.max(m, meas(r.label, fs, 500)); }); return Math.min(m + 12, w1 * .2, 170); });
      var units = list.reduce(function (a, g) { return a + g.cols.length * (g.wide ? 1.7 : 1); }, 0), cw = Math.min(tm ? 62 : 1e3, (w1 - G - labs.reduce(function (a, b) { return a + b; }, 0)) / units);
      if (!tm && list.length > 1) cw = Math.min(cw, ch * 3.2);
      var tw = labs.reduce(function (a, b) { return a + b; }, 0) + G + cw * units, X1 = X0 + (w1 - tw) / 2;
      return list.map(function (g, k) { var u = cw * (g.wide ? 1.7 : 1), bh = title + ch * (g.rows.length + (tm ? 1 : 0)), b = { x: X1 + labs[k], y: Y0 + (h1 - bh) / 2 + title + (tm ? ch : 0), cw: u, ch: ch, lab: labs[k], fs: fs, tm: tm, w: u * g.cols.length, h: ch * g.rows.length, title: title }; X1 += labs[k] + b.w + gap[k]; return b; });
    }
    var a = side(gs, x, y, w, h, true);
    if (nI && (forced === 'v' || (a[0].tm && a[0].cw < 34 && h > 270))) {
      var ri = Math.max.apply(null, gs.slice(0, nI).map(function (g) { return g.rows.length; })) + 2.2, ro = gs[nI].rows.length + 2.2, hi = (h - 26) * ri / (ri + ro);
      var t = side(gs.slice(0, nI), x, y, w, hi), b = side([gs[nI]], x, y + hi + 26, w, h - 26 - hi); if (t[0].tm && b[0].tm && t[0].cw > a[0].cw * 1.12) return { b: t.concat(b), v: true };
    }
    return { b: a, v: false };
  }
  var cellRect = function (b, c) { return [b.x + c.c * b.cw, b.y + c.r * b.ch, b.cw, b.ch]; };
  function compact(v) { var a = Math.abs(v); return (v < 0 ? '−' : '') + (a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k' : a >= 10 ? Math.round(a) : +a.toFixed(2)); }
  function heat(g, c) { return c.h != null ? c.h : g.f === 'text' ? .16 : g.f === 'bool' ? (c.v ? .75 : .1) : g.f === 'date' ? .3 : Math.sqrt(Math.min(1, Math.abs(c.v || 0) / g.max)); }
  function drawCell(g, c, r, col, a, fs, follow, pop) {
    var x = r[0] + .5, y = r[1] + .5, w = r[2] - 1, h = r[3] - 1; if (w < .6 || h < .6) return;
    if (pop < 1) { var k = .55 + .45 * pop; x += w * (1 - k) / 2; y += h * (1 - k) / 2; w *= k; h *= k; a *= pop; }
    var P = PAL, me = follow && c.mine, ht = heat(g, c);
    cx.fillStyle = follow ? (me ? rgba(P.me, a * .16) : rgba(P.mute, a * (.07 + ht * .22))) : rgba(col, a * (dark ? .2 + ht * .62 : .10 + ht * .56)); cx.fillRect(x, y, w, h);
    if (me) { var share = g.f === 'text' || g.f === 'bool' || !c.v ? 1 : clamp(Math.abs(c.mine / c.v), .06, 1), bh = h * share; cx.fillStyle = rgba(P.me, a * (h < 9 ? .95 : .62)); cx.fillRect(x, y + h - bh, w, bh); if (h > 9) { cx.strokeStyle = rgba(P.me, a); cx.lineWidth = 1.2; cx.strokeRect(x + .6, y + .6, w - 1.2, h - 1.2); } }
    if (fs && h >= 11 && w >= 15 && c.t && a > .3) {
      font(fs, me ? 600 : 400); cx.globalAlpha = a; cx.fillStyle = follow && !me ? P.ink3 : P.ink; cx.textBaseline = 'middle'; var t = g.f === 'date' && meas(c.t, fs, 600) > w - 5 ? c.t.replace(/ \d\d$/, '') : c.t;
      if (meas(t, fs, 600) > w - 5) t = typeof c.v === 'number' && g.f !== 'pct' && g.f !== 'date' ? compact(c.v) : clip(t, fs, w - 5); if (meas(t, fs, 600) > w - 2) t = '';
      if (g.f === 'text' && c.text) { cx.textAlign = 'left'; cx.fillText(t, x + 4, y + h / 2 + .5); } else { cx.textAlign = g.f === 'bool' ? 'center' : 'right'; cx.fillText(t, g.f === 'bool' ? x + w / 2 : x + w - 4, y + h / 2 + .5); }
      cx.globalAlpha = 1;
    }
  }
  function drawGrid(g, b, col, a, o) { /* o: {show(cell) -> 0..1, follow, side, st, q} */
    var P = PAL; if (a <= .01) return;
    cx.fillStyle = P.empty; cx.globalAlpha = a; cx.fillRect(b.x, b.y, b.w, b.h); cx.globalAlpha = 1;
    if (b.tm) {
      cx.globalAlpha = a; cx.textBaseline = 'middle';
      cx.textAlign = 'left'; font(11, 600); cx.fillStyle = P.ink2; var tx = b.x - b.lab, full = b.w + b.lab; cx.fillText(clip(o.title || g.label, 11, full + 18, 600), tx, b.y - b.ch - 8);
      font(Math.min(10.5, b.fs), 500); cx.fillStyle = P.ink3; cx.textAlign = g.f === 'text' ? 'left' : 'right';
      for (var i = 0; i < g.cols.length; i++) { var ct = clip(g.cols[i].replace(/^(\w{3}) \d\d$/, b.cw < 40 ? '$1' : '$&'), Math.min(10.5, b.fs), b.cw - 4, 500); cx.fillText(ct, g.f === 'text' ? b.x + i * b.cw + 4 : b.x + (i + 1) * b.cw - 4, b.y - b.ch / 2); }
      if (b.lab) { cx.textAlign = 'right'; g.rows.forEach(function (r, k) { font(b.fs, r.mine && o.follow ? 650 : 400); cx.fillStyle = o.follow ? (r.mine ? P.meInk : P.ink3) : P.ink2; cx.fillText(clip(r.label, b.fs, b.lab - 8, 600), b.x - 6, b.y + (k + .5) * b.ch); }); }
      if (g.more) { cx.textAlign = 'left'; font(10, 400); cx.fillStyle = P.ink3; cx.fillText('+' + g.more + ' more rows', b.x, b.y + b.h + 8); }
      cx.strokeStyle = P.line; cx.lineWidth = 1; cx.strokeRect(b.x, b.y, b.w, b.h); cx.globalAlpha = 1;
    }
    for (var k = 0; k < g.cells.length; k++) { var c = g.cells[k], sh = o.show ? o.show(c, k) : 1; if (sh <= 0) continue; var r = cellRect(b, c); drawCell(g, c, r, col, a, b.tm ? b.fs : 0, o.follow, sh); if (o.feeds && !c.mine && o.feeds.has(o.q + ':' + k)) { cx.strokeStyle = rgba(PAL.me, a * .9); cx.lineWidth = b.tm ? 1.4 : .8; cx.setLineDash(b.tm ? [3, 2] : []); cx.strokeRect(r[0] + 1.2, r[1] + 1.2, r[2] - 2.4, r[3] - 2.4); cx.setLineDash([]); } if (o.hit && b.tm) hits.push({ x: r[0], y: r[1], w: r[2], h: r[3], g: g, k: k, st: o.st, q: o.q, id: o.id }); }
  }
  function glyph(t, x, y, a, col) { if (a <= 0) return; cx.globalAlpha = a; var big = t.length < 2, px = big ? 17 : 10.5; font(px, 650); var w = meas(t, px, 650) + 14; cx.fillStyle = rgba(col, .14); rr(x - w / 2, y - 11, w, 22, 7); cx.fill(); cx.fillStyle = PAL.ink; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, x, y + .5); cx.globalAlpha = 1; }
  function arrow(x1, y1, x2, y2, a) { cx.globalAlpha = a; cx.strokeStyle = PAL.ink3; cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); var an = Math.atan2(y2 - y1, x2 - x1); cx.moveTo(x2 - 5 * Math.cos(an - .5), y2 - 5 * Math.sin(an - .5)); cx.lineTo(x2, y2); cx.lineTo(x2 - 5 * Math.cos(an + .5), y2 - 5 * Math.sin(an + .5)); cx.stroke(); cx.globalAlpha = 1; }

  function hueOfSrc(g, t) { return g.src && byId[g.src] ? hue(byId[g.src].type) : hue(t); }
  function feedsOf(s) { if (s._fd) return s._fd; var f = s._fd = new Set(); if (!s.rowMoves) s.moves.forEach(function (m) { if (s.out.cells[m.d].mine) f.add(m.q + ':' + m.s); }); return f; } /* inputs, such as a rate, that the followed cells use */
  function stageDraw(id, c, box, big, follow) { /* the inside of a card: one step of its formula, or its grid */
    var st = stepsOf(c), t = byId[id].type, col = hue(t);
    if (!st.length) { var L0 = lay([c.out], box.x, box.y, box.w, box.h); drawGrid(c.out, L0.b[0], col, 1, { follow: follow, hit: big, id: id, title: c.out.page ? c.out.page : c.out.label }); return; }
    var ph = phase(id, c), s = st[ph.i], prev = st[ph.i - 1], p = RM.matches ? 1 : ph.p, gs = s.ins.concat([s.out]), L = lay(gs, box.x, box.y, box.w, box.h), n = s.ins.length, ob = L.b[n];
    var enter = smooth(p, 0, .13), go = clamp((p - .2) / .52, 0, 1), last = ph.i === st.length - 1;
    s.ins.forEach(function (g, q) {
      var b = L.b[q], from = prev && prev.out.cid === g.cid && g.cid != null, al = from ? 1 : enter;
      if (from && enter < 1) { var pl = lay(prev.ins.concat([prev.out]), box.x, box.y, box.w, box.h).b[prev.ins.length]; b = Object.assign({}, b, { x: lerp(pl.x, b.x, ease(enter)), y: lerp(pl.y, b.y, ease(enter)), cw: lerp(pl.cw, b.cw, enter), ch: lerp(pl.ch, b.ch, enter), w: lerp(pl.w, b.w, enter), h: lerp(pl.h, b.h, enter) }); }
      drawGrid(g, b, g.cid != null && prev && from ? col : hueOfSrc(g, t), al * (1 - .35 * smooth(p, .72, .9)), { follow: follow, feeds: follow && feedsOf(s), hit: big, st: s, q: q, id: id, title: from ? 'Result so far' : g.label });
    });
    var B0 = L.b;
    if (ob.tm) {
      var i, a = enter, sg = { '<=': '≤', '>=': '≥', '<>': '≠' }[s.glyph] || s.glyph;
      if (L.v) { var my = (B0[0].y + Math.max.apply(null, s.ins.map(function (_, q) { return B0[q].h; })) + ob.y - ob.ch - ob.title) / 2; glyph(sg, box.x + box.w / 2, my, a, col); }
      else { for (i = 0; i < n - 1; i++) glyph(n > 2 ? ['then', 'else'][i] || '·' : sg, (B0[i].x + B0[i].w + B0[i + 1].x - B0[i + 1].lab) / 2, box.y + box.h / 2, a, col); var ax = B0[n - 1] ? B0[n - 1].x + B0[n - 1].w : box.x; if (n) { arrow(ax + 8, box.y + box.h / 2 + (n === 1 ? 16 : 0), ob.x - ob.lab - 7, box.y + box.h / 2 + (n === 1 ? 16 : 0), a); if (n === 1) glyph(sg, (ax + ob.x - ob.lab) / 2, box.y + box.h / 2 - 4, a, col); else if (n > 2) glyph(sg, (ax + ob.x - ob.lab) / 2, box.y + box.h / 2 - 18, a, col); } }
    }
    /* cells land in the output as their moves arrive, a column at a time */
    var nc = Math.max(1, s.out.cols.length - 1), dl = function (c0, r0) { return s.rowMoves ? r0 / Math.max(1, s.out.rows.length) * .4 : (c0 / nc) * .38; }, trav = .6;
    drawGrid(s.out, ob, col, enter, { follow: follow, hit: big && go >= 1, st: s, q: -1, id: id, title: last ? byId[id].name : 'Result so far', show: function (o) { return go >= 1 ? 1 : smooth(go, dl(o.c, o.r) + trav - .06, dl(o.c, o.r) + trav); } });
    if (go > 0 && go < 1) {
      var mv = s.moves, cap = big ? 420 : 70, stepN = Math.max(1, Math.ceil(mv.length / cap)), size;
      for (var k = 0; k < mv.length; k += stepN) {
        var m = mv[k], A, D, me, hu;
        if (s.rowMoves) { var ib = B0[m.q]; A = [ib.x, ib.y + m.sr * ib.ch, ib.w, ib.ch]; D = [ob.x, ob.y + m.dr * ob.ch, ob.w, ob.ch]; me = s.out.rows[m.dr].mine; size = dl(0, m.dr); hu = hueOfSrc(s.ins[m.q], t); }
        else { var sc = s.ins[m.q].cells[m.s], dc = s.out.cells[m.d]; A = cellRect(B0[m.q], sc); D = cellRect(ob, dc); me = sc.mine || dc.mine; size = dl(dc.c, dc.r); hu = hueOfSrc(s.ins[m.q], t); }
        if (s.glyph === 'IF' && s.ins[m.q].f === 'bool') continue; /* the test decides, only values travel */
        var u = clamp((go - size) / trav, 0, 1); if (u <= 0 || u >= 1) continue; var e = ease(u), lift = Math.sin(Math.PI * u) * (big ? 16 : 3) * (L.v ? 0 : 1);
        if (follow && !me && k % (stepN * 2)) continue;
        cx.fillStyle = follow ? (me ? rgba(PAL.me, .9) : rgba(PAL.mute, .28)) : rgba(hu, .62); var ww = lerp(A[2], D[2], e) - 2, hh = lerp(A[3], D[3], e) - 2;
        cx.fillRect(lerp(A[0], D[0], e) + 1, lerp(A[1], D[1], e) + 1 - lift, Math.max(1, ww), Math.max(1, hh));
        if (big && s.rowMoves && ob.tm && ww > 60) { font(ob.fs, 600); cx.fillStyle = follow && !me ? PAL.ink3 : '#fff'; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillText(s.out.rows[m.dr].label, lerp(A[0], D[0], e) + 8, lerp(A[1], D[1], e) + hh / 2 + 1.5 - lift); }
        if (big && !s.rowMoves && ob.tm && ww > 22 && hh > 11 && (!follow || me)) { font(ob.fs, 600); cx.fillStyle = follow ? PAL.onMe : '#fff'; cx.textAlign = 'right'; cx.textBaseline = 'middle'; var gf = s.ins[m.q].f, tt = gf === 'date' ? sc.t.replace(/ \d\d$/, '') : gf !== 'bool' && gf !== 'pct' && meas(sc.t, ob.fs, 600) > ww - 4 && typeof sc.v === 'number' ? compact(sc.v) : sc.t; if (meas(tt, ob.fs, 600) <= ww - 2) cx.fillText(tt, lerp(A[0], D[0], e) + ww - 2, lerp(A[1], D[1], e) + hh / 2 + 1.5 - lift); }
      }
    }
    if (S.hover && S.hover.id === id && S.hover.st === s && S.hover.q === -1 && !s.rowMoves) { cx.strokeStyle = PAL.ink; cx.lineWidth = 1.6; s.moves.forEach(function (m) { if (m.d !== S.hover.k) return; var q = cellRect(B0[m.q], s.ins[m.q].cells[m.s]); cx.strokeRect(q[0], q[1], q[2], q[3]); }); }
  }

  function drawCard(id, r, o) {
    var b = byId[id], c = X && X.card(id), P = PAL, col = hue(b.type), h = r.h, follow = !!S.F, touched = !follow || S.F.set.has(id), a = o.alpha;
    if (!o.focus && r.w > W - 40 && Math.min(W, r.x + r.w) - Math.max(0, r.x) > W * .55) { var lx = Math.max(r.x, 10), rx = Math.min(r.x + r.w, W - 10); r = { x: lx, y: r.y, w: rx - lx, h: r.h }; } /* wider than the screen: keep what it says in view */
    cx.save(); cx.globalAlpha = 1;
    if (o.focus) { cx.shadowColor = P.shadow; cx.shadowBlur = 34; cx.shadowOffsetY = 10; }
    var rad = lerp(Math.min(h / 2, 6), 14, smooth(h, 26, 120)); if (a < 1) cx.globalAlpha = a;
    rr(r.x, r.y, r.w, r.h, rad); cx.fillStyle = P.card; cx.fill(); cx.shadowColor = 'transparent';
    cx.strokeStyle = follow && touched ? rgba(P.me, o.focus ? .9 : .55) : rgba(col, follow ? .18 : .5); cx.lineWidth = o.sel ? 2.4 : h < 26 ? .8 : 1.2; cx.stroke(); cx.clip();
    if (!touched) cx.globalAlpha = a * .5;
    var ok = c && c.out;
    if (h < 27) { /* far out: the whole block is its grid, filling as the calculation reaches it */
      if (ok) { var bx = lay([c.out], r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3).b[0]; bx.tm = false; var w = o.wave, nC = Math.max(1, c.out.cols.length); drawGrid(c.out, bx, col, a * (touched ? 1 : .5), { follow: follow, show: w >= 1 ? null : function (z) { return smooth(w, z.c / nC * .7, z.c / nC * .7 + .3); } }); }
      else { cx.fillStyle = rgba(col, .25 * a); cx.fillRect(r.x + r.w * .3, r.y + r.h * .42, r.w * .4, r.h * .16); }
      cx.restore(); return;
    }
    var hd = clamp(h * .3, 12, 34), fs = clamp(hd * .56, 7, 14), ic = icon(b.type), pad = clamp(h * .06, 3, 14), tx = r.x + pad + hd * .62 + 5;
    if (ic) cx.drawImage(ic, r.x + pad + 1, r.y + hd / 2 - hd * .27, hd * .54, hd * .54);
    font(fs, 600); cx.fillStyle = touched ? P.ink : P.ink3; cx.textAlign = 'left'; cx.textBaseline = 'middle'; var right = '';
    if (h > 90 && ok) right = c.table ? c.out.n + ' rows' : (c.out.dims.join(' × ') + (c.out.page && byId[id].type === 'metric' ? ' · ' + c.out.page : ''));
    var rw = right ? Math.min(meas(right, fs * .82), r.w * .5) : 0; cx.fillText(clip(b.name, fs, r.w - (tx - r.x) - pad - rw - 8, 600), tx, r.y + hd / 2 + .5);
    if (right) { font(fs * .82, 400); cx.fillStyle = P.ink3; cx.textAlign = 'right'; cx.fillText(clip(right, fs * .82, r.w * .5), r.x + r.w - pad - 2, r.y + hd / 2 + .5); }
    var foot = h > 118 && ok && !o.focus ? 18 : 0;
    var box = { x: r.x + pad + 2, y: r.y + hd + (h > 90 ? 6 : 0), w: r.w - 2 * pad - 4, h: r.h - hd - pad - foot - (h > 90 ? 6 : 0) };
    if (ok) stageDraw(id, c, box, h > 120, follow);
    else if (h > 40) { font(clamp(h * .09, 8, 13), 400); cx.fillStyle = P.ink3; cx.textAlign = 'center'; var msg = b.f ? b.f.replace(/\s+/g, ' ') : b.type === 'dimension' ? 'List' : BF.PROJECT ? 'No numbers loaded for this model yet' : 'Nothing to calculate here'; cx.fillText(clip(msg, clamp(h * .09, 8, 13), box.w), r.x + r.w / 2, box.y + box.h / 2); }
    if (foot) { var st = stepsOf(c), ph = st.length ? phase(id, c) : null, tt = ph ? (st.length > 1 ? (ph.i + 1) + ' of ' + st.length + ' · ' : '') + st[ph.i].say : c.say; font(11.5, 400); cx.fillStyle = P.ink2; cx.textAlign = 'left'; cx.fillText(clip(tt || '', 11.5, r.w - 2 * pad - 4), r.x + pad + 2, r.y + r.h - foot / 2 - 4); }
    cx.restore();
  }
  var bez = function (A, B) { var x1 = A.x + A.w, y1 = A.y + A.h / 2, x2 = B.x, y2 = B.y + B.h / 2, d = Math.max(24, Math.abs(x2 - x1) * .45); return [x1, y1, x1 + d, y1, x2 - d, y2, x2, y2]; };
  var at = function (q, t) { var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * q[0] + b * q[2] + c * q[4] + d * q[6], a * q[1] + b * q[3] + c * q[5] + d * q[7]]; };

  function needH(id, w) { /* tall enough for its biggest step, so the card does not jump between steps */
    var c = X.card(id), key = w + '|' + (S.F.item.tag); if (c._nh && c._nk === key) return c._nh; var m = 0;
    (stepsOf(c).length ? stepsOf(c).map(function (s) { return s.ins.concat([s.out]); }) : [[c.out]]).forEach(function (gs) { var L = lay(gs, 0, 0, w - 32, 400), rows = Math.max.apply(null, gs.map(function (g) { return g.rows.length + (g.more ? .7 : 0); })); m = Math.max(m, L.v ? 470 : (rows + 1) * 27 + 15 + 34 + 52); });
    c._nk = key; return c._nh = Math.max(200, m);
  }
  function focusRect(P0) { /* the followed block opens to a comfortable reading size, whatever the zoom */
    var top = 14, bh = bar.hidden ? 0 : bar.offsetHeight + 24, ah = H - top - bh, w = Math.min(W - 24, 1080), h = Math.min(clamp(ah - 16, 120, 470), needH(S.F.ids[S.F.i], w)), t = ease(S.foc);
    return { x: lerp(P0.x, (W - w) / 2, t), y: lerp(P0.y, top + Math.max(4, (ah - h) / 2), t), w: lerp(P0.w, w, t), h: lerp(P0.h, h, t) };
  }
  var WAVE = 520;
  function draw() {
    var g = CAM.get(), T = g.T; if (!g.rects) return;
    size(); palette(); hits = []; cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); if (S.A <= 0) return; cx.globalAlpha = 1; cv.style.opacity = S.A;
    var k = T.k, grow = smooth(k, 1.6, 3.4) * 5, scr = function (r) { return { x: T.x + r.x * k, y: T.y + r.y * k, w: r.w * k, h: r.h * k }; };
    var see = function (r) { return r.x < W && r.y < H && r.x + r.w > 0 && r.y + r.h > 0; };
    BF.FOLDERS.forEach(function (f) { var q = g.rects.get('F:' + f.id); if (!q) return; var r = scr(q); if (!see(r)) return; rr(r.x, r.y, r.w, r.h, 12 * Math.min(1, k)); cx.fillStyle = PAL.folder; cx.fill(); cx.strokeStyle = PAL.line; cx.lineWidth = 1; cx.stroke(); var fs = clamp(13 * k, 8, 17); var fx0 = Math.max(r.x, 0), fw = r.x + r.w - fx0 - 14; if (fw > 40) { font(fs, 600); cx.fillStyle = PAL.ink2; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillText(clip(f.name, fs, fw, 600), fx0 + 8, r.y + Math.min(38 * k, 60) / 2); } });
    var pos = {}; BF.BLOCKS.forEach(function (b) { var q = g.rects.get('B:' + b.id); if (q) pos[b.id] = scr({ x: q.x - grow, y: q.y - grow, w: q.w + 2 * grow, h: q.h + 2 * grow }); });
    var cyc = maxDepth * WAVE + 1100 + 2600, wt = RM.matches || S.paused && !S.F ? 1e9 : S.clock % cyc, far = 46 * k < 27;
    var wave = function (id) { return S.F ? 1 : clamp((wt - depth[id] * WAVE) / 700, 0, 1); };
    var F = S.F, cur = F && F.ids[F.i];
    var marks = [];
    EDGES.forEach(function (e) {
      var A = pos[e[0]], B = pos[e[1]]; if (!A || !B) return; var on = F && F.set.has(e[0]) && F.set.has(e[1]); if (e[2] && !on) return;
      if (Math.max(A.x + A.w, B.x) < 0 || Math.min(A.x, B.x) > W || Math.max(A.y + A.h, B.y + B.h) < 0 || Math.min(A.y, B.y) > H) return;
      var q = bez(A, B), ia = F ? F.at[e[0]] : 0, ib = F ? F.at[e[1]] : 0, walked = on && ib <= F.i;
      cx.beginPath(); cx.moveTo(q[0], q[1]); cx.bezierCurveTo(q[2], q[3], q[4], q[5], q[6], q[7]);
      cx.strokeStyle = on ? rgba(PAL.me, walked ? .8 : .28) : PAL.edge; cx.lineWidth = on ? clamp(2.2 * k, 1.1, 3) : clamp(k, .5, 1.4); if (F && !on) cx.globalAlpha = .35; if (on && !walked) cx.setLineDash([4, 5]); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
      var u = -1; if (F) { if (on && ib === F.i && F.leg < 1) u = ease(F.leg); } else if (!RM.matches && !S.paused) { u = far ? (wt - depth[e[1]] * WAVE + 520) / 560 : ((S.clock / 2600 + (depth[e[1]] * .37)) % 1); }
      if (u > 0 && u < 1) marks.push([q, u, e, F]);
    });
    /* symbols go over the lines: what is followed is large and ringed; links into a step that reshapes numbers stand out from plain copies */
    marks.forEach(function (m) {
      var pt = at(m[0], m[1]), e = m[2], kd = FlowMarks.kind(byId[e[0]], byId[e[1]]);
      if (m[3]) { [.12, .06].forEach(function (g, i) { if (m[1] > g) { var t = at(m[0], m[1] - g); FlowMarks.draw(cx, kd, t[0], t[1], 15 + i * 4, { alpha: .22 + i * .16 }); } }); FlowMarks.draw(cx, kd, pt[0], pt[1], 26, { ring: rgba(PAL.me, 1), label: F.item.label.split(/ [(·,]/)[0] }); return; }
      var w = weightOf(e), z = clamp((w > 2 ? 15 : w > 1 ? 11 : 8) * Math.sqrt(k) * 1.15, w > 2 ? 9 : 5, 22); FlowMarks.draw(cx, kd, pt[0], pt[1], z, { alpha: w > 2 ? 1 : w > 1 ? .8 : .45 });
    });
    var best = null, bd = 1e9, ch = 46 * k, mid = ch > 78 && !F ? free() : null; mid = mid ? mid.y + mid.h / 2 : H / 2;
    BF.BLOCKS.forEach(function (b) { var r = pos[b.id]; if (!r) return; if (!see(r)) return; if (b.id === cur && S.foc > .01) return; var d = Math.hypot(r.x + r.w / 2 - W / 2, r.y + r.h / 2 - mid); if (d < bd) { bd = d; best = b.id; } drawCard(b.id, r, { alpha: F && S.foc > .3 ? .55 : 1, wave: wave(b.id), sel: g.sel && g.sel.id === b.id }); });
    S.centre = ch > 78 ? best : null;
    if (cur && pos[cur] && S.foc > .01) { cx.fillStyle = dark ? 'rgba(26,25,24,' + (.55 * S.foc) + ')' : 'rgba(240,235,225,' + (.62 * S.foc) + ')'; cx.fillRect(0, 0, W, H); hits = []; drawCard(cur, focusRect(pos[cur]), { alpha: 1, wave: 1, focus: true }); }
  }

  /* ---------- loop ---------- */
  var raf = 0, lastT = 0, need = true;
  function wake() { need = true; if (!raf) raf = requestAnimationFrame(tick); }
  function active() { var g = CAM.get(); return !g.walk && !g.d3 && g.level === 4; }
  function tick(now) {
    raf = 0; var dt = Math.min(64, now - (lastT || now)); lastT = now;
    if (!vp.clientWidth) { lastT = 0; setTimeout(wake, 600); return; }
    var g = CAM.get(), ok = active(); if (!ok && S.F && (g.walk || g.d3)) stop();
    var tgt = !ok ? 0 : (S.on || S.F) ? 1 : smooth(g.T.k, 1.45, 1.9), was = S.A; S.A = RM.matches || g.d3 ? tgt : S.A + clamp(tgt - S.A, -dt / 260, dt / 260); /* fades in a quarter of a second */
    if (S.A !== was || need) { world.style.opacity = S.A >= .99 ? 0 : 1 - S.A; document.body.classList.toggle('bfm-on', S.A > .5); }
    if (!S.paused) S.clock += dt * S.speed;
    var ft = S.F && S.F.open ? 1 : 0; if (S.foc !== ft) S.foc = RM.matches ? ft : clamp(S.foc + Math.sign(ft - S.foc) * dt / 420, 0, 1);
    if (S.F) advance(dt);
    if (S.A > 0 || was > 0) draw(); need = false; syncBar();
    var moving = S.A !== tgt || S.foc !== ft || (S.F ? S.F.playing || S.F.leg < 1 : !S.paused && S.A > 0 && !RM.matches);
    if (moving || need) { if (!raf) raf = requestAnimationFrame(tick); } else lastT = 0;
  }

  /* ---------- zooming ---------- */
  var idle = 0;
  window.__bfOnZoom = function (T, user) {
    if (user && S.F) { S.F.playing = false; if (S.F.open) { S.F.open = false; } }
    clearTimeout(idle); if (user) idle = setTimeout(deepen, 200); wake();
  };
  function deepen() { /* past the point where folders fill the screen, change to single blocks around the same spot */
    var g = CAM.get(); if (g.walk || g.d3 || g.level === 4 || g.T.k < 1.6 || !g.rects) return;
    var x = (W || vp.clientWidth) / 2, y = (H || vp.clientHeight) / 2, best = null, bd = 1e9;
    g.rects.forEach(function (r, key) { if (key[0] !== 'F' && key[0] !== 'B') return; var d = Math.hypot(g.T.x + (r.x + r.w / 2) * g.T.k - x, g.T.y + (r.y + r.h / 2) * g.T.k - y) - (key[0] === 'B' ? 20 : 0); if (d < bd) { bd = d; best = key; } });
    if (!best) return; CAM.level(4, { noFit: true }); var r = CAM.get().rects.get(best); if (r) centre(r, best[0] === 'B' ? 3 : 2, 420);
  }
  /* the part of the map that the toolbar and the caption bar leave clear */
  var fr = null, frAt = 0;
  function free() {
    var n = performance.now(); if (fr && n - frAt < 250) return fr; frAt = n;
    var t = document.getElementById('toolbar'), h = vp.clientHeight, v = vp.getBoundingClientRect(), top = t && t.offsetHeight ? t.getBoundingClientRect().bottom - v.top + 14 : 14, b = h - Math.max(bar.offsetHeight, vp.clientWidth < 700 ? 150 : 84) - 28;
    return fr = b - top > 120 ? { y: top, h: b - top } : { y: 0, h: h };
  }
  function centre(r, k, dur, dy) { var w = vp.clientWidth, h = vp.clientHeight; CAM.to(d3.zoomIdentity.translate(w / 2 - (r.x + r.w / 2) * k, h / 2 - (r.y + r.h / 2) * k - (dy || 0)).scale(k), dur); }
  function zoomTo(id) { var g = CAM.get(); if (g.level !== 4) CAM.level(4, { noFit: true }); var r = CAM.get().rects.get('B:' + id); if (!r) return; S.off[id] = -(S.clock - (depth[id] % 5) * 260); var w = vp.clientWidth, h = vp.clientHeight, f = free(); centre(r, clamp(Math.min((w - 30) / 202, f.h / 54), 1.7, 9), 850, h / 2 - (f.y + f.h / 2)); wake(); }
  vp.addEventListener('click', function (e) { if (S.A < .9 || S.F) return; var n = e.target.closest && e.target.closest('.ent.node'); if (!n) return; var g = CAM.get(); if (46 * g.T.k > 110) return; var nm = n.querySelector('.n-name'), b = nm && BF.BLOCKS.filter(function (x) { return x.name === nm.textContent; })[0]; if (!b) return; e.stopPropagation(); zoomTo(b.id); }, true);

  /* ---------- follow ---------- */
  var ITEMS = SAMPLE ? BF_MOTION.groups.reduce(function (a, g) { return a.concat(g.items); }, []) : [];
  var keyOf = function (it) { return it.tag; };
  function follow(tag, end, i) {
    if (!X) return; var it = ITEMS.filter(function (x) { return keyOf(x) === tag || x.id === tag; })[0] || (S.F && S.F.item) || ITEMS[0], g = CAM.get();
    if (g.walk) return; if (g.d3) CAM.set3d(false); CAM.clear(); if (CAM.get().level !== 4) CAM.level(4, { noFit: true });
    var R = CAM.get().rects, pos = function (id) { return R.get('B:' + id); }, all = X.follow(it, pos), ends = all.ends.filter(function (x) { return byId[x].type !== 'metric' || all.ends.length < 2; });
    if (end == null) end = ends.indexOf('b_overview') >= 0 ? 'b_overview' : '*'; if (end !== '*' && all.ids.indexOf(end) < 0) end = '*';
    var ids = end === '*' ? all.ids : X.upTo(end, all, pos), at = {}; ids.forEach(function (id, k) { at[id] = k; });
    S.F = { item: it, all: all, ends: ends, end: end, ids: ids, at: at, set: new Set(ids), i: -1, t: 0, leg: 1, playing: !RM.matches, open: false, done: false };
    app.classList.add('bfm-follow'); fillSelects(); go(i || 0); wake();
  }
  function go(i, keep) {
    var F = S.F; if (!F) return; i = clamp(i, 0, F.ids.length - 1); F.i = i; F.t = 0; F.leg = RM.matches ? 1 : 0; F.done = false; F.open = RM.matches; if (keep != null) F.playing = keep; S.hover = null; hideTip();
    var r = CAM.get().rects.get('B:' + F.ids[i]), w = vp.clientWidth, h = vp.clientHeight, bh = bar.offsetHeight || 200; if (r) centre(r, w < 700 ? 1.5 : clamp(w / 520, 1.7, 2.6), RM.matches ? 0 : 1150, bh / 2);
    bk = ''; wake();
  }
  function advance(dt) {
    var F = S.F; if (F.leg < 1) { F.leg = Math.min(1, F.leg + dt / 1150); if (F.leg > .72 && F.goOpen !== false) F.open = true; if (F.leg < 1) return; }
    if (!F.playing) return; var id = F.ids[F.i], c = X.card(id), tot = lens(c).reduce(function (a, b) { return a + b; }, 0) + HOLD + (stepsOf(c).length ? 0 : readMs(c.say) + 400);
    F.t += dt * S.speed; if (F.t >= tot) { if (F.i < F.ids.length - 1) go(F.i + 1); else { F.t = tot; F.playing = false; F.done = true; bk = ''; } }
  }
  function stop() { if (!S.F) return; S.F = null; if (X) X.setItem(null); app.classList.remove('bfm-follow'); S.foc = 0; bk = ''; hideTip(); wake(); }
  function stepTo(d) { /* one formula step on or back, then on to the next stop */
    var F = S.F, id = F ? F.ids[F.i] : S.centre; if (!id || !X) return; var c = X.card(id), L = lens(c), ph = phase(id, c), t = ph.i + d;
    if (F) { F.playing = false; F.open = true; if (t < 0 || t >= L.length || !L.length) { if ((d > 0 && F.i < F.ids.length - 1) || (d < 0 && F.i > 0)) go(F.i + d, false); return; } F.t = L.slice(0, t).reduce(function (a, b) { return a + b; }, 0); resumeStep(); }
    else if (L.length) { t = (t + L.length) % L.length; var tot = L.reduce(function (a, b) { return a + b; }, 0) + HOLD, now = (S.clock - (depth[id] % 5) * 260) % tot; S.off[id] = L.slice(0, t).reduce(function (a, b) { return a + b; }, 0) - now; S.paused = false; }
    bk = ''; wake();
  }
  var stepRun = 0; function resumeStep() { /* a stepped formula still plays the step it landed on, then waits */
    var F = S.F, c = X.card(F.ids[F.i]), L = lens(c), i = phase(F.ids[F.i], c).i, end = L.slice(0, i + 1).reduce(function (a, b) { return a + b; }, 0) - 60, me = ++stepRun, last = performance.now(); if (RM.matches) { F.t = end; return; }
    (function run(n) { if (me !== stepRun || !S.F || S.F !== F || F.playing) return; F.t = Math.min(end, F.t + Math.max(0, n - last) * S.speed); last = n; wake(); if (F.t < end) requestAnimationFrame(run); })(last);
  }

  /* ---------- the bar: what is happening, in words ---------- */
  var IC = { play: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 3.2v9.6L12.8 8z" fill="currentColor"/></svg>', pause: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="4" y="3.5" width="2.8" height="9" rx=".8" fill="currentColor"/><rect x="9.2" y="3.5" width="2.8" height="9" rx=".8" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>', next: '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>', route: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="3" cy="8" r="2" fill="currentColor"/><path d="M5 8h8M10 5l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    wave: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.5" y="3" width="3.4" height="3.4" fill="currentColor"/><rect x="1.5" y="9.6" width="3.4" height="3.4" fill="currentColor" opacity=".5"/><rect x="11" y="6.3" width="3.4" height="3.4" fill="currentColor"/><path d="M6 4.8c2.4 0 2 3 4 3M6 11.2c2.4 0 2-3 4-3" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>' };
  var bar = document.createElement('section'); bar.className = 'bfm-bar'; bar.hidden = true; bar.setAttribute('aria-label', 'What this block does');
  bar.innerHTML = '<div class="bfm-pick"><label>Follow <select id="bfmItem"></select></label><label>to <select id="bfmEnd"></select></label><span class="bfm-n" id="bfmN"></span><span class="bfm-sp"></span><button type="button" class="bfm-b" data-m="speed" title="Playback speed">1×</button><button type="button" class="bfm-b ic" data-m="stop" aria-label="Stop following">' + IC.x + '</button></div>'
    + '<div class="bfm-main"><div class="bfm-ctl"><button type="button" class="bfm-b ic" data-m="prev" aria-label="Previous step">' + IC.prev + '</button><button type="button" class="bfm-b ic pri" data-m="play" aria-label="Pause">' + IC.pause + '</button><button type="button" class="bfm-b ic" data-m="next" aria-label="Next step">' + IC.next + '</button></div>'
    + '<div class="bfm-txt"><h3 id="bfmT"></h3><p id="bfmS"></p><p class="bfm-part" id="bfmP"></p></div><pre class="bfm-fx" id="bfmF" tabindex="0" aria-label="Formula"></pre></div><div class="bfm-stops" id="bfmStops" role="group" aria-label="Stops on this route"></div>';
  area.appendChild(bar); var $ = function (id) { return document.getElementById(id); }, bk = '';
  function fillSelects() {
    $('bfmItem').innerHTML = BF_MOTION.groups.map(function (g) { return '<optgroup label="' + esc(g.label) + '">' + g.items.map(function (it) { return '<option value="' + esc(it.tag) + '"' + (S.F && S.F.item === it ? ' selected' : '') + '>' + esc(it.label) + '</option>'; }).join('') + '</optgroup>'; }).join('');
    var F = S.F, n = F.all.ids.length; $('bfmEnd').innerHTML = F.ends.filter(function (e) { return n > 3; }).map(function (e) { return '<option value="' + e + '"' + (F.end === e ? ' selected' : '') + '>' + esc(byId[e].name) + '</option>'; }).join('') + '<option value="*"' + (F.end === '*' ? ' selected' : '') + '>everywhere (' + n + ' stops)</option>';
    $('bfmStops').innerHTML = F.ids.map(function (id, i) { return '<button type="button" data-stop="' + i + '" title="' + esc(byId[id].name) + '" aria-label="' + esc('Stop ' + (i + 1) + ', ' + byId[id].name) + '"></button>'; }).join('');
  }
  function fx(src, mark) { if (!src) return ''; var f = window.TLWalk && TLWalk.pfx; if (f) try { return f(src, mark || '', null).join('\n'); } catch (e) {} return esc(src); }
  function partOf(id, c) {
    var F = S.F, g = c.out, who = F.item.kind === 'person' ? F.item.label.split(' ')[0] + '’s' : 'Its', full = TraceCore.full;
    if (c.table) { var n = g.rows.filter(function (r) { return r.mine; }).length; var money = g.sumCol != null && c.additive ? ', ' + full(g.mine, 'usd') + ' of ' + full(g.total, 'usd') : ''; return n + (n === 1 ? ' row' : ' rows') + ' here' + money + '.'; }
    if (c.additive && Math.abs(g.total) > 1e-9) return who + ' part: <b>' + full(g.mine, g.f) + '</b> of ' + full(g.total, g.f) + (g.f === 'num' ? '' : ' (' + (Math.abs(g.mine / g.total) < .001 ? 'under 0.1' : (Math.round(g.mine / g.total * 1000) / 10)) + '%)') + ', ' + (g.dims.indexOf('Month') >= 0 ? 'over the ' + g.cols.length + ' months.' : 'in total.');
    var best = null; g.cells.forEach(function (x) { if (x.mine && (!best || Math.abs(x.mine) > Math.abs(best.mine))) best = x; }); if (!best) return '';
    if (g.f === 'bool') return g.cells.filter(function (x) { return x.mine; }).length + ' cells are true because of this item.';
    var f = best.f || g.f, wo = (best.v || 0) - best.mine; return 'Biggest effect: ' + esc(g.rows[best.r].label) + (g.cols.length > 1 ? ', ' + esc(g.cols[best.c]) : '') + ' is <b>' + full(best.v, f) + '</b>. ' + (Math.abs(wo) < 1e-7 ? 'It would be blank or zero' : 'It would be ' + full(wo, f)) + ' without ' + (F.item.kind === 'person' ? esc(F.item.label.split(' ')[0]) : 'it') + '.';
  }
  function lensOn() { try { return window.parent !== window && !!window.parent.__canvas; } catch (e) { return false; } }
  function syncBar() {
    var F = S.F, id = F ? F.ids[F.i] : (S.A > .5 ? S.centre : null), show = !!id && !!X; if (bar.hidden === show) { bar.hidden = !show; app.classList.toggle('bfm-bar-on', show); bk = ''; } if (!show) return;
    var c = X.card(id), st = stepsOf(c), ph = st.length ? phase(id, c) : { i: 0 }, s = st[ph.i], playing = F ? F.playing : !S.paused, key = [id, ph.i, playing, F ? F.i + '/' + F.done + F.item.tag : '', S.speed].join('|'); if (key === bk) return; bk = key;
    var b = byId[id], typ = (BF.TYPES[b.type] || {}).label || b.type; bar.classList.toggle('free', !F);
    $('bfmT').innerHTML = BFCore.icon(b.type, 15) + '<span>' + esc(b.name) + '</span><small>' + esc(typ) + (st.length > 1 ? ' · step ' + (ph.i + 1) + ' of ' + st.length : '') + (F && c.steps.length > st.length ? ' that touch ' + esc(F.item.label.split(' ')[0]) : '') + '</small>' + (b.f && lensOn() ? '<button type="button" class="bfm-lens" data-m="lens">Open in Formula Lens</button>' : '');
    var say = s ? s.say : c.say || (b.type === 'dimension' ? 'A list with no numbers of its own.' : 'No numbers for this block in the sample.');
    if (s && s.op === 'ADD' && s.ins[0].total && Math.abs(s.out.total / s.ins[0].total) > 1.01) say += ' Here ' + TraceCore.full(s.ins[0].total, s.ins[0].f) + ' becomes ' + TraceCore.full(s.out.total, s.out.f) + '.';
    if (F && F.i === F.ids.length - 1 && F.done) say += F.item.kind === 'req' && F.all.ids.length < 4 ? '' : ' That is the end of this route.';
    if (F && id === 'w_reqs' && F.all.ids.length < 4) say += ' ' + F.item.label + ' is filled, so the next table’s filter drops it. Its trip ends here.';
    $('bfmS').textContent = say; $('bfmP').innerHTML = F ? partOf(id, c) : ''; $('bfmP').hidden = !F;
    var src = b.f || c.text || ''; $('bfmF').hidden = !src; $('bfmF').innerHTML = !b.f && window.TLSql && TLSql.is(src) ? TLSql.html(src, s ? s.mark : '') : fx(src, s ? s.mark : ''); var mk = $('bfmF').querySelector('mark'); if (mk) $('bfmF').scrollTop = Math.max(0, mk.offsetTop - 8);
    var pb = bar.querySelector('[data-m=play]'); pb.innerHTML = playing ? IC.pause : IC.play; pb.setAttribute('aria-label', playing ? 'Pause' : 'Play'); bar.querySelector('[data-m=speed]').textContent = S.speed + '×';
    if (F) { $('bfmN').textContent = 'Stop ' + (F.i + 1) + ' of ' + F.ids.length; [].forEach.call($('bfmStops').children, function (x, i) { x.className = i < F.i ? 'past' : i === F.i ? 'cur' : ''; if (i === F.i) x.setAttribute('aria-current', 'step'); else x.removeAttribute('aria-current'); }); }
  }
  bar.addEventListener('click', function (e) {
    var t = e.target.closest('[data-m],[data-stop]'); if (!t) return; if (t.dataset.stop) return go(+t.dataset.stop); var m = t.dataset.m;
    if (m === 'lens') { CAM.lens(S.F ? S.F.ids[S.F.i] : S.centre); return; }
    if (m === 'stop') { var id = S.F && S.F.ids[S.F.i]; stop(); if (id) S.off[id] = 0; } else if (m === 'prev') stepTo(-1); else if (m === 'next') stepTo(1); else if (m === 'speed') { S.speed = { 1: 2, 2: .5, .5: 1 }[S.speed]; bk = ''; wake(); } else if (m === 'play') play();
  });
  function play() { var F = S.F; stepRun++; if (F) { if (F.done) return go(0, true); F.playing = !F.playing; if (F.playing && !F.open) { go(F.i, true); return; } } else S.paused = !S.paused; bk = ''; wake(); }
  $('bfmItem').addEventListener('change', function () { follow(this.value, S.F.end === '*' ? '*' : null); });
  $('bfmEnd').addEventListener('change', function () { follow(S.F.item.tag, this.value); });
  document.addEventListener('keydown', function (e) {
    if (!S.F && S.A < .5 || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.tlw:not([hidden])')) return; var k = e.key;
    if (S.F ? k === 'Escape' : false) stop(); else if (k === 'ArrowRight' && !bar.hidden) stepTo(1); else if (k === 'ArrowLeft' && !bar.hidden) stepTo(-1); else if (k === ' ' && !(e.target.closest && e.target.closest('button,[role=button]'))) play(); else return; e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  /* ---------- hover: any cell says what it is and where it came from ---------- */
  var tip = document.createElement('div'); tip.className = 'bfm-tip'; tip.hidden = true; document.body.appendChild(tip);
  function hideTip() { tip.hidden = true; if (S.hover) { S.hover = null; wake(); } }
  vp.addEventListener('pointermove', function (e) {
    if (S.A < .9 || !hits.length || e.buttons) return hideTip(); var r = vp.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = null;
    for (var i = hits.length - 1; i >= 0; i--) { var q = hits[i]; if (x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) { h = q; break; } } if (!h) return hideTip();
    var c = h.g.cells[h.k], f = c.f || h.g.f, F = S.F, val = f === 'text' ? esc(c.t) : TraceCore.full(c.v, f), t = '<b>' + val + '</b><span>' + esc([h.g.rows[c.r].label, h.g.cols[c.c]].filter(function (z) { return z && z !== 'All' && z !== 'Value'; }).join(' · ')) + '</span>';
    if (F && c.mine && f !== 'text' && f !== 'bool') t += '<span class="me">' + esc(F.item.label) + ': ' + TraceCore.full(c.mine, f) + '</span>';
    if (h.q === -1 && h.st && !h.st.rowMoves) { var ms = h.st.moves.filter(function (m) { return m.d === h.k; }); if (ms.length) t += '<ul>' + ms.slice(0, 6).map(function (m) { var g = h.st.ins[m.q], z = g.cells[m.s]; return '<li>' + esc(g.rows[z.r].label === 'All' ? g.label : g.rows[z.r].label) + (g.cols.length > 1 ? ', ' + esc(g.cols[z.c]) : '') + ' <i>' + TraceCore.full(z.v, g.f) + '</i></li>'; }).join('') + (ms.length > 6 ? '<li>and ' + (ms.length - 6) + ' more</li>' : '') + '</ul>'; }
    tip.innerHTML = t; tip.hidden = false; tip.style.left = Math.min(innerWidth - tip.offsetWidth - 10, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 18 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 12 : e.clientY + 18) + 'px';
    if (!S.hover || S.hover.g !== h.g || S.hover.k !== h.k) { S.hover = h; wake(); }
  });
  vp.addEventListener('pointerleave', hideTip); vp.addEventListener('pointerdown', hideTip);

  /* ---------- buttons ---------- */
  function set(on) { S.on = !!on; var g = CAM.get(); if (on) { if (g.d3) CAM.set3d(false); if (CAM.get().level !== 4) CAM.level(4); S.clock = 0; S.paused = false; } else if (S.F) stop(); mb.setAttribute('aria-pressed', String(S.on)); wake(); }
  var tb = $('toolbar'), mb = document.createElement('button'), fb = document.createElement('button');
  mb.type = fb.type = 'button'; mb.className = 'proc-btn'; fb.className = 'proc-btn walk-btn'; mb.id = 'bfmBtn'; fb.id = 'bfmFollow'; mb.setAttribute('aria-pressed', 'false');
  mb.innerHTML = IC.wave + '<span class="lbl">Motion</span>'; mb.title = 'Watch the whole model calculate. Zoom in on any block to see its formula work.'; fb.innerHTML = IC.route + '<span class="lbl">Follow an item</span>'; fb.title = 'Take one person, requisition or rate through every table and formula it reaches';
  mb.onclick = function () { set(!S.on); }; fb.onclick = function () { follow(); };
  function place() { var wb = $('walkBtn'); if (wb) { tb.insertBefore(fb, wb); wb.classList.remove('walk-btn'); wb.querySelector('.lbl').textContent = 'Lesson: one salary'; } else tb.appendChild(fb); }
  if (tb && X) { tb.insertBefore(mb, $('dimWrap')); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place(); }
  new MutationObserver(function () { PAL = null; ICONS = {}; wake(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  /* 3D, build plans and detail changes happen outside this file: look again when they do */
  var seen = new MutationObserver(wake); [[$('tilt'), 'style'], [$('player'), 'hidden'], [app, 'data-lvl']].forEach(function (x) { if (x[0]) seen.observe(x[0], { attributes: true, attributeFilter: [x[1]] }); });
  /* layers and processes colour the map's own blocks, so show those again */
  document.addEventListener('click', function (e) { if ((S.on || S.F) && e.target.closest && e.target.closest('#bflBtn,#procBtn')) set(false); }, true);
  if (window.ResizeObserver) new ResizeObserver(wake).observe(vp);

  var css = document.createElement('style'); css.textContent = '\
.bfm-cv{position:absolute;inset:0;pointer-events:none;z-index:2;opacity:0}\
body.bfm-on #tip{display:none!important}.bfm-follow .bfm-cv{pointer-events:auto}\
.bfm-follow #toolbar,.bfm-follow #legend,.bfm-follow #nudge,.bfm-follow .zoombar,.bfm-bar-on #legend,.bfm-bar-on #nudge{display:none!important}\
.bfm-bar{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:min(1080px,calc(100% - 24px));z-index:12;background:var(--surface);border:1px solid var(--border-2);border-radius:14px;box-shadow:var(--shadow-md);padding:10px 14px;color:var(--fg);font:13.5px/1.45 var(--font);box-sizing:border-box}\
.bfm-bar[hidden]{display:none}.bfm-bar *{box-sizing:border-box}\
.bfm-pick{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding-bottom:9px;margin-bottom:9px;border-bottom:1px solid var(--border);color:var(--fg-2)}\
.bfm-pick label{display:inline-flex;align-items:center;gap:6px}.bfm-pick select{font:600 13.5px/1.3 var(--font);color:var(--fg);background:var(--surface-2);border:1px solid var(--border-2);border-radius:8px;padding:6px 8px;max-width:230px}\
.bfm-sp{flex:1}.bfm-n{font-variant-numeric:tabular-nums}\
.bfm-b{height:32px;min-width:32px;padding:0 9px;border:1px solid var(--border-2);border-radius:8px;background:var(--surface);color:var(--fg);font:600 12.5px/1 var(--font);display:inline-grid;place-items:center;cursor:pointer}\
.bfm-b:hover{background:var(--surface-2)}.bfm-b.ic{padding:0;width:32px}.bfm-b.pri{background:var(--btn);border-color:var(--btn);color:var(--btn-fg)}\
.bfm-b:focus-visible,.bfm-bar select:focus-visible,.bfm-stops button:focus-visible,.bfm-fx:focus-visible{outline:2px solid var(--brand);outline-offset:2px}\
.bfm-main{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,.85fr);gap:14px;align-items:start}\
.bfm-ctl{display:flex;gap:6px}.bfm-txt{min-height:86px}.bfm-bar.free .bfm-txt{min-height:66px}\
.bfm-txt h3{margin:0 0 3px;font:650 14.5px/1.35 var(--font);display:flex;flex-wrap:wrap;align-items:center;gap:3px 7px}.bfm-txt h3 span{overflow-wrap:anywhere}.bfm-txt h3 small{font:400 12.5px/1.3 var(--font);color:var(--fg-2)}\
.bfm-txt p{margin:0;text-wrap:pretty}.bfm-txt p.bfm-part{margin-top:5px;color:var(--brand-ink)}.bfm-part[hidden]{display:none}\
.bfm-fx{margin:0;max-height:92px;overflow:auto;background:var(--surface-2);border-radius:8px;padding:8px 10px;font:12px/1.55 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere;color:var(--fg);position:relative}.bfm-fx[hidden]{display:none}\
.bfm-fx .r{color:var(--t-dim-ink)}.bfm-fx .k{color:var(--t-met-ink);font-weight:600}.bfm-fx .tlw-fnc{color:var(--t-met-ink)}.bfm-fx .c{color:var(--fg-3)}.bfm-fx .s{color:var(--brand-ink)}.bfm-fx mark{background:var(--cau-20);color:inherit;border-radius:3px}.bfm-fx .pi{display:none}\
.bfm-stops{display:flex;gap:3px;margin-top:10px}.bfm-stops button{flex:1;min-width:3px;height:14px;padding:4px 0;border:0;background:none;cursor:pointer}.bfm-stops button::before{content:"";display:block;height:6px;border-radius:3px;background:var(--wash-2)}.bfm-stops button.past::before{background:var(--brand-20)}.bfm-stops button.cur::before{background:var(--btn)}.bfm-stops button:hover::before{background:var(--brand)}\
.bfm-lens{border:0;background:none;padding:0;font:600 12.5px/1.3 var(--font);color:var(--brand-ink);text-decoration:underline;text-underline-offset:3px;cursor:pointer}.bfm-lens:focus-visible{outline:2px solid var(--brand);outline-offset:2px}\
@media(max-width:480px){.bfm-pick{gap:6px}.bfm-pick label{font-size:0;gap:0}.bfm-pick select{max-width:128px}.bfm-n{font-size:12px}}\
.bfm-bar.free .bfm-pick,.bfm-bar.free .bfm-stops{display:none}\
.bfm-tip{position:fixed;z-index:60;max-width:300px;pointer-events:none;background:var(--fg);color:var(--bg);border-radius:9px;padding:7px 10px;font:12.5px/1.4 var(--font);box-shadow:var(--shadow-md)}.bfm-tip[hidden]{display:none}.bfm-tip b,.bfm-tip span{display:block}.bfm-tip .me{font-weight:650}.bfm-tip ul{margin:5px 0 0;padding:5px 0 0;border-top:1px solid color-mix(in srgb,var(--bg) 25%,transparent);list-style:none}.bfm-tip li{display:flex;justify-content:space-between;gap:12px}.bfm-tip i{font-style:normal;font-variant-numeric:tabular-nums}\
#walkBtn:not(.walk-btn){background:none!important;color:var(--fg-2)!important;border-color:var(--border)!important}\
@media(max-width:760px){.bfm-main{grid-template-columns:auto minmax(0,1fr)}.bfm-fx{grid-column:1/-1;max-height:64px}.bfm-pick select{max-width:150px}.bfm-bar{bottom:8px;padding:9px 11px}}'; document.head.appendChild(css);

  window.BFMotion = { on: set, follow: follow, stop: stop, zoomTo: zoomTo, go: go, step: stepTo, trace: function () { return S.F && X.trace(S.F.ids); }, state: S, core: X };
  wake();
})();
