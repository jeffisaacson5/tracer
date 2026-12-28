/* Tracer's symbols for data in motion. One vocabulary for every page that animates a model.

   What travels has a shape and a color of its own (FlowMarks.KINDS): rows from a warehouse, list items, numbers, assumptions,
   yes/no tests, something a person typed. What happens on arrival has a small picture (FlowMarks.OPS): rows adding up, a rate being
   looked up, a test letting some values through. Both are read from the blocks and their formulas, so they hold for any model.

   kind(from, to)                       what travels between two blocks
   op(to, froms, byId)                  { op, title, say, weight } for what the target does with it. Weight 3 changes the shape of
                                        the numbers, 2 calculates, 1 only passes them on. Use it to decide what gets attention.
   draw(ctx, kind, x, y, size, o)       a symbol centred on x, y. o: { alpha, label, ring }
   drawOp(ctx, op, x, y, w, h, p, col)  the picture of an operation at moment p, 0 to 1
   el(kind, size)                       a symbol as a canvas element
   card(host, o) / clear()              the arrival card, kept beside a block while the map moves */
(function (root) {
  'use strict';
  var KINDS = {
    rows: { c: '#1F7FA3', n: 'Rows', t: 'Records from a source system or the warehouse' },
    item: { c: '#2F6DB5', n: 'List items', t: 'People, departments, months: what numbers are broken down by' },
    value: { c: '#7345C6', n: 'Numbers', t: 'Calculated values' },
    rate: { c: '#A66A00', n: 'Assumption', t: 'A rate or amount a planner owns' },
    date: { c: '#A66A00', n: 'Date setting', t: 'A switchover or start date' },
    flag: { c: '#2F7D4C', n: 'Yes or no', t: 'A test that is true or false' },
    entry: { c: '#B04F2B', n: 'Typed by a person', t: 'An input entered on a board or frame' },
    view: { c: '#B23A6D', n: 'Shown on a page', t: 'A result on a table, board or frame' },
    ai: { c: '#C15F3C', n: 'Read by Claude', t: 'Numbers Claude reads to write an analysis' },
    share: { c: '#5F594F', n: 'Shared', t: 'Read by another app' },
    change: { c: '#C2410C', n: 'A change', t: 'Something upstream changed, so this recalculates' },
    up: { c: '#0E7A6B', n: 'Went up', t: 'This number rose' },
    down: { c: '#B04F2B', n: 'Went down', t: 'This number fell' },
    same: { c: '#7A7468', n: 'Came out the same', t: 'Recalculated with no difference, so the change stops here' }
  };
  var OPS = {
    load: ['Copied in', 1], clean: ['Joined and cleaned', 2], list: ['Rows become list items', 2], enter: ['Someone types it in', 2],
    sum: ['Added up', 3], count: ['Counted', 3], lookup: ['Rate looked up', 3], spread: ['Spread out', 3], gate: ['Tested', 3], pick: ['One slice picked', 2],
    run: ['Running total', 3], shift: ['Moved in time', 3], add: ['Added together', 2], times: ['Multiplied', 2], divide: ['Divided', 2], compare: ['Compared', 3],
    show: ['Shown on a page', 2], write: ['Claude writes it up', 2], share: ['Shared', 1], calc: ['Calculated', 2]
  };

  /* ---------- reading the model ---------- */
  var OUT = { board: 1, table: 1, frame: 1 };
  function reads(b, id) { return !!b && (b.deps || []).indexOf(id) >= 0; }
  function kind(a, b) {
    if (!a) return 'value'; if (b && b.type === 'analysis') return 'ai'; if (b && b.type === 'app') return 'share';
    if (b && (OUT[a.type] || a.type === 'app') && !reads(b, a.id) && b.type === 'metric') return 'entry';
    if (a.type === 'source' || a.type === 'wtable' || a.type === 'transaction') return 'rows';
    if (a.type === 'dimension') return 'item';
    if (OUT[a.type] || (b && OUT[b.type])) return 'view';
    if (/^date/i.test(a.dt || '')) return 'date'; if (/^bool/i.test(a.dt || '')) return 'flag';
    if (a.input || a.imported) return 'rate';
    return 'value';
  }
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var list = function (l) { return l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; };
  var minus = function (a, b) { return (a || []).filter(function (x) { return (b || []).indexOf(x) < 0; }); };
  /* the modifiers that act on one source: right after its name, or after the brackets around it */
  function chain(f, name) {
    var m = new RegExp("(^|[^\\w'])'?" + esc(name) + "'?(?![\\w])").exec(f); if (!m) return null;
    var i = m.index + m[0].length, out = '', open = 0;
    for (; i < f.length; i++) {
      if (/\s/.test(f[i])) continue;
      var prop = /^\.\s*('[^']*'|\w+)/.exec(f.slice(i)); if (prop) { i += prop[0].length - 1; continue; }
      if (f[i] === '[') { var j = f.indexOf(']', i); if (j < 0) break; out += f.slice(i, j + 1); i = j; continue; }
      break;
    }
    if (out) return out;
    /* nothing of its own: look for a modifier on an enclosing bracket */
    for (; i < f.length; i++) { if (f[i] === '(') open++; else if (f[i] === ')') { if (open) open--; else { var g = /^\)\s*((\[[^\]]*\]\s*)+)/.exec(f.slice(i)); if (g) return g[1]; } } }
    return '';
  }
  function make(op, say, title) { return { op: op, title: title || OPS[op][0], say: say || '', weight: OPS[op][1] }; }
  /* is this name used inside the brackets of a function, such as CUMULATE( ... )? */
  function inside(f, fn, name) { var re = new RegExp('\\b' + fn + '\\s*\\(', 'gi'), m; while ((m = re.exec(f))) { var i = m.index + m[0].length, d = 1, j = i; for (; j < f.length && d; j++) d += f[j] === '(' ? 1 : f[j] === ')' ? -1 : 0; if (f.slice(i, j).indexOf(name) >= 0) return true; } return false; }
  function branches(f) { var m = /\bIF\s*\(/i.exec(f), n = 1, d = 1; if (!m) return 0; for (var i = m.index + m[0].length; i < f.length && d; i++) { if (/[([]/.test(f[i])) d++; else if (/[)\]]/.test(f[i])) d--; else if (f[i] === ',' && d === 1) n++; } return n; }
  function gate(b, f, k) {
    var bd = b.dims || []; if (/^bool/i.test(b.dt || '')) return make('gate', bd.length ? 'Every ' + bd.join(' in every ') + ' is checked: true, or blank.' : 'True, or blank.');
    return branches(f) > 2 ? make('gate', 'A test picks which value each cell takes.', 'A test chooses') : make('gate', 'Values pass only where the test is true.');
  }
  /* what the formula of b does with one source */
  function opFrom(b, a, froms) {
    var f = String(b.f || '').replace(/\/\/[^\n]*/g, ''), k = kind(a, b), bd = b.dims || [], lost = minus(a.dims, bd), gain = minus(bd, a.dims), to = list((gain.length ? gain : bd).slice(0, 3)) || 'one number', m;
    var agg = /BY\s+(SUM|AVG|AVERAGE|MIN|MAX|COUNT)/i.exec(f);
    if (a.type === 'dimension') {
      if (/^bool/i.test(b.dt || '')) return gate(b, f, k);
      m = new RegExp("BY[^\\]]*'?" + esc(a.name) + "'?\\.('[^']+'|\\w+)", 'i').exec(f);
      if (m) return agg ? make('sum', a.name + ' rolls up into ' + (list(minus(bd, ['Month', 'Version', a.name]).slice(0, 3)) || 'a total') + '.') : make('lookup', 'Each ' + a.name + ' gets the value for its ' + m[1].replace(/'/g, '') + '.');
    }
    var ch = a.name ? chain(f, a.name) : null;
    if (ch) {
      if (/SHIFT\s*\(/i.test(ch) || /SELECT\s*:\s*\w+\s*[-+]\s*\d/i.test(ch)) return make('shift', 'Each value lands in a different month.');
      if (/BY\s+COUNT/i.test(ch)) return make('count', 'Counts the rows for each ' + to + '.');
      if ((m = /BY(\s+\w+)?\s*:/i.exec(ch))) {
        var how = (m[1] || '').trim().toUpperCase(), rows = a.type === 'transaction';
        /* BY CONSTANT copies a value across, it never adds up */
        if (how !== 'CONSTANT' && (rows || how || (lost.length && !a.input && !a.imported))) return make('sum', (/^AV/.test(how) ? (rows ? 'Rows are' : list(lost) + ' is') + ' averaged for each ' : (lost.length && !rows ? list(lost) + (lost.length > 1 ? ' roll' : ' rolls') : 'Rows roll') + ' up into ') + to + '.', { AVG: 'Averaged', AVERAGE: 'Averaged', MIN: 'Smallest kept', MAX: 'Largest kept' }[how]);
        m = /\.\s*('[^']+'|\w+)\s*\]/.exec(ch.slice(m.index)); return make('lookup', 'Each ' + (bd[0] || 'cell') + ' gets the value for its ' + (m ? m[1].replace(/'/g, '') : (a.dims || ['match'])[0]) + '.');
      }
      if (/REMOVE/i.test(ch) && !inside(f, 'CUMULATE', a.name)) return make('sum', (list(lost) || 'One dimension') + (lost.length > 1 ? ' are added up and drop away.' : ' is added up and drops away.'));
      if (/\bADD\b/i.test(ch)) return make('spread', 'The same value is given to every ' + (list(gain) || 'new item') + '.');
    }
    if (inside(f, 'SHIFT', a.name)) return make('shift', 'This sets how many months the values move.');
    if (inside(f, 'CUMULATE', a.name) || /\bPREVIOUS\s*\(/i.test(f)) return make('run', 'Each month starts from the month before.');
    if (/SELECT\s*:\s*\w+\s*-\s*1\b/i.test(f)) return make('shift', 'It reads the month before as well.', 'Looks back a month');
    if (/\bIF\s*\(/i.test(f)) return gate(b, f, k);
    var bare = f.replace(/\[[^\]]*\]/g, '').replace(/'[^']*'|"[^"]*"/g, function (q) { return q.replace(/[-+*/]/g, ' '); }), parts = bare.split(a.name || '\u0000').length - 1;
    if (ch && /SELECT|FILTER|EXCLUDE/i.test(ch)) return parts > 1 && /-/.test(bare) ? make('compare', 'One version minus another. What is left is the difference.') : make('pick', 'Only the chosen slice goes on.');
    if (/\/(?!\s*\d)/.test(bare)) return make('divide', 'One number per unit of the other, cell by cell.');
    if (/\*/.test(bare)) return make('times', 'Matching cells are multiplied.');
    if (/\//.test(bare)) return make('divide', 'Split evenly, cell by cell.');
    if (/[+]/.test(bare)) return make('add', 'Matching cells are added.'); if (/-/.test(bare)) return make('compare', 'One minus the other. What is left is the difference.');
    var wide = minus(bd, [].concat.apply([], froms.map(function (x) { return x.dims || []; }))); return wide.length ? make('spread', 'Given to every ' + list(wide) + '.') : make('calc');
  }
  /* froms[0] is the block the animation came from; the rest are the target's other sources. The most telling step wins. */
  function op(b, froms, byId) {
    froms = [].concat(froms || []).filter(Boolean); var a = froms[0] || {};
    if (!b) return make('calc');
    if (b.type === 'analysis') return make('write', 'Claude reads the result and drafts the explanation.');
    if (b.type === 'app') return make('share', 'Another app reads the same block, so there is one version of it.');
    if (OUT[b.type]) return b.type === 'table' ? make('show', 'Lines up its metrics side by side.', 'Set side by side') : make('show', 'People read the result here.');
    if (kind(a, b) === 'entry') return make('enter', 'Saved as it is typed. Everything that reads it recalculates.');
    if (b.type === 'dimension') return make('list', 'Each row becomes one item that numbers can be broken down by.');
    if (b.type === 'wtable') return a.type === 'wtable' ? make('clean', 'Rows are matched up, tidied and given one format.') : make('load', 'The same rows, copied as they are.');
    if (b.type === 'transaction') return make('load', 'The same rows, loaded into Pigment.');
    if (!b.f) return b.input ? make('enter', 'A planner owns this number.') : make('load', 'Loaded as it is.');
    if (byId) (b.deps || []).forEach(function (d) { if (byId[d] && froms.indexOf(byId[d]) < 0) froms.push(byId[d]); });
    var best = null; froms.forEach(function (x, i) { if (i && x.type === 'dimension') return; var o = opFrom(b, x, froms); if (!best || o.weight > best.weight) best = o; }); return best || make('calc');
  }
  /* what the symbol carries, in the model's own words */
  function carries(a, b) { if (!a) return ''; if (a.rows || a.items) return String(a.rows || a.items).split(' · ')[0]; if (a.type === 'metric' && (a.dims || []).length) return a.dims.length > 3 ? a.dims.slice(0, 2).join(' × ') + ' +' + (a.dims.length - 2) : a.dims.join(' × '); return ''; }

  /* ---------- drawing ---------- */
  var FONT = 'Inter,-apple-system,"Segoe UI",system-ui,sans-serif';
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else c.rect(x, y, w, h); }
  function poly(c, p) { c.beginPath(); p.forEach(function (q, i) { c[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); c.closePath(); }
  /* silhouettes on a 20 by 20 box around 0,0. Each differs in outline, so they read without color too. */
  var SHAPE = {
    rows: function (c, on) { [-6.6, -1.9, 2.8].forEach(function (y, i) { rr(c, -9 + (i === 1 ? 1.6 : 0), y, 18 - (i === 1 ? 1.6 : 0), 3.8, 1.4); on(); }); },
    item: function (c, on, w) { poly(c, [[-9, 0], [-4.4, -6.4], [8.6, -6.4], [8.6, 6.4], [-4.4, 6.4]]); on(); w(function () { c.beginPath(); c.arc(-3.6, 0, 1.7, 0, 7); c.fill(); c.fillRect(.4, -2.6, 5.6, 1.7); c.fillRect(.4, .9, 4, 1.7); }); },
    value: function (c, on, w) { rr(c, -8, -8, 16, 16, 3); on(); w(function () { c.fillRect(-5, -5, 4.2, 4.2); c.fillRect(.8, .8, 4.2, 4.2); c.globalAlpha *= .5; c.fillRect(.8, -5, 4.2, 4.2); c.fillRect(-5, .8, 4.2, 4.2); }); },
    rate: function (c, on, w) { poly(c, [[0, -10], [10, 0], [0, 10], [-10, 0]]); on(); w(function () { c.lineWidth = 1.6; c.beginPath(); c.moveTo(3, -3.6); c.lineTo(-3, 3.6); c.stroke(); c.beginPath(); c.arc(-2.8, -2.4, 1.6, 0, 7); c.arc(2.8, 2.4, 1.6, 0, 7); c.fill(); }); },
    date: function (c, on, w) { rr(c, -8, -7, 16, 15, 2.5); on(); c.fillRect(-5, -9.5, 2.4, 4); c.fillRect(2.6, -9.5, 2.4, 4); w(function () { c.fillRect(-5.6, -3, 11.2, 1.5); c.fillRect(1.4, 1.4, 3.8, 3.8); }); },
    flag: function (c, on, w) { c.beginPath(); c.arc(0, 0, 8.6, 0, 7); on(); w(function () { c.lineWidth = 2.4; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(-4, .4); c.lineTo(-1.2, 3.2); c.lineTo(4.2, -3); c.stroke(); }); },
    entry: function (c, on, w) { c.save(); c.rotate(Math.PI / 4); poly(c, [[-3.2, -10], [3.2, -10], [3.2, 5], [0, 10.5], [-3.2, 5]]); on(); w(function () { c.fillRect(-3.2, -6.6, 6.4, 1.5); }); c.restore(); },
    view: function (c, on, w) { rr(c, -10, -7.5, 20, 15, 2.5); on(); w(function () { c.fillRect(-6, 0, 3, 4.4); c.fillRect(-1.5, -2.4, 3, 6.8); c.fillRect(3, -4.4, 3, 8.8); }); },
    ai: function (c, on) { c.beginPath(); for (var i = 0; i < 8; i++) { var r = i % 2 ? 3.4 : 10.5, a = i * Math.PI / 4 - Math.PI / 2; c[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); } c.closePath(); on(); },
    share: function (c, on, w) { poly(c, [[-5, -8.6], [5, -8.6], [10, 0], [5, 8.6], [-5, 8.6], [-10, 0]]); on(); w(function () { c.lineWidth = 2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(-4, 0); c.lineTo(4, 0); c.moveTo(1, -3); c.lineTo(4, 0); c.lineTo(1, 3); c.stroke(); }); },
    up: function (c, on) { poly(c, [[0, -9], [10, 7.5], [-10, 7.5]]); on(); },
    down: function (c, on) { poly(c, [[0, 9], [10, -7.5], [-10, -7.5]]); on(); },
    same: function (c, on, w) { poly(c, [[-4, -9.4], [4, -9.4], [9.4, -4], [9.4, 4], [4, 9.4], [-4, 9.4], [-9.4, 4], [-9.4, -4]]); on(); w(function () { c.fillRect(-5, -3.4, 10, 2.3); c.fillRect(-5, 1.1, 10, 2.3); }); },
    change: function (c, on, w) { poly(c, [[0, -9.5], [10, 8], [-10, 8]]); on(); w(function () { poly(c, [[0, -2.6], [4.4, 4.8], [-4.4, 4.8]]); c.fill(); }); }
  };
  function draw(c, k, x, y, size, o) {
    o = o || {}; var K = KINDS[k] || KINDS.value, s = size / 20, col = o.color || K.c, a = o.alpha == null ? 1 : o.alpha; if (a <= 0 || size < 1) return;
    c.save(); c.translate(x, y); c.globalAlpha = a; c.lineJoin = 'round';
    if (o.ring) { c.beginPath(); c.arc(0, 0, size * .78, 0, 7); c.fillStyle = o.ring; c.globalAlpha = a * .2; c.fill(); c.globalAlpha = a; c.lineWidth = Math.max(1.2, size * .07); c.strokeStyle = o.ring; c.stroke(); }
    c.scale(s, s);
    /* a pale rim first, so a symbol stays clear of lines and cards it passes over */
    if (size >= 9) { c.strokeStyle = '#FFFDF9'; c.lineWidth = 3.2; SHAPE[k in SHAPE ? k : 'value'](c, function () { c.stroke(); }, function () {}); }
    c.fillStyle = col; SHAPE[k in SHAPE ? k : 'value'](c, function () { c.fill(); }, function (f) { if (size < 9) return; c.save(); c.fillStyle = c.strokeStyle = '#FFFDF9'; f(); c.restore(); });
    c.restore();
    if (o.label) {
      c.save(); c.globalAlpha = a; c.font = '600 11.5px ' + FONT; var w = c.measureText(o.label).width + 12, lx = x - w / 2, ly = y - size * .78 - 21;
      rr(c, lx, ly, w, 18, 5); c.fillStyle = '#FFFDF9'; c.fill(); c.lineWidth = 1; c.strokeStyle = col; c.stroke(); c.fillStyle = '#1F1E1D'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(o.label, lx + 6, ly + 9.5); c.restore();
    }
  }

  /* ---------- operations as pictures ---------- */
  var cl = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; }, seg = function (p, a, b) { var t = cl((p - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = function (a, b, t) { return a + (b - a) * t; };
  var GREY = '#B9B0A0', INK = '#1F1E1D', PALE = '#E8E1D4';
  /* each picture is drawn on a 160 by 60 stage */
  var PIC = {
    load: function (g, p, c) { g.box(98, 6, 48, 48); for (var i = 0; i < 4; i++) { var t = seg(p, i * .16, i * .16 + .35); g.cell(mix(8, 103, t), 11 + i * 11, 38, 7, c, 1); } },
    clean: function (g, p, c) { var w = [30, 44, 22, 38], t = seg(p, .15, .6); for (var i = 0; i < 4; i++) { g.cell(mix(10 + (i * 13) % 17, 56, t), mix(8 + i * 12 + (i % 2 ? 3 : -2), 9 + i * 11, t), mix(w[i], 48, t), 7, t > .5 ? c : GREY, 1); if (t > .9) g.tick(114, 12.5 + i * 11, seg(p, .62 + i * .07, .74 + i * .07)); } },
    list: function (g, p, c) { for (var i = 0; i < 3; i++) { var t = seg(p, .1 + i * .18, .5 + i * .18), y = 12 + i * 18; g.cell(10, y - 4, 46, 8, GREY, 1 - t * .6); if (t > 0) g.mark('item', mix(44, 116, t), y, 14 + 5 * t, cl(t * 2)); } },
    enter: function (g, p, c) { g.box(50, 14, 60, 32); var n = Math.floor(seg(p, .15, .5) * 2.99), on = p > .85 || (p * 8) % 1 < .5; g.text('12'.slice(0, n), 60, 30, 18, INK, 'left'); if (on && p < .85) g.rect(62 + n * 11, 20, 1.6, 20, INK); if (p > .6) g.ring(80, 30, 30 + 22 * seg(p, .6, 1), c, 1 - seg(p, .6, 1)); g.mark('entry', mix(150, 118, seg(p, 0, .15)), 40, 18, 1 - seg(p, .6, .75)); },
    sum: function (g, p, c) { var hs = [10, 8, 13, 7, 10], y = 54, x = 120; for (var i = 0; i < 5; i++) { var t = seg(p, .1 + i * .1, .42 + i * .1), h = hs[i]; y -= h; g.cell(mix(10 + i * 14, x, t), mix(54 - h, y, t), mix(11, 24, t), h - 1, c, .55 + .45 * t); } g.brace(114, 6, 54, seg(p, .82, .95)); },
    count: function (g, p, c) { var n = 0; for (var i = 0; i < 4; i++) { var t = seg(p, .1 + i * .17, .2 + i * .17); g.cell(12, 8 + i * 12, 52, 8, t > .5 ? c : GREY, 1); if (t > .5) n++; } g.arrow(74, 30, 98, 30, 1); g.text(String(n), 122, 31, 28, c, 'center'); },
    lookup: function (g, p) { var col = ['#2F6DB5', '#2F7D4C', '#B23A6D'], rate = ['15%', '20%', '25%'], ord = [1, 0, 2]; for (var i = 0; i < 3; i++) { var y = 11 + i * 19, j = ord[i], yj = 11 + ord[i] * 19, t = seg(p, .14 + i * .2, .4 + i * .2); g.dot(14, y, 5, col[j]); g.box(24, y - 7, 44, 14); g.dot(112, 11 + i * 19, 5, col[i]); g.text(rate[i], 124, y + .5, 11.5, INK, 'left'); if (t > 0) { if (t < 1) g.line(108, yj, 70, y, col[j], .5); g.pill(rate[j], mix(136, 46, t), mix(yj, y, t), col[j]); } } },
    spread: function (g, p, c) { g.cell(10, 21, 18, 18, c, 1); for (var i = 0; i < 6; i++) { var t = seg(p, .1 + i * .09, .4 + i * .09), x = 46 + i * 18; g.box(x, 21, 16, 18); if (t > 0) g.cell(mix(11, x, t), 21, 16, 18, c, t < 1 ? .7 : .85); } },
    gate: function (g, p) { var ok = [1, 0, 1, 1, 0]; g.rect(78, 4, 3, 52, GREY); for (var i = 0; i < 5; i++) { var t = seg(p, i * .11, .4 + i * .11), y = 8 + i * 11, x = ok[i] ? mix(12, 122, t) : mix(12, 62, Math.min(1, t * 1.6)); g.cell(x, y - 4, 22, 8, ok[i] ? (x > 70 ? KINDS.flag.c : GREY) : GREY, ok[i] ? 1 : 1 - .65 * seg(p, .5, .8)); if (!ok[i] && p > .5) g.cross(100, y, seg(p, .5, .65)); else if (ok[i] && t >= 1) g.tick(152, y, 1); } },
    pick: function (g, p, c) { var t = seg(p, .1, .5), sl = mix(0, 3, t), out = seg(p, .6, .85); for (var i = 0; i < 5; i++) for (var j = 0; j < 3; j++) { var hit = i === 3; g.cell(8 + i * 17 + (hit ? out * 74 : 0), 8 + j * 15, 14, 12, hit && t > .95 ? c : GREY, hit ? 1 : 1 - .5 * out); } if (out < .05) g.frame(6 + sl * 17, 5, 18, 48, c); },
    run: function (g, p, c) { var v = [9, 7, 10, 6, 9, 8], base = 0; for (var i = 0; i < 6; i++) { var t = seg(p, .06 + i * .13, .18 + i * .13), x = 14 + i * 23; if (t > 0) { g.cell(x, 56 - base, 18, base, c, .38 * t); g.cell(x, 56 - base - v[i] * t, 18, v[i] * t, c, 1); } base += v[i]; } },
    shift: function (g, p, c) { var t = seg(p, .25, .7); for (var i = 0; i < 6; i++) g.box(14 + i * 22, 20, 20, 20); for (i = 0; i < 5; i++) g.cell(14 + (i + t) * 22, 20, 20, 20, c, .35 + i * .15); if (t > 0) g.arrow(18, 50, 18 + 22 * t + 12, 50, 1); },
    add: function (g, p, c) { var t = seg(p, .25, .65); g.cell(mix(20, 72, t), mix(24, 34, t), 26, 18, c, .55); g.cell(mix(100, 72, t), mix(24, 20, t), 26, 14, c, 1); if (t < .5) g.text('+', 73, 32, 20, INK, 'center', 1 - t * 2); if (t >= 1) g.ring(85, 36, 24 + 8 * seg(p, .68, 1), c, 1 - seg(p, .68, 1)); },
    times: function (g, p, c) { bin(g, p, c, '×'); }, divide: function (g, p, c) { bin(g, p, c, '÷'); }, calc: function (g, p, c) { bin(g, p, c, '='); },
    compare: function (g, p, c) { var t = seg(p, .05, .4), d = seg(p, .5, .8); g.cell(38, 56 - 46 * t, 26, 46 * t, GREY, 1); g.cell(78, 56 - 30 * t, 26, 30 * t, c, .75); if (d > 0) { g.dash(38, 10, 134, 10); g.dash(78, 26, 134, 26); g.cell(120, 10, 12, 16 * d, '#C0392B', 1); } },
    show: function (g, p, c) { g.box(34, 4, 92, 52); [18, 28, 23, 36].forEach(function (h, i) { var t = seg(p, .12 + i * .13, .42 + i * .13); g.cell(44 + i * 19, 51 - h * t, 14, h * t, c, i === 3 ? 1 : .55); }); },
    write: function (g, p, c) { g.mark('ai', 24, 30, 24 + 3 * Math.sin(p * 12), 1); [70, 84, 58].forEach(function (w, i) { g.cell(52, 12 + i * 15, w * seg(p, .12 + i * .24, .36 + i * .24), 6, INK, .75); }); },
    share: function (g, p, c) { g.box(12, 10, 46, 40); g.box(102, 10, 46, 40); g.cell(23, 20, 24, 20, c, 1); var t = seg(p, .2, .7); g.cell(mix(23, 113, t), 20, 24, 20, c, t > 0 ? .75 : 0); }
  };
  function bin(g, p, c, s) { var t = seg(p, .3, .65); g.cell(mix(16, 66, t), 20, 28, 20, c, .5 * (1 - t) + .1); g.cell(mix(100, 66, t), 20, 28, 20, KINDS.rate.c, 1 - t); g.text(s, 72, 31, 19, INK, 'center', 1 - t * 1.6); if (t > .5) g.cell(66 - 4 * (t - .5), 20 - 4 * (t - .5), 28 + 8 * (t - .5), 20 + 8 * (t - .5), c, (t - .5) * 2); if (t >= 1) g.ring(80, 30, 22 + 10 * seg(p, .68, 1), c, 1 - seg(p, .68, 1)); }
  function kit(c) {
    var A = c.globalAlpha, f = function (a) { c.globalAlpha = A * cl(a == null ? 1 : a); };
    return {
      rect: function (x, y, w, h, col) { f(1); c.fillStyle = col; c.fillRect(x, y, w, h); }, cell: function (x, y, w, h, col, a) { if (w < .3 || h < .3) return; f(a); c.fillStyle = col; rr(c, x, y, w, h, 2); c.fill(); },
      box: function (x, y, w, h) { f(1); c.fillStyle = '#FFFDF9'; rr(c, x, y, w, h, 3); c.fill(); c.lineWidth = 1; c.strokeStyle = GREY; c.stroke(); }, frame: function (x, y, w, h, col) { f(1); c.lineWidth = 2; c.strokeStyle = col; rr(c, x, y, w, h, 3); c.stroke(); },
      dot: function (x, y, r, col) { f(1); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }, ring: function (x, y, r, col, a) { f(a); c.lineWidth = 2; c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); },
      line: function (x, y, X, Y, col, a) { f(a); c.lineWidth = 1.4; c.strokeStyle = col; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); }, dash: function (x, y, X, Y) { f(.8); c.lineWidth = 1; c.strokeStyle = INK; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); c.setLineDash([]); },
      arrow: function (x, y, X, Y, a) { f(a); c.lineWidth = 1.8; c.strokeStyle = INK; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.moveTo(X - 5, Y - 4); c.lineTo(X, Y); c.lineTo(X - 5, Y + 4); c.stroke(); },
      brace: function (x, y, Y, a) { f(a); c.lineWidth = 1.6; c.strokeStyle = INK; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y); c.lineTo(x - 5, Y); c.lineTo(x, Y); c.stroke(); },
      tick: function (x, y, a) { f(a); c.lineWidth = 2; c.strokeStyle = KINDS.flag.c; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x - 1, y + 3); c.lineTo(x + 4, y - 3); c.stroke(); }, cross: function (x, y, a) { f(a); c.lineWidth = 2; c.strokeStyle = KINDS.change.c; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 3, y - 3); c.lineTo(x + 3, y + 3); c.moveTo(x + 3, y - 3); c.lineTo(x - 3, y + 3); c.stroke(); },
      text: function (t, x, y, px, col, al, a) { f(a); c.fillStyle = col; c.font = '650 ' + px + 'px ' + FONT; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(t, x, y); }, pill: function (t, x, y, col) { f(1); c.fillStyle = col; rr(c, x - 15, y - 7, 30, 14, 4); c.fill(); c.fillStyle = '#FFFDF9'; c.font = '650 10.5px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y + .5); },
      mark: function (k, x, y, s, a) { f(1); draw(c, k, x, y, s, { alpha: A * cl(a) }); }
    };
  }
  /* a calculation makes numbers, whatever went into it, so it takes their color */
  function opColor(op, k) { return (KINDS[op === 'gate' ? 'flag' : /^(rate|date|item)$/.test(k) && !/^(list|enter)$/.test(op) ? 'value' : k] || KINDS.value).c; }
  function drawOp(c, op, x, y, w, h, p, col) { var s = Math.min(w / 160, h / 60); c.save(); c.translate(x + (w - 160 * s) / 2, y + (h - 60 * s) / 2); c.scale(s, s); (PIC[op] || PIC.calc)(kit(c), cl(p), col || KINDS.value.c); c.restore(); }

  /* ---------- page elements ---------- */
  var RM = function () { return root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  function canvas(w, h) { var d = Math.min(2, root.devicePixelRatio || 1) * 1.5, c = document.createElement('canvas'); c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = w + 'px'; c.style.height = h + 'px'; c.setAttribute('aria-hidden', 'true'); c.g = c.getContext('2d'); c.g.scale(d, d); c.w = w; c.h = h; return c; }
  function el(k, size, label) { var lw = 0; if (label) { var m = canvas(1, 1).g; m.font = '600 11.5px ' + FONT; lw = m.measureText(label).width + 18; } var w = Math.max(size * 1.7, lw), h = size * 1.7, up = label ? 22 : 0, c = canvas(w, h + up); draw(c.g, k, w / 2, up + h / 2, size, { label: label }); c.mid = w / 2; c.midY = up + h / 2; return c; }
  var CSS = '.fm-card{position:absolute;left:0;top:0;z-index:9;width:236px;box-sizing:border-box;background:var(--surface,#FDFBF7);color:var(--fg,#1F1E1D);border:1px solid var(--border-2,#DCD4C5);border-radius:10px;box-shadow:0 10px 28px -12px rgba(61,48,32,.4);padding:9px 11px 10px;font:12.5px/1.4 Inter,system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .22s}.fm-card.show{opacity:1}.fm-card b{display:block;font-weight:650;font-size:13.5px;line-height:1.3}.fm-card span{display:block;color:var(--fg-2,#5F594F);text-wrap:pretty}.fm-card canvas{display:block;margin:7px auto 6px}.fm-card.small{width:auto;max-width:236px;padding:6px 10px}.fm-card.w3{border:2px solid var(--fmc)}.fm-card.w3 b{color:var(--fmc)}.fm-card::after{content:"";position:absolute;left:var(--tip,50%);width:10px;height:10px;margin-left:-5px;background:inherit;border:inherit;transform:rotate(45deg);clip-path:polygon(100% 0,100% 100%,0 100%);bottom:-6px}.fm-card.below::after{bottom:auto;top:-6px;clip-path:polygon(0 0,100% 0,0 100%)}@media(max-width:720px){.fm-card{width:208px}}';
  var cur = null;
  function clear() { if (!cur) return; cancelAnimationFrame(cur.raf); cur.el.remove(); cur = null; }
  /* o: { op (from op()), kind, at() -> the block's rectangle on screen, area() -> the free rectangle on screen, still } */
  function card(host, o) {
    clear(); if (!document.getElementById('fm-css')) { var s = document.createElement('style'); s.id = 'fm-css'; s.textContent = CSS; document.head.appendChild(s); }
    var O = o.op, col = opColor(O.op, o.kind), big = O.weight > 1, d = document.createElement('div'), pic = big ? canvas(O.weight > 2 ? 200 : 160, O.weight > 2 ? 75 : 60) : null;
    d.className = 'fm-card w' + O.weight + (big ? '' : ' small'); d.style.setProperty('--fmc', col); d.setAttribute('role', 'status');
    var b = document.createElement('b'), t = document.createElement('span'); b.textContent = O.title; t.textContent = O.say; d.appendChild(b); if (pic) d.appendChild(pic); d.appendChild(t); host.appendChild(d);
    var me = cur = { el: d, raf: 0 }, t0 = performance.now(), LOOP = O.weight > 2 ? 3000 : 2300, REST = 1500, still = RM(), side = 0;
    (function step(now) {
      if (cur !== me) return; var r = o.at(), a = o.area();
      if (r && a && r.width) {
        var hb = host.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight, x = Math.max(a.left + 6, Math.min(a.right - w - 6, r.left + r.width / 2 - w / 2)), up = r.top - h - 13, dn = r.bottom + 13;
        if (!side) side = 1; if (side === 1 && up < a.top + 2 && dn + h < a.bottom) side = 2; else if (side === 2 && dn + h > a.bottom && up > a.top) side = 1;
        var y = Math.max(a.top + 2, Math.min(a.bottom - h - 2, side === 2 ? dn : up)); d.classList.toggle('below', side === 2);
        d.style.transform = 'translate(' + (x - hb.left).toFixed(1) + 'px,' + (y - hb.top).toFixed(1) + 'px)'; d.style.setProperty('--tip', Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x)).toFixed(0) + 'px'); d.classList.add('show');
      }
      if (pic) { pic.g.clearRect(0, 0, pic.w, pic.h); drawOp(pic.g, O.op, 0, 0, pic.w, pic.h, still ? 1 : Math.min(1, ((now - t0) % (LOOP + REST)) / LOOP), col); }
      me.raf = requestAnimationFrame(step);
    })(t0);
    return d;
  }
  /* the key: only the symbols in use */
  function key(kinds) { var d = document.createElement('div'); d.className = 'fm-key'; kinds.forEach(function (k) { var s = document.createElement('span'); s.title = KINDS[k].t; s.appendChild(el(k, 13)); s.appendChild(document.createTextNode(KINDS[k].n)); d.appendChild(s); }); return d; }
  var API = { KINDS: KINDS, OPS: OPS, kind: kind, op: op, carries: carries, draw: draw, drawOp: drawOp, opFrom: opFrom, opColor: opColor, el: el, card: card, clear: clear, key: key, chain: chain };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.FlowMarks = API;
})(typeof window !== 'undefined' ? window : this);
