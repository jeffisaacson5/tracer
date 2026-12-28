/* Build patterns: nine common planning problems, each worked on a small sample grid.
   Every value below the inputs is computed here, so a changed input changes the picture and the checks.
   A grid is { name, kind, rows, cols, v[r][c], src(r,c) -> [[grid,r,c]], how(r,c) -> text }.
   A step reveals cells: fill = { grid: (r,c) => true when this step fills the cell }. */
window.PATTERNS = (() => {
  const M6 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  const nf = (v, d) => (v == null ? 'blank' : typeof v !== 'number' ? String(v) : v.toLocaleString('en-US', { maximumFractionDigits: d == null ? 1 : d }));
  const pc = (v) => (v == null ? 'blank' : (v * 100).toFixed(1) + '%');
  const map = (R, C, f) => Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => f(r, c)));
  const sum = (a) => a.flat().reduce((x, y) => x + (typeof y === 'number' ? y : 0), 0);
  /* Pigment's rule for blocks with the same dimensions: blank plus a number is the number, blank times a number is blank */
  const add = (...a) => { const l = a.filter((x) => x != null); return l.length ? l.reduce((x, y) => x + y, 0) : null; };
  const all = () => true;

  const P = [];

  /* 1 ------------------------------------------------------------------ */
  P.push({
    key: 'actuals-then-forecast', need: 'Show actuals for closed months, then the forecast', short: 'Actuals, then forecast',
    param: { label: 'Last closed month', min: 1, max: 5, def: 3, show: (p) => M6[p - 1] },
    ways: [{ n: 'Switch on a flag', f: "IF('Is Actual', Actual, Forecast)" }, { n: 'Fill the blanks', f: 'IFBLANK(Actual, Forecast)' }],
    make(p, w) {
      const full = [[100, 110, 105, 118, 121, 126], [60, 64, 70, 66, 71, 75]], fc = [[102, 106, 108, 112, 115, 120], [62, 63, 66, 68, 70, 72]], rows = ['France', 'Spain'];
      const act = map(2, 6, (r, c) => (c < p ? full[r][c] : c === p ? Math.round(full[r][c] * 0.35) : null));
      const flag = [M6.map((_, c) => (c < p ? true : null))];
      const useA = (r, c) => (w === 0 ? !!flag[0][c] : act[r][c] != null);
      const res = map(2, 6, (r, c) => (useA(r, c) ? act[r][c] : fc[r][c]));
      const want = map(2, 6, (r, c) => (c < p ? act[r][c] : fc[r][c]));
      const grids = {
        act: { name: 'Actual', kind: 'Input, loaded', rows, cols: M6, v: act, note: M6[p] + ' has started, so a few invoices are already in.' },
        fc: { name: 'Forecast', kind: 'Calculated', rows, cols: M6, v: fc },
        flag: { name: 'Is Actual', kind: 'True or blank, by Month', rows: [''], cols: M6, v: flag },
        res: { name: 'Latest Estimate', kind: 'Result', rows, cols: M6, v: res, src: (r, c) => (w === 0 ? [['flag', 0, c]] : []).concat([[useA(r, c) ? 'act' : 'fc', r, c]]),
          how: (r, c) => (w === 0 ? (flag[0][c] ? M6[c] + ' is closed, so take Actual: ' + nf(act[r][c]) : M6[c] + ' is open, so take Forecast: ' + nf(fc[r][c]) + (act[r][c] != null ? '. The ' + nf(act[r][c]) + ' booked so far is ignored' : '')) : act[r][c] != null ? 'Actual holds a value, so take it: ' + nf(act[r][c]) + (c >= p ? '. But ' + M6[c] + ' is not finished' : '') : 'Actual is blank, so take Forecast: ' + nf(fc[r][c])), bad: (r, c) => res[r][c] !== want[r][c] },
      };
      const steps = [
        { t: 'Two sources for one line', say: 'Actuals arrive from the ledger and the forecast is calculated. Users want one row that joins them. Notice ' + M6[p] + ': the month has started, so Actual already holds a small number.', on: ['act', 'fc'], fill: { act: all, fc: all }, mark: ['Actual', 'Forecast'] },
        w === 0 ? { t: 'One flag decides', say: 'A true or blank value on each month says whether it is closed. Finance moves it once a month, and every metric that reads it moves together.', on: ['flag'], fill: { flag: all }, mark: ["'Is Actual'"] }
          : { t: 'No flag: look for blanks', say: 'This version asks a different question. It does not ask whether the month is closed, only whether Actual holds a value.', on: ['act'], fill: {}, mark: ['IFBLANK'] },
        { t: 'Closed months take the actual', say: 'Each closed month passes its actual straight through.', on: ['act', 'flag', 'res'], fill: { res: (r, c) => c < p }, mark: ['Actual'] },
        { t: 'Open months', say: w === 0 ? 'The flag is blank from ' + M6[p] + ' on, so the formula takes the forecast. The few invoices already booked in ' + M6[p] + ' do not leak in.' : M6[p] + ' holds a few early invoices, so the formula treats it as finished and shows ' + nf(res[0][p]) + ' for France instead of the forecast ' + nf(fc[0][p]) + '.', on: ['fc', 'res'], fill: { res: (r, c) => c >= p }, mark: ['Forecast'] },
      ];
      return { grids, layout: [['act', 'fc'], w === 0 ? ['flag', 'res'] : ['res']], steps, out: 'Total, Jan to Jun', total: sum(res),
        checks: [{ l: 'Actuals to ' + M6[p - 1] + ' plus forecast after', a: sum(res), b: sum(want), parts: nf(sum(act.map((r) => r.slice(0, p)))) + ' + ' + nf(sum(fc.map((r) => r.slice(p)))) + ' = ' + nf(sum(want)) }] };
    },
    pick: [['Switch on a flag', 'You close the books month by month, and half-loaded months are normal.'], ['Fill the blanks', 'Actuals only ever arrive for finished months, for example a file sent after close.']],
    blocks: [['Is Actual', 'Metric, true or false', 'Month', 'Finance, at close'], ['Actual', 'Metric from a transaction list', 'Country, Month', 'Import'], ['Forecast', 'Metric', 'Country, Month', 'Calculated'], ['Latest Estimate', 'Metric', 'Country, Month', 'Calculated']],
    ask: ['Who decides that a month is closed, and on which day?', 'Can some countries close earlier than others? If so, the flag needs Country as well as Month.', 'Should past forecasts stay visible after the month closes?'],
    trap: 'Hard-coding the month in each formula. At the next close somebody has to find and edit every one of them.',
  });

  /* 2 ------------------------------------------------------------------ */
  P.push({
    key: 'rolling-balance', need: 'Roll a balance forward from month to month', short: 'Rolling balance',
    param: { label: 'Sales hires in March', min: 0, max: 10, def: 3, show: (p) => String(p) },
    ways: [{ n: 'Step month by month', f: "PREVIOUS(Month) + 'Opening Headcount' + Hires - Leavers" }, { n: 'Running total', f: "CUMULATE('Opening Headcount' + Hires - Leavers, Month)" }],
    make(p, w) {
      const rows = ['Sales', 'Finance'], open = [[20, null, null, null, null, null], [12, null, null, null, null, null]], hire = [[4, 2, p, null, 5, 1], [1, null, 2, null, null, 1]], leave = [[1, 2, null, 3, 1, 2], [null, 1, null, null, 1, null]];
      const net = map(2, 6, (r, c) => add(open[r][c], hire[r][c], leave[r][c] == null ? null : -leave[r][c]));
      const res = map(2, 6, () => null); for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) res[r][c] = add(c ? res[r][c - 1] : null, net[r][c]);
      const sg = (a) => a.filter((x) => x[1] != null).map((x, i) => (i || x[0] === '−' ? (x[0] + ' ') : '') + nf(x[1])).join(' ');
      const grids = {
        open: { name: 'Opening Headcount', kind: 'Input, first month only', rows, cols: M6, v: open }, hire: { name: 'Hires', kind: 'Input', rows, cols: M6, v: hire }, leave: { name: 'Leavers', kind: 'Input', rows, cols: M6, v: leave },
        res: { name: 'Closing Headcount', kind: 'Result', rows, cols: M6, v: res,
          src: (r, c) => (w === 0 ? (c ? [['res', r, c - 1]] : []).concat([['open', r, c], ['hire', r, c], ['leave', r, c]]) : Array.from({ length: c + 1 }, (_, i) => [['open', r, i], ['hire', r, i], ['leave', r, i]]).flat()).filter(([g, a, b]) => grids[g].v[a][b] != null),
          how: (r, c) => (w === 0 ? sg([['+', c ? res[r][c - 1] : null], ['+', open[r][c]], ['+', hire[r][c]], ['−', leave[r][c]]]) + ' = ' + nf(res[r][c]) + (c && hire[r][c] == null && leave[r][c] == null ? '. Nothing moved, so the balance carries over' : '')
            : 'Net movement so far: ' + net[r].slice(0, c + 1).filter((x) => x != null).map((x, i) => (i ? (x < 0 ? '− ' : '+ ') : '') + nf(Math.abs(x))).join(' ') + ' = ' + nf(res[r][c])) },
      };
      const steps = [
        { t: 'A start and two movements', say: 'The opening balance sits in January only. Hires and leavers are movements: each month says what changed, not where things stand.', on: ['open', 'hire', 'leave'], fill: { open: all, hire: all, leave: all }, mark: ["'Opening Headcount'", 'Hires', 'Leavers'] },
        { t: 'January', say: 'January has no month before it, so there is nothing to carry. Blank plus a number is the number, which is why no special case is needed.', on: ['open', 'hire', 'leave', 'res'], fill: { res: (r, c) => c === 0 }, mark: w === 0 ? ["'Opening Headcount' + Hires - Leavers"] : ['CUMULATE'] },
        ...(w === 0 ? [
          { t: 'February reads January', say: 'PREVIOUS(Month) is this same metric, one month back. January’s closing number becomes February’s starting point.', on: ['hire', 'leave', 'res'], fill: { res: (r, c) => c === 1 }, mark: ['PREVIOUS(Month)'] },
          { t: 'And so on, in order', say: 'Each month waits for the one before it. That is why a change in March moves every month after it and none before.', on: ['hire', 'leave', 'res'], fill: { res: (r, c) => c > 1 }, mark: ['PREVIOUS(Month)'], serial: 1 }]
          : [{ t: 'Every month sums its own past', say: 'Each month adds up all movements from January to itself. No month waits for another, so the engine can work them out together.', on: ['open', 'hire', 'leave', 'res'], fill: { res: (r, c) => c > 0 }, mark: ['CUMULATE', 'Month'] }]),
      ];
      return { grids, layout: [['open', 'hire'], ['leave', 'res']], steps, out: 'June closing headcount', total: res[0][5] + res[1][5],
        checks: [{ l: 'Opening + all hires − all leavers = June closing', a: res[0][5] + res[1][5], b: sum(open) + sum(hire) - sum(leave), parts: nf(sum(open)) + ' + ' + nf(sum(hire)) + ' − ' + nf(sum(leave)) + ' = ' + nf(sum(open) + sum(hire) - sum(leave)) }] };
    },
    pick: [['Step month by month', 'This month’s movement depends on last month’s balance, for example leavers as a percent of the team.'], ['Running total', 'The movements are known without looking at the balance. It gives the same answer with less work.']],
    blocks: [['Opening Headcount', 'Metric', 'Department, Month', 'Loaded once a year'], ['Hires', 'Metric', 'Department, Month', 'Recruiting plan'], ['Leavers', 'Metric', 'Department, Month', 'HR plan'], ['Closing Headcount', 'Metric', 'Department, Month', 'Calculated']],
    ask: ['Where does the opening balance come from, and who signs it off?', 'Do leavers depend on the size of the team?', 'Is the balance needed by week or by month? The longer the time axis, the more steps PREVIOUS takes.'],
    trap: "Writing the opening balance as 'Closing Headcount'[SELECT: Month - 1] in a second metric and reading it back. Two metrics that read each other are a circular reference. PREVIOUS inside one metric avoids it.",
  });

  /* 3 ------------------------------------------------------------------ */
  const D = (m, d) => Date.UTC(2026, m - 1, d), DAY = 864e5, MS = M6.map((_, i) => Date.UTC(2026, i, 1)).concat([Date.UTC(2026, 6, 1)]);
  const dt = (t) => (t == null ? null : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
  const LEAVE = [D(4, 30), D(5, 10), D(5, 31), D(6, 15)];
  P.push({
    key: 'headcount-from-dates', need: 'Turn start and end dates into monthly headcount', short: 'Headcount from dates',
    param: { label: 'Ben’s last day', min: 0, max: 3, def: 1, show: (p) => dt(LEAVE[p]) },
    ways: [{ n: 'Whole heads', f: "PRORATA(Month, STARTOFMONTH(Employee.'Start Date'),\n  STARTOFMONTH(IFBLANK(Employee.'End Date', DATE(2099,12,31)) + 1))" }, { n: 'Part months', f: "PRORATA(Month, Employee.'Start Date',\n  IFBLANK(Employee.'End Date', DATE(2099,12,31)) + 1)" }],
    make(p, w) {
      const rows = ['Ana', 'Ben', 'Cleo', 'Dev'], S = [D(1, 12), D(2, 16), D(3, 1), D(1, 1)], X = [null, LEAVE[p], null, D(3, 31)];
      const som = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
      const cell = (r, c) => { let a = S[r], b = (X[r] == null ? Date.UTC(2099, 11, 31) : X[r]) + DAY; if (w === 0) { a = som(a); b = som(b); } const o = Math.max(0, Math.min(b, MS[c + 1]) - Math.max(a, MS[c])); return o ? o / (MS[c + 1] - MS[c]) : null; };
      const res = map(4, 6, cell), tot = [M6.map((_, c) => add(...res.map((r) => r[c])))];
      const days = (r, c) => Math.round(res[r][c] * (MS[c + 1] - MS[c]) / DAY), dim = (c) => Math.round((MS[c + 1] - MS[c]) / DAY);
      const endCount = M6.map((_, c) => rows.filter((_, r) => S[r] < MS[c + 1] && (X[r] == null || X[r] >= MS[c + 1] - DAY)).length);
      const dayCount = M6.map((_, c) => { let n = 0; for (let t = MS[c]; t < MS[c + 1]; t += DAY) rows.forEach((_, r) => { if (S[r] <= t && (X[r] == null || X[r] >= t)) n++; }); return n / dim(c); });
      const grids = {
        emp: { name: 'Employee', kind: 'List with two date properties', rows, cols: ['Start Date', 'End Date'], v: rows.map((_, r) => [dt(S[r]), dt(X[r])]), wide: 1 },
        res: { name: w === 0 ? 'Headcount' : 'FTE', kind: 'Employee by Month', rows, cols: M6, v: res, d: 2, src: (r) => [['emp', r, 0], ['emp', r, 1]],
          how: (r, c) => (res[r][c] == null ? rows[r] + (S[r] >= MS[c + 1] ? ' has not started yet' : ' has left') + ', so the cell stays blank' + (w === 0 && X[r] != null && X[r] >= MS[c] && X[r] < MS[c + 1] - DAY ? ' (not there on the last day of ' + M6[c] + ')' : '') : w === 0 ? rows[r] + ' is employed on the last day of ' + M6[c] + ', so count 1' : days(r, c) + ' of ' + dim(c) + ' days in ' + M6[c] + ' = ' + nf(res[r][c], 2)) },
        tot: { name: w === 0 ? 'Total Headcount' : 'Total FTE', kind: 'Result', rows: ['All'], cols: M6, v: tot, d: 2, src: (_, c) => rows.map((_, r) => ['res', r, c]).filter(([, r]) => res[r][c] != null), how: (_, c) => res.map((r) => r[c]).filter((x) => x != null).map((x) => nf(x, 2)).join(' + ') + ' = ' + nf(tot[0][c], 2) },
      };
      const steps = [
        { t: 'A list knows dates, not months', say: 'HR sends one row per person with two dates. There is no month on it, so it cannot be charted or costed by month yet. Ana and Cleo have no end date: they are still here.', on: ['emp'], fill: { emp: all }, mark: ["Employee.'Start Date'", "Employee.'End Date'"] },
        { t: 'Lay each person along the months', say: w === 0 ? 'PRORATA fills the months between two dates. Snapping both dates to the start of a month makes every filled month a whole 1.' : 'PRORATA gives the share of each month that falls between the two dates. A middle month is 1, and a joining or leaving month is a fraction.', on: ['emp', 'res'], fill: { res: all }, mark: ['PRORATA', 'STARTOFMONTH'] },
        { t: 'Why there is a + 1', say: 'PRORATA stops just before the end date. Adding a day counts Ben’s last day, ' + dt(X[1]) + ', as worked. For ' + (w === 0 ? 'whole heads this decides whether someone who leaves on the last day of a month still counts in it.' : 'part months it is worth one day of pay.'), on: ['emp', 'res'], fill: {}, hl: [['emp', 1, 1], ['res', 1, new Date(X[1]).getUTCMonth()]], mark: ['+ 1'] },
        { t: 'Add up the people', say: 'Removing Employee leaves one number for each month. Blank cells add nothing, so people who have left simply drop out.', on: ['res', 'tot'], fill: { tot: all }, mark: [] },
      ];
      const chk = w === 0 ? endCount : dayCount;
      return { grids, layout: [['emp', 'res'], ['tot']], steps, out: (w === 0 ? 'Headcount' : 'FTE') + ' in June', total: tot[0][5], d: 2,
        checks: [{ l: w === 0 ? 'People employed on each month’s last day, counted from the dates' : 'Days worked, counted one day at a time', a: sum(tot), b: sum(chk), parts: chk.map((x) => nf(x, 2)).join(' + ') + ' = ' + nf(sum(chk), 2), d: 2 }] };
    },
    pick: [['Whole heads', 'Reporting headcount. One person is one, on the last day of the month.'], ['Part months', 'Salary cost. Someone who starts on the 16th costs about half a month.']],
    blocks: [['Employee', 'Dimension list', 'Start Date, End Date', 'HR import'], ['Headcount', 'Metric', 'Employee, Month', 'Calculated'], ['Total Headcount', 'Metric', 'Month', 'Calculated']],
    ask: ['Does someone who leaves mid-month count in that month?', 'Is the end date the last day worked or the first day gone?', 'Can a person leave and come back? One start and one end date cannot hold that.'],
    trap: 'Using one metric for both headcount and cost. They answer different questions, and the totals will not agree.',
  });

  /* 4 ------------------------------------------------------------------ */
  P.push({
    key: 'spread-a-target', need: 'Spread an annual target over the quarters', short: 'Spread a target',
    param: { label: 'Desk target', min: 800, max: 1600, step: 100, def: 1200, show: (p) => nf(p) },
    ways: [{ n: 'Follow last year', f: "'Annual Target'[BY CONSTANT: Quarter.Year]\n  * 'Sales Last Year' / 'Sales Last Year'[SELECT: Quarter.Year]" }, { n: 'Equal parts', f: "'Annual Target'[BY SPLIT: Quarter.Year]" },
      { n: 'Last year, with a fallback', f: "IFDEFINED('Sales Last Year'[SELECT: Quarter.Year],\n  'Annual Target'[BY CONSTANT: Quarter.Year]\n    * 'Sales Last Year' / 'Sales Last Year'[SELECT: Quarter.Year],\n  'Annual Target'[BY SPLIT: Quarter.Year])" }],
    make(p, w) {
      const Q = ['Q1', 'Q2', 'Q3', 'Q4'], rows = ['Desk', 'Lamp', 'Rug (new)'], tgt = [[p], [600], [300]], ly = [[200, 300, 250, 250], [50, 60, 90, 200], [null, null, null, null]];
      const lt = ly.map((r) => add(...r)), eq = (r) => w === 1 || (w === 2 && lt[r] == null);
      const sh = map(3, 4, (r, c) => (eq(r) ? 0.25 : ly[r][c] == null ? null : ly[r][c] / lt[r])), res = map(3, 4, (r, c) => (sh[r][c] == null ? null : tgt[r][0] * sh[r][c]));
      const back = res.map((r) => [add(...r)]);
      const grids = {
        tgt: { name: 'Annual Target', kind: 'Input, by Year', rows, cols: ['2026'], v: tgt }, ly: { name: 'Sales Last Year', kind: 'Shown on this year’s quarters', rows, cols: Q, v: ly },
        sh: { name: 'Share of the year', kind: 'The middle of the formula', rows, cols: Q, v: sh, pct: 1, src: (r) => (eq(r) ? [] : Q.map((_, i) => ['ly', r, i])).filter(([, a, b]) => ly[a][b] != null), how: (r, c) => (sh[r][c] == null ? rows[r] + ' sold nothing last year, so there is no share' : eq(r) ? 'One of 4 quarters = 25%' : nf(ly[r][c]) + ' ÷ ' + nf(lt[r]) + ' = ' + pc(sh[r][c])) },
        res: { name: 'Target by Quarter', kind: 'Result', rows, cols: Q, v: res, src: (r, c) => (res[r][c] == null ? [] : [['tgt', r, 0], ['sh', r, c]]), how: (r, c) => (res[r][c] == null ? 'No share, so no target. ' + nf(tgt[r][0]) + ' goes missing' : nf(tgt[r][0]) + ' × ' + pc(sh[r][c]) + ' = ' + nf(res[r][c])), bad: (r, c) => res[r][c] == null },
      };
      const steps = [
        { t: 'One number per year', say: 'Leadership sets a target for the year. Desk sells ' + nf(p) + ', and Rug is new this year.', on: ['tgt'], fill: { tgt: all }, mark: ["'Annual Target'"] },
        ...(w === 1 ? [] : [{ t: 'Last year has a shape', say: 'Lamp sells half its year in Q4. Rug has no history, so its cells are blank, not zero.', on: ['ly'], fill: { ly: all }, mark: ["'Sales Last Year'"] }]),
        { t: w === 1 ? 'Four equal shares' : 'Turn the shape into shares', say: w === 1 ? 'BY SPLIT divides each year’s value equally over its quarters.' : 'Each quarter is divided by its year total. SELECT: Quarter.Year adds up the year and puts that total back on every quarter, so the division lines up.' + (w === 2 ? ' Rug has no year total, so it falls back to equal quarters.' : ''), on: w === 1 ? ['sh'] : ['ly', 'sh'], fill: { sh: all }, mark: w === 1 ? ['BY SPLIT'] : ["'Sales Last Year' / 'Sales Last Year'[SELECT: Quarter.Year]", ...(w === 2 ? ['IFDEFINED'] : [])] },
        { t: 'Target times share', say: 'The annual number is copied to all four quarters, then cut down by the share.' + (w === 0 ? ' Rug has no shares, so its 300 disappears.' : ''), on: ['tgt', 'sh', 'res'], fill: { res: all }, mark: w === 1 ? ["'Annual Target'[BY SPLIT: Quarter.Year]"] : ["'Annual Target'[BY CONSTANT: Quarter.Year]"] },
      ];
      return { grids, layout: w === 1 ? [['tgt', 'sh'], ['res']] : [['tgt', 'ly'], ['sh', 'res']], steps, out: 'Spread over the quarters', total: sum(res),
        checks: [{ l: 'Quarters add back to the annual targets', a: sum(res), b: sum(tgt), parts: tgt.map((x) => nf(x[0])).join(' + ') + ' = ' + nf(sum(tgt)) + (sum(res) !== sum(tgt) ? '. Missing: ' + rows.filter((_, r) => back[r][0] == null).join(', ') : '') }] };
    },
    pick: [['Follow last year', 'Every product has a full year of history.'], ['Equal parts', 'No season to speak of, for example rent or subscriptions.'], ['Last year, with a fallback', 'Some products are new. This is the one to use in most real models.']],
    blocks: [['Annual Target', 'Metric', 'Product, Year', 'Leadership'], ['Sales Last Year', 'Metric', 'Product, Quarter', "Actual Sales[SELECT: Quarter - 4]"], ['Target by Quarter', 'Metric', 'Product, Quarter', 'Calculated']],
    ask: ['What should a product with no history follow: equal parts, or a similar product?', 'Was last year normal? One big order bends every quarter of the plan.', 'Will anyone adjust a quarter by hand? Then add an override and re-spread the rest.'],
    trap: 'Trusting the spread without adding it back up. A blank share loses the target silently, and no error appears.',
  });

  /* 5 ------------------------------------------------------------------ */
  P.push({
    key: 'currency', need: 'Report several currencies as one', short: 'Currency conversion',
    param: { label: 'EUR to USD in April', min: 100, max: 130, def: 120, show: (p) => (p / 100).toFixed(2) },
    ways: [{ n: 'Convert each month', f: "'Revenue Local' * 'Rate to USD'[BY CONSTANT: Country.Currency]" }, { n: 'Convert the total', f: "'Revenue Local'[REMOVE: Month]\n  * 'Rate to USD'[REMOVE AVG: Month][BY CONSTANT: Country.Currency]" }],
    make(p, w) {
      const T = M6.slice(0, 4), rows = ['France', 'Spain', 'UK'], cur = ['EUR', 'EUR', 'GBP'], loc = [[100, 120, 150, 400], [80, 80, 90, 210], [60, 70, 80, 90]], fx = [[1.05, 1.08, 1.1, p / 100], [1.25, 1.27, 1.26, 1.28]], cr = (r) => (cur[r] === 'EUR' ? 0 : 1);
      const avg = fx.map((r) => r.reduce((a, b) => a + b, 0) / 4), right = sum(map(3, 4, (r, c) => loc[r][c] * fx[cr(r)][c]));
      const lt = loc.map((r) => [r.reduce((a, b) => a + b, 0)]);
      const res = w === 0 ? map(3, 4, (r, c) => loc[r][c] * fx[cr(r)][c]) : lt.map((x, r) => [x[0] * avg[cr(r)]]);
      const grids = {
        loc: { name: 'Revenue Local', kind: 'Each country in its own currency', rows, cols: T, v: loc }, cur: { name: 'Country', kind: 'List property', rows, cols: ['Currency'], v: cur.map((x) => [x]) }, fx: { name: 'Rate to USD', kind: 'Input, by Currency and Month', rows: ['EUR', 'GBP'], cols: T, v: fx, d: 2 },
        res: w === 0 ? { name: 'Revenue USD', kind: 'Result', rows, cols: T, v: res, src: (r, c) => [['cur', r, 0], ['fx', cr(r), c], ['loc', r, c]], how: (r, c) => nf(loc[r][c]) + ' ' + cur[r] + ' × ' + fx[cr(r)][c].toFixed(2) + ' = ' + nf(res[r][c]) + ' USD' }
          : { name: 'Revenue USD', kind: 'Result, one total each', rows, cols: ['4 months'], v: res, bad: (r) => Math.abs(res[r][0] - sum(loc[r].map((x, c) => x * fx[cr(r)][c]))) > 0.5, src: (r) => [['cur', r, 0]].concat(T.map((_, c) => ['fx', cr(r), c]), T.map((_, c) => ['loc', r, c])), how: (r) => nf(lt[r][0]) + ' ' + cur[r] + ' × average rate ' + avg[cr(r)].toFixed(4) + ' = ' + nf(res[r][0]) + '. Month by month it is ' + nf(sum(loc[r].map((x, c) => x * fx[cr(r)][c]))) },
      };
      const steps = [
        { t: 'Three countries, two currencies', say: 'You cannot add this column up as it stands: 100 euros and 60 pounds make 160 of nothing.', on: ['loc'], fill: { loc: all }, mark: ["'Revenue Local'"] },
        { t: 'The rate lives on Currency', say: 'Rates are kept once per currency and month, not once per country. The Currency property on each country is the bridge between them.', on: ['fx', 'cur'], fill: { fx: all, cur: all }, mark: ["'Rate to USD'", 'Country.Currency'] },
        w === 0 ? { t: 'Each month at its own rate', say: 'BY CONSTANT hands the euro rate to France and Spain and the pound rate to the UK. Then each cell is multiplied.', on: ['loc', 'fx', 'cur', 'res'], fill: { res: all }, mark: ['[BY CONSTANT: Country.Currency]'] }
          : { t: 'Totals at an average rate', say: 'The months are added first, then converted at a plain average rate. France sold most in April, when the rate was ' + fx[0][3].toFixed(2) + ', but the average gives April no extra weight.', on: ['loc', 'fx', 'cur', 'res'], fill: { res: all }, mark: ['[REMOVE: Month]', '[REMOVE AVG: Month]'] },
      ];
      return { grids, layout: [['loc', 'cur'], ['fx', 'res']], steps, out: 'Revenue in USD', total: sum(res),
        checks: [{ l: 'Same as converting every month on its own', a: sum(res), b: right, parts: 'Month by month: ' + nf(right) }] };
    },
    pick: [['Convert each month', 'Almost always. Reports, plans and actuals all agree at every level.'], ['Convert the total', 'Only for a quick estimate, or when policy fixes one rate for the whole year.']],
    blocks: [['Country', 'Dimension list', 'Currency property', 'Master data'], ['Rate to USD', 'Metric', 'Currency, Month, Version', 'Treasury'], ['Revenue Local', 'Metric', 'Country, Month', 'Import or plan'], ['Revenue USD', 'Metric', 'Country, Month', 'Calculated']],
    ask: ['Which rate does finance use: month average, month end, or budget?', 'Does anyone need results at last year’s rates, to see growth without currency?', 'Do balances use a different rate from flows? They usually do.'],
    trap: 'Keeping the rate by country. When a rate changes, somebody has to update it in every euro country, and one gets missed.',
  });

  /* 6 ------------------------------------------------------------------ */
  P.push({
    key: 'ratios', need: 'Show a margin % that is right at every level', short: 'Ratios and totals',
    param: { label: 'Lamp revenue each month', min: 20, max: 400, step: 20, def: 40, show: (p) => nf(p) },
    ways: [{ n: 'Add up, then divide', f: "(Revenue[REMOVE: Product] - Cost[REMOVE: Product])\n  / Revenue[REMOVE: Product]" }, { n: 'Average the percentages', f: "'Margin %'[REMOVE AVG: Product]" }],
    make(p, w) {
      const T = M6.slice(0, 3), rows = ['Desk', 'Chair', 'Lamp'], rev = [[400, 420, 380], [300, 310, 330], [p, p, p]], rate = [0.7, 0.75, 0.2], cost = map(3, 3, (r, c) => Math.round(rev[r][c] * rate[r]));
      const m = map(3, 3, (r, c) => (rev[r][c] - cost[r][c]) / rev[r][c]), col = (g, c) => g.reduce((a, r) => a + r[c], 0);
      const right = T.map((_, c) => (col(rev, c) - col(cost, c)) / col(rev, c)), res = [T.map((_, c) => (w === 0 ? right[c] : col(m, c) / 3))];
      const grids = {
        rev: { name: 'Revenue', kind: 'Input', rows, cols: T, v: rev }, cost: { name: 'Cost', kind: 'Input', rows, cols: T, v: cost },
        ...(w === 0 ? { st: { name: 'All products', kind: 'Added up first', rows: ['Revenue', 'Cost'], cols: T, v: [T.map((_, c) => col(rev, c)), T.map((_, c) => col(cost, c))], src: (r, c) => [0, 1, 2].map((i) => [r ? 'cost' : 'rev', i, c]), how: (r, c) => (r ? cost : rev).map((x) => nf(x[c])).join(' + ') + ' = ' + nf(col(r ? cost : rev, c)) } }
          : { m: { name: 'Margin %', kind: 'By product', rows, cols: T, v: m, pct: 1, src: (r, c) => [['rev', r, c], ['cost', r, c]], how: (r, c) => '(' + nf(rev[r][c]) + ' − ' + nf(cost[r][c]) + ') ÷ ' + nf(rev[r][c]) + ' = ' + pc(m[r][c]) } }),
        res: { name: 'Total Margin %', kind: 'Result', rows: ['All'], cols: T, v: res, pct: 1, bad: (_, c) => Math.abs(res[0][c] - right[c]) > 0.0005, src: (_, c) => (w === 0 ? [['st', 0, c], ['st', 1, c]] : [0, 1, 2].map((i) => ['m', i, c])),
          how: (_, c) => (w === 0 ? '(' + nf(col(rev, c)) + ' − ' + nf(col(cost, c)) + ') ÷ ' + nf(col(rev, c)) + ' = ' + pc(res[0][c]) : '(' + m.map((x) => pc(x[c])).join(' + ') + ') ÷ 3 = ' + pc(res[0][c]) + '. The money says ' + pc(right[c])) },
      };
      const steps = [
        { t: 'One small product, one big margin', say: 'Lamp makes 80% on ' + nf(p) + ' of revenue. Desk makes 30% on about 400. The size of each product matters as much as its rate.', on: ['rev', 'cost'], fill: { rev: all, cost: all }, mark: ['Revenue', 'Cost'] },
        w === 0 ? { t: 'Add up the money', say: 'Remove Product from revenue and cost first. Money can be added.', on: ['rev', 'cost', 'st'], fill: { st: all }, mark: ['Revenue[REMOVE: Product]', 'Cost[REMOVE: Product]'] }
          : { t: 'A percentage for each product', say: 'Each of these is right for its own product. The trouble starts when they are combined.', on: ['rev', 'cost', 'm'], fill: { m: all }, mark: ["'Margin %'"] },
        w === 0 ? { t: 'Divide last', say: 'The total margin uses total money, so a small product moves it only a little.', on: ['st', 'res'], fill: { res: all }, mark: ['/ Revenue[REMOVE: Product]'] }
          : { t: 'Three votes, one each', say: 'A plain average gives Lamp’s ' + nf(p) + ' the same vote as Desk’s 400. The total comes out at ' + pc(res[0][0]) + ' for January, but the money says ' + pc(right[0]) + '.', on: ['m', 'res'], fill: { res: all }, mark: ['REMOVE AVG'] },
      ];
      return { grids, layout: [['rev', 'cost'], [w === 0 ? 'st' : 'm', 'res']], steps, out: 'January margin, all products', total: res[0][0], pct: 1,
        checks: [{ l: 'January margin × January revenue = revenue − cost', a: res[0][0] * col(rev, 0), b: col(rev, 0) - col(cost, 0), parts: nf(col(rev, 0)) + ' − ' + nf(col(cost, 0)) + ' = ' + nf(col(rev, 0) - col(cost, 0)) }] };
    },
    pick: [['Add up, then divide', 'Any margin, growth rate, price or conversion rate shown above its lowest level.'], ['Average the percentages', 'Only when every item really should count the same, such as an average survey score by country.']],
    blocks: [['Revenue', 'Metric', 'Product, Month', 'Import or plan'], ['Cost', 'Metric', 'Product, Month', 'Import or plan'], ['Total Margin %', 'Metric', 'Month', 'Calculated']],
    ask: ['At which levels will people read this percentage: product, region, company?', 'Should a user be able to type a target margin, and what should move when they do?', 'What should show when revenue is blank? Dividing leaves the cell blank, which is usually right.'],
    trap: 'A percentage metric in a table whose total row averages by default. Check the total’s setting, or let it recalculate from revenue and cost.',
  });

  /* 7 ------------------------------------------------------------------ */
  P.push({
    key: 'overrides', need: 'Let people override a calculated number', short: 'Overrides',
    param: { label: 'Price change in the plan', min: 0, max: 20, def: 5, show: (p) => '+' + p + '%' },
    ways: [{ n: 'A separate override', f: "IFBLANK('Price Override', 'Calculated Price')" }, { n: 'Copy and edit', f: "'Price Plan'  (typed values, copied once at +5%)" }],
    make(p, w) {
      const rows = ['Desk', 'Chair', 'Lamp'], base = [200, 120, 40], ov = map(3, 6, (r, c) => (r === 0 && c >= 4 ? 190 : r === 2 && c === 5 ? 0 : null));
      const calc = map(3, 6, (r, c) => base[r] * (1 + p / 100)), copy = map(3, 6, (r, c) => (ov[r][c] != null ? ov[r][c] : base[r] * 1.05)), want = map(3, 6, (r, c) => (ov[r][c] != null ? ov[r][c] : calc[r][c])), res = w === 0 ? want : copy;
      const stale = (r, c) => w === 1 && Math.abs(res[r][c] - want[r][c]) > 1e-9;
      const grids = {
        calc: { name: 'Calculated Price', kind: 'Last price plus ' + p + '%', rows, cols: M6, v: calc }, ov: { name: 'Price Override', kind: w === 0 ? 'Input, empty by default' : 'What the team wants to change', rows, cols: M6, v: ov },
        res: { name: w === 0 ? 'Final Price' : 'Price Plan', kind: w === 0 ? 'Result' : 'Typed input', rows, cols: M6, v: res, src: (r, c) => [[ov[r][c] != null ? 'ov' : 'calc', r, c]], bad: stale,
          how: (r, c) => (w === 0 ? (ov[r][c] != null ? 'Someone typed ' + nf(ov[r][c]) + ', so it wins over ' + nf(calc[r][c]) + (ov[r][c] === 0 ? '. Zero is a value, not a blank: this lamp is free in June' : '') : 'No override, so the calculated ' + nf(calc[r][c]) + ' comes through') : ov[r][c] != null ? 'Typed over the copy: ' + nf(ov[r][c]) : 'Copied when the increase was 5%: ' + nf(copy[r][c]) + (stale(r, c) ? '. The plan now says ' + nf(calc[r][c]) : '')) },
      };
      const typed = w === 0 ? sum(ov.map((r) => r.map((x) => (x != null ? 1 : 0)))) : 18;
      const steps = [
        { t: 'The model has an answer', say: 'Prices follow a rule: last price plus ' + p + '%. For most cells that is fine.', on: ['calc'], fill: { calc: all }, mark: ["'Calculated Price'"] },
        { t: 'Three cells need a person', say: 'Sales has agreed 190 for Desk in May and June, and Lamp is given away in June. Everything else stays blank.', on: ['ov'], fill: { ov: all }, mark: ["'Price Override'"] },
        w === 0 ? { t: 'Typed value first, rule second', say: 'IFBLANK takes the override where there is one and the calculated price everywhere else. The 0 for Lamp counts as a value, so it is kept.', on: ['calc', 'ov', 'res'], fill: { res: all }, mark: ['IFBLANK'] }
          : { t: 'Everything copied, then edited', say: 'All 18 prices are pasted as typed numbers and three are changed. It looks the same today, but the link to the rule is cut.' + (p !== 5 ? ' The increase is now ' + p + '%, and the 15 copied cells have not moved.' : ' Move the price change slider to see it.'), on: ['calc', 'ov', 'res'], fill: { res: all }, mark: ["'Price Plan'"] },
      ];
      return { grids, layout: [['calc', 'ov'], ['res']], steps, out: 'Cells a person has to look after', total: typed,
        checks: [{ l: 'Every cell without an override follows the rule', a: sum(res), b: sum(want), parts: 'Sum of prices should be ' + nf(sum(want)) }] };
    },
    pick: [['A separate override', 'People adjust a few cells and the rest should keep following the drivers.'], ['Copy and edit', 'You want to freeze a version on purpose, such as an approved budget. A snapshot or version does that more safely.']],
    blocks: [['Calculated Price', 'Metric', 'Product, Month', 'Calculated'], ['Price Override', 'Metric, input', 'Product, Month, Version', 'Sales'], ['Final Price', 'Metric', 'Product, Month', 'Calculated']],
    ask: ['Who may override, and at which level?', 'Should an override need a comment or an approval?', 'When do overrides expire? Without a rule they pile up from cycle to cycle.'],
    trap: 'Letting downstream metrics read the calculated price instead of the final one. The override shows on the screen, and revenue ignores it.',
  });

  /* 8 ------------------------------------------------------------------ */
  P.push({
    key: 'timing-shift', need: 'Turn invoices into cash that arrives later', short: 'Timing shifts',
    param: { label: 'Paid in the same month', min: 0, max: 90, step: 10, def: 60, show: (p) => p + '%' },
    ways: [{ n: 'A payment curve', f: (p) => 'Invoiced * ' + (p / 100) + '\n  + Invoiced[SELECT: Month - 1] * ' + ((90 - p) / 100) + '\n  + Invoiced[SELECT: Month - 2] * 0.1' }, { n: 'One month late', f: () => 'Invoiced[SELECT: Month - 1]' }],
    make(p, w) {
      const rows = ['France', 'Spain'], inv = [[200, 240, 180, 300, 260, 320], [100, 80, 120, 140, 110, 160]], k = w === 0 ? [p / 100, (90 - p) / 100, 0.1] : [0, 1];
      const part = k.map((q, d) => map(2, 6, (r, c) => (q && c - d >= 0 ? inv[r][c - d] * q : null))), res = map(2, 6, (r, c) => add(...part.map((g) => g[r][c])));
      let owed = 0; inv.forEach((r) => r.forEach((x, c) => k.forEach((q, d) => { if (c + d > 5) owed += x * q; })));
      const DN = ['Same month', 'One month later', 'Two months later'], use = k.map((q, d) => d).filter((d) => k[d]);
      const grids = { inv: { name: 'Invoiced', kind: 'Input', rows, cols: M6, v: inv } };
      if (w === 0) use.forEach((d) => { grids['p' + d] = { name: DN[d] + ', ' + nf(k[d] * 100) + '%', kind: d ? 'Moved right by ' + d : 'Not moved', rows, cols: M6, v: part[d], src: (r, c) => (c - d >= 0 ? [['inv', r, c - d]] : []), how: (r, c) => (c - d < 0 ? 'No invoice ' + (d === 1 ? 'one month' : 'two months') + ' before ' + M6[c] + ' in this grid, so blank' : M6[c - d] + ' invoice ' + nf(inv[r][c - d]) + ' × ' + nf(k[d] * 100) + '% = ' + nf(part[d][r][c])) }; });
      grids.res = { name: 'Cash In', kind: 'Result', rows, cols: M6, v: res, src: (r, c) => (w === 0 ? use.map((d) => ['p' + d, r, c]).filter(([g]) => grids[g].v[r][c] != null) : c ? [['inv', r, c - 1]] : []), how: (r, c) => (w === 0 ? part.map((g) => g[r][c]).filter((x) => x != null).map((x) => nf(x)).join(' + ') + ' = ' + nf(res[r][c]) : c ? 'All of ' + M6[c - 1] + '’s invoices: ' + nf(res[r][c]) : 'Nothing was invoiced before January in this grid, so blank') };
      const L = w === 0 ? [['inv', ...use.slice(0, 1).map((d) => 'p' + d)], use.slice(1).map((d) => 'p' + d), ['res']] : [['inv'], ['res']];
      const steps = [
        { t: 'An invoice is a promise', say: 'Revenue is booked when the invoice goes out. The bank account moves when the customer pays.', on: ['inv'], fill: { inv: all }, mark: ['Invoiced'] },
        ...(w === 0 ? use.map((d) => ({ t: DN[d], say: d === 0 ? nf(k[0] * 100) + '% of customers’ money arrives straight away, so it stays in its month.' : (d === 1 ? 'SELECT: Month - 1 makes each month read the month before, so the values appear to slide one column to the right.' : 'The last 10% slides two columns.'), on: ['inv', 'p' + d], fill: { ['p' + d]: all }, mark: d ? ['[SELECT: Month - ' + d + ']'] : ['Invoiced * ' + p / 100] })) : []),
        { t: w === 0 ? 'Stack the parts' : 'Everything slides one month', say: w === 0 ? 'Cash in any month is a mix of up to three months of invoices. In January there is no history to draw on, so it starts low.' : 'Simple, and often close enough. All of March’s cash is February’s invoices.', on: w === 0 ? use.map((d) => 'p' + d).concat('res') : ['inv', 'res'], fill: { res: all }, mark: w === 0 ? ['+'] : ['[SELECT: Month - 1]'] },
      ];
      return { grids, layout: L.filter((r) => r.length), steps, out: 'Cash received, Jan to Jun', total: sum(res),
        checks: [{ l: 'Cash received + still owed at the end of June = invoiced', a: sum(res) + owed, b: sum(inv), parts: nf(sum(res)) + ' + ' + nf(owed) + ' = ' + nf(sum(inv)) }] };
    },
    pick: [['A payment curve', 'Cash matters week to week and you know how customers pay.'], ['One month late', 'A first version, or when most customers pay on 30-day terms.']],
    blocks: [['Invoiced', 'Metric', 'Country, Month', 'Billing or plan'], ['Collection %', 'Metric, input', 'Months Late', 'Credit control'], ['Cash In', 'Metric', 'Country, Month', 'Calculated']],
    ask: ['Do large customers pay differently? Then the curve needs a customer group.', 'What was invoiced before the first month in the model? Without it, the first months look too low.', 'Do the percentages add to 100%? If not, what is the bad debt rule?'],
    trap: 'Typing the percentages into the formula, as this small example does. In a real model keep them in an input metric, so credit control can change them.',
  });

  /* 9 ------------------------------------------------------------------ */
  P.push({
    key: 'keep-it-sparse', need: 'Keep a large model fast', short: 'Blank, not zero',
    param: { label: 'Bonus starts above', min: 60, max: 160, step: 20, def: 100, show: (p) => nf(p) },
    ways: [{ n: 'Leave the rest blank', f: (p) => 'IF(Sales > ' + p + ', Sales * 0.05)' }, { n: 'Fill with zero', f: (p) => 'IF(Sales > ' + p + ', Sales * 0.05, 0)' }],
    make(p, w) {
      const rows = ['Ana', 'Ben', 'Cleo', 'Dev', 'Eli'], s = [[120, null, null, 150, null, null], [null, 80, null, null, null, 170], [null, null, null, null, null, null], [null, null, 110, null, null, null], [90, null, null, null, 130, null]];
      const hit = (r, c) => s[r][c] != null && s[r][c] > p, res = map(5, 6, (r, c) => (hit(r, c) ? s[r][c] * 0.05 : w === 0 ? null : 0)), filled = res.flat().filter((x) => x != null).length, hits = s.flat().filter((x) => x != null && x > p).length;
      const cnt = [M6.map((_, c) => { const l = res.map((r) => r[c]).filter((x) => x != null); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; })], big = 5000 * 36, share = filled / 30;
      const grids = {
        s: { name: 'Sales', kind: 'Input. Most people sell in only a few months', rows, cols: M6, v: s },
        res: { name: 'Bonus', kind: filled + ' of 30 cells hold a value', rows, cols: M6, v: res, src: (r, c) => (hit(r, c) || (w === 1 && s[r][c] != null) ? [['s', r, c]] : []), bad: (r, c) => w === 1 && res[r][c] === 0,
          how: (r, c) => (hit(r, c) ? nf(s[r][c]) + ' is above ' + p + ', so 5% = ' + nf(res[r][c]) : (s[r][c] == null ? 'No sales' : nf(s[r][c]) + ' is not above ' + p) + (w === 0 ? ', so nothing is stored' : ', but a zero is stored anyway')) },
        av: { name: 'Average bonus', kind: 'REMOVE AVG: Employee', rows: ['All'], cols: M6, v: cnt, src: (_, c) => rows.map((_, r) => ['res', r, c]).filter(([, r]) => res[r][c] != null), how: (_, c) => { const l = res.map((r) => r[c]).filter((x) => x != null); return l.length ? '(' + l.map((x) => nf(x)).join(' + ') + ') ÷ ' + l.length + ' = ' + nf(cnt[0][c], 2) : 'Nobody earned a bonus, so blank'; }, d: 2 },
      };
      const steps = [
        { t: 'Mostly empty', say: 'Planning data is full of gaps. Here 7 of 30 cells hold a sale. Pigment stores and calculates only the cells that hold something.', on: ['s'], fill: { s: all }, mark: ['Sales'] },
        { t: 'The test finds ' + hits, say: hits + ' sales are above ' + p + '. Those cells get a bonus either way.', on: ['s', 'res'], fill: { res: hit }, mark: [', Sales * 0.05'] },
        w === 0 ? { t: 'The rest stays blank', say: 'There is no third part to the IF, so the other ' + (30 - filled) + ' cells hold nothing. Nothing downstream has to read them.', on: ['res'], fill: { res: all }, mark: [')'] }
          : { t: 'Then ' + (30 - hits) + ' zeros arrive', say: 'The 0 at the end writes a value into every other cell, even for people and months with no sales at all.', on: ['res'], fill: { res: all }, mark: [', 0'] },
        { t: 'Zeros change answers too', say: w === 0 ? 'The average counts only the people who earned a bonus.' : 'The average now divides by all five people, so it answers a different question. In a big model each metric that reads this one becomes full as well.', on: ['res', 'av'], fill: { av: all }, mark: [] },
      ];
      return { grids, layout: [['s', 'res'], ['av']], steps, out: 'Cells stored', total: filled,
        checks: [{ l: 'The bonus total is the same either way', a: sum(res), b: sum(s.map((r) => r.map((x) => (x != null && x > p ? x * 0.05 : 0)))), parts: 'Bonus paid: ' + nf(sum(res)) }],
        extra: 'At 5,000 employees and 36 months, this share of filled cells would be ' + nf(Math.round(big * share), 0) + ' of ' + nf(big, 0) + '.' };
    },
    pick: [['Leave the rest blank', 'By default. It is faster, and averages and counts mean what people expect.'], ['Fill with zero', 'A person or an export truly needs to see 0. Do it in the last metric before the report, not in the middle of the model.']],
    blocks: [['Sales', 'Metric', 'Employee, Month', 'Import'], ['Bonus', 'Metric', 'Employee, Month', 'Calculated'], ['Average Bonus', 'Metric', 'Month', 'Calculated']],
    ask: ['Does anyone downstream need to tell “zero” from “no data”?', 'Which metrics have the most dimensions? Check those for zeros first.', 'Is a false flag needed, or would blank do the same job?'],
    trap: 'ISBLANK, IFBLANK with a fixed value, and “, 0” at the end of an IF all fill the whole grid. One of them early in the model slows everything after it.',
  });
  return P;
})();
