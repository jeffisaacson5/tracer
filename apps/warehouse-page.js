/* The Warehouse page. Data work lives in warehouse-core.js and tieout-core.js; this file draws and animates it.
   Every value from a file, a paste or Pigment goes in through esc() or textContent. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, W = window.Warehouse, T = window.TieOut, S = window.WAREHOUSE_SAMPLE;
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n0(v, d) { return v == null ? '' : v.toLocaleString('en-US', { maximumFractionDigits: d == null ? 4 : d }); }
  function money(v) { return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 }); }
  function signed(v) { return Math.abs(v) < 0.5 ? '$0' : (v > 0 ? '+' : '') + money(v); }
  function press(box, attr, val) { box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[attr] === val); }); }
  function copy(btn, text) { var was = btn.textContent; function say(t) { btn.textContent = t; setTimeout(function () { btn.textContent = was; }, 1600); } try { navigator.clipboard.writeText(text).then(function () { say('Copied'); }, function () { say('Select and copy it by hand'); }); } catch (e) { say('Select and copy it by hand'); } }
  var platform = 'snowflake', PN = { snowflake: 'Snowflake', databricks: 'Databricks' };

  /* ---------- tables that can move ---------- */
  /* view: {kind:'rows', title, sub, side, cols:[{t,num}], rows:[{k,v:[],cls,from:[],lab}]} or {kind:'grid', title, corner, rh, ch, cells:[{k,r,c,v,cls,from}]} */
  function sheet(v) {
    var h = '<h3>' + esc(v.title) + (v.sub ? '<small>' + esc(v.sub) + '</small>' : '') + '</h3>', n;
    if (v.kind === 'rows') {
      n = v.cols.length;
      h += '<div class="vt" style="grid-template-columns:repeat(' + n + ',auto)"><div class="hd">' + v.cols.map(function (c) { return '<span class="' + (c.num ? 'num' : '') + '">' + esc(c.t) + '</span>'; }).join('') + '</div>' +
        v.rows.map(function (r) { return '<div class="' + (r.cls || '') + '" data-k="' + esc(r.k) + '">' + r.v.map(function (x, i) { return '<span class="' + (v.cols[i].num ? 'num' : '') + '">' + (x == null ? '<em style="opacity:.6">null</em>' : esc(typeof x === 'number' ? n0(x) : x)) + '</span>'; }).join('') + '</div>'; }).join('') + '</div>';
    } else {
      n = v.ch.length + 1; var at = {}; v.cells.forEach(function (c) { at[c.r + '|' + c.c] = c; });
      h += '<div class="vt pg" style="grid-template-columns:repeat(' + n + ',auto)"><div class="hd"><span>' + esc(v.corner || '') + '</span>' + v.ch.map(function (c) { return '<span class="num">' + esc(c) + '</span>'; }).join('') + '</div>' +
        v.rh.map(function (r, i) { return '<div><span class="rh">' + esc(r) + '</span>' + v.ch.map(function (_, j) { var c = at[i + '|' + j]; return '<span class="num cell ' + (c ? c.cls || '' : '') + (!c || c.v == null ? ' blank' : '') + '"' + (c ? ' data-k="' + esc(c.k) + '"' : '') + '>' + (c && c.v != null ? esc(n0(c.v)) : '') + '</span>'; }).join('') + '</div>'; }).join('') + '</div>';
    }
    return '<div class="sheet' + (v.side ? ' side' : '') + '">' + h + '</div>';
  }
  function paint(box, views) { box.innerHTML = views.map(sheet).join(''); }
  function rects(host, box) {
    var o = host.getBoundingClientRect(), out = {};
    box.querySelectorAll('[data-k]').forEach(function (e) { var a = e.firstElementChild ? e.firstElementChild.getBoundingClientRect() : e.getBoundingClientRect(), b = e.lastElementChild && e.firstElementChild ? e.lastElementChild.getBoundingClientRect() : a; out[e.dataset.k] = { x: a.left - o.left, y: a.top - o.top, w: Math.max(30, b.right - a.left), h: a.height, el: e }; });
    return out;
  }
  function parts(e) { return e.firstElementChild ? [].slice.call(e.children) : [e]; }
  /* every row or cell flies from its parents to where it lands; rows with no child fall away */
  var runId = 0;
  function morph(host, box, before, after, done) {
    var me = ++runId, old = rects(host, box); host.querySelectorAll('.ghost').forEach(function (g) { g.remove(); });
    paint(box, after);
    if (RM || !before) { if (done) done(); return; }
    var now = rects(host, box), used = {}, lab = {}, cls = {}, wait = [], i = 0;
    before.concat(after.filter(function (v) { return v.side; })).forEach(function (v) { (v.rows || v.cells).forEach(function (r) { lab[r.k] = r.lab || (v.kind === 'rows' ? r.v.filter(function (x) { return x != null; }).slice(-3).map(function (x) { return typeof x === 'number' ? n0(x) : x; }).join('  ') : r.v == null ? '' : n0(r.v)); cls[r.k] = (/hero/.test(r.cls || '') ? 'hero' : v.side ? 'side' : ''); }); });
    function fly(a, b, k, gone) {
      if (!lab[k]) return; var g = document.createElement('div'); g.className = 'ghost ' + cls[k]; g.textContent = lab[k]; host.appendChild(g);
      var w = Math.min(a.w, 260), delay = 60 * (i++ % 9), an;
      Object.assign(g.style, { left: '0', top: '0', width: w + 'px', height: a.h + 'px' });
      if (gone) an = g.animate([{ transform: 'translate(' + a.x + 'px,' + a.y + 'px)', opacity: 1 }, { transform: 'translate(' + (a.x + 40) + 'px,' + (a.y + 14) + 'px)', opacity: 1, offset: 0.45 }, { transform: 'translate(' + (a.x + 70) + 'px,' + (a.y + 150) + 'px) rotate(6deg)', opacity: 0 }], { duration: 1500, easing: 'ease-in', fill: 'both' });
      else an = g.animate([{ transform: 'translate(' + a.x + 'px,' + a.y + 'px)', opacity: 1 }, { transform: 'translate(' + b.x + 'px,' + b.y + 'px)', width: Math.min(b.w, 260) + 'px', opacity: 1, offset: 0.88 }, { transform: 'translate(' + b.x + 'px,' + b.y + 'px)', width: Math.min(b.w, 260) + 'px', opacity: 0 }], { duration: 1150, delay: delay, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'both' });
      wait.push(an.finished.catch(function () {}).then(function () { g.remove(); }));
    }
    after.forEach(function (v) {
      if (v.side) return;
      (v.rows || v.cells).forEach(function (r) {
        var b = now[r.k]; if (!b) return; var any = 0;
        (r.from || []).forEach(function (f) { used[f] = 1; var a = old[f] || now[f]; if (a) { fly(a, b, f); any++; } });
        parts(b.el).forEach(function (e) { e.animate([{ opacity: 0 }, { opacity: 0, offset: any ? 0.8 : 0.4 }, { opacity: 1 }], { duration: any ? 1300 : 700, fill: 'backwards' }); });
      });
    });
    before.forEach(function (v) { if (v.side || v.stay) return; (v.rows || v.cells).forEach(function (r) { if (!used[r.k] && old[r.k] && !(r.v == null)) fly(old[r.k], null, r.k, true); }); });
    Promise.all(wait).then(function () { if (me === runId && done) done(); });
  }

  /* ---------- the map of models ---------- */
  var G = null, target = null, ORD = [], POS = null;
  function drawMap() {
    var ids = ORD, L = W.layout(G, ids), bw = 164, bh = 50, gx = 38, gy = 14, w = L.cols * bw + (L.cols - 1) * gx + 32, h = L.rows * (bh + gy) - gy + 32; POS = {};
    Object.keys(L.pos).forEach(function (i) { var p = L.pos[i]; POS[i] = { x: 16 + p.x * (bw + gx), y: h / 2 + p.y * (bh + gy) - bh / 2 }; });
    var s = '';
    ids.forEach(function (i) { G.nodes[i].parents.forEach(function (p) { if (!POS[p]) return; var a = POS[p], x = a.x + bw, y = a.y + bh / 2, d = 'M' + x + ' ' + y; L.via[p + '>' + i].concat(i).forEach(function (q) { var b = POS[q], bx = b.x, by = b.y + bh / 2, m = (x + bx) / 2; d += 'C' + m + ' ' + y + ' ' + m + ' ' + by + ' ' + bx + ' ' + by; if (q !== i) { d += 'H' + (bx + bw); x = bx + bw; } y = by; }); s += '<path class="e" data-e="' + esc(p + '>' + i) + '" d="' + d + '"/>'; }); });
    ids.forEach(function (i) { var n = G.nodes[i], p = POS[i], t = n.type === 'exposure' ? n.label : n.name; s += '<g class="n' + (n.type === 'exposure' ? ' pg' : '') + '" data-n="' + esc(i) + '" tabindex="0" role="button" aria-label="' + esc(t) + '"><title>' + esc(t) + '</title><rect x="' + p.x + '" y="' + p.y + '" width="' + bw + '" height="' + bh + '" rx="8"/><text x="' + (p.x + 11) + '" y="' + (p.y + 21) + '">' + esc(t.length > 22 ? t.slice(0, 21) + '…' : t) + '</text><text class="t2" x="' + (p.x + 11) + '" y="' + (p.y + 38) + '">' + esc(kindOf(n)) + '</text></g>'; });
    $('map').innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + s + '<circle class="dot" r="6" visibility="hidden"/></svg>';
  }
  function kindOf(n) { return n.type === 'exposure' ? 'Reads the last table' : n.type === 'source' ? 'Source table' : n.type === 'seed' ? 'Raw table' : n.type === 'snapshot' ? 'Snapshot' : n.mat === 'table' ? 'Saved as a table' : n.mat === 'incremental' ? 'Adds new rows only' : n.mat === 'ephemeral' ? 'Inlined, never saved' : 'View'; }
  function light(id, from) {
    var i = ORD.indexOf(id), box = $('map');
    box.querySelectorAll('.n').forEach(function (g) { var j = ORD.indexOf(g.dataset.n); g.classList.toggle('cur', g.dataset.n === id); g.classList.toggle('done', j < i); });
    var es = [].slice.call(box.querySelectorAll('.e')); es.forEach(function (e) { e.classList.toggle('lit', e.dataset.e.split('>').pop() === id); });
    var p = POS[id]; if (p && box.scrollWidth > box.clientWidth) box.scrollTo({ left: p.x - box.clientWidth / 2 + 86, behavior: RM ? 'auto' : 'smooth' });
    var path = es.filter(function (e) { return e.dataset.e === from + '>' + id; })[0], dot = box.querySelector('.dot'); if (!path || RM) return;
    var t0 = performance.now(), len = path.getTotalLength(); dot.setAttribute('visibility', 'visible');
    (function tick(t) { var k = Math.min(1, (t - t0) / 900); if (k < 0) k = 0; var q = path.getPointAtLength(len * k); dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y); if (k < 1 && dot.isConnected) requestAnimationFrame(tick); else dot.setAttribute('visibility', 'hidden'); })(t0);
  }

  /* ---------- follow one order ---------- */
  var tr = null, step = 0, playing = null, src = 'sample', MAPID = { raw_orders: 'seed', pigment_metric: 'exposure' };
  function nodeId(k) { return k === 'pigment_metric' ? 'exposure.warehouse_sample.pigment_revenue_plan' : (k.indexOf('raw_') === 0 ? 'seed.' : 'model.') + 'warehouse_sample.' + k; }
  function views(n) {
    if (n.type === 'metric') return [{ kind: 'grid', title: n.name, sub: 'in Pigment', corner: 'Country', rh: n.gridRows, ch: n.gridCols, cells: n.rows.map(function (r) { return { k: n.id + '/' + r.key, r: r.r, c: r.c, v: r.v.v, cls: r.hero ? 'hero' : '', from: r.from }; }) }];
    var num = {}; n.cols.forEach(function (c) { num[c] = n.rows.every(function (r) { return typeof r.v[c] === 'number' || r.v[c] == null; }) && c !== 'order_id'; });
    var out = [{ kind: 'rows', title: n.name, cols: n.cols.map(function (c) { return { t: c, num: num[c] }; }), rows: n.rows.map(function (r) { return { k: n.id + '/' + r.key, v: n.cols.map(function (c) { return c === 'order_id' ? String(r.v[c]) : r.v[c]; }), cls: (r.hero ? 'hero' : '') + (r.twice ? ' twice' : ''), from: r.from, lab: (r.v.order_id ? r.v.order_id + '  ' : '') + (r.v.country || r.v.country_code) + '  ' + n0(r.v[n.measure] != null && typeof r.v[n.measure] === 'number' ? r.v[n.measure] : typeof r.v.amount_local === 'number' ? r.v.amount_local : null) + (typeof r.v.amount_local === 'string' ? r.v.amount_local : '') }; }) }];
    if (n.side) out.push({ kind: 'rows', side: true, title: n.side.name, sub: 'looked up', cols: n.side.cols.map(function (c) { return { t: c, num: c === 'rate_to_usd' }; }), rows: n.side.rows.map(function (r) { return { k: 'side/' + r.key, v: n.side.cols.map(function (c) { return r.v[c]; }), lab: r.v.currency + ' ' + r.v.rate_to_usd }; }) });
    return out;
  }
  function sqlOf(n) { if (n.formula) return n.formula; var g = G.nodes[nodeId(n.id)]; if (n.type === 'source') return 'Loaded as it arrives. No query yet.'; var q = g.sql.trim(); return platform === 'databricks' ? q : q; }
  /* SQL gets the shared editor colours; a Pigment formula or a plain sentence stays as it is */
  function marked(text, mark, plain) { if (!plain && TLSql.is(text)) return TLSql.html(text, mark); var i = mark ? text.toLowerCase().indexOf(mark.toLowerCase()) : -1; return i < 0 ? esc(text) : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + mark.length)) + '</mark>' + esc(text.slice(i + mark.length)); }
  function show(i, anim) {
    var prev = tr.nodes[step], n = tr.nodes[i], fwd = anim && i === step + 1; step = i;
    light(nodeId(n.id), fwd ? nodeId(prev.id) : null);
    morph($('stage'), sheets, fwd ? views(prev) : null, views(n));
    var gone = !n.rows.some(function (r) { return r.hero; }), last = i === tr.nodes.length - 1, tie = n.sum == null ? null : n.sum - tr.truth, p = tr.nodes[i - 1];
    var stop = tr.failed.length && i >= 3;
    $('tell').innerHTML = '<div><h2>' + esc(n.type === 'metric' ? 'Pigment picks it up' : n.name) + '</h2><p class="say" style="margin:0">' + esc(gone ? (n.op === 'filter' ? tr.item.label + ' was cancelled, so it stops here. ' + n.say : tr.item.label + ' is no longer in the data. It was filtered out earlier.') : n.say) + '</p></div>' +
      '<div class="facts"><div>Rows in<b>' + (p ? p.count : '–') + '</b></div><div>' + (n.type === 'metric' ? 'Cells filled' : 'Rows out') + '<b>' + n.count + '</b></div><div>' + esc(tr.item.label) + ' is worth<b>' + (gone ? 'nothing' : n.mine == null ? 'not in USD yet' : money(n.mine)) + '</b></div><div>Total<b>' + (n.sum == null ? 'mixed currencies' : money(n.sum)) + '</b></div></div>' +
      '<div>' + (tie == null ? '<span class="tag">One line means: ' + esc(n.grain) + '</span>' : Math.abs(tie) < 0.01 ? '<span class="tag ok">Total matches the true revenue, ' + money(tr.truth) + '</span>' : '<span class="tag bad">' + money(tie) + ' too much. True revenue is ' + money(tr.truth) + '</span>') + '</div>' +
      (stop ? '<div class="err" style="margin:0">In a real run you would not get this far. The uniqueness test on stg_fx_rates fails, and dbt build then skips everything after it. This shows what would happen without that test.</div>' : '') +
      '<pre' + (n.formula ? ' class="wrapt"' : '') + '>' + marked(sqlOf(n), n.mark, !!n.formula || n.type === 'source') + '</pre>';
    $('prev').disabled = i === 0; $('next').disabled = last; if (!playing) $('go').textContent = last ? 'Play again' : 'Play';
    $('dots').innerHTML = tr.nodes.map(function (x, j) { return '<button class="' + (j <= i ? 'on' : '') + '" data-i="' + j + '" aria-label="Go to ' + esc(x.name) + '"></button>'; }).join('');
  }
  function stop() { clearTimeout(playing); playing = null; $('go').textContent = src === 'sample' && tr && step === tr.nodes.length - 1 ? 'Play again' : 'Play'; }
  function beat() { if (src !== 'sample') return ownBeat(); if (step >= tr.nodes.length - 1) return stop(); show(step + 1, true); playing = setTimeout(beat, 2600 + tr.nodes[step].say.length * 38); }
  function play() { if (playing) return stop(); $('go').textContent = 'Pause'; if (src === 'sample' && step >= tr.nodes.length - 1) { show(0, false); playing = setTimeout(beat, 1800); } else { playing = 1; beat(); } }
  var sheets = document.createElement('div'); sheets.className = 'sheets'; sheets.style.flexWrap = 'wrap'; $('stage').appendChild(sheets);
  function retrace(keep) { stop(); tr = W.trace(S, $('dbl').checked ? 'double' : 'clean', +$('ord').value); show(keep ? step : 0, false); }
  S.clean.tables.stg_orders.rows.forEach(function (r) { var o = document.createElement('option'); o.value = r[0]; o.textContent = r[0] + ', ' + r[1] + ', ' + W.month(r[2]) + (r[5] === 'cancelled' ? ', cancelled' : ''); $('ord').appendChild(o); }); $('ord').value = '1002';
  $('ord').onchange = function () { retrace(false); }; $('dbl').onchange = function () { retrace(false); if ($('dbl').checked) { show(2, false); setTimeout(function () { if (step === 2 && !playing) show(3, true); }, 700); } };
  $('go').onclick = play; $('prev').onclick = function () { stop(); src === 'sample' ? show(step - 1, false) : own(step - 1, false); }; $('next').onclick = function () { stop(); src === 'sample' ? show(step + 1, true) : own(step + 1, true); };
  $('dots').onclick = function (e) { var b = e.target.closest('button'); if (b) { stop(); var i = +b.dataset.i; src === 'sample' ? show(i, i === step + 1) : own(i, false); } };
  function pick(e) { var g = e.target.closest('.n'); if (!g || e.type === 'keydown' && e.key !== 'Enter') return; stop(); if (src === 'own') return own(ORD.indexOf(g.dataset.n), false); var k = tr.nodes.findIndex(function (n) { return nodeId(n.id) === g.dataset.n; }); show(k < 0 ? 3 : k, k === step + 1); }
  $('map').onclick = pick; $('map').onkeydown = pick;

  /* ---------- your own dbt project ---------- */
  var ownG = null;
  function rel(n) { return (n.where ? n.where + '.' : '') + n.name; }
  function own(i, anim) {
    if (i < 0 || i >= ORD.length) return; var was = ORD[step], n = G.nodes[ORD[i]]; step = i;
    light(n.id, anim && n.parents.indexOf(was) >= 0 ? was : anim ? n.parents[0] : null);
    var o = n.type === 'model' || n.type === 'snapshot' ? W.ops(n.sql) : [], risk = o.length ? W.joinRisks(G, n.id) : [], h = '<div class="grid2"><div><h2>' + esc(n.type === 'exposure' ? n.label : n.name) + '</h2><p>' + esc(n.desc || (n.type === 'exposure' ? 'Something outside dbt that reads these tables.' : n.type === 'source' ? 'Loaded from outside dbt.' : 'No description in the project.')) + '</p>';
    if (o.length) h += '<h3>What it does</h3><ul style="margin:0 0 12px;padding-left:20px">' + o.map(function (x) { return '<li style="margin-bottom:6px">' + (x.to ? 'Joins <b>' + esc(x.to) + '</b>. ' : '') + esc(x.say) + '</li>'; }).join('') + '</ul>';
    risk.forEach(function (r) { h += r.tested ? '<p><span class="tag ok">' + esc(r.node.name) + ' has a uniqueness test</span></p>' : '<p><span class="tag warn">Check ' + esc(r.node.name) + '</span> It has no uniqueness test, so a repeated key there could double rows here.</p>'; });
    if (n.type !== 'exposure') { h += '<h3>Tests</h3><p>' + (n.tests.length ? n.tests.map(function (t) { return '<span class="tag">' + esc(t.name.replace(/_/g, ' ') + (t.column ? ': ' + t.column : '')) + '</span>'; }).join(' ') : 'None in the project.') + '</p>'; }
    h += '</div><div>';
    if (n.sql) h += '<h3>Query' + (n.isCompiled ? '' : ' (before dbt fills in the names)') + '</h3><pre>' + marked(n.sql.trim(), o.length ? o[0].mark : '') + '</pre>';
    if (n.type !== 'exposure') h += '<h3 style="margin-top:14px">Ask ' + PN[platform] + ' where it came from</h3><pre>' + marked(W.lineageSql(platform, rel(n))) + '</pre>';
    $('ownInfo').innerHTML = h + '</div></div>';
    $('prev').disabled = i === 0; $('next').disabled = i === ORD.length - 1;
    $('dots').innerHTML = ORD.length > 24 ? '<span class="small">' + (i + 1) + ' of ' + ORD.length + '</span>' : ORD.map(function (x, j) { return '<button class="' + (j <= i ? 'on' : '') + '" data-i="' + j + '" aria-label="Go to ' + esc(G.nodes[x].name) + '"></button>'; }).join('');
  }
  function ownBeat() { if (step >= ORD.length - 1) return stop(); own(step + 1, true); playing = setTimeout(beat, 3200); }
  function aim(id) { target = id; ORD = W.order(G, id); if (ORD.length > 80) { $('trErr').hidden = false; $('trErr').textContent = 'This one reads from ' + ORD.length + ' tables, so the map is large. Pick a model closer to the source for a smaller one.'; } else $('trErr').hidden = true; drawMap(); step = 0; }
  function setSrc(s) {
    src = s; stop(); press($('srcSeg'), 's', s); var o = s === 'own'; $('smpCtl').hidden = o; $('ownCtl').hidden = !o; $('stage').hidden = o; $('tell').hidden = o; $('play').style.gridTemplateColumns = o ? 'minmax(0,1fr)' : ''; $('ownInfo').hidden = !o || !ownG; $('map').hidden = $('play').hidden = o && !ownG; $('trErr').hidden = true;
    $('trNote').textContent = o ? 'The file is read inside this page and is not uploaded. A manifest holds the queries and the links between models but no rows, so the map and the steps are real and there are no row values to show.' : 'A made-up order book. The tables, row counts and test results come from really running these dbt models (on DuckDB, a small local database).';
    if (o && !ownG) $('trNote').textContent = 'After dbt build or dbt compile, the file is in the target folder of your project. ' + $('trNote').textContent;
    $('trH').textContent = o ? (ownG ? 'How ' + ownG.name + ' builds each table' : 'Open your own dbt project') : 'Follow one order from the source system to the plan';
    $('trL').textContent = o ? (ownG ? Object.keys(ownG.nodes).length + ' tables and readers, ' + ownG.tests + ' tests. Play walks from the sources to the one you picked.' : 'Pick its manifest.json and walk through the models in the order dbt runs them.') : 'Each box is a dbt model: one SQL query saved as a table or view. Press Play and watch the marked order move through every one.';
    if (!o) { G = W.readManifest(S.manifest); aim(W.targets(G)[0].id); retrace(); } else if (ownG) { G = ownG; aim($('mdl').value); own(0, false); }
  }
  $('srcSeg').onclick = function (e) { var b = e.target.closest('button'); if (b) setSrc(b.dataset.s); };
  function openManifest(text) {
    ownG = W.readManifest(text); var t = W.targets(ownG); $('mdl').innerHTML = t.map(function (n) { return '<option value="' + esc(n.id) + '">' + esc(n.type === 'exposure' ? n.label : n.name) + '</option>'; }).join(''); $('mdl').hidden = $('mdlL').hidden = false; setSrc('own');
  }
  $('man').onchange = function () { var f = this.files[0]; if (!f) return; f.text().then(openManifest).catch(function (e) { $('trErr').hidden = false; $('trErr').textContent = e instanceof SyntaxError ? 'That file is not readable JSON. Pick manifest.json from the target folder.' : e.message; }); this.value = ''; };
  $('mdl').onchange = function () { stop(); aim(this.value); own(0, false); };

  /* ---------- dbt and Pigment, side by side ---------- */
  function R(title, cols, rows, sub) { return { kind: 'rows', title: title, sub: sub, cols: cols.map(function (c) { return { t: c.replace('#', ''), num: c[0] === '#' }; }), rows: rows.map(function (r) { return { k: r[0], v: r[1], from: r[2] || [], cls: r[3] || '' }; }) }; }
  function M(title, corner, rh, ch, cells, sub) { return { kind: 'grid', title: title, sub: sub, corner: corner, rh: rh, ch: ch, cells: cells.map(function (c) { return { k: c[0], r: c[1], c: c[2], v: c[3], from: c[4] || [], cls: c[5] || '' }; }) }; }
  function stay(v) { v.stay = true; return v; }
  var CASES = [
    { t: 'Add up', sql: 'select country, sum(revenue) as revenue\nfrom sales\ngroup by country', f: "'Revenue'[REMOVE SUM: Channel]", m: ['group by country', '[REMOVE SUM: Channel]'],
      a: [R('sales', ['country', 'channel', '#revenue'], [['a', ['Japan', 'Online', 40], 0, 'hero'], ['b', ['Japan', 'Store', 25], 0, 'hero'], ['c', ['Germany', 'Online', 30]], ['d', ['Germany', 'Store', 20]]])], b: [R('revenue_by_country', ['country', '#revenue'], [['x', ['Japan', 65], ['a', 'b'], 'hero'], ['y', ['Germany', 50], ['c', 'd']]])],
      p: [M('Revenue', 'Country', ['Japan', 'Germany'], ['Online', 'Store'], [['a', 0, 0, 40, 0, 'hero'], ['b', 0, 1, 25, 0, 'hero'], ['c', 1, 0, 30], ['d', 1, 1, 20]])], q: [M('Revenue by Country', 'Country', ['Japan', 'Germany'], ['Revenue'], [['x', 0, 0, 65, ['a', 'b'], 'hero'], ['y', 1, 0, 50, ['c', 'd']]])],
      l: 'Rows in the same group collapse into one new row. You name the columns to keep.', r: 'The Channel dimension folds away. You name the dimension to lose, and all the others stay.', d: 'If someone adds Product later, the dbt query quietly adds up across it. The Pigment formula starts carrying it.' },
    { t: 'Look something up', sql: 'select s.country, s.revenue * fx.rate as revenue_usd\nfrom sales as s\nleft join fx on s.currency = fx.currency', f: "'Revenue LC' * 'FX Rate'[BY CONSTANT: Country.Currency]", m: ['left join fx on s.currency = fx.currency', '[BY CONSTANT: Country.Currency]'],
      a: [R('sales', ['country', 'currency', '#revenue'], [['a', ['Japan', 'JPY', 5000], 0, 'hero'], ['b', ['Germany', 'EUR', 30]]]), R('fx', ['currency', '#rate'], [['j', ['JPY', 0.0065], 0, 'hero'], ['e', ['EUR', 1.2]]])], b: [R('sales_usd', ['country', '#revenue_usd'], [['x', ['Japan', 32.5], ['a', 'j'], 'hero'], ['y', ['Germany', 36], ['b', 'e']]])],
      p: [M('Revenue LC', 'Country', ['Japan', 'Germany'], ['Revenue'], [['a', 0, 0, 5000, 0, 'hero'], ['b', 1, 0, 30]]), M('FX Rate', 'Currency', ['JPY', 'EUR'], ['Rate'], [['j', 0, 0, 0.0065, 0, 'hero'], ['e', 1, 0, 1.2]])], q: [M('Revenue USD', 'Country', ['Japan', 'Germany'], ['Revenue'], [['x', 0, 0, 32.5, ['a', 'j'], 'hero'], ['y', 1, 0, 36, ['b', 'e']]])],
      l: 'SQL searches the other table for matching rows. Two matches give two rows, and the total doubles.', r: 'Each country already knows its currency, so each cell reads exactly one rate.', d: 'A Pigment lookup cannot double a row, because a cell holds one value. The same mistake shows up earlier instead, when two rates load into one cell and are added together.' },
    { t: 'Keep only some', sql: 'select *\nfrom sales\nwhere revenue >= 20', f: "'Revenue'[FILTER: 'Revenue' >= 20]", m: ['where revenue >= 20', "[FILTER: 'Revenue' >= 20]"],
      a: [R('sales', ['country', '#revenue'], [['a', ['Japan', 65]], ['b', ['Spain', 8], 0, 'hero'], ['c', ['Germany', 50]]])], b: [R('large_sales', ['country', '#revenue'], [['x', ['Japan', 65], ['a']], ['y', ['Germany', 50], ['c']]])],
      p: [M('Revenue', 'Country', ['Japan', 'Spain', 'Germany'], ['Revenue'], [['a', 0, 0, 65], ['b', 1, 0, 8, 0, 'hero'], ['c', 2, 0, 50]])], q: [M('Large Revenue', 'Country', ['Japan', 'Spain', 'Germany'], ['Revenue'], [['x', 0, 0, 65, ['a']], ['z', 1, 0, null, 0, 'hero'], ['y', 2, 0, 50, ['c']]])],
      l: 'The row is gone. Nothing downstream knows Spain was ever there.', r: 'The cell goes blank, but Spain still has its place on the grid.', d: 'In Pigment you can see the gap. In dbt you have to go looking for it, by comparing row counts before and after.' },
    { t: 'Last month', sql: 'select country, month,\n  lag(revenue) over (partition by country order by month) as last_month\nfrom sales', f: "'Revenue'[SELECT: Month-1]", m: ['lag(revenue) over (partition by country order by month)', '[SELECT: Month-1]'],
      a: [R('sales', ['country', 'month', '#revenue'], [['a', ['Japan', 'Jan', 60]], ['b', ['Japan', 'Feb', 65], 0, 'hero'], ['d', ['Japan', 'Apr', 70]]], 'no row for March')], b: [R('sales_lagged', ['country', 'month', '#last_month'], [['x', ['Japan', 'Jan', null]], ['y', ['Japan', 'Feb', 60], ['a']], ['z', ['Japan', 'Apr', 65], ['b'], 'hero']])], last: true,
      p: [M('Revenue', 'Country', ['Japan'], ['Jan', 'Feb', 'Mar', 'Apr'], [['a', 0, 0, 60], ['b', 0, 1, 65, 0, 'hero'], ['m', 0, 2, null], ['d', 0, 3, 70]])], q: [M('Revenue Last Month', 'Country', ['Japan'], ['Jan', 'Feb', 'Mar', 'Apr'], [['w', 0, 0, null], ['x', 0, 1, 60, ['a']], ['y', 0, 2, 65, ['b'], 'hero'], ['z', 0, 3, null]])],
      l: 'LAG takes the previous row. March has no row, so April gets February’s number.', r: 'Month-1 means the month before on the calendar. April reads March, which is blank.', d: 'Same idea, different answer. dbt projects usually fix this by first joining to a table that has every month.' },
    { t: 'Put two together', sql: 'select country, revenue from online\nunion all\nselect country, revenue from store', f: "'Online' + 'Store'", m: ['union all', '+'],
      a: [R('online', ['country', '#revenue'], [['a', ['Japan', 40], 0, 'hero'], ['b', ['Germany', 30]]]), R('store', ['country', '#revenue'], [['c', ['Japan', 25], 0, 'hero'], ['d', ['Spain', 8]]])], b: [R('all_sales', ['country', '#revenue'], [['w', ['Japan', 40], ['a'], 'hero'], ['x', ['Germany', 30], ['b']], ['y', ['Japan', 25], ['c'], 'hero'], ['z', ['Spain', 8], ['d']]])],
      p: [M('Online', 'Country', ['Japan', 'Germany', 'Spain'], ['Revenue'], [['a', 0, 0, 40, 0, 'hero'], ['b', 1, 0, 30], ['n', 2, 0, null]]), M('Store', 'Country', ['Japan', 'Germany', 'Spain'], ['Revenue'], [['c', 0, 0, 25, 0, 'hero'], ['o', 1, 0, null], ['d', 2, 0, 8]])], q: [M('Total Revenue', 'Country', ['Japan', 'Germany', 'Spain'], ['Revenue'], [['x', 0, 0, 65, ['a', 'c'], 'hero'], ['y', 1, 0, 30, ['b']], ['z', 2, 0, 8, ['d']]])],
      l: 'The tables stack. Japan now has two rows, and stays that way until something adds them up.', r: 'The grids lay on top of each other. Cells in the same place add up at once.', d: 'After stacking, always ask what one row means now. In Pigment the answer never changed: one cell per country.' },
    { t: 'A number changes', sql: 'dbt build --select +revenue_by_country', f: "'Revenue'[REMOVE SUM: Channel]", m: ['dbt build', ''],
      a: [R('sales', ['country', '#revenue'], [['a', ['Japan', 65]], ['b', ['Germany', 55], 0, 'hero']], 'Germany was 50'), R('revenue_by_country', ['country', '#revenue'], [['o', ['Japan', 65]], ['q', ['Germany', 50], 0, 'gone']], 'out of date')], b: [R('revenue_by_country', ['country', '#revenue'], [['x', ['Japan', 65], ['a']], ['y', ['Germany', 55], ['b'], 'hero']], 'rebuilt')], quiet: true,
      p: [M('Revenue', 'Country', ['Japan', 'Germany'], ['Revenue'], [['a', 0, 0, 65], ['b', 1, 0, 55, 0, 'hero']], 'Germany was 50')], q: [M('Revenue by Country', 'Country', ['Japan', 'Germany'], ['Revenue'], [['x', 0, 0, 65], ['y', 1, 0, 55, ['b'], 'hero']])],
      l: 'The table keeps the old number until the next run, and then the whole table is made again.', r: 'Pigment recalculates what depends on the changed cell, without a run.', d: 'This is why the two can disagree for a few hours with nothing wrong in either. Check when dbt last ran and when Pigment last imported before hunting for a bug.' }
  ];
  var ci = 0, cAfter = false;
  function lane(id, a, b, go) { var box = $(id); if (!go) { paint(box, cAfter ? b : a); return; } paint(box, a); morphLane(box, a, b); }
  function morphLane(box, a, b) { var keep = runId; morph(box.parentNode, box, a, b); runId = keep; }
  function drawCase(go) {
    var c = CASES[ci], after = go || cAfter; if (go) cAfter = true;
    lane('cL', c.quiet ? c.a.map(function (v, i) { return i ? stay(v) : v; }) : c.last ? c.a.map(stay) : c.a, c.b, go); lane('cR', c.p.map(function (v) { return c.last || c.quiet ? stay(v) : v; }), c.q, go);
    $('cS').innerHTML = marked(c.sql, c.m[0]); $('cF').innerHTML = marked(c.f, c.m[1], true); $('cLt').textContent = c.l; $('cRt').textContent = c.r; $('cD').textContent = c.d;
    $('cGo').textContent = cAfter ? 'Play it again' : 'Play the change'; $('cBack').disabled = !cAfter;
    $('ways').innerHTML = CASES.map(function (x, i) { return '<button data-i="' + i + '" aria-pressed="' + (i === ci) + '">' + esc(x.t) + '</button>'; }).join(''); if (after) $('cBack').disabled = false;
  }
  $('ways').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; ci = +b.dataset.i; cAfter = false; drawCase(false); $('ways').children[ci].focus(); };
  $('cGo').onclick = function () { drawCase(true); }; $('cBack').onclick = function () { cAfter = false; drawCase(false); };

  /* ---------- tie-out ---------- */
  var res = null, sel = null, tsrc = 'sample', map = null, ownRes = null, pgRows = null;
  function sampleTie() {
    var C = ['United States', 'Germany', 'Japan', 'United Kingdom', 'France', 'Canada', 'South Korea', 'Portugal'], B = [980, 610, 540, 430, 390, 260, 240, 95], seed = 11, p = 'Country,Month,Net revenue USD', s = 'COUNTRY,MONTH,AMOUNT', mn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    C.forEach(function (c, i) { mn.forEach(function (m, j) {
      seed = seed * 16807 % 2147483647; var v = Math.round(B[i] * 1000 * (0.9 + 0.03 * j + 0.12 * seed / 2147483647)), q = v;
      if (c === 'Canada') q = Math.round(v * 1.36); if (c === 'Japan' && j === 2) q += 84000; if (c === 'Japan' && j === 3) q -= 84000; if (c === 'France' && j === 4) q -= 18450;
      s += '\n' + c + ',2026-0' + (j + 1) + ',' + v; if (c !== 'Portugal') p += '\n"' + (c === 'South Korea' ? 'Korea, Republic of' : c) + '",' + m + ' 26,' + q;
    }); });
    return go(p, s, 1);
  }
  function go(p, s, tol, m) { var P = T.parse(p), Q = T.parse(s), a = T.describe(P), b = T.describe(Q); if (a.value < 0) throw new Error('No column of numbers found in the Pigment data.'); if (b.value < 0) throw new Error('No column of numbers found in the ' + PN[platform] + ' data.'); m = m || T.matchColumns(P, a, Q, b); return { R: T.compare({ P: P, S: Q, map: m, pValue: a.value, sValue: b.value, tolerance: tol }), map: m, P: P, Q: Q, a: a, b: b }; }
  function query() { return { table: $('qT').value || (tsrc === 'sample' ? 'analytics.finance.fct_net_revenue' : ''), value: $('qV').value || (tsrc === 'sample' ? 'net_revenue_usd' : ''), month: $('qM').value || (tsrc === 'sample' ? 'order_date' : ''), dims: tsrc === 'sample' ? [{ name: 'Country', col: 'country' }] : $('qD').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { return { name: x, col: x }; }), dialect: platform }; }
  function checkQuery(f) { var q = query(); if (tsrc === 'own') q.dims = []; if (!q.month && res.R.monthDim >= 0) q.month = 'your_date_column'; return T.checkSql(res.R, f, q); }
  function drawTie() {
    var n = PN[platform]; $('t2H').textContent = '2. ' + n; $('sL').textContent = n + ' result'; $('qS').innerHTML = marked(T.baseSql(query()));
    $('tOut').hidden = !res; if (!res) { $('tH').textContent = 'Does Pigment still match ' + n + '?'; $('tL').textContent = 'Put the same number from both sides here. The page finds where they part ways and the usual reason why.'; return; }
    var Q = res.R, F = Q.findings, bad = F.filter(function (f) { return f.kind !== 'rounding'; });
    $('tH').textContent = Math.abs(Q.gap) < Math.max(1, Q.tolerance) ? (bad.length ? 'The totals match, but ' + bad.length + (bad.length > 1 ? ' things' : ' thing') + ' underneath ' + (bad.length > 1 ? 'do' : 'does') + ' not' : 'Pigment and ' + n + ' match') : 'Pigment is ' + money(Math.abs(Q.gap)) + (Q.gap > 0 ? ' above ' : ' below ') + n;
    $('tL').textContent = F.length ? 'Each bar is one reason for the difference. Pick one to see the cells behind it, the usual cause and a query that checks it.' : 'Every cell agrees within ' + money(Q.tolerance) + '.';
    var run = Q.totalS, pts = [Q.totalS, Q.totalP]; F.forEach(function (f) { f._a = run; run += f.net; f._b = run; pts.push(run); });
    var lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts), pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.1 || 1; lo -= pad; hi += pad * 0.4; if (Q.totalS >= 0 && Q.totalP >= 0 && lo < 0) lo = 0;
    function X(v) { return Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)); }
    $('fall').innerHTML = '<div class="fr end"><span>' + esc(n) + '</span><span class="lane2"><i style="left:0;width:' + X(Q.totalS) + '%"></i></span><span class="amt">' + money(Q.totalS) + '</span></div>' + F.map(function (f) { var x = T.explain(Q, f, money, n), a = X(Math.min(f._a, f._b)), b = X(Math.max(f._a, f._b)); return '<button class="fr" data-f="' + f.id + '" aria-pressed="' + (f === sel) + '"><span>' + esc(x.title) + '</span><span class="lane2"><i style="left:' + a + '%;width:' + (b - a) + '%"></i></span><span class="amt">' + signed(f.net) + '</span></button>'; }).join('') + '<div class="fr end"><span>Pigment</span><span class="lane2"><i style="left:0;width:' + X(Q.totalP) + '%"></i></span><span class="amt">' + money(Q.totalP) + '</span></div>';
    $('proof').innerHTML = (Q.checks ? '<span class="tag ok">Adds up</span> ' : '<span class="tag bad">Does not add up</span> ') + esc(money(Q.totalS) + ' in ' + n + ', plus the reasons above (' + signed(Q.accounted) + '), makes ' + money(Q.totalP) + ' in Pigment. ' + (Math.abs(Q.unexplained) < 0.5 && !F.some(function (f) { return f.kind === 'unexplained'; }) ? 'Nothing is left unexplained.' : money(Math.abs(Q.unexplained)) + ' of it has no pattern behind it.')) + (lo > 0 ? ' The bars do not start at zero, so the reasons are large enough to see.' : '');
    $('notes').textContent = Q.notes.join(' '); drawSel();
  }
  function drawSel() {
    var Q = res.R; $('detW').hidden = !sel; if (!sel) return; var x = T.explain(Q, sel, money, PN[platform]), sql = checkQuery(sel);
    $('detA').innerHTML = '<h2>' + esc(x.title) + '</h2><p>' + (Math.abs(sel.net) < 0.5 && sel.gross > 0.5 ? 'It cancels out in the total but leaves <b>' + money(sel.gross) + '</b> in the wrong cells. ' : '') + '<b>Likely cause.</b> ' + esc(x.cause) + '</p><p><b>Where to look.</b> ' + esc(x.look) + '</p>' + (sql ? '<h3>Check it in ' + PN[platform] + '</h3><pre id="chk"></pre><div class="row" style="margin-top:8px"><button class="btn" id="chkC">Copy query</button><button class="btn" id="chkA">Copy as a request for Claude</button></div>' : '');
    if (sql) { $('chk').innerHTML = marked(sql); $('chkC').onclick = function () { copy(this, sql); }; $('chkA').onclick = function () { copy(this, 'Use my ' + PN[platform] + ' connection. Read only: do not change any data.\n\nA Pigment metric and a ' + PN[platform] + ' table disagree. What the numbers show: ' + x.title + ' (' + money(sel.gross) + ' of difference). A likely cause, not yet confirmed: ' + x.cause + '\n\nRun this check, tell me whether it supports that cause, and show the rows that prove it:\n\n' + sql); }; }
    /* the cells: first list down, months across, everything else added up */
    var r = Q.dims.findIndex(function (d, k) { return k !== Q.monthDim; }), c = Q.monthDim >= 0 ? Q.monthDim : Q.dims.findIndex(function (d, k) { return k !== r; }), RR = [], CC = [], D = {}, pickd = {};
    if (r < 0) { r = c; c = -1; }
    sel.cells.forEach(function (z) { var a = z.id.split(T.SEP); pickd[a[r] + '|' + (c < 0 ? '' : a[c])] = 1; });
    Q.cells.forEach(function (z) { var a = z.a[r], b = c < 0 ? '' : z.a[c]; if (RR.indexOf(a) < 0) RR.push(a); if (CC.indexOf(b) < 0) CC.push(b); D[a + '|' + b] = (D[a + '|' + b] || 0) + z.d; });
    CC.sort(); var hot = {}; Object.keys(pickd).forEach(function (k) { hot[k.split('|')[0]] = 1; }); RR.sort(function (a, b) { return (hot[b] || 0) - (hot[a] || 0); });
    var more = RR.length - 14, cm = CC.length - 12; RR = RR.slice(0, 14); if (cm > 0) CC = CC.slice(-12);
    $('heat').innerHTML = '<thead><tr><th>Pigment minus ' + PN[platform] + '</th>' + CC.map(function (b) { return '<th style="text-align:right">' + esc(c < 0 ? '' : (Q.label[c][b] || b).replace(/ 20(\d\d)$/, ' $1')) + '</th>'; }).join('') + '</tr></thead><tbody>' + RR.map(function (a) { return '<tr><th>' + esc(Q.label[r][a] || a) + '</th>' + CC.map(function (b) { var v = D[a + '|' + b], on = pickd[a + '|' + b]; return '<td class="' + (on ? 'sel' : v && Math.abs(v) > Q.tolerance ? 'off' : '') + '">' + (v == null ? '' : Math.abs(v) <= Q.tolerance ? '0' : (v > 0 ? '+' : '−') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
    $('heatN').textContent = 'Marked cells belong to the reason you picked.' + (more > 0 || cm > 0 ? ' Showing ' + RR.length + ' of ' + (RR.length + Math.max(0, more)) + ' rows' + (cm > 0 ? ' and the last 12 months' : '') + '.' : '');
  }
  $('fall').onclick = function (e) { var b = e.target.closest('[data-f]'); if (!b) return; sel = res.R.findings.filter(function (f) { return f.id === b.dataset.f; })[0]; $('fall').querySelectorAll('[data-f]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); drawSel(); };
  function setT(s) { tsrc = s; press($('tSeg'), 's', s); $('tSetup').hidden = s !== 'own'; res = s === 'sample' ? sampleTie() : ownRes; sel = res ? res.R.findings[0] || null : null; $('tNote').textContent = s === 'sample' ? 'Made-up revenue with five mistakes planted in it.' : ''; drawTie(); }
  $('tSeg').onclick = function (e) { var b = e.target.closest('button'); if (b) setT(b.dataset.s); };
  function fail(m) { $('tErr').hidden = !m; $('tErr').textContent = m || ''; }
  function doCompare(m) { fail(''); try { var tol = T.num($('tol').value); ownRes = go($('pTxt').value, $('sTxt').value, tol == null ? 1 : tol, m); res = ownRes; sel = res.R.findings[0] || null; pairs(); drawTie(); } catch (e) { ownRes = res = null; drawTie(); fail(e.message); } }
  function pairs() {
    var o = ownRes; $('pair').innerHTML = o.map.map(function (m, i) { return '<label>' + esc(o.P.head[m.p]) + ' is <select data-i="' + i + '"><option value="-1">not in ' + PN[platform] + '</option>' + o.b.cols.filter(function (c) { return c.i !== o.b.value; }).map(function (c) { return '<option value="' + c.i + '"' + (c.i === m.s ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>'; }).join('');
  }
  $('pair').onchange = function (e) { var m = ownRes ? ownRes.map : map; if (!m) return; m = m.map(function (x) { return { p: x.p, s: x.s }; }); m[+e.target.dataset.i].s = +e.target.value; map = m; doCompare(m); };
  $('cmpGo').onclick = function () { doCompare(); }; ['qT', 'qV', 'qD', 'qM'].forEach(function (i) { $(i).oninput = function () { $('qS').innerHTML = marked(T.baseSql(query())); }; });
  $('qC').onclick = function () { copy(this, T.baseSql(query())); }; $('qA').onclick = function () { copy(this, 'Use my ' + PN[platform] + ' connection. Read only: do not change any data. Run this query and give me the full result as CSV with a header row, with no rounding and no total row:\n\n' + T.baseSql(query())); };

  /* reading Pigment through the viewer's own connector */
  var ALT = /(version|scenario|snapshot)/i, mets = {};
  function pgCall(tool, input) {
    return window.TLReads.call(tool, input).catch(function (e) {
      if (e && e.code === 'not_granted') throw new Error('Pigment can only be read when this page is open in Claude with the Pigment connector on. Pasting works anywhere.');
      throw e;
    });
  }
  function pgSay(s) { $('pgMsg').textContent = s; }
  function pgErr(e) { pgSay(e && e.code === 'needs_reauth' ? 'Your Pigment sign-in has lapsed. Reconnect it in Claude’s connector settings.' : e && e.code === 'server_not_connected' ? 'No Pigment connector yet. Add it in Claude’s connector settings, or paste instead.' : (e && e.message || 'Pigment did not answer. Try again.').slice(0, 260)); }
  function opts(el, list) { el.textContent = ''; list.forEach(function (x) { var o = document.createElement('option'); o.value = x[0]; o.textContent = x[1]; el.appendChild(o); }); }
  $('pgRead').onclick = function () { pgSay('Reading your applications…'); pgCall('get_applications', {}).then(function (p) { var a = p && p.applications || []; if (!a.length) return pgSay('Your connector reaches no applications.'); opts($('pgApp'), a.map(function (x) { return [x.id, x.name]; })); $('pgPick').hidden = false; return loadMets(); }).catch(pgErr); };
  function loadMets() {
    pgSay('Reading the metrics…'); var app = $('pgApp').value, out = [];
    function page(n) { return pgCall('search_metrics_and_lists', { applicationId: app, kind: ['Metric'], metricDataType: ['Decimal', 'Integer'], showDetails: true, pageNumber: n }).then(function (p) { out = out.concat(p && p.metrics || []); return n < Math.min(p && p.totalPages || 1, 12) ? page(n + 1) : out; }); }
    return page(1).then(function (l) { if ($('pgApp').value !== app) return; mets = {}; l.sort(function (a, b) { return a.friendlyName.localeCompare(b.friendlyName); }).forEach(function (m) { mets[m.id] = m; }); opts($('pgMet'), l.map(function (m) { return [m.id, m.friendlyName + (m.aiVisible === false ? ' (AI access is off)' : '')]; })); dims(); });
  }
  function dims() {
    var m = mets[$('pgMet').value]; if (!m) return pgSay('No number metrics here.'); var box = $('pgDims'); box.textContent = '';
    (m.dimensions || []).forEach(function (d, i) { var l = document.createElement('label'), c = document.createElement('input'), alt = ALT.test(d.name); l.className = 'chk'; c.type = 'checkbox'; c.value = d.name; c.checked = alt || i < 3; c.disabled = alt; l.appendChild(c); l.appendChild(document.createTextNode(d.name)); box.appendChild(l); });
    pgSay(m.defaultAggregatorForNonTemporalDimensions !== 'Sum' || m.defaultAggregatorForTemporalDimensions !== 'Sum' ? 'This metric does not simply add up (' + (m.defaultAggregatorForNonTemporalDimensions || '') + '). Keep every dimension ticked, or pick a plain amount.' : 'Ticked dimensions are compared. The others are added up.');
  }
  $('pgApp').onchange = function () { loadMets().catch(pgErr); }; $('pgMet').onchange = dims;
  $('pgGet').onclick = function () {
    var m = mets[$('pgMet').value], bd = [].slice.call($('pgDims').querySelectorAll('input:checked')).map(function (x) { return x.value; }); if (!m) return; if (!bd.length) return pgSay('Tick at least one dimension.');
    pgSay('Reading ' + m.friendlyName + '…');
    pgCall('fetch_metric_data', { application_id: $('pgApp').value, request: { metric_name: m.friendlyName, breakdown_dimensions: bd } }).then(function (p) {
      pgRows = T.parse(typeof p === 'string' ? p : JSON.stringify(p)); var ai = pgRows.head.findIndex(function (h) { return ALT.test(h); }); $('pgAltW').hidden = ai < 0;
      if (ai >= 0) { var u = []; pgRows.rows.forEach(function (r) { if (u.indexOf(r[ai]) < 0) u.push(r[ai]); }); $('pgAltL').textContent = 'Compare which ' + pgRows.head[ai]; opts($('pgAlt'), u.map(function (x) { return [x, x]; })); var act = u.filter(function (x) { return /actual/i.test(x); })[0]; if (act) $('pgAlt').value = act; }
      put(ai);
    }).catch(pgErr);
  };
  $('pgAlt').onchange = function () { put(pgRows.head.findIndex(function (h) { return ALT.test(h); })); };
  function q1(s) { return /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s; }
  function put(ai) { var k = $('pgAlt').value, rows = ai < 0 ? pgRows.rows : pgRows.rows.filter(function (r) { return r[ai] === k; }), f = function (r) { return r.filter(function (_, i) { return i !== ai; }).map(q1).join(','); }; $('pTxt').value = [f(pgRows.head)].concat(rows.map(f)).join('\n'); pgSay(rows.length.toLocaleString('en-US') + ' rows read.'); if (!$('qD').value) { $('qD').value = pgRows.head.slice(0, -1).filter(function (h, i) { return i !== ai && !/month|date|day/i.test(h); }).map(function (h) { return h.toLowerCase().replace(/\W+/g, '_'); }).join(', '); $('qS').innerHTML = marked(T.baseSql(query())); } }

  /* ---------- connecting Claude ---------- */
  var K = {
    snowflake: { h: 'Let Claude read Snowflake, and nothing more', l: 'Snowflake can host the connection itself. You choose the tools Claude gets and the role it runs as.', steps: [
      ['Make a role that can only read', 'The role is the real safety net. If it can only select, Claude can only select.', 'CREATE ROLE claude_reader;\nGRANT USAGE ON WAREHOUSE my_wh TO ROLE claude_reader;\nGRANT USAGE ON DATABASE analytics TO ROLE claude_reader;\nGRANT USAGE ON SCHEMA analytics.finance TO ROLE claude_reader;\nGRANT SELECT ON ALL TABLES IN SCHEMA analytics.finance TO ROLE claude_reader;\nGRANT SELECT ON ALL VIEWS IN SCHEMA analytics.finance TO ROLE claude_reader;\nGRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE claude_reader;\nGRANT ROLE claude_reader TO USER my_user;'],
      ['Create the server with one read-only query tool', 'Read-only is also the default for this tool.', 'CREATE MCP SERVER analytics.finance.claude_server\n  FROM SPECIFICATION $$\n  tools:\n    - title: "Read-only SQL"\n      name: "run_sql"\n      type: "SYSTEM_EXECUTE_SQL"\n      description: "Run a SELECT on the finance tables."\n      config:\n        read_only: true\n        query_timeout: 120\n        warehouse: "MY_WH"\n  $$;\nGRANT USAGE ON MCP SERVER analytics.finance.claude_server TO ROLE claude_reader;'],
      ['Let Claude sign in', 'Then add a custom connector in Claude’s settings with the server address and the client ID.', "CREATE SECURITY INTEGRATION claude_oauth\n  TYPE = OAUTH\n  OAUTH_CLIENT = CUSTOM\n  ENABLED = TRUE\n  OAUTH_CLIENT_TYPE = 'PUBLIC'\n  OAUTH_REDIRECT_URI = 'https://claude.ai/api/mcp/auth_callback'\n  ALLOWED_ROLES_LIST = ('CLAUDE_READER');\n\n-- Server address for Claude:\n-- https://<account_url>/api/v2/databases/analytics/schemas/finance/mcp-servers/claude_server"]] },
    databricks: { h: 'Let Claude read Databricks, and nothing more', l: 'Databricks hosts the connection too. Its documentation describes no read-only switch for the SQL tool, so the permissions have to do that job.', steps: [
      ['Give a group read access only', 'The tool runs with the permissions of whoever signs in, so use a person or group that can only select.', 'GRANT USE CATALOG ON CATALOG analytics TO `claude-readers`;\nGRANT USE SCHEMA ON SCHEMA analytics.finance TO `claude-readers`;\nGRANT SELECT ON SCHEMA analytics.finance TO `claude-readers`;'],
      ['Turn on the SQL server', 'It is in beta, and an account admin has to switch it on first.', 'https://<workspace-hostname>/ai-gateway/mcp-services/system.ai.dbsql'],
      ['Or ask in plain words', 'Claude’s connector list also has Databricks Genie. It answers questions about data your team has already set up in Genie, instead of running SQL you wrote.', 'What was net revenue by country and month for 2026?\nShow the query you used.']] }
  };
  var CMP = [['', 'Snowflake', 'Databricks', 'Why it matters'],
    ['How Pigment loads', 'You write a query inside Pigment', 'You share tables, then pick one from a list', 'On Databricks, do the grouping and filtering in dbt, because Pigment’s guide describes no custom query there.'],
    ['Table names', 'database.schema.table', 'catalog.schema.table', 'Same three parts, so dbt models usually carry across.'],
    ['Where data came from', 'GET_LINEAGE, up to 5 steps, Enterprise edition or higher', 'Lineage system tables, about 13 months, an admin enables them', 'Both can confirm what dbt says, and also catch tables made outside dbt.'],
    ['Claude running SQL', 'Read-only by default, results cut off at 250 KB', 'In beta, follows the person’s permissions', 'Compare totals by month, not raw rows.'],
    ['Claude in plain words', 'Cortex Agents', 'Genie', 'Good for questions. For a tie-out, use a query you can read.']];
  function drawConnect() {
    var k = K[platform]; $('kH').textContent = k.h; $('kL').textContent = k.l;
    $('kSteps').innerHTML = k.steps.map(function (s, i) { return '<div style="' + (i ? 'margin-top:20px' : '') + '"><h2>' + (i + 1) + '. ' + esc(s[0]) + '</h2><p>' + esc(s[1]) + '</p><pre>' + marked(s[2]) + '</pre><button class="btn" style="margin-top:8px" data-c="' + i + '">Copy</button></div>'; }).join('') + '<div style="margin-top:20px"><h2>dbt works the same with both</h2><p>Claude’s connector list has a dbt connector for dbt platform projects. For a project on your own machine, the open source dbt MCP server can read the local manifest and run compile and show.</p></div>';
    $('kSteps').querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { copy(b, k.steps[+b.dataset.c][2]); }; });
    var c = platform === 'snowflake' ? 1 : 2; $('kT').innerHTML = '<thead><tr>' + CMP[0].map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + CMP.slice(1).map(function (r) { return '<tr>' + r.map(function (x, i) { return '<td' + (i ? ' data-l="' + CMP[0][i] + '"' : '') + (i === c ? ' class="now"' : '') + '>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
  }

  /* ---------- tabs and platform ---------- */
  var TABS = ['trace', 'compare', 'tieout', 'connect'];
  function tab(t) { if (TABS.indexOf(t) < 0) t = 'trace'; if (t !== 'trace') stop(); TABS.forEach(function (x) { $(x).hidden = x !== t; }); $('tabs').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.t === t); }); }
  $('tabs').onclick = function (e) { var b = e.target.closest('button'); if (b) { tab(b.dataset.t); try { history.replaceState(null, '', '#' + b.dataset.t); } catch (x) {} } };
  addEventListener('hashchange', function () { tab(location.hash.slice(1)); });
  function setP(p) { platform = p; press($('plat'), 'p', p); try { localStorage.setItem('wh:platform', p); } catch (e) {} drawConnect(); drawTie(); if (ownRes && tsrc === 'own') pairs(); if (src === 'own' && ownG) own(step, false); }
  $('plat').onclick = function (e) { var b = e.target.closest('button'); if (b) setP(b.dataset.p); };
  var saved = null; try { saved = localStorage.getItem('wh:platform'); } catch (e) {}
  if (K[saved]) { platform = saved; press($('plat'), 'p', saved); }
  function hd() { document.documentElement.style.setProperty('--hd', document.querySelector('header').offsetHeight + 'px'); }
  hd(); addEventListener('resize', hd);
  setSrc('sample'); drawCase(false); setT('sample'); drawConnect(); tab(location.hash.slice(1));

  /* typed work survives a new version of the page */
  var IDS = ['pTxt', 'sTxt', 'qT', 'qV', 'qD', 'qM', 'tol'], hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () { var o = { t: tsrc }; IDS.forEach(function (i) { o[i] = $(i).value; }); return o; });
  function back(d) { if (!d || !d.t) return; IDS.forEach(function (i) { if (d[i] != null) $(i).value = d[i]; }); if (d.t === 'own') { setT('own'); if (d.pTxt && d.sTxt) doCompare(); } }
  if (hot && hot.ready) hot.ready(back); else if (hot) back(hot.data);
  window.WarehousePage = { shared: function () { return W.toShared(tr); }, openManifest: openManifest };
})();
