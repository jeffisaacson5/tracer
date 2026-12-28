/* Blockflow: change an input and watch it ripple.

   Pick an input, move the slider, and every block that has to recalculate leaves the map and lines up in the order it
   recalculates. Each one shows its number before and after. Blocks that read the change but come out the same say why,
   and the ripple stops there. The numbers come from shared/ripple-core.js; nothing on the page is typed in.

   It runs on the sample model, and on any saved read of a real model that the engagement lists under data.ripple
   (window.TRACER_RIPPLE.models: blocks, data, inputs, tiles, ties, end, and optionally beside, split and outs).

   API: window.BFRipple = { open(inputId?, value?, modelId?), close(), show(blockId), play(), state, models } */
(function () {
  'use strict';
  var BF = window.__blockflow; if (window.BFRipple || !BF || !window.RippleCore || !window.FlowMarks) return;
  var shell = (function () { try { return window.parent !== window && window.parent.TLModels ? (window.parent.TLModels.current() || {}).id : null; } catch (e) { return null; } })();
  var MODELS = ((window.TRACER_RIPPLE || {}).models || []).filter(function (m) { return !BF.PROJECT || m.id === shell; }); /* with a model open, only that model's own numbers */
  if (!BF.PROJECT && window.BF_RIPPLE && window.BF_MOTION) MODELS.unshift(Object.assign({ id: 'sample', name: 'Sample', asOf: 'Invented sample data', blocks: BF.BLOCKS, data: BF_MOTION }, BF_RIPPLE));
  var R, CFG, DATA, INPUTS, MONTHS, RATIO, byId;
  function load(m) {
    if (!m.core) m.core = RippleCore.create({ blocks: m.blocks, data: m.data });
    R = m.core; CFG = m; DATA = m.data; INPUTS = m.inputs; MONTHS = DATA.build().dimensions[DATA.time].items; byId = {}; m.blocks.forEach(function (b) { byId[b.id] = b; });
    RATIO = {}; Object.keys(DATA.show || {}).forEach(function (k) { DATA.show[k].forEach(function (s) { if (s[2]) RATIO[s[1]] = 1; }); });
  }
  MODELS = MODELS.filter(function (m) { try { load(m); return true; } catch (e) { return false; } }); if (!MODELS.length) return; load(MODELS[0]);
  var RM = matchMedia('(prefers-reduced-motion: reduce)'), area = document.getElementById('stageArea'), app = document.getElementById('app');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); }, lerp = function (a, b, t) { return a + (b - a) * t; }, smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var short = TraceCore.short, full = TraceCore.full, zero = function (v) { return v == null || v !== v ? 0 : v; };
  var nice = function (id) { return byId[id].short || byId[id].name.replace(/^[A-Z]+_/, '').replace(/_/g, ' '); }; /* the full name is on the block's own page */
  var OUT = { table: 1, board: 1, frame: 1, analysis: 1, app: 1 }, WAVE = 2600, FM = window.FlowMarks;
  var S = { open: false, inp: null, v: null, res: null, view: {}, cols: [], t: 0, playing: false, at: null, sel: null, speed: 1 };

  /* ---------- what a card says ---------- */
  function signed(d, f) { return Math.abs(d) < 1e-9 ? 'no change' : (d > 0 ? '+' : '−') + short(Math.abs(d), f); }
  function look(id, res) { /* one block, in one line: before, after, for which period, and its months as bars */
    var b = byId[id], n = res.nodes[id], src = n && n.state === 'source', out = OUT[b.type];
    if (src && n.grid.list) { var c = n.grid.cells.filter(function (x) { return x.mine; })[0]; return { txt: [S.inp.text(S.inp.now), S.inp.text(S.v)], per: c ? n.grid.rows[c.r].label : '' }; }
    if (src) return { txt: [S.inp.text(S.inp.now), S.inp.text(S.v)], per: 'You change this' };
    if (out) return { count: n.changedCells };
    var time = (b.dims || []).indexOf(DATA.time) >= 0, f = n && n.grid ? n.grid.f : R.before.card(id).out.f; if (f === 'bool') f = 'num';
    if (time) {
      var L = res.line(id), sum = f === 'usd' && !RATIO[id], B = L.before, A = L.after;
      if (sum) { var p = B.reduce(function (s, x) { return s + zero(x); }, 0), q = A.reduce(function (s, x) { return s + zero(x); }, 0); return { b: p, a: q, f: f, per: MONTHS.length + ' months', brief: 'total', bars: [B, A] }; }
      var k = A.length - 1, m = 1e-9; A.forEach(function (x, i) { var d = Math.abs(zero(x) - zero(B[i])); if (d > m + 1e-9) { m = d; k = i; } });
      return { b: zero(B[k]), a: zero(A[k]), f: f, per: MONTHS[k], bars: [B, A] };
    }
    if (!n) { var g0 = R.before.card(id).out; return { b: g0.total, a: g0.total, f: g0.f, per: 'in total' }; }
    if (n.additive) return { b: n.total - n.delta, a: n.total, f: f, per: 'in total' };
    var best = null; n.grid.cells.forEach(function (x) { if (x.mine && (!best || Math.abs(x.mine) > Math.abs(best.mine))) best = x; }); best = best || n.grid.cells[0];
    return best ? { b: zero(best.v) - zero(best.mine), a: zero(best.v), f: f, per: n.grid.rows[best.r].label } : { b: 0, a: 0, f: f, per: '' };
  }
  function movers(id) { /* the items behind a block's move, biggest first */
    var n = byId[id].name, a = S.res.cube(n, true), b = S.res.cube(n), k = a.dims.indexOf(CFG.split), t = {}; if (k < 0) return []; var it = R.before.base.model.dims[CFG.split].items;
    for (var i = 0; i < b.size; i++) { var d = zero(b.data[i]) - zero(a.data[i]); if (Math.abs(d) > 1e-7) { var c = b.coords(i)[k]; t[c] = (t[c] || 0) + d; } }
    return Object.keys(t).map(function (c) { return [it[c], t[c]]; }).sort(function (x, y) { return Math.abs(y[1]) - Math.abs(x[1]); });
  }
  function bars(v, w, h) { /* before as an outline, after as the fill */
    var n = v.bars[0].length, all = v.bars[0].concat(v.bars[1]).map(zero), hi = Math.max.apply(null, all.concat([0])), lo = Math.min.apply(null, all.concat([0])), sp = hi - lo || 1, g = w / n, y = function (x) { return h - (x - lo) / sp * (h - 1.5) - .75; }, s = '';
    for (var i = 0; i < n; i++) s += '<rect class="ab" data-i="' + i + '" x="' + (i * g + 1).toFixed(1) + '" width="' + (g - 2).toFixed(1) + '"/>';
    for (i = 0; i < n; i++) { var x = zero(v.bars[0][i]); s += '<rect class="bb" x="' + (i * g + 1).toFixed(1) + '" width="' + (g - 2).toFixed(1) + '" y="' + Math.min(y(x), y(0)).toFixed(1) + '" height="' + Math.max(.01, Math.abs(y(x) - y(0))).toFixed(1) + '"/>'; }
    return { html: '<svg class="rp-bars" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' + s + '</svg>', y: y };
  }
  function paintBars(el, v, y, e) { var big = Math.max.apply(null, v.bars[0].map(function (p, i) { return Math.abs(zero(p) - zero(v.bars[1][i])); })) * .02; /* a knock-on under 2% of the biggest move keeps its grey, so color points at what matters */
    [].forEach.call(el.querySelectorAll('.ab'), function (r) { var i = +r.dataset.i, p = zero(v.bars[0][i]), q = zero(v.bars[1][i]), x = lerp(p, q, e); r.setAttribute('y', Math.min(y(x), y(0)).toFixed(1)); r.setAttribute('height', Math.max(.01, Math.abs(y(x) - y(0))).toFixed(1)); var h = e > 0 && Math.abs(p - q) > Math.max(1e-9, big); r.classList.toggle('up', h && q > p); r.classList.toggle('dn', h && q < p); }); }

  /* ---------- the page ---------- */
  var el = document.createElement('section'); el.className = 'rp'; el.hidden = true; el.setAttribute('aria-label', 'Change an input and watch it ripple');
  var svg = function (d) { return '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'; };
  var IC = { play: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 3.2v9.6L12.8 8z" fill="currentColor"/></svg>', pause: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 3.5h2.8v9H4zM9.2 3.5H12v9H9.2z" fill="currentColor"/></svg>', prev: svg('M10 3L5 8l5 5'), next: svg('M6 3l5 5-5 5'), x: svg('M4 4l8 8M12 4l-8 8') };
  function options() { var groups = []; INPUTS.forEach(function (i) { if (groups.indexOf(i.group) < 0) groups.push(i.group); }); return groups.map(function (g) { return '<optgroup label="' + esc(g) + '">' + INPUTS.filter(function (i) { return i.group === g; }).map(function (i) { return '<option value="' + i.id + '">' + esc(i.label) + '</option>'; }).join('') + '</optgroup>'; }).join(''); }
  el.innerHTML = '<div class="rp-top">' + (MODELS.length > 1 ? '<div class="rp-models" role="group" aria-label="Model">' + MODELS.map(function (m) { return '<button type="button" data-model="' + m.id + '">' + esc(m.name) + '</button>'; }).join('') + '</div>' : '') + '<label class="rp-pick"><span>Change</span><select id="rpIn"></select></label>'
    + '<div class="rp-slide"><div class="rp-track"><input type="range" id="rpV" min="0" step="1"><i class="rp-now" id="rpNow"></i></div><div class="rp-ticks" id="rpTicks" aria-hidden="true"></div></div>'
    + '<div class="rp-ba" id="rpBA"></div><button type="button" class="rp-b" data-r="reset">Reset</button><button type="button" class="rp-b ic" data-r="close" aria-label="Back to the map">' + IC.x + '</button></div>'
    + '<div class="rp-stage" id="rpStage"><div class="rp-in" id="rpInr"><canvas aria-hidden="true"></canvas><div class="rp-heads" id="rpHeads"></div><div class="rp-key" id="rpKey"></div><div id="rpCards"></div><canvas class="rp-over" aria-hidden="true"></canvas></div></div>'
    + '<div class="rp-dock"><div class="rp-say"><div class="rp-ctl"><button type="button" class="rp-b ic" data-r="prev" aria-label="Previous wave">' + IC.prev + '</button><button type="button" class="rp-b ic pri" data-r="play" aria-label="Play">' + IC.play + '</button><button type="button" class="rp-b ic" data-r="next" aria-label="Next wave">' + IC.next + '</button><button type="button" class="rp-b" data-r="speed" title="Playback speed">1×</button><span class="rp-n" id="rpN"></span><span class="rp-asof" id="rpAsof"></span></div><div class="rp-tell"><figure id="rpFig" hidden><canvas id="rpPic" width="384" height="144" aria-hidden="true"></canvas><figcaption id="rpCap"></figcaption></figure><p id="rpSay" aria-live="polite"></p></div></div><div class="rp-tiles" id="rpTiles"></div></div>'
    + '<div class="rp-det" id="rpDet" role="dialog" aria-label="Before and after" hidden></div>';
  area.appendChild(el);
  var $ = function (id) { return document.getElementById(id); }, stage = $('rpStage'), inner = $('rpInr'), cards = $('rpCards'), cv = el.querySelector('canvas'), base2 = cv.getContext('2d'), ov = el.querySelector('.rp-over'), over2 = ov.getContext('2d'), cx = base2, nodes = {}, pos = {}, size = [0, 0], tall = false;

  ['entry', 'up', 'down', 'flag', 'same'].forEach(function (k) { var s = document.createElement('span'); s.dataset.k = k; s.title = FM.KINDS[k].t; s.appendChild(FM.el(k, 12)); s.appendChild(document.createTextNode(FM.KINDS[k].n === 'Came out the same' ? 'Same, stops' : FM.KINDS[k].n === 'Typed by a person' ? 'Your change' : FM.KINDS[k].n)); $('rpKey').appendChild(s); });

  /* ---------- calculate and lay out ---------- */
  function compute() {
    S.res = R.run(S.inp.make(S.v)); S.view = {}; S.same = S.v === S.inp.now || (S.v != null && S.inp.now != null && typeof S.v === 'number' && Math.abs(S.v - S.inp.now) < 1e-9);
    S.res.order.forEach(function (id) { S.view[id] = look(id, S.res); });
    if (!S.same || !S.cols.length) { var c = []; S.res.order.forEach(function (id) { if (OUT[byId[id].type]) return; var w = S.res.nodes[id].wave; (c[w] = c[w] || []).push(id); }); Object.keys(CFG.beside || {}).forEach(function (id) { var w = CFG.beside[id]; if (c[w] && !S.res.nodes[id]) c[w].push(id); }); c = c.filter(Boolean); var o = S.res.order.filter(function (id) { return OUT[byId[id].type]; }); if (o.length) c.push(o); S.cols = c; }
    if (S.same) S.cols.forEach(function (c) { c.forEach(function (id) { if (!S.view[id] && !OUT[byId[id].type]) S.view[id] = look(id, S.res); }); }); else { S.kinds = {}; S.res.order.forEach(function (id) { S.kinds[id] = S.res.nodes[id].state; }); }
    S.colOf = {}; S.cols.forEach(function (c, k) { c.forEach(function (id) { S.colOf[id] = k; }); });
  }
  function kind(id) { return !S.res.nodes[id] && CFG.beside && id in CFG.beside ? 'still' : OUT[byId[id].type] ? 'out' : (S.same && S.kinds && S.kinds[id]) || (S.res.nodes[id] ? S.res.nodes[id].state : 'same'); } /* at today's value the blocks keep their places and show today's numbers */
  function layout() {
    var W = stage.clientWidth, H = stage.clientHeight; if (!W) return; tall = W < 720; pos = {}; var n = S.cols.length, small = function (id) { var k = kind(id); return k === 'same' || k === 'out' || k === 'still'; }, most = Math.max.apply(null, S.cols.map(function (c) { return c.length; })), roomy = S.roomy = !tall && !!CFG.split && n < 6 && most < 4;
    if (tall) { /* a narrow screen reads down: one band for each wave */
      var y = 8, cw = (W - 24 - 10) / 2; S.heads = [];
      S.cols.forEach(function (c, k) { S.heads.push({ x: 12, y: y, w: W - 24 }); y += 24; var col = 0, rowH = 0; c.forEach(function (id) { if (kind(id) === 'still') return; var h = small(id) ? 42 : 86; pos[id] = { x: 12 + col * (cw + 10), y: y, w: cw, h: h }; rowH = Math.max(rowH, h); if (++col === 2) { col = 0; y += rowH + 8; rowH = 0; } }); if (col) y += rowH + 8; y += 26; });
      size = [W, Math.max(H, y)];
    } else {
      var wide = n > 1 && OUT[byId[S.cols[n - 1][0]].type] ? .32 : 0, gap = clamp((W - 32 - (n + wide) * 114) / Math.max(1, n - 1), 15, 56), w = Math.min(roomy ? 236 : 186, Math.max(96, (W - 32 - gap * (n - 1)) / (n + wide))), tot = w * (n + wide) + gap * (n - 1), x0 = Math.max(16, (W - tot) / 2), top = 30, room = H - top - 10; S.heads = [];
      var need = 0; S.cols.forEach(function (c, k) {
        if (k) c.sort(function (a, b) { var m = function (id) { var f = ((S.res.nodes[id] || {}).fed || []).filter(function (d) { return pos[d] && S.colOf[d] < k; }); return f.length ? f.reduce(function (s, d) { return s + pos[d].y + pos[d].h / 2; }, 0) / f.length : 1e4; }; return small(a) - small(b) || m(a) - m(b); });
        var big = c.filter(function (id) { return !small(id); }).length, sm = c.length - big, g = 10, hs = 36, hb = clamp((room - sm * (hs + g) - (big - 1) * g) / Math.max(1, big), 62, roomy ? 176 : 88), hs0 = roomy && !k ? 84 : hb, H1 = big * hb + sm * hs + (c.length - 1) * g; if (H1 > room && sm) { g = 5; hs = clamp((room - big * (hb + g)) / sm - g, 29, 36); H1 = big * hb + sm * hs + (c.length - 1) * g; }
        H1 -= hb - hs0; var y = top + Math.max(0, (room - H1) / 2), x = x0 + k * (w + gap); var cw2 = k === n - 1 ? w * (1 + wide) : w; S.heads.push({ x: x, y: 8, w: cw2 }); c.forEach(function (id) { var h = small(id) ? hs : hs0; pos[id] = { x: x, y: y, w: cw2, h: h }; y += h + g; }); need = Math.max(need, top + H1 + 10);
      });
      size = [Math.max(W, tot + 32), Math.max(H, need)];
    }
    var K = $('rpKey'), sp = pos[S.res.source]; K.style.left = (tall ? sp.x + sp.w + 18 : S.heads[0].x) + 'px'; K.style.top = (tall ? sp.y - 14 : roomy ? size[1] - 32 : size[1] - 108) + 'px';
    inner.classList.toggle('roomy', !!roomy && !tall);
    inner.style.width = size[0] + 'px'; inner.style.height = size[1] + 'px'; var d = Math.min(2, window.devicePixelRatio || 1); [cv, ov].forEach(function (c) { c.width = size[0] * d; c.height = size[1] * d; c.style.width = size[0] + 'px'; c.style.height = size[1] + 'px'; });
    $('rpHeads').innerHTML = S.heads.map(function (h, k) { return '<span data-k="' + k + '" style="left:' + h.x + 'px;top:' + h.y + 'px;width:' + h.w + 'px">' + (k === 0 ? 'You change' : k === n - 1 && OUT[byId[S.cols[k][0]].type] ? 'What people see' : 'Wave ' + k) + '</span>'; }).join('');
  }
  function build(fly) {
    var keep = {}; S.cols.forEach(function (c) { c.forEach(function (id) { if (pos[id]) keep[id] = 1; }); });
    Object.keys(nodes).forEach(function (id) { if (!keep[id]) { nodes[id].el.remove(); delete nodes[id]; } });
    var g = fly && BF.cam ? BF.cam.get() : null, base = g && document.getElementById('viewport').getBoundingClientRect(), box = inner.getBoundingClientRect();
    Object.keys(keep).forEach(function (id) {
      var N = nodes[id], b = byId[id], k = kind(id), p = pos[id], isNew = !N; if (!p) return;
      if (isNew) { N = nodes[id] = { el: document.createElement('button') }; N.el.type = 'button'; N.el.dataset.id = id; cards.appendChild(N.el); }
      N.k = k; N.e = -1; N.el.className = 'rp-c ' + k; N.el.style.width = p.w + 'px'; N.el.style.height = p.h + 'px';
      var v = S.view[id], h = '<span class="nm">' + BFCore.icon(b.type, 13) + '<span>' + esc(nice(id)) + '</span></span>';
      if (k === 'out') h += '<span class="vl"></span>'; else if (k === 'same' || k === 'still') h += '<span class="vl">' + (k === 'same' ? 'same' : 'no change') + '</span>'; else { h += '<span class="vl"></span><span class="pr"></span>'; if (v && v.bars) { var B = bars(v, 100, 18); N.y = B.y; h += B.html; } else N.y = null; if (S.roomy && k === 'changed' && !S.same) { var mv = movers(id), top = mv.slice(0, 3); h += '<span class="mv">' + top.map(function (m) { return '<span><span>' + esc(m[0]) + '</span><em class="' + (m[1] > 0 ? 'up' : 'dn') + '">' + signed(m[1], v.f) + '</em></span>'; }).join('') + (mv.length > 3 ? '<span class="more">and ' + (mv.length - 3) + ' more</span>' : '') + '</span>'; } }
      N.el.innerHTML = h; N.vl = N.el.querySelector('.vl'); N.pr = N.el.querySelector('.pr');
      var to = 'translate(' + p.x + 'px,' + p.y + 'px)', r = g && isNew && g.rects && g.rects.get('B:' + id);
      if (r && !RM.matches) { var X = base.left + g.T.x + r.x * g.T.k - box.left, Y = base.top + g.T.y + r.y * g.T.k - box.top; N.el.style.transition = 'none'; N.el.style.transform = 'translate(' + X + 'px,' + Y + 'px) scale(' + (r.w * g.T.k / p.w).toFixed(3) + ')'; N.el.getBoundingClientRect(); N.el.style.transition = ''; }
      N.el.style.transform = to;
    });
  }
  function names(ids) { var a = ids.map(nice); return a.length < 2 ? a.join('') : a.length > 4 ? a.slice(0, 3).join(', ') + ' and ' + (a.length - 3) + ' more' : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function sayWave(k) {
    var c = S.cols[k], n = S.cols.length; if (S.same) return 'This is the model as it stands. Move the slider to change it.';
    if (k === 0) return S.inp.say(S.v, S.inp.now) + '. Every formula that reads it has to recalculate.';
    if (OUT[byId[c[0]].type]) return 'The new numbers reach ' + names(c) + '.';
    var ch = c.filter(function (i) { return S.res.nodes[i] && S.res.nodes[i].state === 'changed'; }), sm = c.filter(function (i) { return S.res.nodes[i] && S.res.nodes[i].state === 'same'; });
    return (ch.length ? names(ch) + (ch.length > 1 ? ' move.' : ' moves.') : '') + (CFG.tell && ch.length === 1 && CFG.tell[ch[0]] ? ' ' + CFG.tell[ch[0]] : '') + (sm.length ? ' ' + nice(sm[0]) + ' stays the same. ' + S.res.nodes[sm[0]].why + (sm.length > 1 ? ' ' + (sm.length - 1) + ' more ' + (sm.length > 2 ? 'stay' : 'stays') + ' the same.' : '') : '');
  }
  function sayEnd() {
    if (S.same) return sayWave(0); var E = CFG.end, v = look(E.id, S.res), d = v.a - v.b, r = S.res, calc = r.order.filter(function (i) { return byId[i].type === 'metric' && i !== r.source; }), mv = calc.filter(function (i) { return r.nodes[i].state === 'changed'; }).length, all = E.of || CFG.blocks.filter(function (b) { return b.type === 'metric' && b.f; }).length;
    return S.inp.say(S.v, S.inp.now) + '. ' + (Math.abs(d) < .5 ? E.name + ' does not move' + (E.none ? ', because ' + E.none : '') + '.' : E.name + ' goes ' + (d > 0 ? 'up' : 'down') + ' by ' + full(Math.abs(d), 'usd') + ' over ' + MONTHS.length + ' months.') + ' Of ' + all + ' ' + (E.word || 'formulas') + ', ' + calc.length + ' recalculated and ' + mv + ' moved.' + (E.more ? ' ' + E.more : '');
  }

  function outs(n) { return (CFG.outs || ['number', 'numbers'])[n === 1 ? 0 : 1]; }

  /* ---------- draw one moment ---------- */
  var ink; function colours() { el.style.setProperty('--up0', FM.KINDS.up.c); el.style.setProperty('--dn0', FM.KINDS.down.c); var c = getComputedStyle(el); ink = { brand: c.getPropertyValue('--brand').trim(), line: c.getPropertyValue('--border-2').trim() || '#ccc', mute: c.getPropertyValue('--fg-3').trim() }; }
  function local(k) { return k === 0 ? 1 : clamp(S.t - (k - 1), 0, 1); }
  function lead() { /* the block that moves most in each wave, by share of its own size, money first: the one to watch */
    S.lead = S.cols.map(function (c) { var best = null, m = 0; c.forEach(function (id) { var v = S.view[id]; if (!v || v.a == null) return; var s = Math.abs(v.a - v.b) * (v.f === 'usd' ? 1e6 : 1); if (s > m) { m = s; best = id; } }); return best; });
  }
  function amount(id) { var v = S.view[id]; return !v ? '' : v.txt ? S.inp.text(S.v) : v.a != null && Math.abs(v.a - v.b) > 1e-9 ? signed(v.a - v.b, v.f) : ''; }
  function paint() {
    var fly = [];
    var d = cv.width / size[0]; [over2, base2].forEach(function (c) { cx = c; cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, size[0], size[1]); });
    S.res.order.forEach(function (id) { var n = S.res.nodes[id], B = pos[id]; if (!B || S.same) return; var q = local(S.colOf[id]); n.fed.forEach(function (f) {
      var A = pos[f]; if (!A || S.colOf[f] >= S.colOf[id]) return; var hot = n.state !== 'same', foc = S.sel && (S.sel === id || S.sel === f), x1, y1, x2, y2, c;
      if (tall) { x1 = A.x + A.w / 2; y1 = A.y + A.h; x2 = B.x + B.w / 2; y2 = B.y; } else { x1 = A.x + A.w; y1 = A.y + A.h / 2; x2 = B.x; y2 = B.y + B.h / 2; }
      var far = S.colOf[id] - S.colOf[f] > 1; c = tall ? [x1, y1, x1, (y1 + y2) / 2, x2, (y1 + y2) / 2, x2, y2] : [x1, y1, lerp(x1, x2, .5), y1, lerp(x1, x2, .5), y2, x2, y2];
      cx.globalAlpha = far ? .28 : .75; cx.lineWidth = 1; cx.strokeStyle = ink.line; cx.beginPath(); cx.moveTo(c[0], c[1]); cx.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); cx.stroke();
      if (q <= 0) return; var u = clamp(q / .5, 0, 1); cx.save(); cx.beginPath(); if (tall) cx.rect(0, 0, size[0], lerp(y1, y2, u)); else cx.rect(0, 0, lerp(x1, x2, u), size[1]); cx.clip();
      cx.globalAlpha = (hot ? (far ? .22 : .6) : .35); cx.lineWidth = hot && !far ? 1.8 : 1.1; cx.strokeStyle = hot ? ink.brand : ink.mute; if (!hot) cx.setLineDash([3, 4]); cx.beginPath(); cx.moveTo(c[0], c[1]); cx.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); cx.stroke(); cx.restore();
      if (u < 1 && u > 0) { var w = 1 - u, X = w * w * w * c[0] + 3 * w * w * u * c[2] + 3 * w * u * u * c[4] + u * u * u * c[6], Y = w * w * w * c[1] + 3 * w * w * u * c[3] + 3 * w * u * u * c[5] + u * u * u * c[7]; if (!far) { var vw = S.view[f], dv = vw && vw.a != null ? vw.a - vw.b : 0; var kd = !hot ? 'same' : f === S.res.source ? 'entry' : FM.kind(byId[f], byId[id]) === 'flag' ? 'flag' : dv > 1e-9 ? 'up' : dv < -1e-9 ? 'down' : 'change'; fly.push([X, Y, S.lead[S.colOf[id]] === id, kd, f]); } else { cx.globalAlpha = .6; cx.fillStyle = hot ? ink.brand : ink.mute; cx.beginPath(); cx.arc(X, Y, 2, 0, 7); cx.fill(); } }
    });
      if (CFG.beside && !OUT[byId[id].type]) (byId[id].deps || []).forEach(function (f) { var A = pos[f]; if (!A || kind(f) !== 'still' || S.colOf[f] >= S.colOf[id]) return; var x1 = A.x + A.w, y1 = A.y + A.h / 2, x2 = B.x, y2 = B.y + B.h / 2, m = (x1 + x2) / 2; cx.globalAlpha = .75; cx.lineWidth = 1; cx.strokeStyle = ink.line; cx.beginPath(); cx.moveTo(x1, y1); cx.bezierCurveTo(m, y1, m, y2, x2, y2); cx.stroke(); });
    }); cx = over2; fly.sort(function (a, b) { return a[2] - b[2]; }); var said = {}; fly.forEach(function (m) { var t = m[2] && !said[m[4]] ? amount(m[4]) : ''; if (t) said[m[4]] = 1; FM.draw(cx, m[3], m[0], m[1], m[2] ? 19 : 12, { alpha: m[2] ? 1 : .8, label: t }); }); cx.globalAlpha = 1; cx = base2;
    Object.keys(nodes).forEach(function (id) {
      if (nodes[id].k === 'still') return; var N = nodes[id], k = S.colOf[id], q = local(k), e = S.same ? 0 : k === 0 ? 1 : smooth((q - .5) / .5); if (e === N.e) return; N.e = e; var v = S.view[id], c = N.el.classList;
      c.toggle('hit', e > 0 && e < 1); c.toggle('lead', S.lead[k] === id); c.toggle('done', e >= 1); c.toggle('wait', e <= 0 && !S.same);
      if (N.k === 'out') N.vl.textContent = e > 0 && v ? Math.round(v.count * e) + ' ' + outs(v.count) : '';
      else if (N.k === 'same') N.vl.textContent = e > 0 ? 'same' : '';
      else if (v && v.txt) { N.vl.innerHTML = S.same ? '<b>' + esc(v.txt[0]) + '</b>' : '<s>' + esc(v.txt[0]) + '</s> <b>' + esc(v.txt[1]) + '</b>'; N.pr.textContent = v.per; }
      else if (v) { N.vl.innerHTML = '<b>' + short(lerp(v.b, v.a, e), v.f) + '</b>'; N.pr.innerHTML = (e > 0 ? '<em class="' + (v.a > v.b ? 'up' : v.a < v.b ? 'dn' : '') + '">' + (Math.abs(v.a - v.b) < 1e-9 ? 'shifts' : signed((v.a - v.b), v.f)) + '</em> ' : '') + esc(v.brief || v.per); if (N.y) paintBars(N.el, v, N.y, e); }
    });
    [].forEach.call(el.querySelectorAll('.rp-tile'), function (T) { var id = T.dataset.tile, v = T._v, e = S.same ? 0 : S.colOf[id] == null ? 0 : smooth((local(S.colOf[id]) - .5) / .5), mv = Math.abs(v.a - v.b) > 1e-9; T.classList.toggle('on', e > 0 && mv); T.querySelector('b').textContent = full(lerp(v.b, v.a, e), v.f); T.querySelector('em').className = !mv ? '' : v.a > v.b ? 'up' : 'dn'; T.querySelector('em').textContent = e > 0 && mv ? signed(v.a - v.b, v.f) : S.same ? '' : e > 0 || S.t >= S.cols.length - 1 ? 'no change' : ''; paintBars(T, v, T._y, e); });
    picture();
    var k = Math.min(S.cols.length - 1, Math.ceil(S.t - 1e-6)), end = S.t >= S.cols.length - 1; [].forEach.call($('rpHeads').children, function (h, i) { h.classList.toggle('cur', !S.same && i === k && !end); });
    var key = k + '|' + end + '|' + S.playing + '|' + S.same + S.v + S.inp.id; if (key !== S.key) { S.key = key; $('rpSay').textContent = end ? sayEnd() : sayWave(k); $('rpN').textContent = S.same ? '' : end ? 'Done' : k === 0 ? 'The change' : 'Wave ' + k + ' of ' + (S.cols.length - 1); var pb = el.querySelector('[data-r=play]'); pb.innerHTML = S.playing ? IC.pause : IC.play; pb.setAttribute('aria-label', S.playing ? 'Pause' : end ? 'Play again' : 'Play');
      if (tall && S.playing && S.heads[k]) stage.scrollTo({ top: S.heads[k].y - 60, behavior: 'smooth' }); }
  }
  /* the block that moves most in this wave, and what its formula does with the change */
  function opOf(id) { var n = S.res.nodes[id], b = byId[id]; if (b.op) return b.op; return FM.op(byId[id], n.fed.map(function (f) { return byId[f]; }), byId); }
  function opColour(id, O) { var n = S.res.nodes[id]; return FM.KINDS[O.op === 'gate' ? 'flag' : n.fed.length ? FM.kind(byId[n.fed[0]], byId[id]) : 'value'].c; }
  function drawPic(c, id, p) { var g = c.getContext('2d'), O = opOf(id); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); FM.drawOp(g, O.op, 0, 0, c.width, c.height, p, opColour(id, O)); }
  function picture() {
    var k = Math.ceil(S.t - 1e-6), id = !S.same && k > 0 && S.t < S.cols.length - 1 + (S.playing ? 1 : 0) ? S.lead[k] || S.cols[k].filter(function (i) { return S.res.nodes[i] && S.res.nodes[i].state === 'changed'; })[0] : null; if (id && (!S.res.nodes[id] || !S.res.nodes[id].fed.length)) id = null; if (S.t >= S.cols.length - 1) id = null;
    $('rpFig').hidden = !id; if (!id) return; drawPic($('rpPic'), id, clamp((local(k) - .1) / .85, 0, 1)); var t = nice(id) + ': ' + opOf(id).title.toLowerCase(); if ($('rpCap').textContent !== t) $('rpCap').textContent = t;
  }
  var loop = 0; function loopPic(id) { cancelAnimationFrame(loop); var c = $('rpBig'); if (!c) return; var t0 = performance.now(); (function go(n) { if (S.sel !== id || !c.isConnected) return; drawPic(c, id, RM.matches ? 1 : Math.min(1, ((n - t0) % 4600) / 3000)); if (!RM.matches) loop = requestAnimationFrame(go); })(t0); }
  var raf = 0, last = 0; function tick(n) { raf = 0; if (!S.open) return; var dt = Math.min(50, n - (last || n)); last = n; if (S.playing) { S.t += dt / WAVE * S.speed; if (S.t >= S.cols.length - 1) { S.t = S.cols.length - 1; S.playing = false; } } paint(); if (S.playing) raf = requestAnimationFrame(tick); else last = 0; }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  function tiles() {
    $('rpTiles').innerHTML = CFG.tiles.map(function (t) { return '<button type="button" class="rp-tile" data-tile="' + t[0] + '"><span class="tl"></span><span class="tv"><b></b><em></em></span><span class="tb"></span></button>'; }).join('');
    CFG.tiles.forEach(function (t, i) { var T = $('rpTiles').children[i], v = T._v = look(t[0], S.res), B = bars(v, 120, 26); T._y = B.y; T.querySelector('.tl').textContent = t[1] + ', ' + v.per; T.querySelector('.tb').innerHTML = B.html; }); $('rpTiles').classList.toggle('big', CFG.tiles.some(function (t, i) { var v = $('rpTiles').children[i]._v; return full(v.a, v.f).length > 10; }));
  }
  function controls() {
    var I = S.inp, k = I.steps.reduce(function (b, x, i) { return x === S.v || (typeof x === 'number' && typeof S.v === 'number' && Math.abs(x - S.v) < Math.abs((I.steps[b] == null ? 1e99 : I.steps[b]) - S.v)) ? i : b; }, 0), n = I.steps.length - 1, nowK = I.steps.findIndex(function (x) { return x === I.now || (typeof x === 'number' && typeof I.now === 'number' && Math.abs(x - I.now) < 1e-9); });
    $('rpIn').value = I.id; var r = $('rpV'); r.max = n; r.value = k; r.setAttribute('aria-label', I.label); r.setAttribute('aria-valuetext', I.text(S.v)); var at = function (i) { return 'calc(9px + (100% - 18px) * ' + (i / n).toFixed(4) + ')'; }; $('rpNow').style.left = at(nowK); $('rpNow').hidden = nowK < 0;
    $('rpTicks').innerHTML = I.tick ? I.steps.map(function (x, i) { return '<span style="left:' + at(i) + '"' + (i === nowK ? ' class="now"' : '') + '>' + esc(I.tick(x)) + '</span>'; }).join('') : [0, n].map(function (i) { return '<span style="left:' + at(i) + '">' + esc(I.text(I.steps[i])) + '</span>'; }).join('') + (nowK > n * .2 && nowK < n * .8 ? '<span class="now" style="left:' + at(nowK) + '">now</span>' : '');
    [].forEach.call($('rpTicks').children, function (t, i) { if (!I.tick && i < 2) { t.style.left = i ? 'auto' : '0'; t.style.right = i ? '0' : 'auto'; t.style.transform = 'none'; } });
    $('rpBA').innerHTML = (S.same ? '<b>' + esc(I.text(S.v)) + '</b>' : '<s>' + esc(I.text(I.now)) + '</s><b>' + esc(I.text(S.v)) + '</b>') + '<small>' + esc(I.note) + '</small>'; el.querySelector('[data-r=reset]').disabled = S.same;
  }
  function setValue(v, how) { /* how: 'live' while dragging shows the answer at once, 'play' runs the waves */
    S.v = v; var was = JSON.stringify(S.cols); compute(); controls(); if (was !== JSON.stringify(S.cols) || how === 'open') layout(); lead(); build(how === 'open'); tiles(); S.key = '';
    S.t = how === 'live' || S.same || RM.matches ? S.cols.length - 1 : 0; S.playing = how !== 'live' && !S.same && !RM.matches; if (S.sel) S.res.nodes[S.sel] ? detail(S.sel, true) : hide(); if (how === 'open' && S.playing) { S.playing = false; clearTimeout(S.wait); S.wait = setTimeout(function () { S.playing = true; S.key = ''; wake(); }, 1500); } wake();
  }
  function pick(id, v) { var I = INPUTS.filter(function (x) { return x.id === id; })[0] || INPUTS[0]; hide(); S.inp = I; S.cols = []; setValue(v === undefined ? I.demo : v, 'open'); }

  function useModel(id) { var m = MODELS.filter(function (x) { return x.id === id; })[0] || MODELS[0]; if (m === CFG && S.inp) return; hide(); load(m); S.inp = null; S.res = null; S.kinds = null; S.cols = []; cards.innerHTML = ''; nodes = {}; dress(); }
  function dress() { $('rpIn').innerHTML = options(); $('rpAsof').textContent = CFG.asOf || ''; [].forEach.call(el.querySelectorAll('[data-model]'), function (b) { b.setAttribute('aria-pressed', b.dataset.model === CFG.id); }); }

  /* ---------- one block, before and after ---------- */
  function table(id, side) {
    var n = S.res.nodes[id], g = n.grid, bare = g.cols.map(function (c) { return c.replace(/^([A-Z][a-z]{2}) \d\d$/, '$1'); }), once = bare.every(function (c, i) { return bare.indexOf(c) === i; }), head = '<tr><th></th>' + g.cols.map(function (c, i) { return '<th title="' + esc(c) + '">' + esc(once ? bare[i] : c) + '</th>'; }).join('') + '</tr>', at = {}; g.cells.forEach(function (x) { at[x.r + ':' + x.c] = x; });
    return '<div class="rp-tw"><table class="rp-t"><caption>' + (side ? 'After' : 'Before') + (g.page ? ' <small>' + esc(g.page) + '</small>' : '') + '</caption><thead>' + head + '</thead><tbody>' + g.rows.map(function (r, i) { return '<tr><th scope="row">' + esc(r.label === 'All' ? 'Total' : r.label) + '</th>' + g.cols.map(function (_, c) {
      var x = at[i + ':' + c]; if (!x) return '<td></td>'; var f = x.f || g.f, was = n.before(x), t = f === 'text' ? esc(side ? x.t : was) : esc(short(side ? x.v : was, f)), hot = !!x.mine, blank = t === ''; return '<td class="' + (hot ? 'hot' : '') + '"' + (hot && f !== 'text' && f !== 'bool' && side ? ' title="' + esc(full(was, f) + ' before, ' + full(x.v, f) + ' after') + '"' : '') + '>' + (blank ? '<i>blank</i>'.slice(hot ? 0 : 99) : t) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' + (g.more ? '<p class="rp-more">' + g.more + ' more rows</p>' : '') + '</div>';
  }
  function tie(id) {
    var T = CFG.ties[id]; if (!T || S.res.nodes[id].state !== 'changed') return ''; var from = T.from || 0, sum = function (i) { var L = S.res.line(i), s = 0; for (var k = from; k < L.after.length; k++) s += zero(L.after[k]) - zero(L.before[k]); return s; }, tot = sum(id), parts = T.parts.map(function (p) { return [p[1], sum(p[0]) * (p[2] || 1), p[0]]; }), s = parts.reduce(function (a, p) { return a + p[1]; }, 0), ok = Math.abs(s - tot) < .01;
    return '<div class="rp-tie"><h4>What the change is made of</h4><dl>' + parts.filter(function (p) { return Math.abs(p[1]) > .005; }).map(function (p) { return '<div><dt>' + esc(p[0]) + '</dt><dd>' + (p[1] > 0 ? '+' : '') + full(p[1], 'usd') + '</dd></div>'; }).join('') + '<div class="sum"><dt>Total change</dt><dd>' + (tot > 0 ? '+' : '') + full(tot, 'usd') + '</dd></div></dl><p class="' + (ok ? 'ok' : 'bad') + '">' + (ok ? 'The parts add up to the total.' : 'The parts are ' + full(Math.abs(s - tot), 'usd') + ' away from the total.') + '</p>' + (T.note ? '<p>' + esc(T.note) + '</p>' : '') + '</div>';
  }
  function formula(b) { var f = b.f || b.was; if (!f) return ''; try { return TLWalk.pfx(f, '', null).join('\n'); } catch (e) { return esc(f); } }
  function untouched(id, quiet) { /* a block the change never reaches: why not */
    var b = byId[id], D = $('rpDet'), src = formula(b); S.sel = id;
    D.innerHTML = '<header><h3>' + BFCore.icon(b.type, 17) + '<span>' + esc(b.name).replace(/_/g, '_<wbr>') + '</span></h3><span class="rp-sp"></span><button type="button" class="rp-b ic" data-r="dclose" aria-label="Close">' + IC.x + '</button></header><div class="rp-body"><p class="rp-lead">The change does not reach this block.</p><p class="rp-why">' + esc(b.still || 'Nothing it reads has changed, so Pigment has no reason to calculate it again.') + '</p>' + (src ? '<h4>The formula</h4><pre class="rp-fx" tabindex="0">' + src + '</pre>' : '') + '</div>';
    D.hidden = false; [].forEach.call(cards.children, function (c) { c.classList.toggle('sel', c.dataset.id === id); }); if (!quiet) D.querySelector('[data-r=dclose]').focus({ preventScroll: true }); wake();
  }
  function detail(id, quiet) {
    var n = S.res.nodes[id], b = byId[id], D = $('rpDet'); if (!n) return untouched(id, quiet); S.sel = id; var ids = S.cols.reduce(function (a, c) { return a.concat(c); }, []).filter(function (x) { return S.res.nodes[x]; }), i = ids.indexOf(id), seen = {}, steps = n.card ? n.card.steps.filter(function (s) { return s.mine && s.say && !seen[s.say] && (seen[s.say] = 1); }) : [], v = S.view[id];
    var lead = S.same ? 'Nothing has changed yet.' : n.state === 'source' ? S.inp.say(S.v, S.inp.now) + '. This is where the ripple starts.' : n.state === 'same' ? n.why + ' The ripple stops here.' : OUT[b.type] ? 'It calculates nothing itself. ' + v.count + ' ' + outs(v.count) + ' it shows ' + (v.count === 1 ? 'is' : 'are') + ' different now.' : v.a != null && Math.abs(v.a - v.b) > 1e-9 ? full(v.b, v.f) + ' becomes ' + full(v.a, v.f) + ' (' + v.per + ').' : n.changedCells + ' cells move, and the total stays the same.';
    var src = formula(b);
    D.innerHTML = '<header><h3>' + BFCore.icon(b.type, 17) + '<span>' + esc(b.name).replace(/_/g, '_<wbr>') + '</span></h3><span class="rp-sp"></span><button type="button" class="rp-b ic" data-r="dprev" aria-label="Previous block"' + (i ? '' : ' disabled') + '>' + IC.prev + '</button><button type="button" class="rp-b ic" data-r="dnext" aria-label="Next block"' + (i < ids.length - 1 ? '' : ' disabled') + '>' + IC.next + '</button><button type="button" class="rp-b ic" data-r="dclose" aria-label="Close">' + IC.x + '</button></header><div class="rp-body">' + (n.fed.length ? '<figure class="rp-bigf"><canvas id="rpBig" width="440" height="165" aria-hidden="true"></canvas><figcaption><b>' + esc(opOf(id).title) + '</b> ' + esc(opOf(id).say) + '</figcaption></figure>' : '') + '<p class="rp-lead">' + esc(lead) + '</p>' + (b.note ? '<p class="rp-why">' + esc(b.note) + '</p>' : '')
      + (n.fed.length ? '<p class="rp-fed"><span>Moved by</span>' + n.fed.map(function (f) { var w = S.view[f], d = w && w.a != null && Math.abs(w.a - w.b) > 1e-9 ? ' ' + signed(w.a - w.b, w.f) : ''; return '<button type="button" data-go="' + f + '">' + esc(byId[f].name) + '<em class="' + (w && w.a > w.b ? 'up' : 'dn') + '">' + d + '</em></button>'; }).join('') + '</p>' : '')
      + '<div class="rp-two' + (n.grid.cols.length > 9 ? ' long' : '') + '">' + table(id, 0) + table(id, 1) + '</div>' + '<div class="rp-low">' + (src ? '<div><h4>The formula</h4><pre class="rp-fx" tabindex="0">' + src + '</pre></div>' : '') + tie(id) + (steps.length && n.state === 'changed' ? '<div><h4>How the change gets through</h4><ol>' + steps.slice(0, 4).map(function (s) { return '<li>' + esc(s.say) + '</li>'; }).join('') + '</ol></div>' : '') + '</div></div>';
    D.hidden = false; loopPic(id); [].forEach.call(cards.children, function (c) { c.classList.toggle('sel', c.dataset.id === id); }); if (!quiet) D.querySelector('[data-r=dclose]').focus({ preventScroll: true }); wake();
  }
  function hide() { var was = S.sel; S.sel = null; $('rpDet').hidden = true; [].forEach.call(cards.children, function (c) { c.classList.remove('sel'); }); if (was && nodes[was] && el.contains(document.activeElement)) nodes[was].el.focus({ preventScroll: true }); wake(); }
  function walk(d) { var ids = S.cols.reduce(function (a, c) { return a.concat(c); }, []).filter(function (x) { return S.res.nodes[x]; }), i = ids.indexOf(S.sel) + d; if (ids[i]) detail(ids[i]); }

  /* ---------- events ---------- */
  function play() { if (S.same) return; clearTimeout(S.wait); if (RM.matches) { S.t = S.t >= S.cols.length - 1 ? 0 : S.t + 1; return wake(); } if (S.t >= S.cols.length - 1) S.t = 0, S.playing = true; else S.playing = !S.playing; S.key = ''; wake(); }
  function step(d) { if (S.same) return; clearTimeout(S.wait); S.playing = false; S.t = clamp((d > 0 ? Math.floor(S.t + 1e-6) : Math.ceil(S.t - 1e-6)) + d, 0, S.cols.length - 1); S.key = ''; wake(); }
  function close() { if (!S.open) return; S.open = false; S.playing = false; clearTimeout(S.wait); hide(); el.hidden = true; app.classList.remove('rp-on'); cards.innerHTML = ''; nodes = {}; btn.focus(); }
  function open(id, v, model) { if (window.BFMotion) { BFMotion.stop(); BFMotion.on(false); } var g = BF.cam && BF.cam.get(); if (g && g.walk) return; if (g && g.d3) BF.cam.set3d(false); if (g && BF.cam.get().level !== 4) BF.cam.level(4); S.open = true; el.hidden = false; app.classList.add('rp-on'); colours(); if (model || !S.inp) useModel(model || shell); pick(id || (S.inp && S.inp.id) || INPUTS[0].id, v); $('rpV').focus({ preventScroll: true }); }
  el.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) { if (S.sel && !e.target.closest('.rp-det,.rp-top,.rp-dock')) hide(); return; } var r = t.dataset.r;
    if (t.dataset.go) detail(t.dataset.go); else if (t.dataset.id) detail(t.dataset.id); else if (t.dataset.tile) detail(t.dataset.tile); else if (t.dataset.model) { if (t.dataset.model !== CFG.id) { useModel(t.dataset.model); pick(INPUTS[0].id); } }
    else if (r === 'close') close(); else if (r === 'reset') setValue(S.inp.now, 'live'); else if (r === 'play') play(); else if (r === 'prev') step(-1); else if (r === 'next') step(1); else if (r === 'speed') { S.speed = { 1: 2, 2: .5, .5: 1 }[S.speed]; t.textContent = S.speed + '×'; } else if (r === 'dclose') hide(); else if (r === 'dprev') walk(-1); else if (r === 'dnext') walk(1);
  });
  $('rpIn').addEventListener('change', function () { pick(this.value); });
  var pend = 0; $('rpV').addEventListener('input', function () { clearTimeout(S.wait); var r = this; if (!pend) pend = requestAnimationFrame(function () { pend = 0; if (S.open) setValue(S.inp.steps[+r.value], 'live'); }); });
  $('rpV').addEventListener('change', function () { var v = S.inp.steps[+this.value]; if (pend) { cancelAnimationFrame(pend); pend = 0; } setValue(v, 'play'); });
  document.addEventListener('keydown', function (e) { if (!S.open || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.tlw:not([hidden])')) return; if (e.key === 'Escape') { S.sel ? hide() : close(); } else if (S.sel && /^Arrow(Left|Right)$/.test(e.key) && e.target.id !== 'rpV') walk(e.key === 'ArrowRight' ? 1 : -1); else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  if (window.ResizeObserver) new ResizeObserver(function () { if (!S.open) return; layout(); build(); wake(); }).observe(stage);
  new MutationObserver(function () { if (S.open) { colours(); wake(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'rpBtn'; btn.className = 'proc-btn'; btn.title = 'Change a date, a rate or a plan, and see every block that recalculates, before and after';
  btn.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="3" cy="8" r="1.8" fill="currentColor"/><path d="M6.2 4.6a5 5 0 0 1 0 6.8M9.2 2.8a8 8 0 0 1 0 10.4M12.2 1.4a11 11 0 0 1 0 13.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg><span class="lbl">Change an input</span>'; btn.onclick = function () { open(); };
  var tb = $('toolbar'); function place() { var f = $('bfmFollow'); if (f && f.parentNode === tb) tb.insertBefore(btn, f.nextSibling); else tb.appendChild(btn); } if (tb) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(place, 0); }); else place(); }

  var css = document.createElement('style'); css.textContent = '\
.rp{position:absolute;inset:0;z-index:30;display:grid;grid-template-rows:auto minmax(0,1fr) auto;background:var(--canvas,var(--bg));color:var(--fg);font:13.5px/1.45 var(--font);animation:rpin .5s ease}.rp[hidden]{display:none}.rp{--up:var(--up0);--dn:var(--dn0)}[data-theme=dark] .rp{--up:color-mix(in srgb,var(--up0) 50%,white);--dn:color-mix(in srgb,var(--dn0) 55%,white)}.rp *{box-sizing:border-box}\
@keyframes rpin{from{background:transparent}}\
.rp-top{display:flex;align-items:center;gap:18px;padding:12px 18px;background:var(--surface);border-bottom:1px solid var(--border)}\
.rp-pick{display:flex;align-items:center;gap:8px;color:var(--fg-2)}.rp-pick select{font:600 14px/1.3 var(--font);color:var(--fg);background:var(--surface-2);border:1px solid var(--border-2);border-radius:8px;padding:8px 10px;max-width:270px}\
.rp-models~.rp-pick>span{display:none}.rp-models~.rp-pick select{max-width:215px}.rp-models{display:flex;flex:none;border:1px solid var(--border-2);border-radius:8px;overflow:hidden}.rp-models button{border:0;background:var(--surface);color:var(--fg-2);font:600 13px/1 var(--font);text-align:center;padding:0 12px;height:34px;cursor:pointer;white-space:nowrap}.rp-models button+button{border-left:1px solid var(--border-2)}.rp-models button:hover{background:var(--surface-2)}.rp-models [aria-pressed=true]{background:var(--fg)!important;color:var(--surface)}\
.rp-slide{flex:1;min-width:150px;max-width:520px}.rp-track{position:relative;height:22px}.rp-track input{position:absolute;inset:0;width:100%;margin:0;appearance:none;-webkit-appearance:none;background:none;cursor:grab;z-index:1}.rp-track input:active{cursor:grabbing}\
.rp-track::before{content:"";position:absolute;left:9px;right:9px;top:9px;height:4px;border-radius:2px;background:var(--border-2)}\
.rp-track input::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:var(--btn);border:3px solid var(--surface);box-shadow:0 0 0 1.5px var(--btn)}.rp-track input::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:var(--btn);border:3px solid var(--surface);box-shadow:0 0 0 1.5px var(--btn)}\
.rp-now{position:absolute;top:4px;width:2px;height:14px;margin-left:-1px;background:var(--fg-2);border-radius:1px}.rp-now[hidden]{display:none}\
.rp-ticks{position:relative;height:16px;font-size:12px;color:var(--fg-2)}.rp-ticks span{position:absolute;transform:translateX(-50%);white-space:nowrap}.rp-ticks .now{color:var(--fg);font-weight:600}\
.rp-ba{min-width:150px;font-size:16px;line-height:1.3;font-variant-numeric:tabular-nums}.rp-ba s,.rp-c s{color:var(--fg-3);text-decoration-thickness:1px}.rp-ba s{margin-right:8px}.rp-ba b{font-weight:650}.rp-ba small{display:block;font-size:12px;color:var(--fg-2)}\
.rp-b{height:34px;padding:0 11px;border:1px solid var(--border-2);border-radius:8px;background:var(--surface);color:var(--fg);font:600 13px/1 var(--font);display:inline-grid;place-items:center;cursor:pointer;flex:none}.rp-b:hover:not(:disabled){background:var(--surface-2)}.rp-b:disabled{opacity:.45;cursor:default}.rp-b.ic{width:34px;padding:0}.rp-b.pri{background:var(--btn);border-color:var(--btn);color:var(--btn-fg)}.rp-b.pri:hover{background:var(--btn)!important;filter:brightness(.94)}\
.rp button:focus-visible,.rp select:focus-visible,.rp-fx:focus-visible{outline:2px solid var(--brand);outline-offset:2px}.rp .rp-track input:focus-visible{outline:none;box-shadow:none}.rp-track input:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 1.5px var(--btn),0 0 0 5px var(--brand-20)}.rp-track input:focus-visible::-moz-range-thumb{box-shadow:0 0 0 1.5px var(--btn),0 0 0 5px var(--brand-20)}\
.rp-stage{position:relative;overflow:auto;min-height:0}.rp-in{position:relative}.rp-in>canvas{position:absolute;inset:0;pointer-events:none}.rp-in .rp-over{z-index:2}\
.rp-heads span{position:absolute;font-size:12px;font-weight:600;color:var(--fg-2);white-space:nowrap}.rp-heads .cur{color:var(--brand-ink)}\
.rp-key{position:absolute;display:flex;flex-direction:column;font-size:12px;color:var(--fg-2);white-space:nowrap}.rp-key span{display:flex;align-items:center;gap:3px;height:20px}\
.rp-tell{display:flex;gap:12px;align-items:flex-start}.rp figure{margin:0}.rp-tell figure{flex:none;width:136px}.rp-tell figure[hidden]{display:none}.rp-tell canvas{display:block;width:128px;height:48px}.rp-tell figcaption{font-size:12px;line-height:1.25;color:var(--fg-2);margin-top:2px}.rp canvas#rpPic,.rp canvas#rpBig{background:#F6F1E8;border-radius:7px}.rp-bigf{float:right;width:220px;margin:0 0 10px 18px!important}.rp-bigf canvas{display:block;width:220px;height:82px}.rp-bigf figcaption{font-size:12.5px;line-height:1.35;color:var(--fg-2);margin-top:4px}.rp-bigf b{color:var(--fg);display:block}.rp-two{clear:both}\
.rp-c{position:absolute;left:0;top:0;transform-origin:0 0;display:flex;flex-direction:column;justify-content:center;gap:1px;text-align:left;padding:5px 9px;border:1px solid var(--border-2);border-radius:9px;background:var(--surface);color:var(--fg);font:12px/1.25 var(--font);cursor:pointer;overflow:hidden;transition:transform .8s cubic-bezier(.3,.8,.3,1),border-color .3s,box-shadow .3s,opacity .3s}\
.rp-c:hover{box-shadow:var(--shadow-md)}.rp-c .nm{display:flex;align-items:flex-start;gap:5px;font-weight:600;font-size:11.5px;line-height:1.2;overflow-wrap:anywhere}.rp-c .nm svg{flex:none}.rp-c .vl{font-variant-numeric:tabular-nums;white-space:nowrap;font-size:13px}.rp-c .vl b{font-weight:650}.rp-c .pr{font-size:11px;color:var(--fg-2);line-height:1.2}\
.rp-c.wait{opacity:.62}.rp-c.source,.rp-c.changed.done,.rp-c.out.done{border-color:var(--brand)}.rp-c.hit{border-color:var(--brand);box-shadow:0 0 0 4px var(--brand-20)}.rp-c.hit:not(.lead){box-shadow:none}.rp-c.lead.hit{box-shadow:0 0 0 6px var(--brand-20)}.rp-c.same{border-style:dashed}.rp-c.still{background:none;color:var(--fg-2);gap:0;padding:2px 8px}.rp-c.still .vl{font-size:11px;padding-left:18px}.rp-c.still .nm{white-space:nowrap}.rp-c.still .nm span{overflow:hidden;text-overflow:ellipsis}\
.rp-c .mv{display:flex;flex-direction:column;margin-top:5px;padding-top:4px;border-top:1px solid var(--border);font-size:11.5px;line-height:1.4;opacity:0;transition:opacity .4s;font-variant-numeric:tabular-nums}.rp-c.done .mv{opacity:1}.rp-c .mv>span{display:flex;justify-content:space-between;gap:8px;white-space:nowrap}.rp-c .mv em{font-style:normal;font-weight:600}.rp-c .mv .more{color:var(--fg-2)}.rp-c.same.hit{border-color:var(--fg-3);box-shadow:none}\
.rp-c .pr em{font-style:normal;font-weight:650;font-size:12px;color:var(--brand-ink)}.rp-c.source{border-width:2px}.rp-c.source .vl{white-space:normal;line-height:1.25}.rp-c.source .vl s,.rp-c.source .vl b{display:inline-block;white-space:nowrap}.rp-c.same,.rp-c.out{gap:0;padding:2px 8px}.rp-c.same .vl{font-size:11px;color:var(--fg-2);padding-left:18px}.rp-c.out .vl{font-size:11px;color:var(--brand-ink);padding-left:18px}.rp-c.same .nm{color:var(--fg-2)}.rp-c.out .nm,.rp-c.same .nm{overflow-wrap:normal;white-space:nowrap}.rp-c.out .nm span,.rp-c.same .nm span{overflow:hidden;text-overflow:ellipsis}.rp-c.sel{outline:2px solid var(--fg);outline-offset:2px}\
.rp-bars{display:block;width:100%;height:16px;margin-top:2px}.roomy .rp-key{flex-direction:row;gap:14px}.roomy .rp-key [data-k=flag],.roomy .rp-key [data-k=same]{display:none}.roomy .rp-bars{height:34px;margin-top:5px}.roomy .rp-c.changed .vl{font-size:15px}.rp-bars .ab{fill:var(--border-2)}.rp-bars .ab.up{fill:var(--up0)}.rp-bars .ab.dn{fill:var(--dn0)}.rp em.up{color:var(--up)!important}.rp em.dn{color:var(--dn)!important}.rp-bars .bb{fill:none;stroke:var(--fg-3);stroke-width:1;vector-effect:non-scaling-stroke}\
.rp-dock{display:grid;grid-template-columns:minmax(280px,1.15fr) minmax(0,1.6fr);gap:18px;padding:12px 18px;background:var(--surface);border-top:1px solid var(--border)}\
.rp-ctl{display:flex;align-items:center;gap:6px;margin-bottom:7px}.rp-n{margin-left:6px;color:var(--fg-2)}.rp-asof{flex:1;min-width:0;text-align:right;font-size:12px;line-height:1.3;color:var(--fg-2)}.rp-say p{margin:0;min-height:76px;text-wrap:pretty;overflow-wrap:anywhere}\
.rp-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.rp-tile{display:flex;flex-direction:column;justify-content:space-between;gap:3px;text-align:left;border:1px solid var(--border);border-radius:9px;background:none;color:var(--fg);padding:8px 10px;font:12px/1.3 var(--font);cursor:pointer}.rp-tile:hover{background:var(--surface-2)}.rp-tile .tl{color:var(--fg-2)}.rp-tile .tv{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px;font-variant-numeric:tabular-nums}.rp-tile b{font:650 18px/1.25 var(--font)}.rp-tile b{white-space:nowrap}.rp-tiles.big b{font-size:16px}.rp-tile em{font-style:normal;font-weight:600;color:var(--fg-2)}.rp-tile.on em{color:var(--brand-ink)}.rp-tile .rp-bars{height:26px}\
.rp-det{position:absolute;left:50%;top:76px;bottom:18px;transform:translateX(-50%);width:min(1040px,calc(100% - 28px));height:fit-content;max-height:calc(100% - 94px);z-index:3;display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border-2);border-radius:14px;box-shadow:0 18px 50px -12px rgba(31,30,29,.35);animation:rpup .22s ease}.rp-det[hidden]{display:none}@keyframes rpup{from{opacity:0;translate:0 10px}}\
.rp-det header{display:flex;align-items:center;gap:6px;padding:12px 14px 10px 18px;border-bottom:1px solid var(--border)}.rp-det h3{display:flex;align-items:center;gap:8px;margin:0;font:650 16px/1.3 var(--font);overflow-wrap:anywhere}.rp-sp{flex:1}.rp-body{overflow:auto;padding:14px 18px 18px}.rp-body h4{margin:0 0 5px;font:600 13px/1.3 var(--font)}\
.rp-lead{margin:0 0 8px;font-size:15px}.rp-fed{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px;color:var(--fg-2)}.rp-fed button{border:1px solid var(--border-2);border-radius:7px;background:none;color:var(--fg);font:500 12.5px/1.3 var(--font);padding:4px 8px;cursor:pointer}.rp-fed button:hover{background:var(--surface-2)}.rp-fed em{font-style:normal;font-weight:600;color:var(--brand-ink)}\
.rp-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.rp-two.long{grid-template-columns:minmax(0,1fr)}.rp-why{margin:0 0 12px;max-width:68ch}.rp-tw{overflow-x:auto}.rp-t{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums}.rp-t caption{text-align:left;font-weight:600;padding-bottom:4px}.rp-t caption small{font-weight:400;font-size:12px;color:var(--fg-2)}.rp-t th{font-weight:500;color:var(--fg-2);text-align:right;padding:4px;white-space:nowrap}.rp-t th[scope=row]{text-align:left;white-space:normal;min-width:74px}.rp-t td{text-align:right;padding:4px;border:1px solid var(--border);white-space:nowrap}.rp-t td.hot{background:var(--brand-10);color:var(--brand-ink);font-weight:650}.rp-t td i{font-weight:400}.rp-more{margin:4px 0 0;font-size:12px;color:var(--fg-2)}\
.rp-low{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;margin-top:16px}.rp-fx{margin:0;background:var(--surface-2);border-radius:8px;padding:9px 11px;font:12px/1.6 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere}.rp-fx .r{color:var(--t-dim-ink)}.rp-fx .k,.rp-fx .tlw-fnc{color:var(--t-met-ink)}.rp-fx .c{color:var(--fg-3)}.rp-fx .s{color:var(--brand-ink)}.rp-fx .pi{display:none}\
.rp-low ol{margin:0;padding-left:18px}.rp-low li{margin-bottom:3px}.rp-tie dl{margin:0}.rp-tie dl div{display:flex;justify-content:space-between;gap:10px;padding:2px 0}.rp-tie dd{margin:0;font-variant-numeric:tabular-nums}.rp-tie .sum{border-top:1px solid var(--border-2);font-weight:650;margin-top:3px;padding-top:4px}.rp-tie p{margin:5px 0 0;color:var(--fg-2)}.rp-tie .ok{color:var(--ok,#2F6B3F)}.rp-tie .bad{color:var(--bad,#A8322B)}\
@container canvas (max-width:900px){.rp-top{flex-wrap:wrap;gap:10px 14px}.rp-slide{order:5;flex-basis:100%;max-width:none}.rp-dock{grid-template-columns:1fr;gap:10px}.rp-say p{min-height:40px}.rp-ba{flex:1}}\
@container canvas (max-width:560px){.rp-top{padding:10px 12px}.rp-pick{flex:1 1 60%}.rp-pick span{display:none}.rp-pick select,.rp-models~.rp-pick select{max-width:none;width:100%}.rp-top [data-r=close]{order:1}.rp-ba{order:2;min-width:0;flex:1 1 60%}.rp-ba small{display:inline;margin-left:8px}.rp-top [data-r=reset]{order:3}.rp-dock{padding:10px 12px}.rp-say p{min-height:58px}.rp-models{order:0;flex:1 1 70%}.rp-models button{flex:1}.rp-tiles{display:flex;gap:6px;overflow-x:auto;margin:0 -12px;padding:0 12px;scrollbar-width:none}.rp-tile{flex:0 0 154px}.rp-tile{padding:5px 8px}.rp-tile .tb{display:none}.rp-tile .tl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.rp-tile b{font-size:15px}.rp-two{grid-template-columns:1fr}.rp-tell figure{width:104px}.rp-tell canvas{width:100px;height:38px}.rp-bigf{float:none;width:auto;margin:0 0 10px!important}.rp-det{top:8px;max-height:calc(100% - 16px)}}\
@media(prefers-reduced-motion:reduce){.rp,.rp-det{animation:none}.rp-c{transition:none}}'; document.head.appendChild(css);

  window.BFRipple = { open: open, close: close, show: detail, play: play, step: step, state: S, models: MODELS, get core() { return R; }, get config() { return CFG; } };
})();
