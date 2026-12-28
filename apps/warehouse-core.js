/* Warehouse core: reads a dbt manifest, finds what each model does, and turns the sample build into a trace.
   Pure functions, no page and no network. The trace follows the shape shared with Blockflow's follow mode (toShared). */
(function (root) {
  'use strict';
  function strip(sql) { return String(sql || '').replace(/\/\*[\s\S]*?\*\//g, function (m) { return m.replace(/[^\n]/g, ' '); }).replace(/--[^\n]*/g, function (m) { return m.replace(/./g, ' '); }); }
  function last(rel) { return String(rel).split('.').pop().replace(/["`\[\]]/g, '').toLowerCase(); }

  /* ---------- the project ---------- */
  function readManifest(text) {
    var m = typeof text === 'string' ? JSON.parse(text) : text;
    if (!m || typeof m.nodes !== 'object' || !m.nodes) throw new Error('This is not a dbt manifest. Look for manifest.json in the target folder of the project.');
    var G = { name: m.metadata && m.metadata.project_name || 'dbt project', adapter: m.metadata && m.metadata.adapter_type || '', nodes: {}, tests: 0, compiled: 0 };
    function put(n, type) {
      var dep = n.depends_on && n.depends_on.nodes || [];
      G.nodes[n.unique_id] = { id: n.unique_id, name: n.name, label: n.label || n.name, type: type, where: [n.database, n.schema].filter(Boolean).join('.'), mat: n.config && n.config.materialized || '', desc: n.description || '',
        sql: n.compiled_code || n.raw_code || '', isCompiled: !!n.compiled_code, cols: Object.keys(n.columns || {}).map(function (k) { return { name: n.columns[k].name || k, desc: n.columns[k].description || '' }; }), parents: dep.slice(), children: [], tests: [], path: n.original_file_path || '' };
      if (n.compiled_code) G.compiled++;
    }
    Object.keys(m.sources || {}).forEach(function (k) { put(m.sources[k], 'source'); });
    Object.keys(m.nodes).forEach(function (k) { var n = m.nodes[k]; if (/^(model|seed|snapshot)$/.test(n.resource_type)) put(n, n.resource_type); });
    Object.keys(m.exposures || {}).forEach(function (k) { put(m.exposures[k], 'exposure'); });
    Object.keys(m.nodes).forEach(function (k) {
      var n = m.nodes[k]; if (n.resource_type !== 'test') return; G.tests++;
      var at = n.attached_node || (n.depends_on && n.depends_on.nodes || [])[0], t = G.nodes[at], md = n.test_metadata || {};
      if (t) t.tests.push({ name: md.name || n.name, column: n.column_name || '', cols: md.kwargs && (md.kwargs.combination_of_columns || md.kwargs.columns) || null, custom: !md.name });
    });
    Object.keys(G.nodes).forEach(function (k) { var n = G.nodes[k]; n.parents = n.parents.filter(function (p) { return G.nodes[p]; }); n.parents.forEach(function (p) { G.nodes[p].children.push(k); }); });
    if (!Object.keys(G.nodes).length) throw new Error('The manifest has no models in it.');
    return G;
  }
  function upstream(G, id) { var seen = {}, st = [id]; while (st.length) { var x = st.pop(); if (seen[x]) continue; seen[x] = 1; G.nodes[x].parents.forEach(function (p) { st.push(p); }); } return Object.keys(seen); }
  /* longest path from a source, so everything a model reads sits to its left */
  function depth(G, ids) {
    var inn = {}, d = {}, busy = {}; ids.forEach(function (i) { inn[i] = 1; });
    function f(i) { if (d[i] != null) return d[i]; if (busy[i]) return 0; busy[i] = 1; var p = G.nodes[i].parents.filter(function (x) { return inn[x]; }); return (d[i] = p.length ? 1 + Math.max.apply(null, p.map(f)) : 0); }
    ids.forEach(f); return d;
  }
  function order(G, id) { var ids = upstream(G, id), d = depth(G, ids); return ids.sort(function (a, b) { return d[a] - d[b] || (G.nodes[a].name < G.nodes[b].name ? -1 : 1); }); }
  function layout(G, ids) {
    var d = depth(G, ids), cols = [], pos = {};
    ids.forEach(function (i) { (cols[d[i]] = cols[d[i]] || []).push(i); });
    /* a link that skips columns gets a place in each one, so its line runs between boxes instead of behind them */
    var via = {}, up = {};
    ids.forEach(function (i) { up[i] = G.nodes[i].parents.filter(function (p) { return d[p] != null; }).map(function (p) { var last = p; via[p + '>' + i] = []; for (var x = d[p] + 1; x < d[i]; x++) { var k = p + '>' + i + '@' + x; cols[x].push(k); up[k] = [last]; via[p + '>' + i].push(k); last = k; } return last; }); });
    cols.forEach(function (c, x) {
      if (x) c.sort(function (a, b) { function m(i) { var p = up[i].filter(function (q) { return pos[q]; }); return p.length ? p.reduce(function (s, q) { return s + pos[q].y; }, 0) / p.length : 0; } return m(a) - m(b); });
      c.forEach(function (i, y) { pos[i] = { x: x, y: y - (c.length - 1) / 2 }; });
    });
    return { pos: pos, via: via, cols: cols.length, rows: Math.max.apply(null, cols.map(function (c) { return c.length; })) };
  }
  /* models worth opening on: the ones an exposure reads, else the ends of the graph */
  function targets(G) {
    var all = Object.keys(G.nodes).map(function (k) { return G.nodes[k]; }), ex = all.filter(function (n) { return n.type === 'exposure'; });
    var pg = ex.filter(function (n) { return /pigment/i.test(n.name + n.label); });
    return (pg.length ? pg : ex).concat(all.filter(function (n) { return n.type !== 'exposure' && n.type !== 'source' && !n.children.length; })).concat(all.filter(function (n) { return n.children.length && n.type !== 'source'; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }));
  }

  /* ---------- what a model does ---------- */
  var SAY = {
    union: 'Stacks tables on top of each other. Row counts add up; matching rows are not merged.',
    aggregate: 'Squashes many rows into one per group. After this the single rows are gone, so check the total here.',
    join: 'Looks up columns in another table. If the other table has two matches for one row, that row comes out twice.',
    window: 'Works out a value from neighbouring rows, such as a running total or the latest record. The row count stays the same.',
    dedupe: 'Keeps one row where there were several.',
    filter: 'Drops rows that do not pass a condition. Totals can fall here on purpose.',
    clean: 'Renames, retypes or tidies columns. One row in, one row out.'
  };
  function ops(sql) {
    var s = strip(sql), out = [], m, re;
    function add(kind, mark, extra) { out.push(Object.assign({ kind: kind, mark: mark.trim(), say: SAY[kind] }, extra || {})); }
    if ((m = /\bunion(\s+all|\s+distinct)?\b/i.exec(s))) add('union', m[0]);
    if ((m = /\bgroup\s+by\b[^)]*?(?=\bhaving\b|\bqualify\b|\border\s+by\b|\blimit\b|\)|;|$)/i.exec(s))) add('aggregate', m[0]);
    var cte = {}; re = /\b(\w+)\s+as\s*\(\s*select\s+\*\s+from\s+([\w."`]+)\s*\)/gi; while ((m = re.exec(s))) cte[m[1].toLowerCase()] = last(m[2]);
    re = /\b((?:left|right|full|inner|cross)\s+(?:outer\s+)?)?join\s+([\w."`]+)/gi; while ((m = re.exec(s))) { var t = last(m[2]); add('join', m[0], { to: cte[t] || t, how: (m[1] || 'inner').trim().toLowerCase() }); }
    if ((m = /\bselect\s+distinct\b/i.exec(s)) || (m = /\bqualify\b[\s\S]*?=\s*1\b/i.exec(s))) add('dedupe', m[0]);
    else if ((m = /\bover\s*\(/i.exec(s))) add('window', m[0]);
    if ((m = /\bwhere\b[\s\S]*?(?=\bgroup\s+by\b|\bqualify\b|\border\s+by\b|\bunion\b|\)\s*(?:,|select\b)|;|$)/i.exec(s)) && !/^where\s+(true|1\s*=\s*1)\s*$/i.test(m[0].trim())) add('filter', m[0]);
    if (!out.length) add('clean', '');
    return out;
  }
  /* joins whose looked-up table has no test promising one row per key. A prompt to check, not a proven fault. */
  function joinRisks(G, id) {
    var n = G.nodes[id], by = {}; n.parents.forEach(function (p) { by[G.nodes[p].name.toLowerCase()] = G.nodes[p]; });
    var seen = {};
    return ops(n.sql).filter(function (o) { return o.kind === 'join' && o.how !== 'cross'; }).map(function (o) { var t = by[o.to]; if (!t || seen[t.id]) return null; seen[t.id] = 1; return { node: t, tested: t.tests.some(function (x) { return /unique|primary_key/i.test(x.name); }) }; }).filter(Boolean);
  }

  /* ---------- the sample, as a trace ---------- */
  var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function mon(s) { return MN[+s.slice(5, 7) - 1] + ' ' + s.slice(2, 4); }
  function trace(S, variant, orderId) {
    var T = S[variant].tables, N = [], fan = variant === 'double';
    function obj(t) { return T[t].rows.map(function (r) { var o = {}; T[t].cols.forEach(function (c, i) { o[c] = r[i]; }); return o; }); }
    function cell(v) { return v == null ? '' : v; }
    var usdRows = obj('int_orders_usd'), kept = usdRows.filter(function (r) { return r.order_id === orderId; }), ord = obj('stg_orders').filter(function (r) { return r.order_id === orderId; })[0];
    function node(id, o) { o.id = id; o.count = o.rows.length; o.sum = o.measure ? o.rows.reduce(function (s, r) { return s + (r.v[o.measure] || 0); }, 0) : null; o.mine = o.measure ? o.rows.reduce(function (s, r) { return s + (r.mine || 0); }, 0) : null; N.push(o); return o; }
    function plain(t, prev, extra) { return Object.assign({ name: t, cols: T[t].cols, rows: obj(t).map(function (r) { return { key: String(r.order_id), v: r, hero: r.order_id === orderId, from: prev ? [prev + '/' + r.order_id] : [] }; }) }, extra); }
    node('raw_orders', plain('raw_orders', null, { type: 'source', op: 'land', grain: 'one row per order', say: 'The order system drops its rows here untouched. Country codes are messy and the amounts are text, so nothing can be added up yet.' }));
    node('stg_orders', plain('stg_orders', 'raw_orders', { type: 'wtable', op: 'clean', mark: 'case upper(country_code)', grain: 'one row per order', say: 'Same rows, tidy columns: codes become country names, text becomes dates and numbers. One row in, one row out.' }));
    var k = node('int_orders_kept', plain('int_orders_kept', 'stg_orders', { type: 'wtable', op: 'filter', mark: "where status <> 'cancelled'", grain: 'one row per order', say: 'A row that fails the test is gone. Nothing marks the spot, so a wrong filter is easy to miss later.' }));
    var fx = obj('stg_fx_rates').map(function (r) { return { key: r.fx_key + '|' + r.rate_to_usd, v: r }; });
    var cnt = {};
    var u = node('int_orders_usd', { name: 'int_orders_usd', type: 'wtable', op: 'join', mark: 'left join', grain: fan ? 'should be one row per order' : 'one row per order', cols: T.int_orders_usd.cols, measure: 'amount_usd',
      side: { name: 'stg_fx_rates', cols: ['rate_month', 'currency', 'rate_to_usd'], rows: fx },
      say: fan ? 'The rates table now has two May rates for the yen. SQL returns every match, so each yen order in May comes out twice.' : 'Each order looks up its currency and month in the rates table, then multiplies. This only works if there is exactly one rate to find.',
      rows: usdRows.map(function (r) { var i = cnt[r.order_id] = (cnt[r.order_id] || 0) + 1, o = obj('stg_orders').filter(function (x) { return x.order_id === r.order_id; })[0], f = fx.filter(function (x) { return x.v.currency === o.currency && x.v.rate_month === r.order_month && x.v.rate_to_usd === r.rate_to_usd; })[0];
        return { key: r.order_id + (i > 1 ? '#' + i : ''), v: r, hero: r.order_id === orderId, mine: r.order_id === orderId ? r.amount_usd : 0, from: ['int_orders_kept/' + r.order_id, 'side/' + f.key], twice: i > 1 }; }) });
    node('fct_net_revenue', { name: 'fct_net_revenue', type: 'wtable', op: 'aggregate', mark: 'group by country, order_month', grain: 'one row per country and month', cols: T.fct_net_revenue.cols, measure: 'net_revenue_usd',
      say: fan ? 'Adding up hides the damage: Japan in May is one normal-looking row, but it is twice the real revenue.' : 'Many orders become one row per country and month. This is the table Pigment loads, and single orders can no longer be seen.',
      rows: obj('fct_net_revenue').map(function (r) { var mine = 0, from = []; u.rows.forEach(function (x) { if (x.v.country === r.country && x.v.order_month === r.order_month) { from.push('int_orders_usd/' + x.key); mine += x.mine; } }); return { key: r.country + '|' + r.order_month, v: r, hero: mine > 0, mine: mine, from: from }; }) });
    var f = N[N.length - 1], C = [], M = []; f.rows.forEach(function (r) { if (C.indexOf(r.v.country) < 0) C.push(r.v.country); if (M.indexOf(r.v.order_month) < 0) M.push(r.v.order_month); }); M.sort();
    node('pigment_metric', { name: 'Net revenue USD', type: 'metric', op: 'map', grain: 'Country × Month', formula: "'Revenue Load'.'Net Revenue USD'[BY SUM: 'Revenue Load'.Country, 'Revenue Load'.Month]", mark: '[BY SUM:', measure: 'v',
      say: 'Pigment turns rows into a grid. Country and Month stop being columns of text and become dimensions, so every later formula lines up on them without a join.',
      gridRows: C, gridCols: M.map(mon), rows: f.rows.map(function (r) { return { key: r.key, r: C.indexOf(r.v.country), c: M.indexOf(r.v.order_month), v: { v: r.v.net_revenue_usd }, hero: r.hero, mine: r.mine, from: ['fct_net_revenue/' + r.key] }; }) });
    var bad = S[variant].tests.filter(function (t) { return t.status !== 'pass'; });
    return { variant: variant, item: { label: 'Order ' + orderId, sub: ord.country + ', ' + mon(ord.order_month) + ', ' + ord.currency + ' ' + ord.amount_local.toLocaleString('en-US'), kind: 'row' }, nodes: N, dropped: !kept.length, expected: kept.length ? kept[0].amount_usd : 0, tests: S[variant].tests, failed: bad, truth: S.clean.tables.fct_net_revenue.rows.reduce(function (s, r) { return s + r[3]; }, 0), rateSide: u.side };
  }
  /* the trace shape agreed with Blockflow's end-to-end follow mode */
  function toShared(t) {
    var sys = { source: 'erp', wtable: 'dw', metric: 'epm' };
    return { v: 1, title: t.item.label + ', from order to plan', unit: 'USD', item: t.item, path: t.nodes.map(function (n) { return n.id; }), nodes: t.nodes.map(function (n, i) {
      var grid = n.type === 'metric', cols = grid ? n.gridCols : n.cols, rows = grid ? n.gridRows : n.rows.map(function (r) { return r.key; }), prev = t.nodes[i - 1], cells = [];
      function from(r, c) { return r.from.filter(function (f) { return f.indexOf('side/') !== 0 && prev; }).map(function (f) { var p = f.split('/'), pc = prev.cols.indexOf(c) >= 0 ? c : prev.measure || prev.cols[prev.cols.length - 1]; return p[0] + '/' + p.slice(1).join('/') + '·' + pc; }); }
      n.rows.forEach(function (r, ri) {
        if (grid) cells.push({ key: r.key, r: r.r, c: r.c, v: r.v.v, mine: r.mine, from: from(r, 'net_revenue_usd') });
        else n.cols.forEach(function (c, ci) { var x = r.v[c], o = { key: r.key + '·' + c, r: ri, c: ci, mine: c === n.measure ? r.mine : 0, from: from(r, c) }; if (typeof x === 'number') o.v = x; else o.text = x == null ? '' : String(x); cells.push(o); });
      });
      return { id: n.id, name: n.name, type: n.type, system: sys[n.type], grain: grid ? ['Country', 'Month'] : n.op === 'aggregate' ? ['Country', 'Month'] : ['Order'], inputs: prev ? [prev.id] : [], op: { kind: n.op, text: n.formula || '', mark: n.mark || '', say: n.say }, rows: rows.map(function (r) { return { key: r, label: r }; }), cols: cols.map(function (c) { return { key: c, label: c }; }), cells: cells, total: n.sum, mine: n.mine,
        checks: n.sum == null ? [] : [{ label: 'Total against the true revenue', ok: Math.abs(n.sum - t.truth) < 0.01, diff: Math.round((n.sum - t.truth) * 100) / 100 }] };
    }) };
  }

  /* ---------- lineage straight from each warehouse ---------- */
  function lineageSql(platform, rel, column) {
    var l = function (s) { return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, platform === 'databricks' ? "\\'" : "''") + "'"; };
    if (platform === 'databricks') return column
      ? 'SELECT DISTINCT source_table_full_name, source_column_name, target_column_name\nFROM system.access.column_lineage\nWHERE target_table_full_name = ' + l(rel) + '\n  AND target_column_name = ' + l(column) + '\n  AND event_date >= CURRENT_DATE() - INTERVAL 30 DAYS;'
      : 'SELECT source_table_full_name, MAX(event_time) AS last_used\nFROM system.access.table_lineage\nWHERE target_table_full_name = ' + l(rel) + '\n  AND source_table_full_name IS NOT NULL\n  AND event_date >= CURRENT_DATE() - INTERVAL 30 DAYS\nGROUP BY source_table_full_name\nORDER BY last_used DESC;';
    return 'SELECT distance, source_object_name, ' + (column ? 'source_column_name, ' : '') + 'target_object_name\nFROM TABLE(SNOWFLAKE.CORE.GET_LINEAGE(' + l(column ? rel + '.' + column : rel) + ', ' + (column ? "'COLUMN'" : "'TABLE'") + ", 'UPSTREAM', 5))\nORDER BY distance;";
  }

  root.Warehouse = { readManifest: readManifest, upstream: upstream, order: order, layout: layout, targets: targets, ops: ops, joinRisks: joinRisks, trace: trace, toShared: toShared, lineageSql: lineageSql, month: mon };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Warehouse;
})(typeof window !== 'undefined' ? window : globalThis);
