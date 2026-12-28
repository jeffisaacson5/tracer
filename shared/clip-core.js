/* Tracer clips: turns a question about a planning model into a short film (core, no page code, runs in node too).

   A PLAN says which shots to play. Claude or a person writes it; it never holds a number.
   prepare(plan, source) reads every number the shots need and checks that parts add up to totals.
   compose(film, {W, H}) lays the shots out as beats. draw(ctx, clip, t) paints any moment, so the
   film can be paused, dragged and saved, and it looks the same every time.

   plan  = { question, unit?, words?: ['ahead','behind'], shots: [shot], next?: ['another question'] }
   shot  = { kind: 'compare', a: {metric, name, where?}, b: {metric, name, where?}, check?: {metric, where?} }
         | { kind: 'split',   metric, by, where?, top?, focus?: 'largest' | 'item name' }
         | { kind: 'bridge',  metric, by, a: {name, where}, b: {name, where}, top?, focus?: ['item'] }
         | { kind: 'trend',   metric, by, where?, mark?: 'max' | 'min' }
         | { kind: 'rate',    num, den, by, where?, name }
         | { kind: 'trace',   metric, where? }
         | { kind: 'answer',  stats?: [{shot, token, label}] }
   Any shot may carry `title` and `say` (one line a beat). In both, {token} is replaced with a number the page read.
   where = { Dimension: ['item'] }; the item '$focus' means the one the last split or bridge picked out.

   source = { read({metric, by, where}) -> [{k: [item], v: number|null}], metric(name) -> {name, agg, fmt, dims, desc, formula}, tree(name) -> {name, kind, deps, rows?} } */
