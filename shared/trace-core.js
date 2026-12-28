/* Tracer: follow an item through a calculated model (no DOM).

   TraceCore.create({ blocks, data }) reads the formulas on the blocks, calculates them with PigmentCalc on a small set
   of inputs, and answers three questions:
     card(id)      what happens inside a block: its formula one step at a time, each step as input grids, an output grid
                   and the moves between them (which input cells feed which output cell)
     follow(item)  what one item contributes. The model is calculated twice, with the item and with its properties blank;
                   the difference in any cell is that item's part of it. This holds for sums, joins that repeat a row and
                   ratios alike, with no rule per function.
     trace(path)   the same as plain data, in the shape shared with the warehouse tool:
       { v:1, title, unit, item:{label, sub, kind}, path:[id], nodes:[{ id, name, type, system, grain, inputs:[id],
         op:{kind, text, mark, say}, rows:[{key,label}], cols:[{key,label}],
         cells:[{key, r, c, v|text, mine, from:['id/cellKey']}], total, mine, checks:[{label, ok, diff}] }] } */
(function (root) {
  'use strict';
  var EPS = 1e-7;
  var isB = function (v) { return v == null || v !== v; };
  var truthyNum = function (v) { return isB(v) ? 0 : v; };
  function fmtOfBlock(b) {
    if (b.fmt) return b.fmt; /* a block can say how its numbers read; otherwise the name decides */
    if (b.dt === 'Boolean') return 'bool'; if (/Date/.test(b.dt || '')) return 'date';
    if (/Rate|Target|Pct/.test(b.name) && b.name !== 'ASM_FX_Rate') return 'pct';
    return /^COMP|Cost|Variance|Benchmark|Grant/.test(b.name) ? 'usd' : 'num';
  }
  function short(v, f) {
    if (isB(v)) return '';
    if (f === 'bool') return v ? '✓' : '✕';
    if (f === 'date') return new Date(v * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
    if (f === 'pct') return (Math.round(v * 1000) / 10) + '%';
    if (f === 'rate') return v.toLocaleString('en-US', Math.abs(v) >= 100 ? { maximumFractionDigits: 1 } : { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    var a = Math.abs(v), s = v < 0 ? '−' : '', p = f === 'usd' ? '$' : '';
    if (a >= 1e6) return s + p + (a / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return s + p + (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
    if (a >= 100 || Math.abs(a - Math.round(a)) < 1e-6) return s + p + Math.round(a).toLocaleString('en-US');
    return s + p + (a < 1 ? a.toFixed(a < 0.1 ? 3 : 2) : a.toFixed(2));
  }
  function full(v, f) {
    if (isB(v)) return 'blank';
    if (f === 'bool') return v ? 'TRUE' : 'FALSE';
    if (f === 'date' || f === 'pct' || f === 'rate') return short(v, f);
    var a = Math.abs(v); return (v < 0 ? '−' : '') + (f === 'usd' ? '$' : '') + a.toLocaleString('en-US', { maximumFractionDigits: a < 100 ? 2 : 0 });
  }
  var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
  var list = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };

  function create(o) {
    var B = o.blocks, D = o.data, byId = {}, byName = {}; B.forEach(function (b) { byId[b.id] = b; byName[b.name] = b; });
    var TIME = D.time, VER = 'Version';
    function session(skip) {
      var d = D.build(skip), blocks = {};
      B.forEach(function (b) { if (b.type === 'metric') blocks[b.name] = b.f ? { dims: b.dims || [], formula: b.f } : { dims: b.dims || [], rows: d.inputs[b.name] || [] }; });
      return root.PigmentCalc.session({ dimensions: d.dimensions, blocks: blocks });
    }
    var base = session(null), item = null, without = null, cards = {}, stepsBase = {}, stepsSkip = {}, errors = {};
    var items = function (d) { return base.model.dims[d].items; };
    var verIdx = function () { return !base.model.dims[VER] ? -1 : items(VER).indexOf((item && item.version) || D.version); };
    function rawSteps(S, cache, b) { if (!cache[b.id]) { try { cache[b.id] = S.explain(b.name); } catch (e) { errors[b.id] = e.message; cache[b.id] = []; } } return cache[b.id]; }
    function cubeOf(S, b) { try { return S.cube(b.name); } catch (e) { errors[b.id] = e.message; return null; } }

    /* number format of every cube in a formula, carried from its inputs */
    function formats(steps, b) {
      var F = new Map(), get = function (c) { return c.type === 'bool' ? 'bool' : F.get(c.id) || 'num'; };
      steps.forEach(function (s) {
        var f, v = s.inputs.filter(function (c) { return !c.inline; }), op = s.info.op;
        if (op === 'LOAD') f = fmtOfBlock(byName[s.info.block.name] || s.info.block);
        else if (op === 'PROP') f = /Date/.test(s.info.prop) ? 'date' : /%/.test(s.info.prop) ? 'num' : /Salary|Amount|Cost/.test(s.info.prop) ? 'usd' : 'num';
        else if (s.output.type === 'bool') f = 'bool';
        else if (op === 'BIN') { var fs = v.map(get); f = fs.indexOf('usd') >= 0 ? 'usd' : fs.length > 1 && s.info.sym !== '+' ? 'num' : fs[0]; }
        else if (op === 'FUNC' && s.info.name === 'IF') f = s.inputs[1].inline ? 'num' : get(s.inputs[1]);
        else f = v.length ? get(v[0]) : 'num';
        if (op === 'FIT') f = fmtOfBlock(b);
        if (/COUNT/.test(s.info.method || '')) f = 'num';
        F.set(s.output.id, f);
      });
      return get;
    }

    /* a cube as a flat grid: time across, everything else down, one version at a time */
    function grid(c, skipCube, f, ver, max) {
      var dims = c.dims, t = dims.indexOf(TIME), v = dims.indexOf(VER);
      var paged = v >= 0 && dims.length > (t >= 0 ? 2 : 1), rd = dims.map(function (_, k) { return k; }).filter(function (k) { return k !== t && !(paged && k === v); });
      var cols = t >= 0 ? items(TIME) : ['Value'], rows = new Map(), mx = 0;
      for (var i = 0; i < c.size; i++) {
        var w = skipCube ? truthyNum(c.data[i]) - truthyNum(skipCube.data[i]) : 0;
        if (isB(c.data[i]) && Math.abs(w) < EPS) continue;
        var co = c.coords(i); if (paged && co[v] !== ver) continue;
        var key = rd.map(function (k) { return co[k]; }).join('.'), r = rows.get(key);
        if (!r) rows.set(key, r = { key: key, label: rd.map(function (k) { return items(dims[k])[co[k]]; }).join(' · ') || 'All', cells: [], mine: false, ord: rd.reduce(function (s, k) { return s * 100 + co[k]; }, 0) });
        var mine = Math.abs(w) > EPS ? w : 0; if (mine) r.mine = true;
        mx = Math.max(mx, Math.abs(truthyNum(c.data[i])));
        r.cells.push({ i: i, c: t >= 0 ? co[t] : 0, v: c.data[i], mine: mine, key: key + ':' + (t >= 0 ? co[t] : 0) });
      }
      var all = Array.from(rows.values()).sort(function (a, b) { return a.ord - b.ord; }), more = 0;
      if (all.length > max) { var keep = all.filter(function (r) { return r.mine; }).concat(all.filter(function (r) { return !r.mine; })).slice(0, max); more = all.length - max; all = all.filter(function (r) { return keep.indexOf(r) >= 0; }); }
      var g = { cid: c.id, rows: [], cols: cols, cells: [], at: new Map(), max: mx || 1, f: f, more: more, label: c.label, dims: dims.slice(), page: paged ? items(VER)[ver] : '', total: 0, mine: 0, n: 0 };
      all.forEach(function (r, ri) { g.rows.push({ key: r.key, label: r.label, mine: r.mine }); r.cells.forEach(function (x) { x.r = ri; x.t = short(x.v, f); g.at.set(x.i, g.cells.length); g.cells.push(x); }); });
      for (i = 0; i < c.size; i++) { if (paged && c.coords(i)[v] !== ver) continue; if (!isB(c.data[i])) { g.total += c.data[i]; g.n++; } if (skipCube) g.mine += truthyNum(c.data[i]) - truthyNum(skipCube.data[i]); }
      return g;
    }

    var SYM = { '*': '×', '/': '÷', '-': '−', '+': '+' };
    var unit = function (d) { return d === 'Employee' ? 'employee' : d; };
    function name(c) { return c.trail && c.trail.length ? 'the last step' : c.label; }
    function say(s, io) {
      var i = s.info, a = io.ins[0], out = io.out, v = s.inputs.filter(function (c) { return !c.inline; }), nonadd = out.f === 'bool' || out.f === 'pct' || out.f === 'date';
      switch (i.op) {
        case 'BY-agg': return plural(a.rows.length, 'row') + ' fold into ' + (out.rows.length) + ' on ' + list(i.dsts || [i.dst]) + '. ' + (i.method === 'SUM' ? 'Cells that land in the same place are added up.' : /COUNT/.test(i.method) ? 'Rows that land in the same place are counted.' : i.method === 'AVG' ? 'Cells that land in the same place are averaged.' : 'Cells that land in the same place are combined with ' + i.method + '.');
        case 'BY-alloc': return 'These values are set by ' + i.src + '. Each ' + unit(i.dst) + ' looks up their own ' + i.src + ' and takes that value.';
        case 'REMOVE': case 'KEEP': return list(i.removed) + (i.removed.length > 1 ? ' disappear. ' : ' disappears. ') + 'Its cells are ' + (i.method === 'SUM' ? 'added' : 'combined with ' + i.method) + ' into one.';
        case 'ADD': return 'Every value is repeated on each of the ' + i.total + ' items of ' + list(i.added) + '. The rows go up, and so does the total.';
        case 'SELECT-item': return 'Only ' + items(i.dim)[i.item] + ' is kept, so ' + i.dim + ' is no longer a dimension.';
        case 'FILTER': case 'EXCLUDE': return 'Only cells that pass the test go through. The rest turn blank.';
        case 'CUMULATE': return 'Each month takes itself plus every month before it, so a value that starts once keeps running.';
        case 'SELECT-offset': return 'Each ' + String(i.dim).toLowerCase() + ' reads the value from ' + plural(Math.abs(i.offset), String(i.dim).toLowerCase()) + (i.offset < 0 ? ' earlier.' : ' later.');
        case 'SHIFT': return i.name === 'PREVIOUS' ? 'Each month reads the month before it.' : i.by == null ? 'Every value moves along ' + i.dim + ' by an offset that differs from cell to cell.' : 'Every value moves ' + plural(Math.abs(i.by), 'month') + (i.by > 0 ? ' later.' : ' earlier.');
        case 'FIT': return i.extra.length ? 'The formula still has ' + list(i.extra) + ', but this block does not, so Pigment adds it up.' : 'The result is stored in the block.';
        case 'FUNC':
          if (i.name === 'IF') return v.length > 2 ? 'Where the test is true, the first value goes through. Everywhere else, the second one does.' : 'A value goes through only where the test is true. The rest stays blank, which keeps the block small.';
          if (i.name === 'IFBLANK') return 'Blanks are replaced, so a missing date does not fail the test.';
          if (i.name === 'ROUND') return 'Each cell is rounded to a whole number.';
          return i.name + ' runs on each cell.';
        case 'BIN':
          if (out.f === 'bool') {
            if (i.sym === 'AND' || i.sym === 'and') return 'Both tests must be true.'; if (/^or$/i.test(i.sym)) return 'Either test may be true.';
            var date = io.ins.some(function (g) { return g.f === 'date'; }), w = { '<=': date ? 'on or before' : 'at most', '>=': date ? 'on or after' : 'at least', '<': date ? 'before' : 'less than', '>': date ? 'after' : 'more than', '=': 'the same as', '<>': 'different from' }[i.sym];
            return v.length > 1 && w ? 'Is ' + v[0].label + ' ' + w + ' ' + v[1].label + '? Each cell answers true or false.' : 'Each cell is tested: true or false.';
          }
          var verb = { '*': 'multiplied', '/': 'divided', '+': 'added', '-': 'subtracted' }[i.sym] || 'combined';
          if (v.length < 2) { var k = s.inputs.filter(function (c) { return c.inline; })[0]; return 'Every cell is ' + (i.sym === '*' ? 'multiplied by ' : i.sym === '/' ? 'divided by ' : 'changed by ') + (k && k.dims.length === 0 ? full(k.data[0], 'num') : 'a constant') + '.'; }
          var small = v[0].dims.length < v[1].dims.length ? v[0] : v[1], big = small === v[0] ? v[1] : v[0], miss = big.dims.filter(function (d) { return small.dims.indexOf(d) < 0; });
          return 'Matching cells are ' + verb + '.' + (miss.length ? ' ' + (small.trail.length ? 'One side' : small.label) + ' has no ' + list(miss) + ', so the same value is used for ' + (miss.length > 1 ? 'all of them.' : 'each one.') : '');
      }
      return nonadd ? '' : 'The values pass through.';
    }
    function glyph(s) { var i = s.info; return i.op === 'BIN' ? SYM[i.sym] || i.sym : i.op === 'FUNC' ? i.name : i.op === 'BY-agg' ? 'BY ' + i.method : i.op === 'BY-alloc' ? 'BY' : i.op === 'SELECT-item' || i.op === 'SELECT-offset' ? 'SELECT' : i.op === 'SHIFT' ? i.name : i.op === 'FIT' ? 'SUM' : i.op; }
    var KIND = { 'BY-agg': 'aggregate', REMOVE: 'aggregate', KEEP: 'aggregate', FIT: 'aggregate', 'BY-alloc': 'map', 'SELECT-item': 'filter', FILTER: 'filter', EXCLUDE: 'filter', ADD: 'spread' };

    function formulaCard(b) {
      var S = rawSteps(base, stepsBase, b), W = without ? rawSteps(without, stepsSkip, b) : null, f = formats(S, b), pv = verIdx(), out = [], names = new Map();
      if (!S.length) return { id: b.id, kind: 'none', why: errors[b.id] || '' };
      var twin = new Map(); if (W) S.forEach(function (s, k) { var w = W[k]; if (!w) return; twin.set(s.output.id, w.output); s.inputs.forEach(function (c, q) { if (w.inputs[q]) twin.set(c.id, w.inputs[q]); }); });
      var srcOf = new Map(); /* cube -> the block it was loaded from */
      S.forEach(function (s) { if (s.info.op === 'LOAD') srcOf.set(s.output.id, byName[s.info.block.name] && byName[s.info.block.name].id); else if (s.info.op === 'PROP') { var lb = byName[s.info.dim]; srcOf.set(s.output.id, lb && lb.id); } });
      var shown = S.filter(function (s) { return s.kind !== 'load' && !(s.info.op === 'FIT' && !s.info.extra.length); });
      if (!shown.length) shown = [S[S.length - 1]];
      shown.forEach(function (s) {
        var og = grid(s.output, twin.get(s.output.id), f(s.output), pv, 9), lin = s.lin || { inputs: [], maps: [] }, ins = [], moves = [];
        lin.inputs.forEach(function (c, q) {
          var vk = c.dims.indexOf(VER), iv = pv;
          if (vk >= 0 && s.output.dims.indexOf(VER) < 0) { for (var j = 0; j < s.output.size; j++) { var m = lin.maps[q][j]; if (m && m.length) { iv = c.coords(m[0])[vk]; break; } } }
          var g = grid(c, twin.get(c.id), f(c), iv, 9); g.src = srcOf.get(c.id) || null; ins.push(g);
          og.cells.forEach(function (oc, di) { (lin.maps[q][oc.i] || []).forEach(function (si) { var a = g.at.get(si); if (a != null) moves.push({ q: q, s: a, d: di }); }); });
        });
        var st = { ins: ins, out: og, moves: moves, glyph: glyph(s), op: s.info.op, kind: KIND[s.info.op] || 'calc', span: s.span, code: s.code };
        st.say = say(s, st); st.mark = b.f.slice(s.span[0], s.span[1]);
        st.mine = og.cells.some(function (c) { return c.mine; }) || ins.some(function (g) { return g.cells.some(function (c) { return c.mine; }); });
        out.push(st);
      });
      var last = out[out.length - 1].out, fin = S[S.length - 1];
      last = grid(fin.output, twin.get(fin.output.id), fmtOfBlock(b), pv, 9); last.label = b.name;
      /* a ratio's cells cannot be added up, so its total means nothing */
      var ratio = S.some(function (s) { return s.info.op === 'BIN' && s.info.sym === '/' && s.inputs.every(function (c) { return !c.inline; }); });
      return { id: b.id, kind: 'steps', steps: out, out: last, additive: (b.additive === true || !ratio) && last.f !== 'pct' && last.f !== 'bool' && last.f !== 'date' && last.f !== 'rate' };
    }
    function inputCard(b) {
      var c = cubeOf(base, b), w = without && cubeOf(without, b); if (!c) return { id: b.id, kind: 'none' };
      var g = grid(c, w, fmtOfBlock(b), verIdx(), 9);
      return { id: b.id, kind: 'grid', steps: [], out: g, additive: g.f !== 'pct' && g.f !== 'date' && g.f !== 'rate' && b.additive !== false && b.name !== 'ASM_FX_Rate', say: b.imported ? 'Imported values, one for each cell.' : 'Typed in by a planner. Nothing calculates this block, and everything after it depends on it.' };
    }
    function tableCard(b, T) {
      var tag = item && item.tag, max = 10, rows = T.rows;
      if (rows.length > max) { var first = rows.filter(function (r) { return tag && r.who === tag; }); rows = rows.filter(function (r) { return first.indexOf(r) >= 0; }).concat(rows.filter(function (r) { return first.indexOf(r) < 0; })).slice(0, max); }
      var g = { rows: [], cols: T.head, cells: [], at: new Map(), max: 1, f: 'text', more: T.rows.length - rows.length, label: b.name, dims: ['one row each'], page: '', total: 0, mine: 0, n: T.rows.length, wide: true };
      T.rows.forEach(function (r) { if (T.sum != null) { g.total += +r.cells[T.sum] || 0; if (tag && r.who === tag) g.mine += +r.cells[T.sum] || 0; } });
      rows.forEach(function (r, ri) { var mine = !!tag && r.who === tag; g.rows.push({ key: r.key, label: r.label, mine: mine }); r.cells.forEach(function (v, c) { g.cells.push({ r: ri, c: c, v: v, t: typeof v === 'number' ? v.toLocaleString('en-US') : v, mine: mine ? 1 : 0, key: r.key + ':' + c, text: typeof v !== 'number' }); }); });
      g.sumCol = T.sum; if (T.sum != null) g.tf = 'usd';
      var moves = [], ins = [], pids = []; T.rows.forEach(function (r) { (r.from || []).forEach(function (f) { var p = f.split('/')[0]; if (pids.indexOf(p) < 0) pids.push(p); }); });
      pids.forEach(function (p, q) {
        var pt = D.tables[p]; if (!pt) return; var pc = tableCard(byId[p], Object.assign({}, pt, { rows: pt.rows.map(function (r) { return Object.assign({}, r, { from: [] }); }) })).out; pc.src = p; ins.push(pc);
        rows.forEach(function (r, ri) { (r.from || []).forEach(function (f) { var k = f.split('/'); if (k[0] !== p) return; var pr = pc.rows.findIndex(function (x) { return x.key === k[1]; }); if (pr >= 0) moves.push({ q: q, sr: pr, dr: ri }); }); });
      });
      var st = ins.length ? [{ ins: ins, out: g, moves: moves, rowMoves: true, glyph: { join: 'JOIN', filter: 'WHERE', clean: 'JOIN', land: 'LOAD' }[T.op] || 'LOAD', op: T.op, kind: T.op || 'land', code: T.sql || '', mark: T.mark || '', say: T.say, mine: true }] : [];
      return { id: b.id, kind: st.length ? 'steps' : 'grid', steps: st, out: g, additive: T.sum != null, text: T.sql, say: T.say, table: true };
    }
    /* totals by month, for blocks that only show other blocks */
    function byMonth(S, id) {
      var b = byId[id], c = S && cubeOf(S, b), out = items(TIME).map(function () { return null; }); if (!c) return out;
      var t = c.dims.indexOf(TIME), v = c.dims.indexOf(VER), pv = verIdx();
      for (var i = 0; i < c.size; i++) { if (isB(c.data[i])) continue; var co = c.coords(i); if (v >= 0 && co[v] !== pv) continue; if (t >= 0) out[co[t]] = (out[co[t]] || 0) + c.data[i]; }
      return out;
    }
    function showCard(b, specs) {
      var line = function (S, sp) { if (!sp[2]) return byMonth(S, sp[1]); var a = byMonth(S, sp[2][0]), n = byMonth(S, sp[2][1]); return a.map(function (x, k) { return x == null || !n[k] ? null : x / n[k]; }); };
      var g = { rows: [], cols: items(TIME), cells: [], at: new Map(), max: 1, f: 'num', more: 0, label: b.name, dims: ['Metric', TIME], page: verName(), total: 0, mine: 0, n: 0, rowScale: [] };
      specs.forEach(function (sp, r) {
        var a = line(base, sp), w = without ? line(without, sp) : null, f = fmtOfBlock(byId[sp[1]]), mx = Math.max.apply(null, a.map(function (x) { return Math.abs(x || 0); })) || 1, any = false;
        a.forEach(function (v, c) { var m = w ? truthyNum(v) - truthyNum(w[c]) : 0; if (Math.abs(m) < EPS) m = 0; if (v == null && !m) return; if (m) any = true; g.cells.push({ r: r, c: c, v: v, mine: m, t: short(v, f), f: f, key: r + ':' + c, h: Math.abs(v || 0) / mx, src: sp[1] }); g.n++; });
        g.rows.push({ key: String(r), label: sp[0], mine: any, src: sp[1] });
      });
      return { id: b.id, kind: 'show', steps: [], out: g, additive: false, say: { board: 'The board shows these metrics side by side. It calculates nothing itself.', table: 'The table lines these metrics up on the same months.', frame: 'The frame reads these metrics and draws them.', analysis: 'Claude reads these metrics to write its analysis.', app: 'Another Pigment application reads this metric.' }[b.type] || '' };
    }
    function card(id) {
      if (cards[id]) return cards[id];
      var b = byId[id], c; if (!b) return null;
      if (D.tables[id]) c = tableCard(b, D.tables[id]);
      else if (D.flat && D.flat[id]) c = flatCard(b, D.flat[id]);
      else if (D.show[id]) c = showCard(b, D.show[id]);
      else if (b.type === 'metric') c = b.f ? formulaCard(b) : inputCard(b);
      else c = { id: id, kind: 'none', why: '' };
      return cards[id] = c;
    }
    /* a board of assumptions: one line per rate and item */
    function flatCard(b, ids) {
      var g = { rows: [], cols: [verName()], cells: [], at: new Map(), max: 1, f: 'pct', more: 0, label: b.name, dims: ['Assumption'], page: '', total: 0, mine: 0, n: 0 };
      ids.forEach(function (id) { var x = card(id).out, f = x.f, nm = byId[id].name.replace(/^ASM_|_Rate$/g, '').replace(/_/g, ' '); x.rows.forEach(function (r, k) { var c = x.cells.filter(function (y) { return y.r === k; })[0]; if (!c) return; var R = g.rows.length; g.rows.push({ key: id + r.key, label: nm + ' · ' + r.label, mine: r.mine, src: id }); g.cells.push({ r: R, c: 0, v: c.v, mine: c.mine, t: c.t, f: f, h: 0.4, key: id + r.key, src: id }); g.n++; }); });
      return { id: b.id, kind: 'show', steps: [], out: g, additive: false, say: 'Planners type these rates here. Each one feeds the metric of the same name.' };
    }
    var verName = function () { return base.model.dims[VER] ? items(VER)[verIdx()] : ''; };
    var touched = function (c) { return !!c && !!c.out && c.out.cells.some(function (x) { return x.mine; }); };
    function anyVersion(b) { var c = cubeOf(base, b), w = cubeOf(without, b); if (!c || !w) return false; for (var i = 0; i < c.size; i++) if (Math.abs(truthyNum(c.data[i]) - truthyNum(w.data[i])) > EPS) return true; return false; }

    function setItem(it) { item = it || null; without = it ? session(it) : null; cards = {}; stepsSkip = {}; }
    /* every block the item reaches, in an order that keeps walking along one branch before it starts the next */
    function follow(it, pos) {
      setItem(it); if (!it) return null;
      var hit = B.filter(function (b) { return D.tables[b.id] ? D.tables[b.id].rows.some(function (r) { return r.who === it.tag; }) : b.type === 'metric' ? touched(card(b.id)) || (!it.version && anyVersion(b)) && touched(card(b.id)) : touched(card(b.id)); }).map(function (b) { return b.id; });
      var set = new Set(hit), depsIn = function (id) { return (byId[id].deps || []).filter(function (d) { return set.has(d); }); };
      return { ids: order(hit, depsIn, pos), deps: depsIn, ends: ends(hit, depsIn) };
    }
    function order(ids, depsIn, pos) {
      var done = new Set(), out = [], left = ids.slice(), key = function (id) { var p = pos && pos(id); return p ? p.x * 10 + p.y : 0; };
      while (left.length) {
        var ready = left.filter(function (id) { return depsIn(id).every(function (d) { return done.has(d) || ids.indexOf(d) < 0; }); }); if (!ready.length) ready = [left[0]];
        var last = out[out.length - 1], next = ready.filter(function (id) { return last && depsIn(id).indexOf(last) >= 0; });
        var pick = (next.length ? next : ready).sort(function (a, b) { return key(a) - key(b); })[0];
        out.push(pick); done.add(pick); left.splice(left.indexOf(pick), 1);
      }
      return out;
    }
    function upTo(end, F, pos) { var keep = new Set(), st = [end]; while (st.length) { var x = st.pop(); if (keep.has(x)) continue; keep.add(x); F.deps(x).forEach(function (d) { st.push(d); }); } return order(F.ids.filter(function (id) { return keep.has(id); }), F.deps, pos); }
    function ends(ids, depsIn) { var used = new Set(); ids.forEach(function (id) { depsIn(id).forEach(function (d) { used.add(d); }); }); return ids.filter(function (id) { return !used.has(id) || byId[id].type === 'board'; }); }

    function trace(path) {
      var SYS = { source: 'erp', wtable: 'dw', analysis: 'ai' };
      var out = { v: 1, title: item ? item.label + ', end to end' : 'Trace', unit: 'USD', item: item ? { label: item.label, sub: item.sub, kind: item.kind === 'person' ? 'item' : item.kind === 'req' ? 'row' : 'input' } : null, path: path.slice(),
        nodes: path.map(function (id) {
          var b = byId[id], c = card(id), g = c.out, last = c.steps[c.steps.length - 1], single = c.steps.length === 1;
          var from = {}; if (single) last.moves.forEach(function (m) { var src = last.ins[m.q]; if (!src.src) return; if (last.rowMoves) { g.cells.forEach(function (x) { if (x.r === m.dr) (from[x.key] = from[x.key] || []).push(src.src + '/' + src.rows[m.sr].key + ':0'); }); } else { var d = last.out.cells[m.d]; (from[d.key] = from[d.key] || []).push(src.src + '/' + src.cells[m.s].key); } });
          var tot = c.additive ? g.total : null;
          return { id: id, name: b.name, type: b.type, system: SYS[b.type] || 'epm', grain: g ? g.dims : [], inputs: (b.deps || []).filter(function (d) { return path.indexOf(d) >= 0; }),
            op: { kind: last ? last.kind : c.kind === 'show' ? 'show' : 'land', text: b.f || c.text || '', mark: last ? last.mark : '', say: last ? last.say : c.say || '' },
            rows: g.rows.map(function (r) { return { key: r.key, label: r.label }; }), cols: g.cols.map(function (x, k) { return { key: String(k), label: x }; }),
            cells: g.cells.map(function (x) { var y = { key: x.key, r: x.r, c: x.c, mine: x.mine || 0, from: from[x.key] || [] }; if (typeof x.v === 'number') y.v = x.v; else y.text = String(x.v == null ? '' : x.v); return y; }),
            total: tot, mine: c.additive ? g.mine : null, checks: [] };
        }) };
      var has = new Set(); out.nodes.forEach(function (n) { n.cells.forEach(function (c) { has.add(n.id + '/' + c.key); }); });
      out.nodes.forEach(function (n) { n.cells.forEach(function (c) { c.from = c.from.filter(function (f) { return has.has(f); }); }); });
      return out;
    }
    return { card: card, follow: follow, setItem: setItem, upTo: upTo, trace: trace, item: function () { return item; }, block: function (id) { return byId[id]; }, base: base, error: function (id) { return errors[id]; }, touched: function (id) { return touched(card(id)); } };
  }
  root.TraceCore = { create: create, short: short, full: full };
})(typeof window !== 'undefined' ? window : globalThis);
