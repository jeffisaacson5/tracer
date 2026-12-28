/* Formula stats: click a treatment, a modifier or a method and watch what it does to a small grid.
   The numbers in the picture are samples; the counts and the example formula come from the models in view. */
(() => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const andList = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const num = (v) => (v == null ? '' : typeof v === 'string' ? v : (Math.round(v * 100) / 100).toLocaleString('en-US'));

  /* ---- sample items: four members and the two parents they map to */
  const K = {
    Month: [['Feb', 'Mar', 'Apr', 'May'], 'Quarter', ['Q1', 'Q2']], Country: [['France', 'Spain', 'USA', 'Canada'], 'Region', ['EMEA', 'AMER']],
    Product: [['Desk', 'Chair', 'Lamp', 'Bulb'], 'Category', ['Furniture', 'Lighting']], Employee: [['Ana', 'Ben', 'Cleo', 'Dev'], 'Department', ['Sales', 'Finance']],
    Channel: [['Web', 'App', 'Partner', 'Reseller'], 'Channel Type', ['Direct', 'Indirect']], Location: [['Paris', 'Madrid', 'Austin', 'Denver'], 'Country Group', ['Europe', 'US']],
    Version: [['Actual', 'Budget', 'Forecast', 'Stretch'], 'Version Type', ['Base', 'Outlook']], 'Job Level': [['L3', 'L4', 'L5', 'L6'], 'Band', ['Staff', 'Senior']],
    Currency: [['EUR', 'GBP', 'USD', 'CAD'], 'Zone', ['Europe', 'Americas']], Department: [['Sales', 'Marketing', 'Finance', 'HR'], 'Division', ['Commercial', 'Support']],
    Region: [['EMEA', 'APAC', 'AMER', 'LATAM'], 'Zone', ['East', 'West']], Quarter: [['Q3 26', 'Q4 26', 'Q1 27', 'Q2 27'], 'Year', ['2026', '2027']],
  };
  const PAIR = {
    'Country|Currency': [['France', 'Spain', 'USA', 'Ecuador'], ['EUR', 'USD']], 'Location|Currency': [['Paris', 'Madrid', 'Austin', 'Denver'], ['EUR', 'USD']],
    'Employee|Job Level': [['Ana', 'Ben', 'Cleo', 'Dev'], ['L4', 'L5']], 'Employee|Location': [['Ana', 'Ben', 'Cleo', 'Dev'], ['Paris', 'Austin']],
    'Employee|Currency': [['Ana', 'Ben', 'Cleo', 'Dev'], ['EUR', 'USD']], 'Month|Year': [['Nov 26', 'Dec 26', 'Jan 27', 'Feb 27'], ['2026', '2027']],
    'Product|Factory Country': [['Desk', 'Chair', 'Lamp', 'Bulb'], ['France', 'USA']], 'Open Reqs|Location': [['Req 1', 'Req 2', 'Req 3', 'Req 4'], ['Paris', 'Austin']], 'Open Reqs|Job Level': [['Req 1', 'Req 2', 'Req 3', 'Req 4'], ['L4', 'L5']], 'Open Reqs|Currency': [['Req 1', 'Req 2', 'Req 3', 'Req 4'], ['EUR', 'USD']],
    'Employee|Region': [['Ana', 'Ben', 'Cleo', 'Dev'], ['EMEA', 'AMER']], 'Location|Region': [['Paris', 'Madrid', 'Austin', 'Denver'], ['EMEA', 'AMER']],
  };
  const items = (d) => (K[d] ? K[d][0] : /since|age/i.test(d) ? ['0', '1', '2', '3'] : [1, 2, 3, 4].map((i) => d.split(' ').pop().replace(/([^s])s$/, '$1') + ' ' + i));
  /* fine and coarse sides of a mapping, using the model's own dimension names when they are known */
  function pair(fine, coarse) {
    if (fine && coarse && fine !== coarse) {
      const p = PAIR[fine + '|' + coarse]; if (p) return { f: fine, c: coarse, fi: p[0], ci: p[1] };
      if (K[fine] && K[fine][1] === coarse) return { f: fine, c: coarse, fi: K[fine][0], ci: K[fine][2] };
      return { f: fine, c: coarse, fi: items(fine), ci: items(coarse).slice(0, 2) };
    }
    if (fine) return { f: fine, c: K[fine] ? K[fine][1] : 'Group', fi: items(fine), ci: K[fine] ? K[fine][2] : ['Group A', 'Group B'] };
    const f = Object.keys(K).find((k) => K[k][1] === coarse) || Object.keys(PAIR).map((k) => k.split('|')).filter((k) => k[1] === coarse).map((k) => k[0])[0];
    return f ? pair(f, coarse) : { f: 'Item', c: coarse, fi: ['Item 1', 'Item 2', 'Item 3', 'Item 4'], ci: items(coarse).slice(0, 2) };
  }
  const other = (...ds) => (ds.includes('Product') && ds.some((d) => /country/i.test(d)) ? ['Channel', ['Web', 'Partner']] : ds.includes('Product') ? ['Country', ['France', 'USA']] : ['Product', ['Desk', 'Lamp']]);
  const q = (d) => (/^\w+$/.test(d) ? d : "'" + d + "'");

  /* ---- how each method combines the values that meet in one cell; blanks are skipped, never counted as zero */
  const AGG = {
    SUM: (v) => v.reduce((a, b) => a + b, 0), AVG: (v) => v.reduce((a, b) => a + b, 0) / v.length, MIN: (v) => Math.min(...v), MAX: (v) => Math.max(...v),
    COUNT: (v) => v.length, FIRST: (v) => v[0], LAST: (v) => v[v.length - 1],
  };
  const AGGSAY = { SUM: 'adds them up', AVG: 'takes their average, skipping blanks', MIN: 'keeps the smallest', MAX: 'keeps the largest', COUNT: 'counts how many hold a value', FIRST: 'keeps the first', LAST: 'keeps the last' };
  const AGGUSE = { SUM: 'Amounts, units and headcount.', AVG: 'Rates and prices when every item should weigh the same.', MIN: 'Earliest dates and lowest prices.', MAX: 'Latest dates and peaks.', COUNT: 'How many items have a value, such as active customers.', FIRST: 'Opening balances.', LAST: 'Closing balances, such as headcount at quarter end.' };
  const calc = (m, v) => { const l = v.filter((x) => x != null); if (!l.length) return 'no values, so it stays blank'; const r = num(AGG[m](l));
    if (l.length === 1 && m !== 'COUNT') return 'only one value, ' + r + (v.length > 1 ? '. The blank is skipped' : '');
    return m === 'SUM' ? l.map(num).join(' + ') + ' = ' + r : m === 'AVG' ? '(' + l.map(num).join(' + ') + ') ÷ ' + l.length + ' = ' + r : m === 'COUNT' ? num(r) + (l.length === 1 ? ' cell holds' : ' cells hold') + ' a value' : m.toLowerCase() + ' of ' + l.map(num).join(', ') + ' = ' + r; };
  const V = [[120, 40], [80, 60], [200, null], [100, 70]];
  const sumAll = (g) => g.flat().reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0);

  /* ---- scenes: source cells, the copies that travel, the cells they become */
  const CW = 62, CH = 32, L = 84, RX = 332, TOP = 46;
  const at = (side, r, c) => [(side ? RX : 0) + L + c * (CW + 4), TOP + r * (CH + 4)];
  function grid(side, rows, cols, vals, o) {
    o = o || {}; const out = { cells: [], heads: [] };
    cols.forEach((t, c) => out.heads.push({ t, x: at(side, 0, c)[0], y: TOP - 22, w: CW, k: 'c' }));
    rows.forEach((t, r) => out.heads.push({ t, x: side ? RX : 0, y: at(side, r, 0)[1], w: L - 8, k: 'r', g: o.g ? o.g(r) : null }));
    vals.forEach((row, r) => row.forEach((v, c) => { const [x, y] = at(side, r, c); out.cells.push({ v, x, y, r, c, g: o.g ? o.g(r) : null }); }));
    return out;
  }
  const S = {};
  S.aggregated = (d, to, m) => {
    const P = pair(d, to), [od, oi] = other(P.f, P.c), g = (r) => (r < 2 ? 0 : 1), R = [0, 1].map((a) => [0, 1].map((c) => { const v = V.filter((_, r) => g(r) === a).map((x) => x[c]).filter((x) => x != null); return v.length ? AGG[m](v) : null; }));
    return { code: 'Revenue[BY ' + m + ': ' + q(P.f) + '.' + q(P.c) + ']', before: [P.f, od], after: [P.c, od], src: grid(0, P.fi, oi, V, { g }), res: grid(1, P.ci, oi, R, { g: (r) => r }),
      map: P.fi.map((_, r) => P.ci[g(r)]), copies: V.flatMap((row, r) => row.map((v, c) => ({ v, a: at(0, r, c), b: at(1, g(r), c), n: r % 2, g: g(r), d: g(r) * 5 + c * 2 + r }))),
      say: ['One value for each ' + P.f + ' and ' + od + '.', 'Each ' + P.f + ' has a ' + P.c + ' property. It decides which row a value will land in.', P.fi[0] + ' and ' + P.fi[1] + ' land on the same ' + P.ci[0] + ' cell, so they have to be combined.', m + ' ' + AGGSAY[m] + '.'],
      calc: P.ci[0] + ', ' + oi[0] + ': ' + calc(m, [120, 80]) + '. ' + P.ci[1] + ', ' + oi[1] + ': ' + calc(m, [null, 70]) + '.',
      tie: m === 'SUM' ? [sumAll(V), sumAll(R)] : m === 'COUNT' ? 'These are counts, so they do not add up to the source total.' : 'The result does not add up to the source total. Do not sum it again later.', use: AGGUSE[m], trap: m === 'SUM' ? 'Summing a rate, a price or a balance gives a number that means nothing.' : m === 'AVG' ? 'A plain average ignores size. A small ' + P.f + ' counts as much as a big one.' : P.f + ' items with no ' + P.c + ' set drop out without a warning.', vars: ['SUM', 'AVG', 'MIN', 'MAX', 'COUNT'], v: m };
  };
  S.removed = (d, to, m, how) => {
    const [od, oi] = other(d), R = [[0, 1].map((c) => AGG[m](V.map((r) => r[c]).filter((x) => x != null)))];
    return { code: how === 'KEEP' ? 'Revenue[KEEP: ' + q(od) + ']' : 'Revenue[REMOVE' + (m === 'SUM' ? '' : ' ' + m) + ': ' + q(d) + ']', before: [d, od], after: [od], src: grid(0, items(d), oi, V, { g: () => 0 }), res: grid(1, [''], oi, R, { g: () => 0 }),
      copies: V.flatMap((row, r) => row.map((v, c) => ({ v, a: at(0, r, c), b: at(1, 0, c), n: r, g: 0, d: r * 2 + c }))),
      say: ['One value for each ' + d + ' and ' + od + '.', (how === 'KEEP' ? 'KEEP names what stays: ' + od + '. ' + d + ' is not named, so it goes.' : 'REMOVE names ' + d + ', so every ' + d + ' will share one row.'), 'All four values in a column travel to the same cell.', m + ' ' + AGGSAY[m] + '. ' + d + ' is gone from the result.'],
      calc: oi[0] + ': ' + calc(m, V.map((r) => r[0])) + '.', tie: m === 'SUM' ? [sumAll(V), sumAll(R)] : m === 'COUNT' ? 'These are counts, so they do not add up to the source total.' : 'The result does not add up to the source total. Do not sum it again later.',
      use: how === 'KEEP' ? 'A total by a few dimensions, when the source has many.' : 'Matching a block that does not have ' + d + '. ' + AGGUSE[m], trap: how === 'KEEP' ? 'If a dimension is added to the source later, KEEP removes it as well, without telling you.' : 'After this step nobody can drill into ' + d + ' from the result.', vars: ['SUM', 'AVG', 'MIN', 'MAX', 'COUNT'], v: m };
  };
  S.landed = (d, to, m) => {
    const it = items(d), [od, oi] = other(d), rows = [[0, 0, 70], [1, 0, 80], [0, 1, 40], [0, 0, 50], [1, 1, 25], [2, 0, 200], [1, 1, 35]], hit = (r, c) => rows.filter((x) => x[0] === r && x[1] === c).map((x) => x[2]);
    const R = [0, 1, 2].map((r) => [0, 1].map((c) => (hit(r, c).length ? AGG[m](hit(r, c)) : null))), step = 25, y = (i) => TOP + i * step, g = (r) => r % 2;
    return { code: "'Sales Orders'.'Amount'[BY " + m + ": 'Sales Orders'." + q(d) + ", 'Sales Orders'." + q(od) + ']', before: ['rows of a list'], after: [d, od], h: 236,
      src: { heads: [{ t: d, x: 0, y: TOP - 22, w: 74, k: 'l' }, { t: od, x: 78, y: TOP - 22, w: 60, k: 'l' }, { t: 'Amount', x: 146, y: TOP - 22, w: 56, k: 'c' }].concat(rows.flatMap((r, i) => [{ t: it[r[0]], x: 0, y: y(i), w: 74, k: 'l', s: 1, g: g(r[0]) }, { t: oi[r[1]], x: 78, y: y(i), w: 60, k: 'l', s: 1 }])), cells: rows.map((r, i) => ({ v: r[2], x: 146, y: y(i), w: 56, h: 22, g: g(r[0]) })) },
      res: grid(1, it.slice(0, 3), oi, R, { g }), copies: rows.map((r, i) => ({ v: r[2], a: [146, y(i)], b: at(1, r[0], r[1]), n: rows.slice(0, i).filter((x) => x[0] === r[0] && x[1] === r[1]).length, g: g(r[0]), d: i * 2.4, w: 56, h: 22 })),
      say: ['A transaction list is rows, not cells. The same ' + d + ' can appear many times.', 'Two columns of each row, ' + d + ' and ' + od + ', give its address in the grid.', 'Every row travels to its address. Two rows with the same address meet in one cell.', m + ' ' + AGGSAY[m] + '.'],
      calc: it[0] + ', ' + oi[0] + ': ' + calc(m, hit(0, 0)) + '. ' + it[2] + ', ' + oi[1] + ': no row, so it is blank, not zero.', tie: m === 'SUM' ? [rows.reduce((a, r) => a + r[2], 0), sumAll(R)] : m === 'COUNT' ? 'Counts add up to the ' + rows.length + ' rows in the list.' : 'The result does not add up to the rows. Do not sum it again later.',
      use: 'The first step of most models: orders, journal lines or payroll rows become a metric.', trap: 'A row with an empty ' + d + ' has no address, so its amount is left out of the total.', vars: ['SUM', 'AVG', 'MIN', 'MAX', 'COUNT'], v: m };
  };
  S.allocated = (d, to, m) => {
    const P = pair(to && to !== d ? to : null, d), [od, oi] = other(P.f, P.c), A = [[200, 100], [300, 80]], g = (r) => (r < 2 ? 0 : 1), sp = m === 'SPLIT', R = P.fi.map((_, r) => A[g(r)].map((v) => (sp ? v / 2 : v)));
    return { code: 'Target[BY ' + m + ': ' + q(P.f) + '.' + q(P.c) + ']', before: [P.c, od], after: [P.f, od], src: grid(0, P.ci, oi, A, { g: (r) => r }), res: grid(1, P.fi, oi, R, { g }), rmap: P.fi.map((_, r) => P.ci[g(r)]),
      copies: P.fi.flatMap((_, r) => [0, 1].map((c) => ({ v: A[g(r)][c], a: at(0, g(r), c), b: at(1, r, c), n: 0, g: g(r), d: r * 3 + c }))),
      say: ['One value for each ' + P.c + '. There is nothing yet by ' + P.f + '.', 'Read the mapping the other way: each ' + P.c + ' has two ' + P.f + ' items under it.', 'The ' + P.ci[0] + ' value travels to both ' + P.fi[0] + ' and ' + P.fi[1] + '.', sp ? 'SPLIT shares the value equally between them.' : 'CONSTANT gives each of them the full value.'],
      calc: P.ci[0] + ', ' + oi[0] + ': ' + (sp ? '200 ÷ 2 = 100 each.' : '200 for ' + P.fi[0] + ' and 200 for ' + P.fi[1] + '.'), tie: [sumAll(A), sumAll(R)],
      use: sp ? 'Amounts that must still add up, such as a budget or a target.' : 'Rates, prices and percentages that are the same for every ' + P.f + '.', trap: sp ? 'The split is equal. To share by size, multiply by each item’s share instead.' : 'Used on an amount, the total grows with the number of ' + P.f + ' items.', vars: ['CONSTANT', 'SPLIT'], v: m };
  };
  S['looked up'] = (d, to) => {
    const P = pair(to && to !== d ? to : null, d), A = [[1.08], [1]], g = (r) => (r < 2 ? 0 : 1), R = P.fi.map((_, r) => [A[g(r)][0]]);
    return { code: 'Rate[BY: ' + q(P.f) + '.' + q(P.c) + ']', before: [P.c], after: [P.f], src: grid(0, P.ci, ['Rate'], A, { g: (r) => r }), res: grid(1, P.fi, ['Rate'], R, { g }), rmap: P.fi.map((_, r) => P.ci[g(r)]),
      copies: P.fi.map((_, r) => ({ v: A[g(r)][0], a: at(0, g(r), 0), b: at(1, r, 0), n: 0, g: g(r), d: r * 4 })),
      say: ['A short reference table: one rate for each ' + P.c + '.', 'Each ' + P.f + ' knows its ' + P.c + ', so it knows which row to ask for.', 'The rate is read once for every ' + P.f + ' that needs it.', 'No sum and no split. Each ' + P.f + ' now holds the rate of its ' + P.c + '.'],
      calc: P.fi[0] + ' is in ' + P.ci[0] + ', so it reads 1.08. ' + P.fi[2] + ' is in ' + P.ci[1] + ', so it reads 1.', tie: 'These are rates, so a total has no meaning.', use: 'Exchange rates, prices, tax rates and assumptions set at a higher level.', trap: 'If ' + P.c + ' is not set, ' + P.f + ' reads a blank, and anything multiplied by it goes blank too.', vars: [], v: '' };
  };
  S.added = (d, to, m) => {
    const [od, oi] = other(d), it = items(d), A = [[400, 160]], sp = m === 'SPLIT', R = it.map(() => A[0].map((v) => (sp ? v / 4 : v)));
    return { code: 'Target[ADD' + (sp ? ' SPLIT' : '') + ': ' + q(d) + ']', before: [od], after: [d, od], src: grid(0, [''], oi, A, { g: () => 0 }), res: grid(1, it, oi, R, { g: () => 0 }),
      copies: it.flatMap((_, r) => [0, 1].map((c) => ({ v: A[0][c], a: at(0, 0, c), b: at(1, r, c), n: 0, g: 0, d: r * 3 + c }))),
      say: ['One value for each ' + od + '. ' + d + ' is not here.', 'ADD brings in ' + d + ', so the result has a row for every ' + d + ' item.', 'Each value travels to every ' + d + ', with no mapping needed.', sp ? 'SPLIT shares it equally, so the total holds.' : 'By default each ' + d + ' gets the full value.'],
      calc: oi[0] + ': ' + (sp ? '400 ÷ 4 = 100 for each ' + d + '.' : '400 for each of the four ' + d + ' items.'), tie: [sumAll(A), sumAll(R)],
      use: sp ? 'Spreading a yearly or company-wide amount.' : 'Making a rate or assumption line up with a block that has ' + d + '.', trap: 'It fills every ' + d + ' item, including ones with no activity. On a long list that is a lot of new cells.', vars: ['CONSTANT', 'SPLIT'], v: m };
  };
  S.remapped = (d, to) => {
    const it = items(d), A = [[120], [80], [200], [100]], go = [1, 1, 3, null], tgt = to && to !== d ? items(to) : it, R = tgt.map((_, r) => { const v = go.map((x, i) => (x === r ? A[i][0] : null)).filter((x) => x != null); return [v.length ? AGG.SUM(v) : null]; }), g = (r) => (r < 2 ? 0 : 1);
    return { code: 'Revenue[BY SUM: ' + q(d) + ' -> ' + q((to && to !== d ? to : 'New ' + d) + ' Map') + ']', before: [d], after: [to && to !== d ? to : d], src: grid(0, it, ['Revenue'], A, { g }), res: grid(1, tgt, ['Revenue'], R, { g }), map: go.map((x) => (x == null ? 'not set' : tgt[x])),
      copies: A.map((v, r) => ({ v: v[0], a: at(0, r, 0), b: go[r] == null ? null : at(1, go[r], 0), n: r === 1 ? 1 : 0, g: g(r), d: r * 5 })),
      say: ['One value for each ' + d + '.', 'A mapping metric says which item each value should move to.', 'Values leave their own row and travel to the mapped one. The one with no mapping has nowhere to go.', 'Values that meet are summed. Rows nothing points to stay blank.'],
      calc: tgt[1] + ': 120 + 80 = 200. ' + it[3] + ' has no mapping, so its 100 is lost.', tie: [sumAll(A), sumAll(R)], use: 'Moving invoices to the month they are paid, or old products to their replacement.', trap: 'Check the total before and after. A gap means some items have no mapping.', vars: [], v: '' };
  };
  S.sliced = (d) => {
    const it = items(d), [od, oi] = other(d), pick = 1, R = [V[pick]];
    return { code: 'Revenue[SELECT: ' + q(d) + '."' + it[pick] + '"]', before: [d, od], after: [od], src: grid(0, it, oi, V, { g: (r) => (r === pick ? 0 : null) }), res: grid(1, [''], oi, R, { g: () => 0 }),
      copies: [0, 1].map((c) => ({ v: V[pick][c], a: at(0, pick, c), b: at(1, 0, c), n: 0, g: 0, d: c * 3 })), dim: (r) => r !== pick,
      say: ['One value for each ' + d + ' and ' + od + '.', 'SELECT names one item: ' + it[pick] + '. The other rows are ignored.', 'Only the ' + it[pick] + ' values travel.', d + ' is gone. The result is ' + it[pick] + ', whatever ' + d + ' a board shows.'],
      calc: oi[0] + ': ' + V[pick][0] + '. ' + oi[1] + ': ' + V[pick][1] + '.', tie: 'Only ' + sumAll(R) + ' of ' + sumAll(V) + ' is kept, on purpose.', use: 'Reading one version, one scenario or one base period.', trap: 'The item name is fixed in the formula. When the list changes, someone has to edit it.', vars: [], v: '' };
  };
  S.filtered = (d, to, m) => {
    const it = items(d), [od, oi] = other(d), ex = m === 'EXCLUDE', keep = (v) => v != null && (ex ? !(v >= 80) : v >= 80), R = V.map((r) => r.map((v) => (keep(v) ? v : null)));
    return { code: 'Revenue[' + (ex ? 'EXCLUDE' : 'FILTER') + ': Revenue >= 80]', before: [d, od], after: [d, od], src: grid(0, it, oi, V, { g: () => 0 }), res: grid(1, it, oi, R, { g: () => 0 }), cdim: (v) => !keep(v),
      copies: V.flatMap((row, r) => row.map((v, c) => ({ v, a: at(0, r, c), b: keep(v) ? at(1, r, c) : null, n: 0, g: 0, d: r * 2 + c })).filter((x) => x.v != null)),
      say: ['One value for each ' + d + ' and ' + od + '.', 'The condition is tested cell by cell. The faded cells ' + (ex ? 'meet it, so EXCLUDE drops them' : 'do not meet it') + '.', 'The remaining cells go through to the same place.', 'The shape is the same. Cells that did not pass are blank, not zero, and ' + d + ' is still there.'],
      calc: it[0] + ': ' + oi[0] + (keep(120) ? ' 120 stays' : ' 120 goes blank') + ', ' + oi[1] + (keep(40) ? ' 40 stays.' : ' 40 goes blank.'), tie: 'Only ' + num(sumAll(R)) + ' of ' + sumAll(V) + ' is kept, on purpose.', use: 'Leaving out closed stores, small deals or future months.', trap: 'An average or a count after this step ignores the blank cells.', vars: ['FILTER', 'EXCLUDE'], v: ex ? 'EXCLUDE' : 'FILTER' };
  };
  /* along a time dimension: the source sits above the result */
  S.time = (d, to, m) => {
    const it = items(d), A = [10, 4, 7, 5], X = (j) => 96 + j * (CW + 26), y0 = TOP, y1 = TOP + 104, base = { f: m }, copies = []; let R;
    if (m === 'SHIFT') { R = [null, 10, 4, 7]; A.forEach((v, i) => copies.push({ v, a: [X(i), y0], b: i < 3 ? [X(i + 1), y1] : null, g: 0, n: 0, d: i * 4 })); }
    else if (m === 'PREVIOUS') { R = [10, 14, 21, 26]; A.forEach((v, j) => { copies.push({ v, a: [X(j), y0], b: [X(j), y1], g: 0, n: 0, d: j * 18 }); if (j) copies.push({ v: R[j - 1], a: [X(j - 1), y1], b: [X(j), y1], g: 1, n: 1, d: j * 18, late: 1 }); }); }
    else if (m === 'MOVINGSUM') { R = A.map((_, j) => AGG.SUM(A.slice(Math.max(0, j - 2), j + 1))); A.forEach((_, j) => { for (let i = Math.max(0, j - 2); i <= j; i++) copies.push({ v: A[i], a: [X(i), y0], b: [X(j), y1], g: 0, n: j - i, d: j * 9 + i }); }); }
    else { m = 'CUMULATE'; R = A.map((_, j) => AGG.SUM(A.slice(0, j + 1))); A.forEach((_, j) => { for (let i = 0; i <= j; i++) copies.push({ v: A[i], a: [X(i), y0], b: [X(j), y1], g: 0, n: j - i, d: j * 9 + i }); }); }
    const T = {
      CUMULATE: { code: 'CUMULATE(Hires, ' + q(d) + ')', say: ['One value for each ' + d + ', in order.', 'Each ' + d + ' will need every value up to and including its own.', 'The first needs one value, the second needs two, and so on.', 'The result is a running total.'], calc: it[3] + ': 10 + 4 + 7 + 5 = 26.', use: 'Year to date, and headcount from hires and leavers.', trap: 'It does not restart each year unless you tell it to.', tie: 'The last value, 26, equals the sum of all the source values: 26.' },
      SHIFT: { code: 'Bookings[BY CONSTANT: SHIFT(' + q(d) + ', -1)]', say: ['One value for each ' + d + ', in order.', 'Every value will move one ' + d + ' later.', 'Nothing is calculated. The values only change place.', 'The first ' + d + ' has nothing before it, so it is blank.'], calc: it[1] + ' now holds ' + it[0] + '’s 10. The last value, 5, falls off the end.', use: 'Payment delays, notice periods and comparison with last month.', trap: 'Values that move past the last ' + d + ' are lost. Compare the totals.', tie: [26, 21] },
      PREVIOUS: { code: 'Hires + PREVIOUS(' + q(d) + ')', say: ['Hires for each ' + d + ', in order.', 'Headcount needs its own result from the ' + d + ' before.', 'So the ' + d + 's are worked out one after another, not all at once.', 'Each closing number becomes the next opening number.'], calc: it[2] + ': 14 carried forward + 7 = 21.', use: 'Balances that roll forward: headcount, cash, stock.', trap: 'It has to run in sequence, so it is slower than a plain sum on a long time list.', tie: 'The last value, 26, equals the sum of all the hires: 26.' },
      MOVINGSUM: { code: 'MOVINGSUM(Bookings, 3, 0, ' + q(d) + ')', say: ['One value for each ' + d + ', in order.', 'Each ' + d + ' will need its own value and the two before it.', 'The window slides along. A fourth value pushes the first one out.', 'The result is the total of the last three.'], calc: it[3] + ': 4 + 7 + 5 = 16.', use: 'Trailing totals that smooth out one odd month.', trap: 'The first two windows are not full, so they look low.', tie: 'Source values are counted in more than one window, so this does not add up to the source.' } }[m];
    return Object.assign({ tall: 1, h: 226, before: [d], after: [d], src: { heads: it.map((t, i) => ({ t, x: X(i), y: TOP - 22, w: CW, k: 'c' })).concat({ t: 'Source', x: 0, y: y0, w: 84, k: 'r' }), cells: A.map((v, i) => ({ v, x: X(i), y: y0, g: 0 })) }, res: { heads: [{ t: 'Result', x: 0, y: y1, w: 84, k: 'r' }], cells: R.map((v, i) => ({ v, x: X(i), y: y1, g: 0, d: m === 'SHIFT' ? 0 : i * 9 + 8 })) }, seq: m !== 'SHIFT', copies, vars: ['CUMULATE', 'SHIFT', 'PREVIOUS', 'MOVINGSUM'], v: m }, T);
  };
  S.converted = (d, to, m) => {
    const it = items(d), item = m === 'ITEM', raw = item ? [it[1], it[0], it[3], 'Mras'] : ['14 Mar 2026', '3 Feb 2026', '28 May 2026', '(empty)'], go = [1, 0, 3, null], g = (r) => (r < 2 ? 0 : 1);
    if (item) raw[3] = it[2].slice(0, -1) + '?';
    const cal = item || d === 'Month', ti = cal ? it : it, R = ti.map((t, r) => [go.includes(r) ? '1 row' : null]);
    return { code: item ? "ITEM('Orders'.'Text', " + q(d) + ')' : "TIMEDIM('Orders'.'Date', " + q(d) + ')', before: [item ? 'text' : 'date'], after: [d], src: { heads: [{ t: item ? 'Text' : 'Date', x: 0, y: TOP - 22, w: 100, k: 'l' }], cells: raw.map((v, r) => ({ v, x: 0, y: at(0, r, 0)[1], w: 104, g: go[r] == null ? null : g(go[r]) })) }, res: grid(1, ti, ['Matches'], R, { g }),
      map: raw.map((_, r) => (go[r] == null ? 'no match' : ti[go[r]])), mapx: 128, copies: raw.map((v, r) => ({ v, a: [0, at(0, r, 0)[1]], b: go[r] == null ? null : at(1, go[r], 0), w: 104, bw: CW, g: go[r] == null ? null : g(go[r]), n: 0, d: r * 5 })),
      say: [item ? 'Text typed or imported. It looks like a ' + d + ' but it is only letters.' : 'Dates on rows. A date is not a ' + d + ' yet, so nothing can be summed by ' + d + '.', item ? 'ITEM looks for a ' + d + ' with exactly that name.' : 'TIMEDIM finds the ' + d + ' that contains each date.', 'Each row is now tied to one ' + d + ' item.', 'The result is an item, so BY can use it to sum rows onto ' + d + '.'],
      calc: raw[0] + ' becomes the item ' + ti[1] + '.', tie: 'The amounts do not change here. Only the address does.', use: item ? 'Matching imported names to a dimension.' : 'The property that lets orders and journal lines land on ' + d + '.', trap: item ? 'One wrong letter gives a blank, and the row drops out later.' : 'An empty date gives a blank ' + d + ', and the row drops out later.', vars: ['TIMEDIM', 'ITEM'], v: item ? 'ITEM' : 'TIMEDIM' };
  };

  const NAME = { landed: 'Rows become cells', aggregated: 'Rolled up', removed: 'Removed', 'looked up': 'Looked up', allocated: 'Allocated', added: 'Added', remapped: 'Remapped', sliced: 'Sliced', filtered: 'Filtered', time: 'Through time', converted: 'Converted' };
  const DEF = { landed: 'SUM', aggregated: 'SUM', removed: 'SUM', allocated: 'CONSTANT', added: 'CONSTANT', filtered: 'FILTER', time: 'CUMULATE', converted: 'TIMEDIM' };
  const okM = (op, m) => { m = m === 'MOVINGAVERAGE' ? 'MOVINGSUM' : m === 'PREVIOUSBASE' ? 'PREVIOUS' : m;
    const set = { landed: Object.keys(AGG), aggregated: Object.keys(AGG), removed: Object.keys(AGG), allocated: ['CONSTANT', 'SPLIT'], added: ['CONSTANT', 'SPLIT'], filtered: ['FILTER', 'EXCLUDE'], time: ['CUMULATE', 'SHIFT', 'PREVIOUS', 'MOVINGSUM'], converted: ['TIMEDIM', 'ITEM'] }[op] || [];
    return set.includes(m) ? m : DEF[op] || ''; };

  /* a modifier, method or function name to the treatment that shows it */
  function fromKey(k) {
    const [kw, me] = k.split('|');
    if (kw === 'BY') return /lookup/.test(me || '') ? { op: 'looked up' } : /mapping/.test(me || '') ? { op: 'remapped' } : me === 'CONSTANT' || me === 'SPLIT' ? { op: 'allocated', m: me } : { op: 'aggregated', m: me };
    if (kw === 'REMOVE' || kw === 'KEEP') return { op: 'removed', m: me, how: kw };
    if (kw === 'ADD') return { op: 'added', m: me };
    if (kw === 'SELECT') return { op: 'sliced' };
    if (kw === 'FILTER' || kw === 'EXCLUDE') return { op: 'filtered', m: kw };
    if (kw === '->' || kw === 'TOPARENTLIST' || kw === 'TOSUBSET') return { op: 'remapped' };
    if (['CUMULATE', 'SHIFT', 'PREVIOUS', 'PREVIOUSBASE', 'MOVINGSUM', 'MOVINGAVERAGE'].includes(kw)) return { op: 'time', m: kw };
    if (kw === 'TIMEDIM' || kw === 'ITEM') return { op: 'converted', m: kw };
    return null;
  }

  let timer = 0, cur = null, playing = false, beat = 3, sig = '';
  const gc = (g) => (g == null ? '' : ' g' + g);
  const box = (c, cls, t) => '<div class="' + cls + '" style="left:' + c.x + 'px;top:' + c.y + 'px;width:' + (c.w || CW) + 'px;height:' + (c.h || CH) + 'px">' + esc(t) + '</div>';
  function paint(host) {
    const s = cur, st = host.querySelector('.fsm-stage'), b = beat; st.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    const head = (h, hid) => '<div class="fh ' + h.k + (h.s ? ' cellish' : '') + (b >= 1 ? gc(h.g) : '') + '" style="left:' + h.x + 'px;top:' + h.y + 'px;width:' + h.w + 'px;height:' + (h.k === 'r' ? CH : h.s ? 22 : 18) + 'px;opacity:' + (hid ? 0 : 1) + '">' + esc(h.t) + '</div>';
    let h = s.src.heads.map((x) => head(x)).join('') + s.src.cells.map((c) => box(c, 'fc' + (c.v == null ? ' blank' : '') + (b >= 1 ? gc(c.g) : '') + (b >= 1 && ((s.dim && s.dim(c.r)) || (s.cdim && s.cdim(c.v))) ? ' out' : '') + (b >= 2 ? ' spent' : ''), num(c.v))).join('');
    if (b >= 1) {
      if (s.map) h += s.map.map((t, r) => '<div class="fm' + (/^(not set|no match)$/.test(t) ? ' bad' : gc(s.src.cells.filter((c) => c.r === r || !('r' in c))[('r' in s.src.cells[0]) ? 0 : r].g)) + '" style="left:' + (s.mapx || at(0, 0, s.src.heads.filter((x) => x.k === 'c').length)[0] + 4) + 'px;top:' + at(0, r, 0)[1] + 'px">→ ' + esc(t) + '</div>').join('');
      if (s.rmap) h += s.rmap.map((t, r) => '<div class="fm in' + gc(r < 2 ? 0 : 1) + '" style="right:' + (560 - RX + 6) + 'px;top:' + at(1, r, 0)[1] + 'px">' + esc(t) + ' →</div>').join('');
      h += s.res.heads.map((x) => head(x)).join('') + s.res.cells.map((c, i) => box(c, 'fc res' + (b >= 3 ? (c.v == null ? ' blank' : ' done') + gc(c.g) : ' wait'), b >= 3 ? num(c.v) : '').replace('<div', '<div data-r="' + i + '"')).join('');
    }
    if (b === 2) h += s.copies.filter((c) => c.v != null).map((c, i) => { const e = c.b ? [c.b[0] + c.n * 5, c.b[1] + c.n * 5] : c.a; return '<div class="fc fly' + gc(c.g) + (c.b ? '' : ' lost') + '" data-i="' + i + '" style="left:' + e[0] + 'px;top:' + e[1] + 'px;width:' + (c.w || CW) + 'px;height:' + (c.h || CH) + 'px;z-index:' + (10 + i) + '">' + esc(num(c.v)) + '</div>'; }).join('');
    st.innerHTML = h;
    host.querySelector('.fsm-say').textContent = s.say[b];
    host.querySelector('.fsm-calc').innerHTML = b === 3 ? esc(s.calc) + '<br>' + tieHTML(s.tie) : '&nbsp;';
    host.querySelectorAll('.fsm-dot').forEach((d, i) => { d.classList.toggle('on', i === b); d.setAttribute('aria-current', i === b ? 'step' : 'false'); });
    host.querySelector('.fsm-play').textContent = playing ? 'Pause' : b === 3 ? 'Play again' : 'Play';
    if (calm()) return;
    if (b === 2) {
      const cs = s.copies.filter((c) => c.v != null);
      st.querySelectorAll('.fly').forEach((el) => { const c = cs[+el.dataset.i], del = c.d * 70;
        if (!c.b) { el.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateX(26px)', offset: 0.5 }, { opacity: 0, transform: 'translate(34px,14px)' }], { duration: 1300, delay: del, fill: 'both', easing: 'ease-in-out' }); return; }
        if (c.late) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: Math.max(1, del - 120), fill: 'backwards' });
        const e = [c.b[0] + c.n * 5, c.b[1] + c.n * 5], dx = c.a[0] - e[0], dy = c.a[1] - e[1];
        el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)', opacity: 1 }, { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 16) + 'px) scale(1.06)', opacity: 1, offset: 0.5 }, { transform: 'none', opacity: 1 }], { duration: 950, delay: del, fill: c.late ? 'forwards' : 'both', easing: 'cubic-bezier(.45,.05,.25,1)' }); });
    } else if (b === 3) st.querySelectorAll('.res').forEach((el, i) => el.animate([{ transform: 'scale(1.16)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: i * 45, fill: 'backwards', easing: 'ease-out' }));
    else if (b === 1) st.querySelectorAll('.fm,.res,.fh').forEach((el, i) => { if (el.classList.contains('fh') && parseFloat(el.style.left) < RX && !s.tall) return; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, delay: i * 25, fill: 'backwards' }); });
  }
  const tieHTML = (t) => (typeof t === 'string' ? '<span class="t-note">' + esc(t) + '</span>' : Math.abs(t[0] - t[1]) < 1e-6 ? '<span class="t-ok">✓ Total before ' + num(t[0]) + ', after ' + num(t[1]) + '. It still ties.</span>' : '<span class="t-off">Total before ' + num(t[0]) + ', after ' + num(t[1]) + '. ' + (t[1] > t[0] ? 'The same value is now counted more than once.' : num(t[0] - t[1]) + ' was dropped on the way.') + '</span>');
  function run(host) {
    clearTimeout(timer); if (!playing) return;
    const words = cur.say[beat].split(/\s+/).length, fly = beat === 2 ? Math.max(...cur.copies.map((c) => c.d)) * 70 + 950 : 0;
    timer = setTimeout(() => { if (!host.isConnected) { playing = false; return; } beat++; if (beat >= 3) playing = false; paint(host); run(host); }, Math.max(1300 + words * 170, fly + 700));
  }
  function fit(host) { const w = host.querySelector('.fsm-fit'), k = Math.min(1.35, (w.clientWidth - 24) / 548); const st = host.querySelector('.fsm-stage'); st.style.transform = 'translate(12px,0) scale(' + k + ')'; w.style.height = (cur.h || 200) * k + 'px'; }

  /* ex = {dim, op, m, how, to}; info = {n, all, where, example HTML, focus} */
  function mount(host, ex, info, onPick, autoplay) {
    clearTimeout(timer);
    const m = okM(ex.op, ex.m); cur = S[ex.op](ex.dim, ex.to, m, ex.how);
    const now = JSON.stringify([ex, m]); if (now !== sig || autoplay) { beat = autoplay && !calm() ? 0 : 3; playing = !!autoplay && !calm(); } else playing = false; sig = now;
    const dims = (a, b, cls) => a.map((d) => '<span class="fsm-d' + (b.includes(d) ? '' : ' ' + cls) + '">' + esc(d) + '</span>').join('<i>×</i>');
    host.innerHTML = '<div class="fsm"><div class="fsm-top"><div><b class="fsm-t">' + esc(NAME[ex.op]) + ': ' + esc(ex.dim) + '</b><code>' + (info.hl ? info.hl(cur.code) : esc(cur.code)) + '</code></div>' +
      (cur.vars.length ? '<div class="fsm-vars" role="group" aria-label="Compare methods on the same numbers">' + cur.vars.map((v) => '<button type="button" data-fsv="' + v + '" aria-pressed="' + (v === cur.v) + '">' + v + '</button>').join('') + '</div>' : '') + '</div>' +
      '<div class="fsm-body"><div class="fsm-l"><div class="fsm-fit"><div class="fsm-stage" aria-hidden="true" style="height:' + (cur.h || 200) + 'px"></div></div>' +
      '<div class="fsm-ctl"><button type="button" class="fsm-play"></button>' + ['Start', 'Match', 'Move', 'Result'].map((t, i) => '<button type="button" class="fsm-dot" data-fsb="' + i + '">' + t + '</button>').join('') + '</div></div>' +
      '<div class="fsm-r"><p class="fsm-say" aria-live="polite"></p><p class="fsm-calc"></p><dl><dt>Shape</dt><dd>' + dims(cur.before, cur.after, 'gone') + '<i>→</i>' + dims(cur.after, cur.before, 'new') + '</dd><dt>Good for</dt><dd>' + esc(cur.use) + '</dd><dt>Watch for</dt><dd>' + esc(cur.trap) + '</dd></dl></div></div>' +
      '<div class="fsm-ex"><span>' + info.line + '</span>' + (info.example || '') + '</div></div>';
    paint(host); fit(host); run(host);
    host.onclick = (e) => { const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.fsv) { e.stopPropagation(); onPick(Object.assign({}, ex, { m: t.dataset.fsv, how: null })); }
      else if (t.dataset.fsb) { e.stopPropagation(); playing = false; clearTimeout(timer); beat = +t.dataset.fsb; paint(host); }
      else if (t.classList.contains('fsm-play')) { e.stopPropagation(); playing = !playing; if (playing && beat === 3) beat = 0; paint(host); run(host); } };
    if (window.ResizeObserver) { if (host._ro) host._ro.disconnect(); host._ro = new ResizeObserver(() => { if (host.isConnected && host.querySelector('.fsm-fit')) fit(host); }); host._ro.observe(host); }
  }
  window.FSMotion = { mount, fromKey, NAME, DEF };
})();
