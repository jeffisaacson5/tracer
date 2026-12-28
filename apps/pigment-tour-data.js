/* Pigment tour: the one small sample model every screen of the tour reads, and the sums on it. No drawing here.
   Company and figures are invented. Works in the page (window.PTData) and in node (tools/test_tour.cjs). */
(function (root) {
  'use strict';
  const PRODUCT = ['Starter', 'Team', 'Business', 'Enterprise'], REGION = ['EMEA', 'AMER', 'APAC'], MONTH = ['Jan 27', 'Feb 27', 'Mar 27', 'Apr 27', 'May 27', 'Jun 27'];
  const FAMILY = { Starter: 'Self-serve', Team: 'Self-serve', Business: 'Sales-led', Enterprise: 'Sales-led' };
  /* order lines: product, region, month, units. A product nobody bought in a region that month has no line, so it stays blank. */
  const S = 'Starter', T = 'Team', B = 'Business', E = 'Enterprise';
  const LINES = [[S, 0, 0, 210], [S, 0, 1, 224], [S, 0, 2, 180], [S, 0, 2, 60], [S, 0, 3, 252], [S, 0, 4, 260], [S, 0, 5, 275], [T, 0, 0, 84], [T, 0, 1, 90], [T, 0, 2, 70], [T, 0, 2, 26], [T, 0, 3, 101], [T, 0, 4, 104], [T, 0, 5, 112],
    [B, 0, 0, 22], [B, 0, 1, 24], [B, 0, 2, 30], [B, 0, 4, 28], [B, 0, 5, 33], [E, 0, 2, 4], [E, 0, 5, 5],
    [S, 1, 0, 340], [S, 1, 1, 352], [S, 1, 2, 371], [S, 1, 3, 380], [S, 1, 4, 402], [S, 1, 5, 410], [T, 1, 0, 140], [T, 1, 1, 146], [T, 1, 2, 158], [T, 1, 3, 160], [T, 1, 4, 171], [T, 1, 5, 176],
    [B, 1, 0, 41], [B, 1, 1, 40], [B, 1, 2, 46], [B, 1, 3, 48], [B, 1, 4, 52], [B, 1, 5, 55], [E, 1, 1, 6], [E, 1, 2, 7], [E, 1, 4, 8], [E, 1, 5, 9],
    [S, 2, 0, 120], [S, 2, 1, 131], [S, 2, 2, 138], [S, 2, 3, 150], [S, 2, 4, 158], [S, 2, 5, 170], [T, 2, 1, 36], [T, 2, 2, 40], [T, 2, 3, 44], [T, 2, 4, 49], [T, 2, 5, 52], [B, 2, 4, 9], [B, 2, 5, 11]
  ].map((l, i) => ({ id: 'SO-' + (4101 + i), product: l[0], region: REGION[l[1]], month: MONTH[l[2]], units: l[3] }));
  const PRICE = { Starter: 40, Team: 150, Business: 900, Enterprise: 6500 }, DISCOUNT = { EMEA: 0.08, AMER: 0.05, APAC: 0.1 };
  /* Folders follow the numbering Pigment's own guidance describes. */
  const FOLDERS = [
    { id: 'f00', name: '00. Settings', why: 'Switches and mappings that tune the app' },
    { id: 'f01', name: '01. Dimensions', why: 'The lists everything is organised by' },
    { id: 'f03', name: '03. Assumptions', why: 'Numbers people decide and type' },
    { id: 'f10', name: '10. Data loads', why: 'Records from other systems, as they arrive' },
    { id: 'f11', name: '11. Data checks', why: 'Proof that the load is complete' },
    { id: 'f20', name: '20. Revenue data', why: 'Loaded records added up to model shape' },
    { id: 'f22', name: '22. Revenue forecast', why: 'The calculations' },
    { id: 'f30', name: '30. Reporting', why: 'Small results that boards read' }];
  const BLOCKS = [
    { id: 'version', n: 'Load month', k: 'metric', f: 'f00', dims: [], type: 'Dimension' },
    { id: 'product', n: 'Product', k: 'dimension', f: 'f01', items: 4 }, { id: 'region', n: 'Region', k: 'dimension', f: 'f01', items: 3 }, { id: 'month', n: 'Month', k: 'dimension', f: 'f01', items: 6 },
    { id: 'price', n: 'List price', k: 'metric', f: 'f03', dims: ['Product'], input: 1 }, { id: 'discount', n: 'Discount', k: 'metric', f: 'f03', dims: ['Region'], input: 1, pct: 1 },
    { id: 'orders', n: 'Orders', k: 'transaction', f: 'f10', items: LINES.length },
    { id: 'check', n: 'Units check', k: 'metric', f: 'f11', dims: ['Month'], formula: "'Units sold'[REMOVE: Product, Region] - Orders.Units[BY SUM: Orders.Month]" },
    { id: 'units', n: 'Units sold', k: 'metric', f: 'f20', dims: ['Product', 'Region', 'Month'], formula: 'Orders.Units[BY SUM: Orders.Product, Orders.Region, Orders.Month]' },
    { id: 'gross', n: 'Gross revenue', k: 'metric', f: 'f22', dims: ['Product', 'Region', 'Month'], formula: "'Units sold' * 'List price'" },
    { id: 'net', n: 'Net revenue', k: 'metric', f: 'f22', dims: ['Product', 'Region', 'Month'], formula: "'Gross revenue' * (1 - Discount)" },
    { id: 'byregion', n: 'Net revenue by region', k: 'metric', f: 'f30', dims: ['Region', 'Month'], formula: "'Net revenue'[REMOVE: Product]" }];
  const BLOCK = Object.fromEntries(BLOCKS.map((b) => [b.id, b])), BYNAME = Object.fromEntries(BLOCKS.map((b) => [b.n, b]));
  const LINKS = [['orders', 'units'], ['units', 'gross'], ['price', 'gross'], ['gross', 'net'], ['discount', 'net'], ['net', 'byregion'], ['units', 'check'], ['orders', 'check']];
  const walk = (id, a, b) => { const out = new Set(), go = (x) => LINKS.forEach((l) => { if (l[a] === x && !out.has(l[b])) { out.add(l[b]); go(l[b]); } }); go(id); return [...out]; };
  const upstream = (id) => walk(id, 1, 0), downstream = (id) => walk(id, 0, 1);
  const pathTo = (from, to) => { const u = new Set(upstream(to).concat(to)); return [from].concat(downstream(from)).filter((x) => u.has(x)); };

  /* every number on every screen comes from here */
  function calc(o) {
    const price = Object.assign({}, PRICE, (o || {}).price), disc = Object.assign({}, DISCOUNT, (o || {}).discount), units = {}, gross = {}, net = {}, by = {};
    LINES.forEach((l) => { const k = l.product + '|' + l.region + '|' + l.month; units[k] = (units[k] || 0) + l.units; });
    Object.keys(units).forEach((k) => { const [p, r, m] = k.split('|'); gross[k] = units[k] * price[p]; net[k] = gross[k] * (1 - disc[r]); by[r + '|' + m] = (by[r + '|' + m] || 0) + net[k]; });
    const pick = (c, t) => { let s = 0, n = 0; Object.keys(c).forEach((k) => { const a = k.split('|'); if (t.every((x) => a.includes(x))) { s += c[k]; n++; } }); return n ? s : null; };
    return { price, disc, units, gross, net, by, sum: (name, ...t) => pick({ units, gross, net, by }[name], t), stored: Object.keys(net).length, possible: PRODUCT.length * REGION.length * MONTH.length };
  }
  /* the same model in the shape Tracer's calculator reads, so typed formulas really run */
  function calcModel(o, extra) {
    const c = calc(o), ix = LINES.map((l, i) => l.id);
    const dims = { Product: { items: PRODUCT, properties: { Family: { type: 'dimension', target: 'Family', values: PRODUCT.map((p) => FAMILY[p]) } } }, Family: { items: ['Self-serve', 'Sales-led'] }, Region: { items: REGION }, Month: { items: MONTH },
      Orders: { items: ix, properties: { Product: { type: 'dimension', target: 'Product', values: LINES.map((l) => l.product) }, Region: { type: 'dimension', target: 'Region', values: LINES.map((l) => l.region) }, Month: { type: 'dimension', target: 'Month', values: LINES.map((l) => l.month) }, Units: { type: 'number', values: LINES.map((l) => l.units) } } } };
    const blocks = { 'List price': { dims: ['Product'], rows: PRODUCT.map((p) => [p, c.price[p]]) }, Discount: { dims: ['Region'], rows: REGION.map((r) => [r, c.disc[r]]) } };
    BLOCKS.filter((b) => b.formula).forEach((b) => { blocks[b.n] = { dims: b.dims, formula: b.formula }; });
    Object.assign(blocks, extra); return { name: 'Tour', dimensions: dims, blocks };
  }
  const T0 = { PRODUCT, REGION, MONTH, FAMILY, LINES, PRICE, DISCOUNT, FOLDERS, BLOCKS, BLOCK, BYNAME, LINKS, upstream, downstream, pathTo, calc, calcModel };
  if (typeof module !== 'undefined' && module.exports) module.exports = T0; else root.PTData = T0;
})(typeof window !== 'undefined' ? window : this);
