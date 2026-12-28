/* Pigment tour: the twelve screens, drawn as layers that can lift apart. An original teaching model of how each area
   works, in Tracer's own style. Numbers come from pigment-tour-data.js; typed formulas run through shared/pigment-calc.js.
   PTScreens.make(id, U, C, X) returns [{ id, x, y, w, h, z, html, cls }]; positions are pixels on a 1200 x 760 screen,
   z is how far the layer lifts when the screen is taken apart. */
(function () {
  'use strict';
  const D = window.PTData, W = 1200, H = 760, SB = 214, HD = 54;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => v == null ? '' : Math.round(v).toLocaleString('en-US'), k = (v) => v == null ? '' : (v / 1000).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'k', pc = (v) => (v * 100).toFixed(v * 100 % 1 ? 1 : 0) + '%';
  const I = { board: '<path d="M2 3h5v5H2zM9 3h5v3H9zM9 8h5v5H9zM2 10h5v3H2z"/>', block: '<path d="M8 2l6 3v6l-6 3-6-3V5z"/>', frame: '<path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3"/>', folder: '<path d="M2 4h4l1.5 2H14v7H2z"/>', dimension: '<path d="M3 4h10M3 8h7M3 12h4"/>', transaction: '<path d="M2 3h12v10H2zM2 6.5h12M2 10h12"/>', metric: '<path d="M2 13V9M6 13V5M10 13V7M14 13V3"/>', clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>', fx: '<path d="M10.5 2.5c-3-.6-3 1.500-3.200 3.500L6.500 13.500M4.500 7h5.500"/>', gear: '<circle cx="8" cy="8" r="2.500"/><path d="M8 1.500v2.500M8 12v2.500M1.500 8H4M12 8h2.500M3.500 3.500l1.700 1.700M10.800 10.800l1.700 1.700M12.500 3.500l-1.700 1.700M5.200 10.800l-1.700 1.700"/>', plus: '<path d="M8 3v10M3 8h10"/>', path: '<circle cx="3" cy="8" r="1.700"/><circle cx="13" cy="4" r="1.700"/><circle cx="13" cy="12" r="1.700"/><path d="M4.700 8c4 0 2.500-4 6.600-4M4.700 8c4 0 2.500 4 6.600 4"/>', agent: '<path d="M8 2l1.500 4.500L14 8l-4.500 1.500L8 14l-1.500-4.500L2 8l4.500-1.500z"/>', tick: '<path d="M3 8.500l3 3 7-7"/>', lock: '<path d="M3.500 7h9v6.500h-9zM5.500 7V5a2.500 2.500 0 0 1 5 0v2"/>' };
  const ic = (x) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${I[x] || I.block}</svg>`;
  const KIND = { metric: 'Metric', dimension: 'Dimension list', transaction: 'Transaction list' };
  const btn = (act, label, cls) => `<button type="button" data-act="${esc(act)}" class="${cls || ''}">${label}</button>`;
  /* formula text with blocks, lists and keywords told apart */
  const LISTS = ['Product', 'Region', 'Month', 'Orders', 'Family'], WORDS = /^(BY|REMOVE|SELECT|FILTER|ADD|EXCLUDE|SUM|CONSTANT|IF|CUMULATE|IFDEFINED|ISBLANK)$/;
  function fx(s) { return esc(s).replace(/&#39;[^&]*?&#39;|&quot;[^&]*?&quot;|[A-Za-z_]+/g, (t) => /^&#39;/.test(t) ? `<b class="fb">${t}</b>` : /^&quot;/.test(t) ? `<i class="fi">${t}</i>` : WORDS.test(t) ? `<b class="fk">${t}</b>` : LISTS.includes(t) ? `<b class="fd">${t}</b>` : D.BYNAME[t] ? `<b class="fb">${t}</b>` : t); }

  /* ---------- shared furniture ---------- */
  function side(on, o) {
    o = o || {}; const open = o.open || {}, row = (icn, t, c, cls, act) => `<button type="button" class="nav ${cls || ''}" ${act ? `data-act="${act}"` : 'tabindex="-1"'}>${ic(icn)}<span>${t}</span>${c !== '' && c != null ? `<em>${c}</em>` : ''}</button>`;
    const blocks = (o.blocks || D.BLOCKS), stray = blocks.filter((b) => b.f === '');
    return `<div class="appn"><i></i><b>Revenue planning</b></div><div class="tree">
      ${row('board', 'Boards', 1, on === 'board' ? 'on' : '', 'go:board')}${row('frame', 'Frames', 1, on === 'frame' ? 'on' : '', 'go:frame')}${row('block', 'Blocks', blocks.length, on === 'blocks' ? 'on' : '', 'go:folders')}
      <div class="fold">${D.FOLDERS.map((f) => { const bs = blocks.filter((b) => b.f === f.id); return row('folder', f.name, bs.length, (o.hot === f.id ? 'hot ' : '') + 'sub', 'fold:' + f.id) + (open[f.id] ? bs.map((b) => row(b.k, b.n, '', 'leaf ' + (on === b.id ? 'on' : '') + (b.isNew ? ' new' : ''))).join('') : ''); }).join('')}
      ${stray.map((b) => row(b.k, b.n, '', 'leaf stray')).join('')}</div></div>
      <div class="foot">${row('clock', 'History', '', on === 'history' ? 'on' : '', 'go:history')}${row('fx', 'Formula Playground', '', on === 'playground' ? 'on' : '', 'go:playground')}${row('gear', 'Settings', '', '')}</div>`;
  }
  const head = (icn, t, sub, right) => `<div class="hd">${ic(icn)}<b>${t}</b><span>${sub || ''}</span><div class="r">${right || ''}</div></div>`;
  const base = { id: 'base', x: 0, y: 0, w: W, h: H, z: 0, html: '', cls: 'base' };
  const S = (on, o) => ({ id: 'side', x: 0, y: 0, w: SB, h: H, z: 70, html: side(on, o), cls: 'side' });
  const Hd = (...a) => ({ id: 'head', x: SB, y: 0, w: W - SB, h: HD, z: 95, html: head(...a), cls: 'headl' });
  const L = (id, x, y, w, h, z, html, cls) => ({ id, x, y, w, h, z, html, cls: cls || 'pane' });

  /* a grid: rows x columns of numbers. hot(rowKey, colKey) marks the followed cell. */
  function grid(o) {
    const cell = (r, c) => { const v = o.val(r, c), t = v == null ? '' : typeof v === 'string' ? v : (o.fmt || n0)(v), h = o.hot && o.hot(r, c), kk = o.cls ? o.cls(r, c) : ''; return `<td class="${h ? 'hot ' : ''}${kk || ''}" ${o.act ? `data-act="${esc(o.act(r, c))}"` : ''}>${t}</td>`; };
    return `<table class="grid ${o.tight ? 'tight' : ''}${o.mini ? ' mini' : ''}"><thead><tr><th>${o.corner || ''}</th>${o.cols.map((c) => `<th>${esc(c.t || c)}</th>`).join('')}</tr></thead><tbody>${o.rows.map((r) => `<tr class="${r.total ? 'tot' : ''}"><th>${esc(r.t || r)}</th>${o.cols.map((c) => cell(r.k || r, c.k || c)).join('')}</tr>`).join('')}</tbody></table>`;
  }
  const M6 = D.MONTH.map((m) => ({ k: m, t: m.slice(0, 3) }));
  const regionGrid = (C, o) => grid(Object.assign({ corner: 'Net revenue', cols: M6, rows: D.REGION.concat([{ k: '*', t: 'All regions', total: 1 }]), val: (r, m) => r === '*' ? C.sum('by', m) : C.by[r + '|' + m], fmt: k, hot: (r, m) => r === 'EMEA' && m === 'Mar 27' }, o));
  function bars(C, h, o) { o = o || {}; const mx = 260000, w = o.w || 560, gw = (w - 40) / 6; return `<svg class="ch" viewBox="0 0 ${w} ${h}" role="img" aria-label="Net revenue by month and region">${[0, 100000, 200000].map((v) => { const y = h - 24 - v / mx * (h - 40); return `<path d="M36 ${y}H${w}" class="gl"/><text x="30" y="${y + 4}" text-anchor="end">${v / 1000}k</text>`; }).join('')}${D.MONTH.map((m, i) => { let y = h - 24; return D.REGION.map((r, j) => { const v = C.by[r + '|' + m] || 0, q = v / mx * (h - 40); y -= q; return `<rect x="${42 + i * gw}" y="${y + 1}" width="${gw - 14}" height="${Math.max(0, q - 1.5)}" rx="2" class="s${j}${r === 'EMEA' && m === 'Mar 27' ? ' hot' : ''}"/>`; }).join('') + `<text x="${42 + i * gw + (gw - 14) / 2}" y="${h - 7}" text-anchor="middle">${m.slice(0, 3)}</text>`; }).join('')}</svg><div class="lg"><i class="s0"></i>EMEA<i class="s1"></i>AMER<i class="s2"></i>APAC</div>`; }
  const kpi = (t, v, s, hot) => `<div class="kpi"><span>${t}</span><b class="${hot ? 'hotn' : ''}">${v}</b><small>${s}</small></div>`;

  const MAKE = {};
  /* 1. the whole app */
  MAKE.app = (U, C) => [base, S('board'), Hd('board', 'Revenue overview', 'Board', '<span class="tagb">Scenario: Default</span><button type="button" data-act="go:board">Edit</button>'),
    L('k1', 234, 72, 206, 104, 130, kpi('EMEA, Mar 27', k(C.by['EMEA|Mar 27']), 'Net revenue', 1), 'pane w'), L('k2', 454, 72, 206, 104, 130, kpi('All regions, Mar 27', k(C.sum('by', 'Mar 27')), 'Net revenue'), 'pane w'), L('k3', 674, 72, 206, 104, 130, kpi('First half', k(C.sum('by')), 'Net revenue'), 'pane w'),
    L('chart', 234, 190, 646, 290, 165, '<h4>Net revenue by month</h4>' + bars(C, 222, { w: 616 }), 'pane w'), L('grid', 234, 494, 646, 246, 200, '<h4>Net revenue by region</h4>' + regionGrid(C), 'pane w'),
    L('ai', 900, 54, 300, 706, 250, `<div class="aih">${ic('agent')}<b>AI agents</b></div><div class="tiles">${[['Modeler', 'Builds and changes blocks', 'go:agent'], ['Analyst', 'Answers questions about results', ''], ['Documentation', 'Writes up how the app works', ''], ['Your own agents', 'Set up for one team’s routine', '']].map((a) => `<button type="button" class="tile" ${a[2] ? `data-act="${a[2]}"` : 'tabindex="-1"'}><b>${a[0]}</b><small>${a[1]}</small></button>`).join('')}</div><div class="ask">Ask about this board</div>`, 'pane ai')];

  /* 2. folders and the list of all blocks */
  MAKE.folders = (U) => {
    const bl = D.BLOCKS.map((b) => b.id === 'check' ? Object.assign({}, b, { f: U.moved ? 'f11' : '' }) : b), out = [base, S('blocks', { blocks: bl, open: U.open || {}, hot: U.hot })];
    if (U.view === 'drawers') {
      out.push(Hd('block', 'Blocks by folder', D.FOLDERS.length + ' folders', btn('fview:table', 'Show as a list')));
      D.FOLDERS.forEach((f, i) => { const c = i % 4, r = (i / 4) | 0, bs = bl.filter((b) => b.f === f.id), x = 232 + c * 240, y = 76 + r * 336, on = U.hot === f.id;
        out.push(L('d' + i, x, y, 224, 318, on ? 210 : 60 + r * 20, `<button type="button" class="dh" data-act="fold:${f.id}">${ic('folder')}<b>${f.name}</b></button><p>${f.why}</p>`, 'pane drawer ' + (on ? 'lit' : '')));
        bs.forEach((b, j) => out.push(L('b_' + b.id, x + 14, y + 112 + j * 48, 196, 40, (on ? 270 : 95 + r * 20) + j * 22, `<div class="chip k-${b.k}">${ic(b.k)}<span>${b.n}</span></div>`, 'bare'))); });
      return out;
    }
    const f = U.type || 'all', rows = bl.filter((b) => f === 'all' || b.k === f);
    out.push(Hd('block', 'All blocks', rows.length + ' shown'));
    out.push(L('filt', 234, 68, 946, 44, 130, `<div class="seg">${[['all', 'All'], ['transaction', 'Transactions'], ['dimension', 'Dimensions'], ['metric', 'Metrics']].map((t) => btn('ftype:' + t[0], t[1], f === t[0] ? 'on' : '')).join('')}</div><div class="r">${U.pick ? btn('fmove', 'Move to folder', 'go') : ''}${btn('fview:drawers', 'Show as folders')}</div>`, 'bare bar'));
    out.push(L('tbl', 234, 122, 946, 620, 100, `<table class="list"><thead><tr><th></th><th>Name</th><th>Type</th><th>Folder</th><th>Built from</th></tr></thead><tbody>${rows.map((b) => `<tr class="${b.id === 'check' && (U.pick || !U.moved) ? 'sel' : ''}"><td><button type="button" class="cb ${b.id === 'check' && U.pick ? 'on' : ''}" data-act="fpick:${b.id}" aria-label="Select ${esc(b.n)}">${b.id === 'check' && U.pick ? ic('tick') : ''}</button></td><td>${ic(b.k)}${b.n}</td><td>${KIND[b.k]}</td><td>${(D.FOLDERS.find((x) => x.id === b.f) || { name: '<em class="none">No folder</em>' }).name}</td><td class="mono">${b.formula ? fx(b.formula.length > 46 ? b.formula.slice(0, 44) + '…' : b.formula) : b.input ? 'Typed in' : b.k === 'transaction' ? b.items + ' loaded rows' : b.items ? b.items + ' items' : 'Typed in'}</td></tr>`).join('')}</tbody></table>`));
    return out;
  };

  /* 3. one metric: formula, pages as depth, pivot */
  MAKE.metric = (U, C) => {
    const reg = U.page || 'EMEA', piv = U.pivot || 'pages', out = [base, S('net', { open: { f22: 1 } }), Hd('metric', 'Net revenue', 'Metric, 3 dimensions', btn('mview', U.fan ? 'Stack the pages' : 'Fan out the pages') + btn('go:diagram', ic('path')))];
    out.push(L('fbar', 234, 68, 946, 54, 210, `<div class="fbar">${ic('fx')}<code>${fx(D.BLOCK.net.formula)}</code>${btn('go:playground', 'Open in playground')}</div>`, 'pane'));
    const pg = (r) => grid({ corner: r, cols: M6, rows: D.PRODUCT.concat([{ k: '*', t: 'All products', total: 1 }]), val: (p, m) => p === '*' ? C.by[r + '|' + m] : C.net[p + '|' + r + '|' + m], hot: (p, m) => U.cell ? U.cell === p + '|' + r + '|' + m : r === 'EMEA' && m === 'Mar 27' && p === '*', act: (p, m) => 'cell:' + p + '|' + r + '|' + m });
    out.push(L('pv', 960, 136, 220, 330, 150, `<h4>Pivot</h4>${[['Pages', piv === 'pages' ? ['Region'] : []], ['Columns', ['Month']], ['Rows', piv === 'rows' ? ['Region', 'Product'] : ['Product']]].map((s) => `<div class="slot"><span>${s[0]}</span>${s[1].map((d) => `<i class="dim">${d}</i>`).join('') || '<i class="dim no">empty</i>'}</div>`).join('')}${btn('pivot', piv === 'pages' ? 'Move Region to rows' : 'Move Region to pages', 'go wide')}`));
    if (piv === 'rows') {
      const rows = []; D.REGION.forEach((r) => { rows.push({ k: '*|' + r, t: r, total: 1 }); D.PRODUCT.forEach((p) => rows.push({ k: p + '|' + r, t: '   ' + p })); });
      out.push(L('p0', 234, 136, 712, 604, 120, grid({ tight: 1, corner: 'Region, product', cols: M6, rows, val: (q, m) => { const [p, r] = q.split('|'); return p === '*' ? C.by[r + '|' + m] : C.net[q + '|' + m]; }, hot: (q, m) => q === '*|EMEA' && m === 'Mar 27' })));
    } else {
      out.push(L('sel', 234, 136, 712, 40, 200, `<div class="seg"><span>Region</span>${D.REGION.map((r) => btn('page:' + r, r, r === reg ? 'on' : '')).join('')}</div>`, 'bare bar'));
      const ord = [reg].concat(D.REGION.filter((r) => r !== reg));
      D.REGION.forEach((r) => { const i = ord.indexOf(r), f = U.fan ? 1 : 0; out.push(Object.assign(L('p' + D.REGION.indexOf(r), 234 + i * 22 * f, 186 + (2 - i) * 74 * f, 712, 262, 150 - i * (f ? 58 : 8), pg(r), 'pane sheet'), { hide: !f && i > 0, abs: f })); });
    }
    if (U.cell) { const [p, r, m] = U.cell.split('|'), q = p + '|' + r + '|' + m; out.push(L('why', 330, 474, 560, p === '*' ? 206 : 116, 300, p === '*' ? `<h4>${r}, ${m}: ${n0(C.by[r + '|' + m])}</h4><table class="tie">${D.PRODUCT.map((x) => `<tr><td>${x}</td><td>${C.net[x + '|' + r + '|' + m] == null ? 'blank' : n0(C.net[x + '|' + r + '|' + m])}</td></tr>`).join('')}<tr class="t"><td>Adds up to</td><td>${n0(C.sum('net', r, m))}</td></tr></table>` : C.net[q] == null ? `<h4>${p}, ${r}, ${m} is blank</h4><p>No orders that month, so nothing is stored and nothing is calculated.</p>` : `<h4>${p}, ${r}, ${m}</h4><div class="eq"><span><b>${n0(C.units[q])}</b>units</span>×<span><b>${n0(C.price[p])}</b>list price</span>×<span><b>${pc(1 - C.disc[r])}</b>after discount</span>=<span class="hotn"><b>${n0(C.net[q])}</b>net revenue</span></div>`)); }
    return out;
  };

  /* 4. formula playground: what is typed really runs */
  const memo = new Map();
  function run(src, dims, X) {
    const key = JSON.stringify([src, dims, X && X.m]); if (memo.has(key)) return memo.get(key);
    let out; try {
      const PC = window.PigmentCalc, mk = (d) => D.calcModel(X && X.m, { 'Playground draft': { dims: d, formula: src } });
      let ds = dims; if (!ds) { const st = PC.session(mk(['Month'])).explain('Playground draft'), f = st.filter((s) => s.kind === 'fit').pop(); ds = (f && f.inputs[0] && f.inputs[0].dims || ['Month']).slice(); }
      const v = PC.run(mk(ds.length ? ds : ['Month']), ['Playground draft']).values['Playground draft']; out = { dims: ds.length ? ds : ['Month'], rows: v.rows };
      out.at = Object.fromEntries(v.rows.map((r) => [out.dims.map((d) => r.at[d]).join('|'), r.v]));
    } catch (e) { out = { err: String(e.message || e).replace('Playground draft', 'this formula') }; }
    if (memo.size > 200) memo.clear(); memo.set(key, out); return out;
  }
  const items = (d) => ({ Product: D.PRODUCT, Region: D.REGION, Month: D.MONTH, Family: ['Self-serve', 'Sales-led'] }[d] || []);
  function resultGrid(R, o) {
    o = o || {}; const ds = R.dims.filter((d) => d !== 'Month'), hasM = R.dims.includes('Month'); if (R.dims.includes('Orders')) return '<p class="pad">This result is by order line. Add it up with BY to read it here.</p>';
    let rows = [[]]; ds.forEach((d) => { rows = rows.flatMap((r) => items(d).map((x) => r.concat([[d, x]]))); });
    const key = (r, m) => R.dims.map((d) => d === 'Month' ? m : r.find((q) => q[0] === d)[1]).join('|'), mm = hasM ? M6 : [{ k: '', t: 'Value' }];
    const lab = (r) => r.map((q) => q[1]).join(', ') || 'Value';
    return grid({ tight: rows.length > 7, mini: o.mini, corner: ds.join(', ') || 'Result', cols: mm, rows: rows.map((r) => ({ k: r, t: lab(r) })), fmt: (v) => Math.abs(v) < 1.01 && v % 1 ? v.toFixed(2) : n0(v), val: (r, m) => { const v = R.at[key(r, m)]; return v === undefined ? null : v; }, cls: o.cls && ((r, m) => o.cls(key(r, m))), hot: (r, m) => m === 'Mar 27' && r.some((q) => q[1] === 'EMEA') && r.length === 1 });
  }
  MAKE.playground = (U, C, X) => {
    const out = [base, S('playground'), Hd('fx', 'Formula Playground', 'Nothing here changes the model', btn('pcmp', U.cmp ? 'Comparison mode: on' : 'Comparison mode: off', U.cmp ? 'on' : '') + btn(U.cmp ? 'prep' : 'pmake', U.cmp ? 'Replace with draft formula' : U.made ? 'Metric created (sample)' : 'Create metric', 'go'))];
    const dims = U.mode === 'custom' ? (U.dims || ['Region', 'Month']) : null, R = run(U.f || '0', dims, X);
    out.push(L('mode', 234, 66, 946, 44, 150, `<div class="seg">${btn('pmode:auto', 'Auto', U.mode !== 'custom' ? 'on' : '')}${btn('pmode:custom', 'Custom', U.mode === 'custom' ? 'on' : '')}</div><div class="dims"><span>${U.mode === 'custom' ? 'You choose the dimensions' : 'The formula decides the dimensions'}</span>${U.mode === 'custom' ? ['Product', 'Region', 'Month'].map((d) => btn('pdim:' + d, d, 'dim ' + (dims.includes(d) ? '' : 'no'))).join('') : (R.dims || []).map((d) => `<i class="dim">${d}</i>`).join('')}</div>`, 'bare bar'));
    const ed = (v, act, lab) => `<label class="ed"><span>${lab}</span><div class="edw"><pre aria-hidden="true">${fx(v)} </pre><textarea data-in="${act}" spellcheck="false" rows="2" aria-label="${lab}">${esc(v)}</textarea></div></label>`;
    if (!U.cmp) {
      out.push(L('ed', 234, 120, 946, 104, 250, ed(U.f || '', 'f', 'Formula')));
      out.push(L('try', 234, 236, 946, 42, 200, `<div class="pre">${[['Add up products', "'Net revenue'[REMOVE: Product]"], ['Group by family', "'Net revenue'[BY SUM: Product.Family]"], ['One region', "'Net revenue'[SELECT: Region.\"EMEA\"]"], ['Only over 20,000', "'Net revenue'[FILTER: 'Net revenue' > 20000]"], ['Running total', "CUMULATE('Net revenue by region', Month)"]].map((p) => btn('pf:' + p[1], p[0], U.f === p[1] ? 'on' : '')).join('')}</div>`, 'bare bar'));
      out.push(L('res', 234, 290, 946, 452, 120, R.err ? `<div class="err"><b>This formula does not run yet</b><p>${esc(R.err)}</p></div>` : `<h4>Result <small>${R.rows.length} cells hold a value</small></h4>` + resultGrid(R), 'pane'));
    } else {
      const G = run(U.g || '0', R.dims, X), same = (q) => { const a = R.at && R.at[q], b = G.at && G.at[q]; return (a === undefined && b === undefined) || (a !== undefined && b !== undefined && Math.abs(a - b) < 0.005); };
      const keys = R.at && G.at ? [...new Set(Object.keys(R.at).concat(Object.keys(G.at)))] : [], bad = keys.filter((q) => !same(q));
      out.push(L('ed', 234, 120, 466, 104, 220, ed(U.f || '', 'f', 'Current formula')), L('ed2', 714, 120, 466, 104, 280, ed(U.g || '', 'g', 'Draft formula')));
      out.push(L('try', 234, 236, 946, 42, 200, `<div class="pre"><span>Try a draft:</span>${[['Same answer, one step', "'Units sold' * 'List price' * (1 - Discount)"], ['Forgot the brackets', "'Gross revenue' * 1 - Discount"]].map((p) => btn('pg:' + p[1], p[0], U.g === p[1] ? 'on' : '')).join('')}</div>`, 'bare bar'));
      out.push(L('res', 234, 290, 466, 390, 110, R.err ? `<div class="err"><p>${esc(R.err)}</p></div>` : resultGrid(R, { mini: 1 })), L('res2', 714, 290, 466, 390, 170, G.err ? `<div class="err"><p>${esc(G.err)}</p></div>` : resultGrid(G, { mini: 1, cls: (q) => same(q) ? '' : 'diff' })));
      out.push(L('ver', 234, 692, 946, 50, 260, `<div class="ver ${bad.length || G.err ? 'n' : 'y'}">${G.err ? 'The draft does not run yet' : bad.length ? `<b>${bad.length} of ${keys.length} cells differ.</b> The draft changes the answer.` : `<b>All ${keys.length} cells match.</b> The draft is safe to swap in.`}</div>`));
    }
    return out;
  };

  /* 5. dependency diagram: columns run from source to result */
  const POS = { orders: [0, 1], price: [1, 0], units: [1, 1.500], discount: [2, 0], gross: [2, 1.100], check: [2, 2.500], net: [3, 0.800], byregion: [4, 1.100] };
  const RIGHTS = { orders: 'n', price: 'y', units: 'p', gross: 'p', discount: 'p', net: 'p', byregion: 'p', check: 'y' };
  MAKE.diagram = (U) => {
    const at = U.at || 'net', only = U.path ? new Set(D.pathTo(U.path[0], U.path[1])) : U.dir === 'up' ? new Set(D.upstream(at).concat(at)) : U.dir === 'down' ? new Set(D.downstream(at).concat(at)) : null, B = D.BLOCK[at];
    const xy = (id) => [246 + POS[id][0] * 190, 214 + POS[id][1] * 142], out = [base, S('', {}), Hd('path', 'Dependency diagram', B.n, btn('dacc', U.acc ? 'Hide access rights' : 'Show access rights', U.acc ? 'on' : ''))];
    out.push(L('dbar', 234, 66, 946, 92, 260, `<div class="fbar">${ic('fx')}<code>${B.formula ? fx(B.formula) : B.input ? 'Typed in by people' : 'Loaded rows'}</code></div><div class="seg">${btn('ddir:', 'Everything', !U.dir && !U.path ? 'on' : '')}${btn('ddir:up', 'Upstream', U.dir === 'up' ? 'on' : '')}${btn('ddir:down', 'Downstream', U.dir === 'down' ? 'on' : '')}<span>Focus on the path to</span>${btn('dpath:discount|byregion', 'Net revenue by region', U.path ? 'on' : '')}</div>`, 'pane'));
    const ids = Object.keys(POS), zz = (id) => 60 + POS[id][0] * 58; out.lines = [];
    D.LINKS.forEach(([a, b]) => { const p = xy(a), q = xy(b); out.lines.push({ id: a + '-' + b, a: [p[0] + 164, p[1] + 38, zz(a)], b: [q[0], q[1] + 38, zz(b)], off: only && !(only.has(a) && only.has(b)), hot: U.path && only.has(a) && only.has(b) }); });
    ids.forEach((id) => { const b = D.BLOCK[id], p = xy(id); out.push(L('n_' + id, p[0], p[1], 164, 76, zz(id), `<button type="button" class="node k-${b.k} ${id === at ? 'at' : ''} ${U.acc ? 'a-' + RIGHTS[id] : ''}" data-act="dnode:${id}"><span>${ic(b.k)}${KIND[b.k].split(' ')[0]}</span><b>${b.n}</b><small>${U.acc ? { y: 'Full access', p: 'Partial access', n: 'No access' }[RIGHTS[id]] : b.dims ? b.dims.join(', ') : b.items + ' rows'}</small></button>`, 'bare node-l ' + (only && !only.has(id) ? 'off' : ''))); });
    if (U.acc) out.push(L('mem', 860, 680, 320, 56, 240, '<div class="fbar"><span>Member</span><b>EMEA planner</b></div>'));
    return out;
  };

  /* 6. modeler agent */
  const PLAN = [['Create metric', 'Revenue target', 'By Region and Month, typed in', '03. Assumptions'], ['Create metric', 'Gap to target', "'Net revenue by region' - 'Revenue target'", '30. Reporting'], ['Create view', 'Gap by region', 'Months across, regions down', 'Gap to target']];
  MAKE.agent = (U) => {
    const done = U.done || 0, mode = U.amode || 'Plan', extra = [{ id: 'tgt', n: 'Revenue target', k: 'metric', f: 'f03', isNew: 1 }, { id: 'gap', n: 'Gap to target', k: 'metric', f: 'f30', isNew: 1 }].slice(0, Math.min(done, 2));
    const out = [base, S('', { blocks: D.BLOCKS.concat(extra), open: done ? { f03: 1, f30: 1 } : {} }), Hd('agent', 'Modeler agent', 'Revenue planning')];
    out.push(L('main', 234, 70, 480, 672, 60, done >= 2 ? `<h4>Gap to target</h4><div class="fbar in">${ic('fx')}<code>${fx(PLAN[1][2])}</code></div>${done > 2 ? regionTarget() : '<p class="pad">The metric exists. No view yet.</p>'}` : `<h4>What the agent can see</h4><p class="pad">The blocks in this app, their formulas and how they connect. It works with the rights of the person asking.</p><div class="see">${D.BLOCKS.filter((b) => b.k !== 'dimension').map((b) => `<span class="chip k-${b.k}">${ic(b.k)}${b.n}</span>`).join('')}</div>`));
    const step = (p, i) => `<div class="pstep ${i < done ? 'ok' : i === done && mode === 'Build' ? 'now' : ''}"><b>${i < done ? ic('tick') : i + 1 + '. '}${p[0]}: ${p[1]}</b><small class="${i === 1 ? 'mono' : ''}">${i === 1 ? fx(p[2]) : p[2]}</small><small>In ${p[3]}</small>${i === done && mode === 'Build' ? `<div class="bt">${btn('aok', 'Accept', 'go')}${i === 1 ? btn('go:playground', 'Preview') : ''}${btn('ano', 'Reject')}</div>` : ''}</div>`;
    out.push(L('chat', 732, 70, 448, 556, 240, `<div class="msgs"><div class="me">Compare net revenue by region with a target, and show me the gap.</div>${U.stage >= 1 ? `<div class="bot">${mode === 'Ask' ? 'You already have Net revenue by region. A target metric with the same two dimensions, and one subtraction, would do it. I have not changed anything.' : 'Here is the plan. It will change one app: Revenue planning.'}</div>` : ''}${U.stage >= 2 && mode !== 'Ask' ? PLAN.map(step).join('') : ''}${done > 2 ? '<div class="bot">Done. Three changes, all in the app history under your name.</div>' : ''}</div>`, 'pane chat'));
    out.push(L('ctl', 732, 638, 448, 104, 330, `<div class="seg">${['Ask', 'Plan', 'Build'].map((m) => btn('amode:' + m, m, m === mode ? 'on' : '')).join('')}</div><div class="auto"><span>${mode === 'Ask' ? 'Reads only' : mode === 'Plan' ? 'Writes a plan, changes nothing' : 'Changes the app, one approval each'}</span></div>`));
    return out;
  };
  const TARGET = { EMEA: 68000, AMER: 130000, APAC: 11000 };
  function regionTarget() { const C = MAKE.C; return grid({ tight: 1, corner: 'Gap', cols: M6, rows: D.REGION, fmt: (v) => (v > 0 ? '+' : '−') + k(Math.abs(v)), val: (r, m) => C.by[r + '|' + m] - TARGET[r], cls: (r, m) => C.by[r + '|' + m] < TARGET[r] ? 'neg' : '' }) + `<p class="pad">Target each month: EMEA 68k, AMER 130k, APAC 11k.</p>`; }

  /* 7. board in edit mode. widgets sit on a 12-column canvas */
  const WT = [['kpi', 'KPI'], ['chart', 'Chart'], ['grid', 'Grid'], ['text', 'Text'], ['button', 'Action button'], ['space', 'Spacer']], CW = 57, RH = 52, CX = 234, CY = 74;
  const WID = [{ id: 'w1', t: 'kpi', c: 0, r: 0, w: 4, h: 3 }, { id: 'w2', t: 'chart', c: 4, r: 0, w: 8, h: 6 }, { id: 'w3', t: 'grid', c: 0, r: 6, w: 12, h: 5 }];
  const body = (w, C) => w.t === 'kpi' ? kpi('EMEA, Mar 27', k(C.by['EMEA|Mar 27']), 'Net revenue', 1) : w.t === 'chart' ? '<h4>Net revenue by month</h4>' + bars(C, Math.max(120, w.h * RH - 106), { w: w.w * CW - 40 }) : w.t === 'grid' ? '<h4>Net revenue by region</h4>' + regionGrid(C, { tight: 1 }) : w.t === 'text' ? '<h4>How to read this board</h4><p>Net revenue is after discount.</p>' : w.t === 'button' ? '<button type="button" class="go wide" data-act="go:frame">Open the discount frame</button>' : '<div class="sp"></div>';
  MAKE.board = (U, C) => {
    const ed = U.edit, ws = U.ws || WID, out = [base, S('board'), Hd('board', 'Revenue overview', ed ? 'Editing' : 'Board', ed ? btn('bdone', 'Done', 'go') : btn('bedit', 'Edit'))];
    if (ed) { out.push(L('cv', CX, CY, CW * 12, RH * 12.500, 20, '', 'canvas')); out.push(L('pal', 946, 74, 238, 420, 230, `<h4>Add a widget</h4>${WT.map((w) => btn('badd:' + w[0], `<i class="gl-${w[0]}"></i>${w[1]}`, 'wt')).join('')}`)); if (U.sel) { const w = ws.find((q) => q.id === U.sel); if (w) out.push(L('set', 946, 508, 238, 234, 230, `<h4>${WT.find((q) => q[0] === w.t)[1]}</h4><p>${w.w} of 12 columns wide</p><div class="bt">${btn('bw:-1', 'Narrower')}${btn('bw:1', 'Wider')}</div><div class="bt">${btn('bdup', 'Duplicate')}${btn('bdel', 'Remove')}</div>`)); } }
    ws.forEach((w, i) => out.push(Object.assign(L('w_' + w.id, CX + w.c * CW + 5, CY + w.r * RH + 5, w.w * CW - 10, w.h * RH - 10, ed ? (w.id === U.sel ? 240 : 110 + (i % 3) * 14) : 90, (ed ? `<div class="grip" data-drag="${w.id}"><span></span></div>` : '') + body(w, C) + (ed ? `<div class="rs" data-size="${w.id}"></div>` : ''), 'pane w t-' + w.t + ' ' + (ed ? 'edit ' : '') + (w.id === U.sel ? 'sel' : '')), { act: ed ? 'bsel:' + w.id : '' })));
    return out;
  };

  /* 8. a frame, taken apart into what it is made of */
  MAKE.frame = (U, C, X) => {
    const d = U.d == null ? C.disc.EMEA : U.d, E = D.calc(Object.assign({}, X.m, { discount: Object.assign({}, (X.m || {}).discount, { EMEA: d }) })), now = C.sum('by', 'EMEA'), nx = E.sum('by', 'EMEA'), g = (x, y, w, h, z, id, t, b, c) => L(id, x, y, w, h, z, `<h4>${t}</h4>${b}`, c);
    const out = [base, S('frame'), Hd('frame', 'EMEA discount desk', 'Frame', `<span class="tagb">${U.pub ? 'Published' : 'Draft'}</span>` + btn('fpub', U.pub ? 'Edit' : 'Publish', U.pub ? '' : 'go'))];
    const flat = (X.ex || 0) < 0.3, st = (l) => Object.assign(l, { hide: flat });
    out.push(st(g(234, 74, 946, 668, 40, 'data', 'The model', `<div class="see big">${['discount', 'net', 'byregion', 'region', 'month'].map((q) => `<span class="chip k-${D.BLOCK[q].k}">${ic(D.BLOCK[q].k)}${D.BLOCK[q].n}</span>`).join('')}</div>`, 'pane strata s-data')));
    out.push(st(g(262, 94, 890, 628, 170, 'sdk', 'The one way in and out', '<div class="ports"><span>Reads: Net revenue by region</span><span>Writes: Discount</span></div>', 'pane strata s-sdk')));
    out.push(st(g(290, 114, 834, 588, 300, 'code', 'The frame’s own code, in a sealed box', `<pre class="code">read  Net revenue by region, live\nread  Discount for EMEA\ndraw  a dial and seven bars\nwhen  someone moves the dial\n      work out the new total\nwhen  they press Save\n      ask, then write Discount</pre>`, 'pane strata s-code')));
    const mx = 130000; out.push(L('ui', 318, 134, 778, 548, 430, `<div class="desk"><div class="dl"><span>EMEA discount</span><b class="big">${pc(d)}</b><input type="range" min="0" max="20" step="0.500" value="${d * 100}" data-in="disc" aria-label="EMEA discount"><p>First half goes from ${k(now)} to</p><b class="big hotn">${k(nx)}</b><p>${Math.abs(nx - now) < 1 ? 'No change yet' : (nx > now ? '+' : '−') + k(Math.abs(nx - now)) + ' across ' + D.PRODUCT.length + ' products'}</p>${btn('fsave', 'Save to the model', 'go')}</div><div class="dr">${D.MONTH.map((m) => { const a = C.by['EMEA|' + m], b = E.by['EMEA|' + m]; return `<div class="col"><i class="was" style="height:${a / mx * 330}px"></i><i class="is" style="height:${b / mx * 330}px"></i><span>${m.slice(0, 3)}</span></div>`; }).join('')}</div></div>`, 'pane uif'));
    if (U.ask) out.push(L('dlg', 470, 280, 470, 156, 560, `<h4>Let this frame change Discount?</h4><p>EMEA goes from ${pc(C.disc.EMEA)} to ${pc(d)}.</p><div class="bt">${btn('fok', 'Just once', 'go')}${btn('fok', 'For this session')}${btn('fno', 'Deny')}</div>`, 'pane dlg'));
    return out;
  };

  /* 9. scenarios: same formulas, separate inputs */
  const SCN = [['Default', {}], ['Upside', { price: { Business: 990 } }], ['Downside', { discount: { EMEA: 0.12, AMER: 0.09, APAC: 0.14 } }]];
  MAKE.scenario = (U) => {
    const on = U.on || ['Default'], out = [base, S('board'), Hd('board', 'Revenue overview', 'Board', '')], cs = SCN.map((s) => D.calc(s[1]));
    out.push(L('pick', 234, 68, 946, 48, 260, `<div class="seg"><span>Scenario:</span>${SCN.map((s) => btn('scn:' + s[0], (on.includes(s[0]) ? on.indexOf(s[0]) + 1 + '. ' : '') + s[0], on.includes(s[0]) ? 'on' : '')).join('')}</div>`, 'bare bar'));
    SCN.forEach((s, i) => { const a = on.indexOf(s[0]), v = cs[i], act = a >= 0; out.push(Object.assign(L('s' + i, U.fan ? 250 + i * 40 : 234, U.fan ? 130 + (2 - i) * 124 : 128 + Math.max(0, a) * 204, U.fan ? 800 : 946, 192, U.fan ? 300 - i * 110 : 110, `<h4>${s[0]} <small>${['Every input as loaded', 'Business list price up from 900 to 990', 'Every discount four points deeper'][i]}</small></h4>` + grid({ tight: 1, corner: 'Net revenue', cols: M6.concat([{ k: '#', t: 'First half' }]), rows: D.REGION.concat([{ k: '*', t: 'All regions', total: 1 }]), fmt: k, val: (r, m) => v.sum('by', ...[r, m].filter((x) => x !== '*' && x !== '#')), hot: (r, m) => r === 'EMEA' && m === 'Mar 27' && i === 0 })), { hide: !U.fan && !act, abs: U.fan })); });
    return out;
  };

  /* 10. access rights: strictest answer wins, blank means no */
  const WHO = { 'Finance lead': { role: 'Modeler', rw: 'rw', reg: { EMEA: 'rw', AMER: 'rw', APAC: 'rw' } }, 'EMEA planner': { role: 'Contributor', rw: 'rw', reg: { EMEA: 'rw', AMER: 'r', APAC: '' } }, 'Board member': { role: 'Reader', rw: 'r', reg: { EMEA: 'rw', AMER: 'rw', APAC: 'rw' } } };
  MAKE.access = (U, C) => {
    const w = U.who || 'EMEA planner', q = WHO[w], res = (r) => !q.reg[r] ? '' : q.rw === 'r' || q.reg[r] === 'r' ? 'r' : 'rw', T = { rw: 'Read and write', r: 'Read only', '': 'Blank' }, out = [base, S(''), Hd('lock', 'Who sees what', 'Net revenue by region')];
    out.push(L('who', 234, 68, 946, 48, 260, `<div class="seg"><span>View as</span>${Object.keys(WHO).map((x) => btn('who:' + x, x, x === w ? 'on' : '')).join('')}</div>`, 'bare bar'));
    const sheet = (id, y, z, t, f, sub) => L(id, 234, y, 460, 138, z, `<h4>${t} <small>${sub}</small></h4>${D.REGION.map((r) => `<div class="rt t-${f(r) || 'no'}"><b>${r}</b><span>${T[f(r)]}</span></div>`).join('')}`);
    out.push(sheet('role', 132, 330, 'Role', () => q.rw, q.role), sheet('rule', 284, 220, 'Rule by region', (r) => q.reg[r], 'an access rights metric'), sheet('eff', 436, 110, 'What applies', res, 'the strictest of the two'));
    out.push(L('view', 714, 132, 466, 330, 330, `<h4>What the ${w[0] === 'E' ? w : w.toLowerCase()} sees</h4>` + grid({ corner: 'Net revenue', cols: M6.slice(0, 4), rows: D.REGION, fmt: k, val: (r, m) => res(r) ? C.by[r + '|' + m] : null, cls: (r) => 'c-' + (res(r) || 'no') }) + '<p class="pad">White cells can be changed where the block takes input. Grey can only be read. Hatched is hidden.</p>'));
    return out;
  };

  /* 11. history and profiling. timings are invented */
  const HIST = [['09:42', 'Priya', 'Discount', 'Edit', '8% to 6%'], ['09:31', 'Modeler agent, for Priya', 'Units check', 'Formula', 'Added'], ['09:02', 'Scheduled load', 'Orders', 'Import', D.LINES.length + ' rows'], ['Yesterday', 'Sam', 'List price', 'Edit', '850 to 900']];
  const PROF = [['Net revenue', 4, 18, 21], ['Net revenue by region', 26, 9, 6], ['Board: Revenue overview', 38, 12, 24]];
  MAKE.history = (U) => {
    const out = [base, S('history'), Hd('clock', 'History', 'Every change, who made it, before and after')];
    out.push(L('log', 234, 72, 946, 268, 110, `<table class="list"><thead><tr><th>Time</th><th>Member</th><th>Object</th><th>Action</th><th>Value</th><th></th></tr></thead><tbody>${HIST.map((h, i) => `<tr class="${i === 0 && U.prof ? 'sel' : ''}">${h.map((x) => `<td>${x}</td>`).join('')}<td>${i === 0 ? btn('hprof', 'Profile update') : ''}</td></tr>`).join('')}</tbody></table>`));
    if (U.prof) out.push(L('prof', 234, 356, 946, 300, 260, `<h4>What that edit set off <small>timings are an illustration</small></h4><div class="pf"><div class="pfr h"><span></span><div><i style="left:0">0 ms</i><i style="left:50%">40 ms</i><i style="left:97%">80 ms</i></div><em>Rows written</em></div>${PROF.map((p, i) => `<div class="pfr"><span>${p[0]}</span><div><b class="wait" style="left:${p[1] / 0.800}%;width:${p[2] / 0.800}%"></b><b class="run" style="left:${(p[1] + p[2]) / 0.800}%;width:${p[3] / 0.800}%"></b></div><em>${i === 0 ? MAKE.C.emeaCells : i === 1 ? 6 : ''}</em></div>`).join('')}</div><div class="lg"><i class="wait"></i>Waiting its turn<i class="run"></i>Calculating</div><p class="pad">Gross revenue and Units sold are not in the list. Nothing they depend on changed, so they did not run.</p>`));
    return out;
  };

  /* 12. test and deploy */
  const DIFF = [['Revenue target', 'New metric'], ['Gap to target', 'New metric'], ['Net revenue', 'Formula changed'], ['EMEA discount desk', 'New frame']];
  MAKE.deploy = (U) => {
    const on = U.off || {}, n = DIFF.filter((d, i) => !on[i]).length, out = [base, S(''), Hd('block', 'Test and deploy', U.sent ? 'Production is up to date' : n + ' changes ready', btn('dpush', U.sent ? 'Start again' : 'Deploy to production', 'go'))];
    out.push(L('prod', 700, 76, 480, 666, 40, '<h4>Production <small>what everyone uses</small></h4><p class="pad">Structure arrives here only by a deployment. People keep entering data as normal.</p>', 'pane env'), L('dev', 234, 76, 446, 666, 190, '<h4>Development <small>where you build</small></h4><p class="pad">Compare finds what is different. Leave out anything that is not ready.</p>', 'pane env'));
    DIFF.forEach((d, i) => { const go = U.sent && !on[i]; out.push(L('x' + i, go ? 724 : 258, 190 + i * 104, 398, 88, go ? 64 : 250 + i * 8, `<button type="button" class="node ${on[i] ? 'skip' : ''}" data-act="dskip:${i}"><b>${d[0]}</b><small>${on[i] ? 'Left out' : go ? 'Deployed' : d[1]}</small></button>`, 'bare')); });
    return out;
  };

  window.PTScreens = { W, H, WID, CW, RH, run, fx, esc, n0, k, pc, SCN, make(id, U, C, X) { MAKE.C = C; C.emeaCells = Object.keys(C.net).filter((q) => q.includes('|EMEA|')).length; return MAKE[id](U || {}, C, X || {}); } };
})();
