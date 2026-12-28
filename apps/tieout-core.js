/* Tie-out core: compares one Pigment metric with one Snowflake query result and accounts for the gap.
   Pure functions, no page and no network, so it runs the same in the browser and in tests.
   Rule that everything rests on: every cell's difference is handed to exactly one finding (or a scale step plus
   one finding), so the findings plus "unexplained" always add up to Pigment minus Snowflake. */
(function (root) {
  'use strict';
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SEP = '\u0001';

  /* ---------- reading values ---------- */
  function num(s) {
    if (typeof s === 'number') return isFinite(s) ? s : null;
    if (s == null) return null;
    var t = String(s).trim();
    if (!t || /^(null|blank|n\/?a|nan|-|–)$/i.test(t)) return null;
    var neg = false;
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
    t = t.replace(/^[^\d.,+\-−]+(?=[\d.,+\-−])/, '').replace(/[\s\u00a0']/g, '').replace('−', '-').replace(/^([+-])[$€£¥]/, '$1');
    if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,(?=\d{3}(\D|$))/g, '');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return null;
    var n = parseFloat(t);
    return neg ? -n : n;
  }
  function year(y) { y = +y; return y < 100 ? 2000 + y : y; }
  /* one value to "2026-01", or null. dmy: read 03/01/2026 as 3 January */
  function month(s, dmy) {
    if (s == null) return null;
    var t = String(s).trim(), m, mo;
    if ((m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[T ].*)?$/.exec(t))) mo = +m[2], t = m[1];
    else if ((m = /^([A-Za-z]{3,9})\.?[\s\-'’]*(\d{4}|\d{2})$/.exec(t)) && MON[m[1].slice(0, 3).toLowerCase()]) mo = MON[m[1].slice(0, 3).toLowerCase()], t = m[2];
    else if ((m = /^(19|20)(\d{2})(\d{2})$/.exec(t))) mo = +m[3], t = m[1] + m[2];
    else if ((m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/.exec(t))) mo = dmy ? +m[2] : +m[1], t = m[3];
    else if ((m = /^(\d{4})[ -]?M(\d{1,2})$/i.exec(t))) mo = +m[2], t = m[1];
    else return null;
    return mo >= 1 && mo <= 12 ? year(t) + '-' + (mo < 10 ? '0' : '') + mo : null;
  }
  function monthLabel(k) { var p = /^(\d{4})-(\d{2})$/.exec(k); return p ? MN[+p[2] - 1] + ' ' + p[1] : k; }
  function nextMonth(k) { var y = +k.slice(0, 4), m = +k.slice(5) + 1; if (m > 12) { m = 1; y++; } return y + '-' + (m < 10 ? '0' : '') + m; }
  function norm(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }
  function loose(s) { return norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]/gu, '').replace(/^0+(?=.)/, ''); }

  /* ---------- reading a pasted table ---------- */
  function splitLine(line, d) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"' && !cur.trim()) { q = true; cur = ''; }
      else if (c === d) { out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    out.push(cur.trim()); return out;
  }
  function fromObjects(a) {
    var head = []; a.forEach(function (o) { Object.keys(o || {}).forEach(function (k) { if (head.indexOf(k) < 0) head.push(k); }); });
    return { head: head, rows: a.map(function (o) { return head.map(function (h) { return o[h] == null ? '' : typeof o[h] === 'object' ? JSON.stringify(o[h]) : String(o[h]); }); }) };
  }
  function parse(text) {
    var t = String(text || '').replace(/^\uFEFF/, '').trim(), j = null;
    if (!t) throw new Error('There is nothing here to read yet.');
    var b = t.search(/[\[{]/);
    var env = /^Tool response/.test(t); if (env) b = t.indexOf('{"header"') >= 0 ? t.indexOf('{"header"') : t.indexOf('{');
    if (b >= 0 && (b === 0 || env)) try { j = JSON.parse(t.slice(b)); } catch (e) {}
    if (j) {
      if (typeof j.content === 'string') return parse(j.content);
      if (typeof j.header === 'string' && Array.isArray(j.rows)) return clean({ head: splitLine(j.header, j.delimiter || ','), rows: j.rows.map(function (r) { return splitLine(r, j.delimiter || ','); }) });
      var arr = Array.isArray(j) ? j : [j.data, j.rows, j.result, j.results].filter(Array.isArray)[0];
      if (arr && arr.length && arr[0] && typeof arr[0] === 'object' && !Array.isArray(arr[0])) return clean(fromObjects(arr));
      throw new Error('This JSON is not a list of rows. Paste the result as a table or CSV.');
    }
    var lines = t.split(/\r?\n/).filter(function (l) { return l.trim() && !/^[\s|+:\-]+$/.test(l); });
    var d = ['\t', '|', ';', ','].map(function (c) { return { c: c, n: splitLine(lines[0], c).length }; }).filter(function (x) { return x.n > 1; })[0];
    if (!d) throw new Error('Only one column found. Paste a header row, then one row per line.');
    var g = lines.map(function (l) { if (d.c === '|') l = l.trim().replace(/^\||\|$/g, ''); return splitLine(l, d.c); });
    if (g.length < 2) throw new Error('Only a header row found. Paste the rows under it too.');
    return clean({ head: g[0], rows: g.slice(1) });
  }
  /* Pigment adds a true/false "_is_manual" column and view exports add Total rows: neither belongs in a comparison */
  function clean(x) {
    var keep = x.head.map(function (h, i) { return /_is_manual$/i.test(h) ? -1 : i; }).filter(function (i) { return i >= 0; }), dropped = 0;
    var rows = x.rows.filter(function (r) {
      var tot = keep.some(function (i) { return /^(grand )?totals?$/i.test(String(r[i] || '').trim()); });
      if (tot) dropped++; return !tot;
    }).map(function (r) { return keep.map(function (i) { return r[i] == null ? '' : r[i]; }); });
    return { head: keep.map(function (i) { return x.head[i] || 'Column ' + (i + 1); }), rows: rows, droppedTotals: dropped };
  }
  /* which columns are months, which one holds the number */
  function describe(t) {
    var cols = t.head.map(function (h, i) {
      var v = t.rows.map(function (r) { return r[i]; }).filter(function (s) { return s !== '' && s != null; }), n = v.length || 1;
      var dmy = v.some(function (s) { var m = /^(\d{1,2})[\/.](\d{1,2})[\/.]\d{4}$/.exec(String(s).trim()); return m && +m[1] > 12; });
      var slash = v.length > 0 && v.every(function (s) { return /^\d{1,2}[\/.]\d{1,2}[\/.]\d{4}$/.test(String(s).trim()); });
      return { i: i, name: h, dmy: dmy, ambiguousDates: slash && !dmy, isMonth: v.length > 0 && v.filter(function (s) { return month(s, dmy); }).length / n >= 0.95, isNum: v.length > 0 && v.filter(function (s) { return num(s) != null; }).length / n >= 0.95 };
    });
    var nums = cols.filter(function (c) { return c.isNum && !c.isMonth; });
    return { cols: cols, value: nums.length ? nums[nums.length - 1].i : -1 };
  }
  function index(t, d, keyCols, valueCol) {
    var cells = {}, label = keyCols.map(function () { return {}; }), bad = 0, dup = 0, seen = {};
    t.rows.forEach(function (r) {
      var v = num(r[valueCol]);
      if (v == null) { if (String(r[valueCol] || '').trim() && !/^(null|blank|n\/?a|nan|-|–)$/i.test(String(r[valueCol]).trim())) bad++; return; }
      var ks = keyCols.map(function (ci, k) {
        var raw = r[ci], c = d.cols[ci], key = c.isMonth ? month(raw, c.dmy) || norm(raw) : norm(raw);
        if (!(key in label[k])) label[k][key] = c.isMonth ? monthLabel(key) : String(raw).trim() || '(empty)';
        return key;
      }), id = ks.join(SEP);
      if (seen[id]) dup++; seen[id] = 1;
      cells[id] = (cells[id] || 0) + v;
    });
    return { cells: cells, label: label, bad: bad, dup: dup };
  }
  /* pair each Pigment column with the Snowflake column that means the same thing */
  function matchColumns(P, dp, S, ds) {
    var free = ds.cols.filter(function (c) { return c.i !== ds.value; }), map = [];
    dp.cols.forEach(function (c) {
      if (c.i === dp.value) return;
      var vals = {}, best = null, bs = 0; P.rows.forEach(function (r) { vals[norm(r[c.i])] = 1; });
      free.forEach(function (f) {
        var sc = 0;
        if (c.isMonth || f.isMonth) sc = c.isMonth && f.isMonth ? 10 : 0;
        else {
          var u = {}; S.rows.forEach(function (r) { u[norm(r[f.i])] = 1; });
          var k = Object.keys(u); sc = k.filter(function (x) { return vals[x]; }).length / Math.max(1, Math.min(k.length, Object.keys(vals).length));
          if (loose(f.name) === loose(c.name)) sc += 0.6; else if (loose(f.name).indexOf(loose(c.name)) >= 0) sc += 0.3;
        }
        if (sc > bs) { bs = sc; best = f; }
      });
      if (best && bs >= 0.25) { map.push({ p: c.i, s: best.i }); free = free.filter(function (f) { return f !== best; }); }
      else map.push({ p: c.i, s: -1 });
    });
    return map;
  }

  /* ---------- the comparison ---------- */
  function near(a, b, tol) { return Math.abs(a - b) <= tol; }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : 0; }
  var SPECIAL = [-1, 2, 3, 0.5, 1000, 0.001, 1e6, 1e-6, 100, 0.01];
  function special(k) { for (var i = 0; i < SPECIAL.length; i++) if (Math.abs(k / SPECIAL[i] - 1) < 0.004) return SPECIAL[i]; return null; }
  function sum(a, f) { return a.reduce(function (s, x) { return s + f(x); }, 0); }
  function xk(k) { return '×' + (k >= 100 ? Math.round(k).toLocaleString('en-US') : +k.toPrecision(4)); }

  function compare(o) {
    /* o: {P, S, map:[{p,s}], pValue, sValue, tolerance} with P and S from parse() */
    var dp = describe(o.P), ds = describe(o.S), tol = o.tolerance == null ? 1 : Math.abs(o.tolerance);
    var use = o.map.filter(function (m) { return m.s >= 0; });
    if (!use.length) throw new Error('No column means the same thing on both sides. Pair at least one below.');
    use.forEach(function (m) { if (dp.cols[m.p].isMonth !== ds.cols[m.s].isMonth) throw new Error('"' + dp.cols[m.p].name + '" and "' + ds.cols[m.s].name + '" are paired, but only one of them holds months.'); });
    var A = index(o.P, dp, use.map(function (m) { return m.p; }), o.pValue), B = index(o.S, ds, use.map(function (m) { return m.s; }), o.sValue);
    var dims = use.map(function (m) { return { name: dp.cols[m.p].name, isMonth: dp.cols[m.p].isMonth, sName: ds.cols[m.s].name }; });
    var mi = dims.findIndex(function (d) { return d.isMonth; }), F = [], notes = [];
    var label = dims.map(function (d, k) { return Object.assign({}, B.label[k], A.label[k]); }), sLabel = B.label;

    var pc = A.cells, sc = {}, alias = dims.map(function () { return {}; });
    Object.keys(B.cells).forEach(function (id) { sc[id] = B.cells[id]; });
    var totalP = sum(Object.keys(pc), function (k) { return pc[k]; }), totalS = sum(Object.keys(sc), function (k) { return sc[k]; });
    function members(cells, k) { var u = {}; Object.keys(cells).forEach(function (id) { u[id.split(SEP)[k]] = 1; }); return Object.keys(u); }
    function add(f) { f.net = sum(f.cells, function (c) { return c.d; }); f.gross = sum(f.cells, function (c) { return Math.abs(c.d); }); f.id = 'f' + F.length; F.push(f); return f; }

    /* 1. the whole table is off by one factor */
    var scale = 1;
    (function () {
      var r = []; Object.keys(pc).forEach(function (id) { if (sc[id] && pc[id]) r.push(pc[id] / sc[id]); });
      if (r.length < 3) return;
      var m = median(r), k = special(m);
      if (Math.abs(m - 1) < 0.002) return;
      if (r.filter(function (x) { return Math.abs(x / m - 1) < 0.004; }).length / r.length < (k ? 0.7 : 0.9)) return;
      scale = k || m;
      var cells = Object.keys(sc).map(function (id) { return { id: id, d: sc[id] * (scale - 1) }; });
      add({ kind: 'scale', k: scale, cells: cells });
      Object.keys(sc).forEach(function (id) { sc[id] *= scale; });
    })();

    /* 2. one member, two names */
    dims.forEach(function (d, k) {
      if (d.isMonth) return;
      var mp = members(pc, k), ms = members(sc, k), onlyP = mp.filter(function (x) { return ms.indexOf(x) < 0; }), onlyS = ms.filter(function (x) { return mp.indexOf(x) < 0; });
      onlyS.forEach(function (s) {
        var hit = null, why = '';
        onlyP.forEach(function (p) {
          if (hit) return;
          var same = 0, n = 0;
          Object.keys(sc).forEach(function (id) { var a = id.split(SEP); if (a[k] !== s) return; a[k] = p; var v = pc[a.join(SEP)]; n++; if (v != null && near(v, sc[id], Math.max(tol, Math.abs(v) * 0.001))) same++; });
          if (loose(p) === loose(s)) { hit = p; why = 'spelling'; }
          else if (n >= 2 && same / n >= 0.75) { hit = p; why = 'values'; }
        });
        if (!hit) return;
        onlyP.splice(onlyP.indexOf(hit), 1); alias[k][hit] = s;
        var cells = [];
        Object.keys(sc).forEach(function (id) { var a = id.split(SEP); if (a[k] !== s) return; a[k] = hit; var nid = a.join(SEP); sc[nid] = (sc[nid] || 0) + sc[id]; delete sc[id]; cells.push({ id: nid, d: 0 }); });
        add({ kind: 'name', dim: k, member: hit, sMember: s, why: why, cells: cells });
      });
    });

    var ids = {}; Object.keys(pc).concat(Object.keys(sc)).forEach(function (id) { ids[id] = 1; });
    var open = {};
    Object.keys(ids).forEach(function (id) { open[id] = { id: id, a: id.split(SEP), p: id in pc ? pc[id] : null, s: id in sc ? sc[id] : null, d: (pc[id] || 0) - (sc[id] || 0) }; });
    var all = Object.keys(open).map(function (id) { return open[id]; });
    function take(list, f) { f.cells = list.map(function (c) { c.taken = true; return { id: c.id, d: c.d }; }); return add(f); }
    function left() { return all.filter(function (c) { return !c.taken; }); }

    /* 3. members or months that exist on one side only, months first */
    dims.map(function (d, k) { return k; }).sort(function (a, b) { return (b === mi) - (a === mi); }).forEach(function (k) {
      var by = {}; left().forEach(function (c) { (by[c.a[k]] = by[c.a[k]] || []).push(c); });
      Object.keys(by).forEach(function (m) {
        var side = by[m].every(function (c) { return c.p == null; }) ? 'S' : by[m].every(function (c) { return c.s == null; }) ? 'P' : null;
        /* a member with one side blank everywhere, zeros aside */
        if (side && by[m].some(function (c) { return Math.abs(c.d) > tol; })) take(by[m], { kind: k === mi ? 'period' : 'member', dim: k, member: m, only: side });
      });
    });

    /* 4. one member or one month off by a steady factor; the group that explains most goes first */
    for (var guard = 0; guard < 60; guard++) {
      var best = null;
      dims.forEach(function (d, k) {
        var by = {}; left().forEach(function (c) { if (c.p && c.s) (by[c.a[k]] = by[c.a[k]] || []).push(c); });
        Object.keys(by).forEach(function (m) {
          var g = by[m]; if (g.length < 3) return;
          var r = median(g.map(function (c) { return c.p / c.s; })), sp = special(r);
          if (Math.abs(r - 1) < 0.002) return;
          var fit = g.filter(function (c) { return Math.abs(c.p / c.s / r - 1) < 0.004 && Math.abs(c.d) > tol; });
          if (fit.length < 3 || fit.length / g.length < 0.75) return;
          var w = sum(fit, function (c) { return Math.abs(c.d); });
          if (!best || fit.length > best.fit.length || fit.length === best.fit.length && w > best.w) best = { k: k, m: m, r: sp || r, fit: fit, w: w, of: g.length };
        });
      });
      if (!best) break;
      take(best.fit, { kind: 'ratio', dim: best.k, member: best.m, k: best.r, of: best.of });
    }

    /* 5. equal and opposite differences in neighbouring months: the same money, booked on two sides of a cut-off */
    if (mi >= 0) {
      var at = {}; left().forEach(function (c) { at[c.id] = c; });
      left().sort(function (a, b) { return a.a[mi] < b.a[mi] ? -1 : a.a[mi] > b.a[mi] ? 1 : 0; }).forEach(function (c) {
        if (c.taken || Math.abs(c.d) <= tol || !/^\d{4}-\d\d$/.test(c.a[mi])) return;
        var b = c.a.slice(); b[mi] = nextMonth(b[mi]); var n = at[b.join(SEP)];
        if (n && !n.taken && Math.abs(n.d) > tol && near(c.d, -n.d, Math.max(tol, Math.abs(c.d) * 0.01))) take([c, n], { kind: 'timing', key: c.a.slice(), from: c.a[mi], to: n.a[mi], moved: c.d });
      });
    }

    /* 5b. equal and opposite differences in the same month: money moved from one member to another */
    dims.forEach(function (d, k) {
      if (d.isMonth) return;
      var by = {}; left().forEach(function (c) { if (Math.abs(c.d) <= Math.max(tol * 10, 1e-9)) return; var a = c.a.slice(); a[k] = ''; (by[a.join(SEP)] = by[a.join(SEP)] || []).push(c); });
      Object.keys(by).forEach(function (g) {
        by[g].sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); }).forEach(function (c) {
          if (c.taken || c.d > 0) return;
          var n = by[g].filter(function (x) { return !x.taken && x.d > 0 && near(x.d, -c.d, Math.max(0.01, Math.abs(c.d) * 0.001)); })[0];
          if (n) take([c, n], { kind: 'moved', dim: k, key: c.a.slice(), fromM: n.a[k], toM: c.a[k], moved: n.d });
        });
      });
    });

    /* 5c. a whole slice is blank: every row for one pair of members, such as one team in one month */
    if (dims.length > 2) dims.forEach(function (d, k1) {
      dims.forEach(function (e, k2) {
        if (k2 <= k1) return; var by = {}; all.forEach(function (c) { var g = c.a[k1] + SEP + c.a[k2]; (by[g] = by[g] || []).push(c); });
        Object.keys(by).forEach(function (g) {
          var c = by[g].filter(function (x) { return Math.abs(x.d) > tol; }); if (c.length < 2 || c.some(function (x) { return x.taken; })) return;
          var only = c.every(function (x) { return x.p == null; }) ? 'S' : c.every(function (x) { return x.s == null; }) ? 'P' : null;
          if (only && c.length === by[g].length) take(c, { kind: 'slice', dim: k1, dim2: k2, member: g.split(SEP)[0], member2: g.split(SEP)[1], only: only });
        });
      });
    });

    /* 6. single blanks, then rounding, then whatever is honestly unexplained */
    [['P', function (c) { return c.p == null; }], ['S', function (c) { return c.s == null; }]].forEach(function (x) {
      var g = left().filter(function (c) { return x[1](c) && Math.abs(c.d) > tol; });
      if (g.length) take(g, { kind: 'blank', blankIn: x[0] });
    });
    var small = left().filter(function (c) { return c.d !== 0 && Math.abs(c.d) <= tol; });
    if (small.length) take(small, { kind: 'rounding' });
    var rest = left().filter(function (c) { return c.d !== 0; });
    /* 7. no steady factor, but nearly all of what is left sits in one member and leans one way */
    var clus = null;
    dims.forEach(function (d, k) {
      var by = {}; rest.forEach(function (c) { (by[c.a[k]] = by[c.a[k]] || []).push(c); });
      Object.keys(by).forEach(function (m) { var g = by[m]; if (g.length >= 4 && g.length / rest.length >= 0.8 && members(pc, k).length > 1 && (g.every(function (c) { return c.d > 0; }) || g.every(function (c) { return c.d < 0; })) && (!clus || g.length > clus.g.length)) clus = { k: k, m: m, g: g }; });
    });
    if (clus) { take(clus.g, { kind: 'cluster', dim: clus.k, member: clus.m }); rest = left().filter(function (c) { return c.d !== 0; }); }
    if (rest.length) take(rest, { kind: 'unexplained' });

    F.sort(function (a, b) { return rank(a) - rank(b) || b.gross - a.gross; });
    F.forEach(function (f, i) { f.id = 'f' + i; });
    if (A.bad) notes.push(A.bad + ' Pigment row' + (A.bad > 1 ? 's have' : ' has') + ' a value that is not a number and ' + (A.bad > 1 ? 'were' : 'was') + ' left out.');
    if (B.bad) notes.push(B.bad + ' Snowflake row' + (B.bad > 1 ? 's have' : ' has') + ' a value that is not a number and ' + (B.bad > 1 ? 'were' : 'was') + ' left out.');
    [['Pigment', o.P, dp], ['Snowflake', o.S, ds]].forEach(function (x) {
      if (x[1].droppedTotals) notes.push(x[1].droppedTotals + ' total row' + (x[1].droppedTotals > 1 ? 's' : '') + ' in the ' + x[0] + ' data left out, so nothing counts twice.');
      x[2].cols.forEach(function (c) { if (c.ambiguousDates) notes.push('Dates in ' + x[0] + ' column "' + c.name + '" were read as month/day/year.'); });
    });
    o.map.forEach(function (m) { if (m.s < 0) notes.push('"' + dp.cols[m.p].name + '" is only in the Pigment data, so Pigment was added up across it.'); });
    ds.cols.forEach(function (c) { if (c.i !== o.sValue && !c.isNum && !use.some(function (m) { return m.s === c.i; })) notes.push('"' + c.name + '" is only in the Snowflake data, so Snowflake was added up across it.'); });

    var accounted = sum(F, function (f) { return f.net; }), un = F.filter(function (f) { return f.kind === 'unexplained'; })[0];
    return {
      dims: dims, monthDim: mi, label: label, sLabel: sLabel, alias: alias, totalP: totalP, totalS: totalS, gap: totalP - totalS, scale: scale,
      findings: F, unexplained: un ? un.net : 0, accounted: accounted, checks: near(accounted, totalP - totalS, Math.max(0.01, Math.abs(totalP) * 1e-9, Math.abs(totalS) * 1e-9)),
      cells: all.map(function (c) { return { id: c.id, a: c.a, p: c.p, s: c.id in sc ? sc[c.id] / scale : null, d: (c.p || 0) - (c.id in sc ? sc[c.id] / scale : 0) }; }), notes: notes, tolerance: tol
    };
  }
  function rank(f) { return f.kind === 'unexplained' ? 3 : f.kind === 'rounding' ? 2 : f.kind === 'scale' ? 0 : 1; }

  /* ---------- saying it ---------- */
  function name(R, k, m) { return R.label[k][m] || m; }
  function where(R, id) { return id.split(SEP).map(function (m, k) { return name(R, k, m); }).join(', '); }
  /* title: what the numbers show. cause: the usual reason, an opinion. look: where to check. */
  function explain(R, f, money, wh) {
    var x = say1(R, f, money), n = wh || 'Snowflake';
    if (n !== 'Snowflake') Object.keys(x).forEach(function (k) { x[k] = x[k].replace(/Snowflake/g, n); });
    return x;
  }
  function say1(R, f, money) {
    var m = f.member != null ? name(R, f.dim, f.member) : '', sp, months = f.cells.length;
    switch (f.kind) {
      case 'scale': sp = special(f.k);
        return { title: sp === -1 ? 'Every number has the opposite sign' : 'Every Pigment number is ' + xk(f.k) + ' the Snowflake one',
          cause: sp === -1 ? 'The two sides use different sign conventions, for example costs held as negatives.' : sp ? 'One side is probably held in thousands or millions, or percent against decimals.' : 'One steady factor everywhere usually means a rate or unit applied on one side only.',
          look: 'The import mapping and any multiplier in the first Pigment formula after the load.' };
      case 'name': return { title: '“' + (R.sLabel[f.dim][f.sMember] || f.sMember) + '” in Snowflake is “' + m + '” in Pigment',
        cause: f.why === 'values' ? 'The numbers match month for month, so these look like one item with two names. The total is right, but anything that joins on the name will miss it.' : 'The names differ only in punctuation, accents or leading zeros.',
        look: 'Load on a stable code instead of a name, or add the Snowflake name as a property on the Pigment list.' };
      case 'period': return f.only === 'S'
        ? { title: m + ' is in Snowflake but not in Pigment', cause: 'The Pigment import probably ran before this month landed, or a date filter leaves it out.', look: 'When the import last ran, and the date filter in its query.' }
        : { title: m + ' is in Pigment but not in Snowflake', cause: 'Pigment may be showing forecast for a month with no actuals yet, or the Snowflake table has not loaded it.', look: 'The latest date in the Snowflake table, and which version the Pigment metric holds.' };
      case 'member': return f.only === 'S'
        ? { title: m + ' is in Snowflake but not in Pigment', cause: 'It is probably new and not on the Pigment list yet, so its rows were dropped at import.', look: 'The import history for rejected rows, then add the item to the ' + R.dims[f.dim].name + ' list.' }
        : { title: m + ' is in Pigment but not in Snowflake', cause: 'It may have been typed or adjusted in Pigment, or filtered out of the Snowflake query.', look: 'Manual inputs on the metric, and the filter in the Snowflake query.' };
      case 'ratio': sp = special(f.k);
        var t = m + ': Pigment is ' + xk(f.k) + ' Snowflake in ' + months + ' of ' + f.of + ' cells';
        if (sp === 2 || sp === 3) return { title: m + ' is ' + (sp === 2 ? 'twice' : 'three times') + ' as big in Pigment', cause: 'The same rows were probably loaded ' + (sp === 2 ? 'twice' : 'three times') + ', or two import runs both appended.', look: 'Whether the import replaces or adds rows, and repeated rows in the transaction list.' };
        if (sp === 0.5) return { title: m + ' is twice as big in Snowflake', cause: 'A join in the Snowflake query may be repeating rows, or the table holds duplicates.', look: 'Row counts before and after each join.' };
        if (sp === -1) return { title: m + ' has the opposite sign', cause: 'This item probably follows a different sign convention, such as returns or costs.', look: 'The sign rule for this item on each side.' };
        if (sp) return { title: t, cause: 'This part is probably held in different units, such as thousands.', look: 'The unit on each side for this item.' };
        return { title: t, cause: 'A steady factor like this is usually a currency rate or a tax or discount applied on one side only.', look: 'The currency of this item, and which rate each side uses.' };
      case 'timing': return { title: where(R, f.key.filter(function (x, k) { return k !== R.monthDim; }).length ? f.key.map(function (x, k) { return x; }).join(SEP) : f.from).replace(', ' + name(R, R.monthDim, f.from), '') + ': ' + money(Math.abs(f.moved)) + ' sits in ' + name(R, R.monthDim, f.moved > 0 ? f.from : f.to) + ' in Pigment and ' + name(R, R.monthDim, f.moved > 0 ? f.to : f.from) + ' in Snowflake',
        cause: 'One side probably uses the order date and the other the invoice or posting date, or the time zones differ at midnight.', look: 'Which date column each side groups by, and rows close to the month end.' };
      case 'moved': return { title: money(f.moved) + ' sits under ' + name(R, f.dim, f.fromM) + ' in Pigment and ' + name(R, f.dim, f.toM) + ' in Snowflake (' + f.key.map(function (x, k) { return k === f.dim ? '' : name(R, k, x); }).filter(Boolean).join(', ') + ')',
        cause: 'A correction or reclass probably reached one side and not the other.', look: 'Entries posted after the last Pigment import, and any mapping change for these two items.' };
      case 'slice': return { title: name(R, f.dim, f.member) + ' and ' + name(R, f.dim2, f.member2) + ': every row is missing in ' + (f.only === 'S' ? 'Pigment' : 'Snowflake'), cause: 'One whole block missing usually means a filter, a mapping date or an import that covered only part of the data.', look: f.only === 'S' ? 'Rejected rows for this import, and whether the item was new or renamed that month.' : 'The filter in the Snowflake query, and typed-in values in Pigment.' };
      case 'cluster': return { title: months + ' differences, all in ' + m + ', all ' + (f.net > 0 ? 'higher' : 'lower') + ' in Pigment', cause: 'The size varies from cell to cell, so only part of each number is affected. One currency at a different rate is a common reason.', look: 'What makes up these cells: currency, entity or source, and which rate each side used.' };
      case 'blank': return { title: months + (months > 1 ? ' cells are' : ' cell is') + ' blank in ' + (f.blankIn === 'P' ? 'Pigment' : 'Snowflake') + ' only', cause: 'Blank is not zero: these rows never arrived, or were filtered out.', look: f.blankIn === 'P' ? 'Rejected rows in the import history.' : 'The filter in the Snowflake query, and typed-in values in Pigment.' };
      case 'rounding': return { title: 'Rounding, ' + money(R.tolerance) + ' or less per cell', cause: 'Too small to chase.', look: 'Nothing to do.' };
      default: return { title: months + (months > 1 ? ' cells differ' : ' cell differs') + ' with no pattern', cause: 'No rule here explains it. A manual override or a late correction is common, but that is a guess.', look: 'Ask who last changed these cells, then compare the rows underneath.' };
    }
  }

  /* ---------- the warehouse side: Snowflake by default, or Databricks ---------- */
  function ident(s, dbx) {
    s = String(s || '').trim(); if (!s) return '';
    if (dbx) return s.match(/`(?:[^`]|``)*`|[^.]+/g).map(function (p) { p = p.trim(); return /^[A-Za-z_]\w*$/.test(p) || /^`(?:[^`]|``)*`$/.test(p) ? p : '`' + p.replace(/`/g, '``') + '`'; }).join('.');
    return s.match(/"(?:[^"]|"")*"|[^.]+/g).map(function (p) { p = p.trim(); return /^[A-Za-z_][\w$]*$/.test(p) || /^"(?:[^"]|"")*"$/.test(p) ? p : '"' + p.replace(/"/g, '""') + '"'; }).join('.');
  }
  function lit(s, dbx) { return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, dbx ? "\\'" : "''") + "'"; }
  /* q: {table, value, month, dims:[{name,col}], filter, dialect:'databricks'|undefined} */
  function ym(col, dbx) { return dbx ? "DATE_FORMAT(" + col + ", 'yyyy-MM')" : "TO_CHAR(" + col + "::DATE, 'YYYY-MM')"; }
  function baseSql(q) {
    var dbx = q.dialect === 'databricks', I = function (s) { return ident(s, dbx); };
    var sel = (q.dims || []).filter(function (d) { return d.col; }).map(function (d) { return '  ' + I(d.col) + ' AS ' + I(d.name.replace(/["`]/g, '')); });
    if (q.month) sel.push('  ' + ym(I(q.month), dbx) + ' AS month');
    return 'SELECT\n' + sel.concat('  SUM(' + I(q.value || 'amount') + ') AS amount').join(',\n') + '\nFROM ' + I(q.table || 'your_table') + (q.filter ? '\nWHERE ' + q.filter : '') + '\nGROUP BY ALL\nORDER BY ALL;';
  }
  function checkSql(R, f, q) {
    var dbx = q.dialect === 'databricks', I = function (s) { return ident(s, dbx); }, L = function (s) { return lit(s, dbx); }, T = I(q.table || 'your_table'), V = I(q.value || 'amount'), M = q.month ? I(q.month) : '';
    function col(k) { if (k === R.monthDim) return ''; var d = (q.dims || []).filter(function (x) { return x.name === R.dims[k].name; })[0]; return I(d && d.col || R.dims[k].sName); }
    function raw(k, m) { var s = R.alias[k][m] || m; return R.sLabel[k][s] || R.label[k][m] || m; }
    function cond(k, m) { return k === R.monthDim ? (M ? ym(M, dbx) + ' = ' + L(m) : '') : 'UPPER(TRIM(' + col(k) + ')) = ' + L(raw(k, m).toUpperCase()); }
    function wh() { var a = [].slice.call(arguments).concat(q.filter ? '(' + q.filter + ')' : '').filter(Boolean); return a.length ? '\nWHERE ' + a.join('\n  AND ') : ''; }
    var span = M ? ', MIN(' + M + ') AS first_date, MAX(' + M + ') AS last_date' : '', dup = function (w) { return '-- Rows that are identical in every column\nSELECT ' + (dbx ? 'xxhash64(to_json(struct(*)))' : 'HASH(*)') + ' AS row_hash, COUNT(*) AS copies, ANY_VALUE(' + V + ') AS amount\nFROM ' + T + w + '\nGROUP BY row_hash\nHAVING COUNT(*) > 1\nORDER BY copies DESC\nLIMIT 100;'; };
    switch (f.kind) {
      case 'rounding': return '';
      case 'scale': return '-- The size of a typical row shows the unit\nSELECT COUNT(*) AS row_count, MIN(' + V + ') AS smallest, MEDIAN(' + V + ') AS typical, MAX(' + V + ') AS largest\nFROM ' + T + wh() + ';';
      case 'name': return '-- Every spelling of this item in the table\nSELECT ' + col(f.dim) + ' AS item, LENGTH(' + col(f.dim) + ') AS name_length, COUNT(*) AS row_count\nFROM ' + T + '\nWHERE ' + col(f.dim) + ' ILIKE ANY (' + L('%' + raw(f.dim, f.member) + '%') + ', ' + L('%' + (R.label[f.dim][f.member] || f.member) + '%') + ')\nGROUP BY ALL;';
      case 'slice': return '-- The missing rows\nSELECT *\nFROM ' + T + wh(cond(f.dim, f.member), cond(f.dim2, f.member2)) + '\nLIMIT 200;';
      case 'cluster': return '-- Look for a currency, entity or rate column in these rows\nSELECT *\nFROM ' + T + wh(cond(f.dim, f.member)) + '\nLIMIT 200;';
      case 'period': case 'member': return (f.only === 'S' ? '-- What Pigment is missing' : '-- Is it really absent? No filter here on purpose') + '\nSELECT COUNT(*) AS row_count, SUM(' + V + ') AS amount' + span + '\nFROM ' + T + (f.only === 'S' ? wh(cond(f.dim, f.member)) : cond(f.dim, f.member) ? '\nWHERE ' + cond(f.dim, f.member) : '') + ';';
      case 'ratio': var sp = special(f.k); if (sp === 0.5 || sp === 2 || sp === 3) return dup(wh(cond(f.dim, f.member)));
        return '-- Look for a currency, rate or unit column in these rows\nSELECT *\nFROM ' + T + wh(cond(f.dim, f.member)) + '\nLIMIT 50;';
      case 'timing': if (!M) return '';
        var others = f.key.map(function (m, k) { return k === R.monthDim ? '' : cond(k, m); }).filter(Boolean), b = 'DATE ' + L(f.to + '-01');
        return '-- Rows within five days of the month end\nSELECT *\nFROM ' + T + wh.apply(null, others.concat(M + ' >= DATEADD(day, -5, ' + b + ')', M + ' < DATEADD(day, 5, ' + b + ')')) + '\nORDER BY ' + M + '\nLIMIT 200;';
      default:
        var list = f.cells.slice().sort(function (a, c) { return Math.abs(c.d) - Math.abs(a.d); }).slice(0, 5).map(function (c) { return '(' + c.id.split(SEP).map(function (m, k) { return cond(k, m); }).filter(Boolean).join(' AND ') + ')'; });
        return '-- The rows under the largest of these cells\nSELECT *\nFROM ' + T + wh('(' + list.join('\n    OR ') + ')') + '\nLIMIT 200;';
    }
  }

  root.TieOut = { num: num, month: month, monthLabel: monthLabel, parse: parse, describe: describe, matchColumns: matchColumns, compare: compare, explain: explain, where: where, baseSql: baseSql, checkSql: checkSql, special: special, SEP: SEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.TieOut;
})(typeof window !== 'undefined' ? window : globalThis);