(function (root) {
  'use strict';
  var C = { bg: '#F0EBE1', card: '#FBF8F3', ink: '#1F1E1D', ink2: '#3D3A35', mut: '#655F55', faint: '#857E72', line: '#DCD4C5', soft: '#E1D8C9', accent: '#B04F2B', deep: '#8F3F22', dark: '#6E675B', mid: '#A79E8D', pale: '#C9BFAE', ok: '#2F6B3F', bad: '#A8322B' };
  var SANS = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif', MONO = '"Roboto Mono", ui-monospace, Menlo, monospace';
  var ALT = /(version|scenario|snapshot)/i, MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function fail(msg) { var e = new Error(msg); e.code = 'clip'; return e; }

  /* ---------- numbers ---------- */
  function num(v, f, o) {
    f = f || {}; o = o || {};
    if (v == null || !isFinite(v)) return 'blank';
    var m = f.multiplier || 1, x = v * m, a = Math.abs(x), pre = f.prefix || '', suf = f.multiplierSuffix || f.suffix || '', s;
    if (suf === '%') s = a.toFixed(f.numFractionDigits == null ? 1 : f.numFractionDigits);
    else if (a >= 9.995e8) s = (a / 1e9).toFixed(2) + 'B';
    else if (a >= 9.995e7) s = (a / 1e6).toFixed(1) + 'M';
    else if (a >= 9.995e5) s = (a / 1e6).toFixed(2) + 'M';
    else if (a >= 1000) s = Math.round(a / 1e3) + 'K';
    else s = a.toFixed(a && a < 10 && f.numFractionDigits !== 0 ? 2 : 0);
    var zero = !/[1-9]/.test(s);
    return (zero ? '' : x < 0 ? '\u2212' : o.sign ? '+' : '') + pre + s + suf;
  }
  function timeKey(s) {
    s = String(s); var m = /^([A-Za-z]{3})[a-z]*[ -]?'?(\d{2,4})$/.exec(s), i;
    if (m && (i = MON.indexOf(m[1].toLowerCase())) >= 0) return (+m[2] % 100) * 100 + i + 1;
    m = /^(?:Q|H|W)?(\d{1,2})[ -]?(?:FY)?\s?'?(\d{2,4})$/i.exec(s); if (m) return (+m[2] % 100) * 100 + +m[1];
    m = /^(?:FY|CY)?\s?'?(\d{2,4})$/i.exec(s); if (m) return (+m[1] % 100) * 100;
    m = /^(\d{4})-(\d\d)/.exec(s); if (m) return (+m[1] % 100) * 100 + +m[2];
    return null;
  }
  function inTimeOrder(rows) {
    var ks = rows.map(function (r) { return timeKey(r.k[0]); });
    if (ks.every(function (k) { return k != null; })) return rows.map(function (r, i) { return [ks[i], r]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
    return rows.slice().sort(function (a, b) { return String(a.k[0]).localeCompare(String(b.k[0]), undefined, { numeric: true }); });
  }
  function sum(a) { return a.reduce(function (s, r) { return s + (r.v || 0); }, 0); }
  function near(a, b) { return Math.abs(a - b) <= Math.max(0.51, Math.abs(b) * 1e-6); }
  function readId(r) { return JSON.stringify([r.metric, r.by || [], Object.keys(r.where || {}).sort().map(function (k) { return [k, (r.where[k] || []).slice().sort()]; })]); }
  function plural(s) { s = String(s).split(' > ').pop().toLowerCase(); return /y$/.test(s) && !/[aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : /s$/.test(s) ? s : s + 's'; }

  /* ---------- 1. read and check ---------- */
  async function prepare(plan, src, onRead) {
    if (!plan || !Array.isArray(plan.shots) || !plan.shots.length) throw fail('There is nothing to play.');
    var words = plan.words || ['up', 'down'], focus = null, film = { question: String(plan.question || ''), words: words, next: plan.next || [], shots: [], checks: [] }, lastWhere = null;
    function where(w) {
      if (!w) return {}; var o = {};
      Object.keys(w).forEach(function (d) { o[d] = [].concat(w[d]).map(function (x) { if (x !== '$focus') return String(x); if (!focus) throw fail('A shot points at a highlight that no earlier shot made.'); if (focus.dim !== d) throw fail('The highlight is a ' + focus.dim + ', not a ' + d + '.'); return focus.name; }); });
      return o;
    }
    function meta(name) { var m = src.metric(name); if (!m) throw fail('This model has no metric called “' + name + '”.'); return m; }
    function guard(m, by, w, adds) {
      (m.dims || []).forEach(function (d) { if (ALT.test(d) && by.indexOf(d) < 0 && !(w[d] && w[d].length === 1)) throw fail('“' + m.name + '” holds alternatives by ' + d + ', which must not be added together. Name one ' + d.toLowerCase() + '.'); });
      if (adds && !/^sum$/i.test(m.agg || 'Sum')) throw fail('“' + m.name + '” is a rate or an average, so its parts don’t add up to a total.');
    }
    async function read(m, by, w, adds) { guard(m, by, w, adds); if (onRead) onRead(m.name, by); var r = await src.read({ metric: m.name, by: by, where: w }); if (!r || !r.length) throw fail('Pigment has no values for “' + m.name + '” here.'); return r; }
    async function one(m, w) { var r = await read(m, [], w, true); if (r.every(function (x) { return x.v == null; })) throw fail('Pigment has no total for “' + m.name + '” here.'); return sum(r); }
    function check(shot, what, parts, total) { var ok = near(parts, total); shot.check = { ok: ok, text: ok ? what + (shot.kind === 'bridge' ? ' explain the change to ' : ' add up to ') + num(total, shot.fmt, { sign: shot.signed && shot.kind !== 'bridge' }) : what + ' miss the total by ' + num(parts - total, shot.fmt) }; film.checks.push({ ok: ok, text: shot.check.text }); }
    function rank(rows, top, dir) {
      var same = rows.filter(function (r) { return r.v && (r.v < 0) === (dir < 0); }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }), opp = rows.filter(function (r) { return r.v && (r.v < 0) !== (dir < 0); }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); });
      return { same: same, opp: opp };
    }
    for (var i = 0; i < plan.shots.length; i++) {
      var q = plan.shots[i], s = { kind: q.kind, title: q.title, say: q.say || [], n: i }, m, w, rows, T = {};
      if (q.kind === 'compare') {
        var ma = meta(q.a.metric), mb = meta(q.b.metric), wa = where(q.a.where), wb = where(q.b.where);
        s.fmt = ma.fmt; s.a = { name: q.a.name || ma.name, v: await one(ma, wa) }; s.b = { name: q.b.name || mb.name, v: await one(mb, wb) }; s.gap = s.a.v - s.b.v; s.signed = true; s.sub = q.sub || '';
        if (q.check) { var mc = meta(q.check.metric), g = await one(mc, where(q.check.where)), ok = near(s.gap, g); s.check = { ok: ok, text: ok ? 'Matches ' + mc.name + ' in the model' : mc.name + ' in the model says ' + num(g, s.fmt, { sign: true }) }; film.checks.push(s.check); }
        T = { a: s.a.v, b: s.b.v, gap: s.gap, gapPct: s.b.v ? s.gap / Math.abs(s.b.v) : null, aName: s.a.name, bName: s.b.name };
      } else if (q.kind === 'split' || q.kind === 'bridge') {
        m = meta(q.metric); s.fmt = m.fmt; s.by = q.by; s.sub = q.sub || m.name; s.metric = m.name;
        if (q.kind === 'split') { w = where(q.where); rows = await read(m, [q.by], w, true); s.total = await one(m, w); s.where = w; }
        else {
          var ra = await read(m, [q.by], where(q.a.where), true), rb = await read(m, [q.by], where(q.b.where), true), by = {};
          ra.forEach(function (r) { by[r.k[0]] = -(r.v || 0); }); rb.forEach(function (r) { by[r.k[0]] = (by[r.k[0]] || 0) + (r.v || 0); });
          rows = Object.keys(by).map(function (k) { return { k: [k], v: by[k] }; }); s.a = { name: q.a.name, v: await one(m, where(q.a.where)) }; s.b = { name: q.b.name, v: await one(m, where(q.b.where)) }; s.total = s.b.v - s.a.v; s.where = {};
        }
        var g2 = rank(rows, 5, s.total), mixed = g2.opp.length > 0, top = Math.max(2, Math.min(q.top || (mixed ? 5 : 6), 8));
        s.signed = q.kind === 'bridge' || mixed || s.total < 0; s.items = [];
        if (q.kind === 'bridge') {
          var all = rows.filter(function (r) { return r.v; }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }), want = [].concat(q.focus && q.focus !== 'largest' ? q.focus : []), head = all.slice(0, top), tail = all.slice(top);
          want.forEach(function (n) { if (!head.some(function (r) { return r.k[0] === n; })) { var j = tail.findIndex(function (r) { return r.k[0] === n; }); if (j >= 0) head.push(tail.splice(j, 1)[0]); } });
          head.sort(function (a, b) { return b.v - a.v; });
          s.items = head.map(function (r) { return { name: r.k[0], v: r.v }; }); if (tail.length) s.items.push({ name: tail.length + ' other ' + plural(q.by) + ', net', v: sum(tail), group: true, short: tail.length + ' others, net' });
        } else {
          s.items = g2.same.slice(0, top).map(function (r) { return { name: r.k[0], v: r.v }; });
          var rest = g2.same.slice(top); if (rest.length === 1) s.items.push({ name: rest[0].k[0], v: rest[0].v }); else if (rest.length) s.items.push({ name: rest.length + ' other ' + plural(q.by) + (mixed ? ' ' + words[s.total < 0 ? 1 : 0] : ''), v: sum(rest), group: true, short: rest.length + ' others' + (mixed ? ' ' + words[s.total < 0 ? 1 : 0] : '') });
          if (g2.opp.length === 1) s.items.push({ name: g2.opp[0].k[0], v: g2.opp[0].v }); else if (mixed) s.items.push({ name: g2.opp.length + ' ' + plural(q.by) + ' ' + words[s.total < 0 ? 0 : 1], v: sum(g2.opp), group: true, short: g2.opp.length + ' ' + words[s.total < 0 ? 0 : 1] });
        }
        var f = [].concat(q.focus && q.focus !== 'largest' ? q.focus : []), hit = s.items.filter(function (x) { return f.indexOf(x.name) >= 0; });
        if (!hit.length) hit = s.items.filter(function (x) { return !x.group && (q.kind === 'split' || (x.v < 0) === (s.total < 0)); }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }).slice(0, 1);
        if (!hit.length) hit = s.items.slice(0, 1);
        s.focus = hit.map(function (x) { return x.name; }); s.focusV = sum(hit); focus = { dim: q.by, name: hit[0].name, v: s.focusV };
        check(s, rows.length + ' ' + plural(q.by), (q.kind === 'bridge' ? s.a.v : 0) + sum(rows), q.kind === 'bridge' ? s.b.v : s.total);
        T = { total: s.total, focus: s.focusV, focusName: s.focus.join(' and '), rest: s.total - s.focusV, share: s.total ? s.focusV / s.total : null, count: rows.length, same: g2.same.length, opposite: g2.opp.length };
        hit.forEach(function (x, j) { T['focus' + (j + 1)] = x.v; }); if (q.kind === 'bridge') { T.a = s.a.v; T.b = s.b.v; T.growth = s.a.v ? s.total / Math.abs(s.a.v) : null; }
        s.item1 = s.items[1] && s.items[1].name; T.second = s.items[1] && s.items[1].v; T.secondName = s.item1;
      } else if (q.kind === 'trend') {
        m = meta(q.metric); w = where(q.where); s.fmt = m.fmt; s.sub = q.sub || m.name; s.by = q.by; s.where = w;
        var adds = /^sum$/i.test(m.agg || 'Sum'); rows = inTimeOrder(await read(m, [q.by], w, false)).filter(function (r) { return r.v != null; }); if (rows.length > 60) rows = rows.slice(-60);
        s.items = rows.map(function (r) { return { name: r.k[0], v: r.v }; }); s.neg = rows.filter(function (r) { return r.v < 0; }).length; s.signed = s.neg > 0;
        var mode = q.mark || (s.neg > rows.length / 2 ? 'min' : 'max'), at = 0; rows.forEach(function (r, j) { if (mode === 'min' ? r.v < rows[at].v : r.v > rows[at].v) at = j; }); s.at = at;
        if (adds && rows.length <= 60) { s.total = await one(m, w); check(s, rows.length + ' ' + plural(q.by), sum(rows), s.total); }
        T = { peak: rows[at].v, peakName: rows[at].k[0], first: rows[0].v, firstName: rows[0].k[0], last: rows[rows.length - 1].v, lastName: rows[rows.length - 1].k[0], count: rows.length, below: s.neg, above: rows.length - s.neg }; if (s.total != null) { T.total = s.total; T.peakShare = s.total ? rows[at].v / s.total : null; }
      } else if (q.kind === 'rate') {
        var mn = meta(q.num), md = meta(q.den); w = where(q.where); s.sub = q.sub || mn.name + ' as a share of ' + md.name; s.by = q.by; s.fmt = { multiplier: 100, multiplierSuffix: '%', numFractionDigits: 1 };
        var rn = await read(mn, [q.by], w, true), rd = await read(md, [q.by], w, true), dd = {}; rd.forEach(function (r) { dd[r.k[0]] = r.v; });
        rows = rn.filter(function (r) { return dd[r.k[0]]; }).map(function (r) { return { name: r.k[0], v: r.v / dd[r.k[0]], num: r.v, den: dd[r.k[0]] }; });
        if (!rows.length) throw fail('There is nothing to divide by for “' + md.name + '”.');
        if (q.by.match(/month|quarter|year/i)) rows = inTimeOrder(rows.map(function (r) { r.k = [r.name]; return r; })); else rows.sort(function (a, b) { return b.v - a.v; });
        s.items = rows.slice(0, 9); s.over = sum(rn) / sum(rd); s.numFmt = mn.fmt; s.at = s.items.reduce(function (b, r, j) { return r.v > s.items[b].v ? j : b; }, 0);
        var lo = s.items.reduce(function (b, r) { return r.v < b.v ? r : b; }, s.items[0]), big = s.items.reduce(function (b, r) { return r.num > b.num ? r : b; }, s.items[0]);
        var tn = await one(mn, w); s.fmt0 = s.fmt; s.fmt = mn.fmt; check(s, rows.length + ' ' + plural(q.by), sum(rn), tn); s.fmt = s.fmt0;
        T = { overall: s.over, top: s.items[s.at].v, topName: s.items[s.at].name, low: lo.v, lowName: lo.name, biggestName: big.name }; s.money = { biggest: big.num, numTotal: tn, topMoney: s.items[s.at].num };
      } else if (q.kind === 'trace') {
        m = meta(q.metric); w = where(q.where); s.fmt = m.fmt; s.metric = m.name; s.sub = q.sub || 'How the model gets this number'; var tree = await src.tree(m.name); if (!tree) throw fail('The model did not say what feeds “' + m.name + '”.');
        var levels = [], seen = {}, edges = [];
        (function walk(n, d) { if (d > 3 || seen[n.name]) return; seen[n.name] = 1; (levels[d] = levels[d] || []).push(n); (n.deps || []).forEach(function (c) { var cm = src.metric(c.name); if (c.kind === 'list' || (cm && /Decimal|Integer/.test(cm.type || 'Decimal'))) { edges.push([n.name, c.name]); walk(c, d + 1); } }); })(tree, 0);
        s.levels = []; s.edges = [];
        for (var d = 0; d < levels.length; d++) {
          var L = []; for (var j2 = 0; j2 < Math.min(levels[d].length, 3); j2++) {
            var nd = levels[d][j2], mm = nd.kind === 'list' ? null : src.metric(nd.name), v = null;
            if (mm && /^sum$/i.test(mm.agg || 'Sum') && Object.keys(w).every(function (k) { return mm.dims.indexOf(k.split(' > ')[0]) >= 0; }) && !mm.dims.some(function (x) { return ALT.test(x) && !w[x]; })) { try { v = await one(mm, w); } catch (e) { if (e.code !== 'clip') throw e; } }
            L.push({ name: nd.name, list: nd.kind === 'list', rows: nd.rows, v: v, fmt: mm && mm.fmt, formula: mm && mm.formula || '', dims: mm && mm.dims || [] });
          } s.levels.push(L);
        }
        var has = {}; s.levels.forEach(function (L) { L.forEach(function (n) { has[n.name] = 1; }); }); s.edges = edges.filter(function (e) { return has[e[0]] && has[e[1]]; });
        s.where = w; s.value = s.levels[0][0].v; T = { value: s.value, metricName: m.name };
        var kids = s.levels[1] || [], core = bare(m.formula); if (kids.length === 2 && /^'[^']+' - '[^']+'$/.test(core) && kids[0].v != null && kids[1].v != null && s.value != null) { var x1 = kids.find(function (n) { return core.indexOf("'" + n.name + "'") === 0; }), x2 = kids.find(function (n) { return n !== x1; }); if (x1) { T.left = x1.v; T.right = x2.v; T.leftName = x1.name; T.rightName = x2.name; var okk = near(x1.v - x2.v, s.value); s.signed = true; s.check = { ok: okk, text: okk ? num(x1.v, s.fmt) + ' minus ' + num(x2.v, s.fmt) + ' is ' + num(s.value, s.fmt, { sign: true }) : 'The formula and the value do not match' }; film.checks.push(s.check); } }
      } else if (q.kind === 'answer') { s.stats = (q.stats || []).slice(0, 3); }
      else throw fail('Tracer has no shot called “' + q.kind + '”.');
      s.tok = tokens(s, T); film.shots.push(s); lastWhere = w || lastWhere;
    }
    film.focus = focus;
    return film;
  }
  function bare(f) { return String(f || '').split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join(' ').replace(/\s+/g, ' ').trim(); }
  var PCT = { multiplier: 100, multiplierSuffix: '%', numFractionDigits: 0 }, SIGNED = /^(gap|focus\d*|rest|second)$/, COUNT = /^(count|same|opposite|below|above)$/, ISPCT = /^(share|growth|gapPct|peakShare)$/;
  function tokens(s, T) {
    var o = {};
    Object.keys(T).forEach(function (k) {
      var v = T[k]; if (v == null) return;
      var fmt = COUNT.test(k) ? { numFractionDigits: 0 } : ISPCT.test(k) ? (Math.abs(v) < 0.1 ? { multiplier: 100, multiplierSuffix: '%', numFractionDigits: 1 } : PCT) : s.fmt;
      if (typeof v === 'string') { o[k] = v; return; }
      o[k] = num(v, fmt, { sign: SIGNED.test(k) && s.signed || (k === 'total' || k === 'peak' || k === 'value') && s.signed || k === 'growth' || k === 'gapPct' });
      if (!COUNT.test(k)) o[k + 'Abs'] = num(Math.abs(v), fmt);
    });
    if (s.money) Object.keys(s.money).forEach(function (k) { o[k] = num(s.money[k], s.numFmt); });
    return o;
  }
  function fill(line, tok) { return String(line || '').replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(tok, k) ? tok[k] : m; }); }
  /* a written line may carry a number only through a token. `known` are names that hold digits themselves, such as a month */
  function lineOk(line, tok, known) {
    if (typeof line !== 'string' || !line.trim() || line.length > 220) return false;
    var bad = false, rest = line.replace(/\{(\w+)\}/g, function (m, k) { if (!Object.prototype.hasOwnProperty.call(tok, k)) bad = true; return ''; }); if (bad || /[{}]/.test(rest)) return false;
    (known || []).slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (n) { if (n) rest = rest.split(n).join(''); });
    return !/\d/.test(rest) && !/\b(two|three|four|five|six|seven|eight|nine|ten|half|third|quarter of|double|triple|twice|dozen|hundred|thousand|million|billion)\b/i.test(rest);
  }

  /* ---------- 2. what to say when nobody wrote a line ---------- */
  function dir(film, v) { return film.words[v < 0 ? 1 : 0]; }
  function auto(film, s) {
    var t = s.tok, P = plural;
    switch (s.kind) {
      case 'compare': return { title: fill('{aName} is {gapAbs} ', t) + dir(film, s.gap), say: [fill('{aName} is {a}. {bName} is {b}.', t), fill('Zoom in and the difference is {gap}, or {gapPct}.', t)] };
      case 'split': return { title: s.signed ? fill('{focusName} moves it most', t) : fill('{focusName} is the largest part', t), say: [fill('{total}, split by ' + s.by.split(' > ').pop().toLowerCase() + '.', t), s.signed ? fill('{focusName} alone is {focus}. Everything else nets to {rest}.', t) : fill('{focusName} is {focus}, {share} of the total.', t)] };
      case 'bridge': return { title: fill('From {a} to {b}', t), say: [fill('{aName}: {a}. {bName}: {b}. Each bar is one part of the change.', Object.assign({ aName: s.a.name, bName: s.b.name }, t)), fill('{focusName} changed it by {focus}. Everything else nets to {rest}.', t)] };
      case 'trend': return { title: s.neg ? fill('Below zero in {below} of {count} ' + P(s.by), t) : fill('{peakName} is the peak', t), say: [fill('By ' + s.by.toLowerCase() + ', the ' + (s.items[s.at].v < 0 ? 'largest fall' : 'highest point') + ' is {peakName}, at {peak}.', t)] };
      case 'rate': return { title: fill('{topName} is highest, at {top}', t), say: [fill('Overall it is {overall}. {topName} is {top} and {lowName} is {low}.', t)] };
      case 'trace': return { title: fill('Where {value} comes from', t), say: ['This is the metric in the model that holds the number.', bare(s.levels[0][0].formula) ? 'Its formula reads these blocks.' : 'These blocks feed it.', 'And it all starts from these.'] };
      default: return { title: film.question, say: ['Every number here was read from the model.'] };
    }
  }
  function script(film) { return film.shots.map(function (s) { var a = auto(film, s), n = s.kind === 'trace' ? s.levels.length : /compare|split|bridge/.test(s.kind) ? 2 : 1; return { n: s.n, kind: s.kind, title: fill(s.title || a.title, s.tok), say: Array.from({ length: n }, function (_, i) { return fill(s.say[i] || a.say[i] || a.say[a.say.length - 1], s.tok); }) }; }); }

  /* ---------- 3. lay out ---------- */
  function textW(s, size, bold) { return String(s).length * size * (bold ? 0.56 : 0.52); }
  function wrap(s, size, width, bold, mono) { var out = [], cur = ''; String(s).split(/\s+/).forEach(function (w) { var n = cur ? cur + ' ' + w : w; if (cur && (mono ? n.length * size * 0.61 : textW(n, size, bold)) > width) { out.push(cur); cur = w; } else cur = n; }); if (cur) out.push(cur); return out; }
  function clipT(s, size, width) { s = String(s); var n = Math.floor(width / (size * 0.53)); return s.length > n ? s.slice(0, Math.max(1, n - 1)).trim() + '\u2026' : s; }
  function compose(film, size) {
    var W = size.W, H = size.H, tall = H > W, M = tall ? 40 : 64, Z = tall ? { q: 21, t: 38, s: 22, l: 24, v: 25, cap: 29, note: 20, big: 66 } : { q: 17, t: 36, s: 18, l: 20, v: 21, cap: 25, note: 16, big: 72 };
    var S = { x: M, w: W - 2 * M, y: tall ? 236 : 158, b: tall ? H - 236 : H - 140 }; S.h = S.b - S.y;
    var beats = [], words = script(film), seq = 0;
    function R(key, x, y, w, h, fill, o) { if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; } return Object.assign({ t: 'r', key: key, x: x, y: y, w: w, h: h, fill: fill, a: 1, r: 4, d: 0 }, o); }
    function T(key, x, y, s, sz, o) { return Object.assign({ t: 't', key: key, x: x, y: y, s: s, size: sz, fill: C.ink, w: 500, al: 'left', a: 1, d: 0 }, o); }
    function N(key, x, y, v, f, sz, o) { o = o || {}; return Object.assign(T(key, x, y, '', sz, o), { v: v, fmt: f }); }
    function Ln(key, x1, y1, x2, y2, st, o) { return Object.assign({ t: 'l', key: key, x: x1, y: y1, x2: x2, y2: y2, fill: st, lw: 1.5, a: 1, d: 0, g: 1 }, o); }
    function beat(s, wi, marks, o) {
      o = o || {}; var said = words[wi].say[o.i || 0], title = words[wi].title, hud = [], tl = wrap(title, Z.t, S.w, true).slice(0, 2);
      hud.push(T('q', M, tall ? 52 : 44, clipT(film.question, Z.q, S.w), Z.q, { fill: C.mut, w: 500 }));
      if (s.kind !== 'answer') {
        tl.forEach(function (l, i) { hud.push(T('t' + s.n + ':' + i, M, (tall ? 104 : 88) + i * Z.t * 1.14, l, Z.t, { w: 650 })); });
        if (s.sub) hud.push(T('s' + s.n, M, (tall ? 104 : 88) + tl.length * Z.t * 1.14 - (tall ? 6 : 8), s.sub, Math.min(Z.s, S.w / (s.sub.length * 0.5)), { fill: C.mut, w: 400 }));
      }
      var cl = wrap(said, Z.cap, S.w - (tall ? 0 : 120)).slice(0, tall ? 4 : 2), id = 'c' + (seq++);
      cl.forEach(function (l, i) { hud.push(T(id + ':' + i, W / 2, (tall ? H - 134 : H - 72) + i * Z.cap * 1.32, l, Z.cap, { al: 'center', fill: C.ink2, d: 0.25, cap: 1 })); });
      if (s.check && o.check) hud.push(T('k' + s.n, W - M, S.b + (tall ? 34 : 22), (s.check.ok ? '\u2713 ' : '') + s.check.text, Z.note, { al: 'right', fill: s.check.ok ? C.ok : C.bad, w: 500, d: 0.7 }));
      if (o.note) hud.push(T('n' + s.n, M, S.b + (tall ? (s.check && o.check ? 62 : 34) : 22), o.note, Z.note, { fill: C.mut, w: 400 }));
      var tr = o.tr || 1.3, read = said.split(/\s+/).length / 2.9 + 0.9;
      beats.push({ shot: wi, i: o.i || 0, title: title, say: said, marks: marks.concat(hud), tr: tr, dur: Math.max(tr + 1.5, read + (o.i || wi ? 0.3 : 0)) });
    }
    /* the question opens the film, then shrinks to the top line */
    var ql = wrap(film.question, tall ? 54 : 58, S.w * (tall ? 1 : 0.86), true).slice(0, 5);
    beats.push({ shot: -1, i: 0, title: '', say: '', tr: 0.01, dur: Math.max(1.7, film.question.split(/\s+/).length / 4 + 0.6), marks: ql.map(function (l, i) { return T(i ? 'ql' + i : 'q', M, H / 2 + (i - (ql.length - 1) / 2) * (tall ? 66 : 70), l, tall ? 54 : 58, { w: 650 }); }) });

    film.shots.forEach(function (s, wi) {
      var f = s.fmt, sg = { sign: s.signed };
      if (s.kind === 'compare') {
        var mx = Math.max(s.a.v, s.b.v), mn = Math.min(s.a.v, s.b.v), zoom = mn > 0 && Math.abs(s.gap) / mx < 0.3 && s.gap !== 0, bh = tall ? 92 : 84, y1 = S.y + (tall ? 90 : 62), y2 = y1 + bh + (tall ? 110 : 84), full = S.w * (tall ? 0.76 : 0.88);
        var lo = Math.min(0, mn), k0 = full / (mx - lo), X0 = function (v) { return S.x + (v - lo) * k0; }, el = mx - Math.abs(s.gap) * 1.75, k1 = full / (mx - el), X1 = function (v) { return S.x + (v - el) * k1; };
        var draw = function (X, z) {
          var out = [], rows = [[s.a, y1, C.dark, 'A'], [s.b, y2, C.pale, 'B']];
          rows.forEach(function (r) { out.push(R('bar' + r[3], X(0), r[1], X(r[0].v) - X(0), bh, r[2], { grow: 'x', d: r[3] === 'A' ? 0 : 0.4 }), T('bn' + r[3], S.x, r[1] - 14, r[0].name, Z.l, { fill: C.ink2, d: r[3] === 'A' ? 0 : 0.4 }), N('bv' + r[3], S.x + S.w, r[1] - 14, r[0].v, f, Z.l + 4, { al: 'right', w: 650, d: r[3] === 'A' ? 0 : 0.4 })); });
          if (z) { var short = s.gap < 0 ? s.a : s.b, y = s.gap < 0 ? y1 : y2; out.push(R('focus', X(mn), y, X(mx) - X(mn), bh, C.accent, { grow: 'x', d: 0.6 }), N('fv', (X(mn) + X(mx)) / 2, y + bh / 2 + Z.big * 0.18, s.gap, f, Z.big * 0.5, { al: 'center', fill: '#FFFDF9', w: 650, sign: 1, d: 0.8 }), Ln('g1', X(mn), y1 - 4, X(mn), y2 + bh + 4, C.ink2, { d: 0.5, dash: 1 }), Ln('g2', X(mx), y1 - 4, X(mx), y2 + bh + 4, C.ink2, { d: 0.5, dash: 1 })); }
          return out;
        };
        beat(s, wi, draw(X0, false), { i: 0 });
        beat(s, wi, draw(zoom ? X1 : X0, true), { i: 1, tr: 1.7, check: true, note: zoom ? 'Zoomed in: the left edge is ' + num(el, f) + ', not zero' : '' });
      } else if (s.kind === 'split' || s.kind === 'bridge') {
        var br = s.kind === 'bridge', rows = [], cum = br ? s.a.v : 0;
        if (br) rows.push({ name: s.a.name, from: 0, to: s.a.v, end: 1 });
        s.items.forEach(function (x) { rows.push({ name: x.name, short: x.short, from: cum, to: cum + x.v, v: x.v, group: x.group }); cum += x.v; });
        rows.push({ name: br ? s.b.name : 'Total', from: 0, to: cum, end: 1, total: 1 });
        var ext = []; rows.forEach(function (r) { ext.push(r.from, r.to); }); var mids = rows.filter(function (r) { return !r.end; }).reduce(function (a, r) { return a.concat(r.from, r.to); }, []), low = Math.min.apply(null, mids), hi = Math.max.apply(null, ext), l0 = Math.min.apply(null, ext), cut = br && low > hi * 0.45;
        if (cut) l0 = Math.floor(low * 0.82 / 1e6) * 1e6 || low * 0.82;
        var lab = tall ? S.w * 0.36 : 300, vw = tall ? 124 : 130, px = S.x + lab, pw = S.w - lab - vw * 1.05, kx = pw / ((hi - l0) || 1), PX = function (v) { return px + (Math.max(v, l0) - l0) * kx; }, rh = Math.min(S.h / rows.length, tall ? 68 : 52), hh = rh * 0.62, y0 = S.y + (S.h - rh * rows.length) / 2 + (tall ? 0 : 6);
        var pre = tall && s.items.filter(function (x) { return !x.group; }).map(function (x) { return x.name.split(' ')[0]; }), cutPre = pre && pre.length > 2 && pre.every(function (x) { return x === pre[0]; }) ? pre[0].length + 1 : 0;
        var short = function (r) { return tall && r.short || (cutPre && !r.end && !r.group ? r.name.slice(cutPre) : r.name); }, lz = function (n) { return Math.max(17, Math.min(Z.l, (lab - 16) / (n.length * 0.53))); };
        var paint = function (hot) {
          var out = [];
          rows.forEach(function (r, i) {
            var y = y0 + i * rh, on = !r.end && s.focus.indexOf(r.name) >= 0, dim = hot && !on && !r.end, x = PX(r.from), x2 = PX(r.to), dl = i / rows.length, id = s.n + ':' + i, first = s.focus[0] === r.name;
            var fc = r.end ? (r.total && !br && !hot ? C.accent : C.ink2) : hot && on ? C.accent : r.v < 0 ? C.dark : C.mid;
            if (i < rows.length - 1) out.push(Ln('j' + id, x2, y + hh, x2, y + rh, C.faint, { d: dl, a: hot ? 0.35 : 0.8, lw: 1 }));
            var key = r.total && !br && !hot ? 'focus' : hot && first && !r.end ? 'focus' : 'r' + id;
            if (hot && first && !r.end) out.push(R('r' + id, x, y, x2 - x, hh, C.soft, { r: 3 }));
            out.push(R(key, x, y, (x2 - x) || 2, hh, fc, { a: dim ? 0.42 : 1, d: hot ? 0 : dl, from: 'focus', grow: 'x', r: 3, item: r.end || r.group ? null : { dim: s.by, name: r.name, v: r.v, metric: s.metric, where: s.where } }));
            out.push(T('l' + id, S.x + lab - 16, y + hh / 2 + Z.l * 0.35, clipT(short(r), lz(short(r)), lab - 16), lz(short(r)), { al: 'right', fill: dim ? C.faint : hot && on ? C.deep : C.ink2, w: r.end || hot && on ? 650 : 450, d: hot ? 0 : dl }));
            out.push(N('v' + id, S.x + S.w, y + hh / 2 + Z.v * 0.35, r.end ? (r.total ? (br ? s.b.v : s.total) : r.to) : r.v, f, Z.v, { al: 'right', fill: dim ? C.faint : hot && on ? C.deep : C.ink, w: 600, sign: br ? (r.end ? 0 : 1) : s.signed ? 1 : 0, d: hot ? 0 : dl }));
          });
          return out;
        };
        beat(s, wi, paint(false), { i: 0, tr: 2.0, check: true, note: cut ? 'The left edge is ' + num(l0, f) + ', not zero' : '' });
        beat(s, wi, paint(true), { i: 1, tr: 1.0, check: true, note: cut ? 'The left edge is ' + num(l0, f) + ', not zero' : '' });
      } else if (s.kind === 'trend') {
        var n = s.items.length, vals = s.items.map(function (x) { return x.v; }), top = Math.max(0, Math.max.apply(null, vals)), bot = Math.min(0, Math.min.apply(null, vals)), padT = top > 0 ? 40 : 34, padB = bot < 0 ? 66 : 34, ky = (S.h - padT - padB) / ((top - bot) || 1), zy = S.y + padT + top * ky, cw = S.w / n, out = [], every = Math.ceil(n / (tall ? 6 : 12));
        out.push(Ln('zero' + s.n, S.x, zy, S.x + S.w, zy, C.faint, { lw: 1.5 }));
        s.items.forEach(function (x, i) {
          var hot = i === s.at, cx = S.x + cw * (i + 0.5), bw = Math.min(cw * 0.72, 64), h = x.v * ky, dl = i / n;
          out.push(R(hot ? 'focus' : 'm' + s.n + ':' + i, cx - bw / 2, zy, bw, -h || 1, hot ? C.accent : x.v < 0 ? C.dark : C.mid, { from: 'focus', d: hot ? 0.5 : dl, r: 3, item: { dim: s.by, name: x.name, v: x.v, metric: s.sub } }));
          var near0 = !hot && Math.abs(i - s.at) < every; if (hot || (i % every === 0 && !near0)) out.push(T('ml' + s.n + ':' + i, cx, bot < 0 && top <= 0 ? zy - 12 : bot < 0 ? S.b - 2 : zy + 26, x.name, Z.note, { al: i === 0 && cw < 60 ? 'left' : 'center', fill: hot ? C.deep : C.mut, w: hot ? 650 : 450, d: dl }));
          if (hot) out.push(N('mv' + s.n, Math.max(S.x + 50, Math.min(S.x + S.w - 50, cx)), x.v < 0 ? zy - h + 26 : zy - h - 12, x.v, f, Z.v, { al: 'center', fill: C.deep, w: 650, sign: s.signed ? 1 : 0, d: 0.9 }));
        });
        beat(s, wi, out, { i: 0, tr: 1.9, check: true });
      } else if (s.kind === 'rate') {
        var mxr = Math.max.apply(null, s.items.map(function (x) { return x.v; })), lab2 = tall ? S.w * 0.34 : 260, px2 = S.x + lab2, pw2 = S.w - lab2 - (tall ? 96 : 330), rh2 = Math.min((S.h - 40) / s.items.length, tall ? 78 : 66), h2 = rh2 * 0.6, yy = S.y + 40 + (S.h - 40 - rh2 * s.items.length) / 2, o2 = [], ox = px2 + pw2 * s.over / mxr;
        s.items.forEach(function (x, i) {
          var y = yy + i * rh2, hot = i === s.at, dl = i / s.items.length, bw = pw2 * x.v / mxr;
          o2.push(R(hot ? 'focus' : 'q' + s.n + ':' + i, px2, y, bw, h2, hot ? C.accent : C.mid, { grow: 'x', from: 'focus', d: dl, r: 3 }), T('ql' + s.n + ':' + i, px2 - 16, y + h2 / 2 + Z.l * 0.35, clipT(x.name, Z.l, lab2 - 16), Z.l, { al: 'right', fill: hot ? C.deep : C.ink2, w: hot ? 650 : 450, d: dl }), N('qv' + s.n + ':' + i, px2 + bw + 12, y + h2 / 2 + Z.v * 0.35, x.v, f, Z.v, { fill: hot ? C.deep : C.ink, w: 600, d: dl }));
          if (!tall) o2.push(T('qm' + s.n + ':' + i, S.x + S.w, y + h2 / 2 + Z.note * 0.35, num(x.num, s.numFmt) + ' of ' + num(x.den, s.numFmt), Z.note, { al: 'right', fill: C.mut, w: 400, d: dl }));
        });
        o2.push(Ln('ov' + s.n, ox, yy - 12, ox, yy + rh2 * s.items.length, C.ink2, { dash: 1, d: 0.8 }), T('ovl' + s.n, ox, yy - 20, 'Overall ' + num(s.over, f), Z.note, { al: 'center', fill: C.ink2, w: 600, d: 0.8 }));
        beat(s, wi, o2, { i: 0, tr: 1.7, check: true });
      } else if (s.kind === 'trace') {
        var L = s.levels.length, FM = root.FlowMarks || null, byId = {}, lev = {};
        s.levels.forEach(function (lv, d) { lv.forEach(function (nd) { lev[nd.name] = d; byId[nd.name] = { id: nd.name, name: nd.name, type: nd.list ? 'transaction' : 'metric', f: nd.formula, dims: nd.dims, dt: 'number', deps: s.edges.filter(function (e) { return e[0] === nd.name; }).map(function (e) { return e[1]; }) }; }); });
        var opOf = function (nd) { var me = byId[nd.name], src = me.deps.map(function (x) { return byId[x]; }); if (!FM || !src.length) return null; var o = /\[\s*FILTER/i.test(nd.formula) ? { op: 'gate', title: 'Filtered' } : FM.op(me, src, byId), k = FM.kind(src[0], me); return { op: o.op, title: o.title, col: FM.KINDS[k].c }; };
        /* a narrow screen follows the trail down three levels at a time; a wide one pulls back until all of it shows */
        var place = function (up) {
          var lo = tall ? Math.max(0, up - 2) : 0, n = up - lo + 1, pos = {}, gx = 56, cw = Math.min(up ? 360 : 520, (S.w - gx * (n - 1)) / n), gy = 56, most = Math.max.apply(null, s.levels.slice(lo, up + 1).map(function (l) { return l.length; })), ch = tall ? Math.min(150, (S.h - gy * (n - 1)) / n) : Math.min(up ? 188 : 150, (S.h - 24 * (most - 1)) / most), tot = n * cw + (n - 1) * gx, th = n * ch + (n - 1) * gy;
          s.levels.slice(lo, up + 1).forEach(function (lv, i) { lv.forEach(function (nd, j) { var c = lv.length, wq = (S.w - 16 * (c - 1)) / c, w1 = Math.min(wq, 460); pos[nd.name] = tall ? { w: w1, h: ch, x: c === 1 ? S.x + (S.w - w1) / 2 : S.x + j * (wq + 16), y: S.y + (S.h - th) / 2 + (n - 1 - i) * (ch + gy) } : { w: cw, h: ch, x: S.x + (S.w - tot) / 2 + (n - 1 - i) * (cw + gx), y: S.y + S.h * (j + 0.5) / c - ch / 2 }; }); });
          return pos;
        };
        for (var up = 0; up < L; up++) {
          var o3 = [], pos = place(up), used = {};
          s.edges.forEach(function (e) {
            var a = pos[e[1]], b = pos[e[0]]; if (!a || !b) return; var fresh = lev[e[1]] === up, q = tall ? [a.x + a.w / 2, a.y + a.h, b.x + b.w / 2, b.y] : [a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2], kd = FM && FM.kind(byId[e[1]], byId[e[0]]);
            o3.push(Ln('e' + e, q[0], q[1], q[2], q[3], fresh ? C.faint : C.line, { grow: 1, lw: fresh ? 2.5 : 1.5, d: 0.5 }));
            if (FM && fresh) { used[kd] = 1; o3.push({ t: 'mv', key: 'mv' + up + e, kind: kd, x: q[0], y: q[1], x2: q[2], y2: q[3], size: tall ? 24 : 20, a: 1, d: 0.6, fill: C.ink }); }
          });
          s.levels.slice(0, up + 1).forEach(function (lv, d) {
            lv.forEach(function (nd, j) {
              var p = pos[nd.name]; if (!p) return;
              var hot = d === 0, k = s.n + ':' + nd.name, pad = 16, ns = Math.min(Z.l - 3, (p.w - 2 * pad) / (Math.max(10, Math.min(nd.name.length, 27)) * 0.57)), fm = bare(nd.formula), fsz = tall ? 16 : 14, op = d < up ? opOf(nd) : null, now = d === up - 1, beside = p.h < 150, ink = hot ? '#FFFDF9' : C.ink;
              o3.push(R(hot ? 'focus' : 'nd' + k, p.x, p.y, p.w, p.h, hot ? C.accent : C.card, { r: 9, stroke: hot ? null : d >= up - 1 ? C.ink2 : C.line, d: j * 0.2, from: 'focus', a: d < up - 1 && !hot ? 0.6 : 1 }));
              o3.push(T('nn' + k, p.x + pad, p.y + 30, clipT(nd.name, ns, p.w - 2 * pad), ns, { fill: hot ? '#FFFDF9' : C.ink2, w: 600, d: 0.3 + j * 0.2 }));
              if (nd.v != null) o3.push(N('nv' + k, p.x + pad, p.y + 64, nd.v, nd.fmt, 28, { fill: ink, w: 650, sign: hot && s.signed ? 1 : 0, d: 0.3 + j * 0.2 })); else o3.push(T('nv' + k, p.x + pad, p.y + 62, nd.list ? (nd.rows ? nd.rows.toLocaleString('en-US') + ' rows' : 'A list of rows') : '', 23, { fill: C.ink, w: 600, d: 0.3 + j * 0.2 }));
              if (op) {
                var ox = beside ? p.x + p.w - 138 : p.x + pad, oy = beside ? p.y + 38 : p.y + 80, ow = beside ? 124 : p.w - 2 * pad, oh = p.h - (oy - p.y) - (beside ? 10 : 12), tx = beside ? 0 : 118;
                if (oh > 24) { o3.push(R('ob' + k, ox, oy, ow, oh, hot ? C.card : C.bg, { r: 6, d: 0.6 })); o3.push({ t: 'op', key: 'op' + k, op: op.op, col: op.col, x: ox + 8, y: oy + 6, w: (tx && ow > 250 ? ow - tx : ow) - 16, h: oh - 12 - (tx && ow <= 250 ? 20 : 0), a: now ? 1 : 0.55, live: now, d: 0.7, fill: C.ink });
                  if (tx && ow > 250) o3.push(T('ot' + k, ox + ow - tx - 4, oy + oh / 2 + 6, op.title, 16, { fill: C.ink2, w: 600, d: 0.7 })); else if (tx) o3.push(T('ot' + k, ox + ow / 2, oy + oh - 8, op.title, 15, { al: 'center', fill: C.ink2, w: 600, d: 0.7 })); else o3.push(T('ot' + k, p.x + pad, p.y + 92, op.title, 17, { fill: hot ? '#F9E9DF' : C.mut, w: 500, d: 0.7 })); }
              } else if (fm) wrap(fm, fsz, p.w - 2 * pad, false, true).slice(0, Math.max(0, Math.floor((p.h - 78) / (fsz * 1.3)))).forEach(function (l, q) { var mc = Math.floor((p.w - 2 * pad) / (fsz * 0.61)); o3.push(T('nf' + k + q, p.x + pad, p.y + 90 + q * fsz * 1.3, l.length > mc ? l.slice(0, mc - 1) + '\u2026' : l, fsz, { fill: hot ? '#F9E9DF' : C.mut, w: 400, mono: 1, d: 0.5 + j * 0.2 })); });
            });
          });
          Object.keys(used).forEach(function (kd, i) { var kx = S.x + 12 + i * 150, ky = S.b + (tall ? 28 : 17); o3.push({ t: 'mk', key: 'mk' + kd, kind: kd, x: kx, y: ky, size: 18, a: 1, d: 0.6, fill: C.ink }, T('mt' + kd, kx + 18, ky + 6, FM.KINDS[kd].n, Z.note, { fill: C.mut, w: 500, d: 0.6 })); });
          beat(s, wi, o3, { i: up, tr: 1.2, check: up > 0 });
        }
      } else {
        var o4 = [], big = wrap(words[wi].title, tall ? 46 : 46, S.w, true).slice(0, tall ? 6 : 3), by = Math.max(tall ? 170 : 150, (H - (tall ? 200 : 120) - big.length * 58 - (tall ? s.stats.length * 130 : 130)) / 2 + 46); big.forEach(function (l, i) { o4.push(T('ans' + i, M, by + i * 58, l, 46, { w: 650, d: i * 0.15 })); });
        var sy = by + big.length * 58 + (tall ? 60 : 66), sw = S.w / Math.max(1, tall ? 1 : s.stats.length);
        s.stats.forEach(function (st, i) { var sh = film.shots[st.shot], val = sh && sh.tok[st.token]; if (!val) return; var x = tall ? M : M + sw * i, y = tall ? sy + i * 130 : sy + 30; o4.push(R('st' + i, x, y - 62, 5, 88, i ? C.line : C.accent, { r: 2, d: 0.3 + i * 0.2 }), T('sv' + i, x + 22, y - 8, val, 50, { w: 650, fill: i ? C.ink : C.deep, d: 0.3 + i * 0.2 })); wrap(st.label, Z.l, sw - 60).slice(0, 2).forEach(function (l, j) { o4.push(T('sl' + i + j, x + 22, y + 24 + j * Z.l * 1.25, l, Z.l, { fill: C.mut, w: 450, d: 0.3 + i * 0.2 })); }); });
        beat(s, wi, o4, { i: 0, tr: 1.3 });
      }
    });
    var at = 0; beats.forEach(function (b) { b.at = at; at += b.dur; b.map = {}; b.marks.forEach(function (m) { b.map[m.key] = m; }); });
    var chapters = []; beats.forEach(function (b, i) { if (b.shot >= 0 && b.i === 0) chapters.push({ at: b.at, beat: i, title: b.title }); });
    return { W: W, H: H, beats: beats, dur: at, chapters: chapters, film: film };
  }

  /* ---------- 4. draw any moment ---------- */
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, p) { if (a === b || p >= 1) return b; if (p <= 0) return a; var x = hex(a), y = hex(b); return 'rgb(' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * p); }).join(',') + ')'; }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function beatAt(clip, t) { var i = 0; while (i < clip.beats.length - 1 && t >= clip.beats[i + 1].at) i++; return i; }
  function frame(clip, t) {
    t = Math.max(0, Math.min(clip.dur - 0.001, t)); var i = beatAt(clip, t), B = clip.beats[i], A = clip.beats[i - 1], p = clamp((t - B.at) / B.tr), out = [];
    if (A && p < 1) A.marks.forEach(function (m) { if (!B.map[m.key]) { var q = clamp(p / (m.t === 't' ? 0.3 : 0.4)); if (q < 1) out.push(Object.assign({}, m, { a: m.a * (1 - q) })); } });
    B.marks.forEach(function (m) {
      var a = A && A.map[m.key], q = clamp(p * 1.6 - (m.t === 't' && !a && i > 1 ? Math.max(m.d, 0.85) : m.d) * 0.6), e = ease(q);
      if (q >= 1) { out.push(m); return; }
      if (a && a.t === m.t) {
        var o = Object.assign({}, m); ['x', 'y', 'w', 'h', 'x2', 'y2', 'size', 'a', 'r'].forEach(function (k) { if (typeof m[k] === 'number' && typeof a[k] === 'number' && !(m.t === 't' && k === 'w')) o[k] = lerp(a[k], m[k], e); }); o.fill = mix(a.fill, m.fill, e);
        if (m.t === 't') { if (m.v != null && a.v != null) o.v = lerp(a.v, m.v, e); else if (a.s !== m.s) { if (e < 0.5) { o.s = a.s; o.w = a.w; o.a = o.a * (1 - e * 2); } else o.a = o.a * (e * 2 - 1); } }
        out.push(o); return;
      }
      if (q <= 0 && !(m.from && A && A.map[m.from])) return;
      var n = Object.assign({}, m), src = m.from && A && A.map[m.from];
      if (m.t === 'r' && src && src.t === 'r') { ['x', 'y', 'w', 'h'].forEach(function (k) { n[k] = lerp(src[k], m[k], e); }); n.fill = mix(src.fill, m.fill, e); n.a = m.a * clamp(q * 5); }
      else if (m.t === 'r') { if (m.grow === 'x') n.w = m.w * e; n.a = m.a * clamp(q * 4); }
      else if (m.t === 'l') { if (m.grow) n.g = e; n.a = m.a * (m.grow ? 1 : e); }
      else { n.a = m.a * clamp(q * 1.6); if (m.v != null) if (!m.cap) n.y = m.y + 10 * (1 - e); }
      out.push(n);
    });
    return { marks: out, beat: i, lt: t - B.at, tr: B.tr };
  }
  function draw(ctx, clip, t) {
    var fr = frame(clip, t); ctx.globalAlpha = 1; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, clip.W, clip.H);
    fr.marks.forEach(function (m) {
      if (m.a <= 0.003) return; ctx.globalAlpha = Math.min(1, m.a); ctx.fillStyle = m.fill;
      if (m.t === 'r') {
        var x = Math.max(-20, m.x), w = Math.min(clip.W + 20, m.x + m.w) - x; if (w <= 0 || m.h <= 0) return; ctx.beginPath(); var r = Math.min(m.r, w / 2, m.h / 2);
        if (ctx.roundRect) ctx.roundRect(x, m.y, w, m.h, r); else ctx.rect(x, m.y, w, m.h); ctx.fill(); if (m.stroke) { ctx.strokeStyle = m.stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
      } else if (m.t === 'l') { ctx.strokeStyle = m.fill; ctx.lineWidth = m.lw; ctx.setLineDash(m.dash ? [6, 5] : []); ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(lerp(m.x, m.x2, m.g), lerp(m.y, m.y2, m.g)); ctx.stroke(); ctx.setLineDash([]); }
      else if (m.t === 'op') root.FlowMarks.drawOp(ctx, m.op, m.x, m.y, m.w, m.h, m.live ? clamp(((Math.max(0, fr.lt - fr.tr * 0.8)) % 3.6) / 2.6) : 1, m.col);
      else if (m.t === 'mk') root.FlowMarks.draw(ctx, m.kind, m.x, m.y, m.size, { alpha: m.a });
      else if (m.t === 'mv') { var zn = Math.max(1, Math.min(3, Math.floor(Math.hypot(m.x2 - m.x, m.y2 - m.y) / 40))); for (var z = 0; z < zn; z++) { var u = ((fr.lt - fr.tr * 0.6) / 1.9 - z / zn); if (u < 0) continue; u = u % 1; root.FlowMarks.draw(ctx, m.kind, lerp(m.x, m.x2, u), lerp(m.y, m.y2, u), m.size, { alpha: m.a * clamp(Math.min(u, 1 - u) * 6) }); } }
      else { ctx.font = m.w + ' ' + m.size.toFixed(2) + 'px ' + (m.mono ? MONO : SANS); ctx.textAlign = m.al; ctx.fillText(m.v != null ? num(m.v, m.fmt, { sign: m.sign }) : m.s, m.x, m.y); }
    });
    ctx.globalAlpha = 1; return fr;
  }
  function hit(clip, t, x, y) { var ms = frame(clip, t).marks; for (var i = ms.length - 1; i >= 0; i--) { var m = ms[i]; if (m.t === 'r' && m.item && y >= m.y - 6 && y <= m.y + m.h + 6 && x >= m.x - 8 && x <= m.x + m.w + 8) return m.item; } return null; }

  root.ClipCore = { prepare: prepare, script: script, compose: compose, draw: draw, frame: frame, beatAt: beatAt, hit: hit, num: num, readId: readId, lineOk: lineOk, fill: fill, inTimeOrder: inTimeOrder, colors: C };
  if (typeof module === 'object' && module.exports) module.exports = root.ClipCore;
})(typeof window === 'object' ? window : globalThis);
