/* Model performance, in motion: why each fix matters (small scenes), the score climbing as fixes land, and each board number played from its source.
   Loaded before the page script, which calls MPMotion.after(ctx) at the end of every render. Reads the model only. */
(function () {
  'use strict';
  const RM = matchMedia('(prefers-reduced-motion:reduce)');
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const css = `
.mx{border:1px solid var(--line);background:var(--raise);border-radius:12px;padding:12px 14px;display:grid;gap:10px}
.mx-h{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.mx-h h4{margin:0!important;color:var(--ink)!important}
.mx-h small{color:var(--faint);font-size:12px}
.mx-b{display:flex;gap:4px;margin-left:auto}
.mx-b button{border:1px solid var(--line);background:none;border-radius:999px;padding:4px 11px;min-height:32px;font-size:13px;color:var(--muted);cursor:pointer}
.mx-b button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.mx-say{margin:0;font-size:14.5px;min-height:2.9em;max-width:74ch}
.mx-st{overflow-x:auto}
.mx-g{display:grid;gap:4px;width:max-content;max-width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}
.mx-g>*{padding:6px 11px;border-radius:7px;background:var(--surface);border:1px solid var(--line-soft);transition:opacity .5s,background .5s,border-color .5s,color .5s,transform .5s}
.mx-g .hd{background:none;border-color:transparent;color:var(--muted);font-size:12.5px;padding-block:2px}
.mx-g .n{text-align:right}
.mx .bad{background:var(--bad-bg);border-color:var(--bad);color:var(--bad);font-weight:600}
.mx .good{background:var(--ok-bg);border-color:var(--ok);color:var(--ok);font-weight:600}
.mx .off{opacity:.28}
.mx .hit{animation:mxhit .6s}
@keyframes mxhit{40%{transform:scale(1.07)}}
.mx-d{position:relative;height:210px;min-width:520px}
.mx-d i{position:absolute;width:15px;height:15px;border-radius:4px;background:var(--muted);transition:left .9s cubic-bezier(.3,.7,.2,1),top .9s cubic-bezier(.3,.7,.2,1),opacity .6s,background .4s,transform .4s}
.mx-d i.bad{background:var(--bad);border:0}.mx-d i.good{background:var(--ok);border:0}
.mx-d span{position:absolute;font-size:12.5px;color:var(--muted);transition:opacity .5s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mx-c{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:13px}
.mx-c>span{padding:7px 11px;border-radius:8px;border:1px solid var(--line);background:var(--surface);transition:all .5s}
.mx-c>em{font-style:normal;color:var(--faint)}
.tg.gain{background:var(--accent-soft);color:var(--accent-deep);font-weight:600}
.cl{margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.cl-say{font-size:14px;color:var(--ink-2);flex:1 1 260px;margin:0}
.cl-say b{color:var(--accent)}
.fl{margin:0 16px 14px;border:1px solid var(--line);border-radius:12px;background:var(--raise);overflow:hidden}
.fl-sc{overflow-x:auto}
.fl-map{position:relative}
.fl-map svg{position:absolute;inset:0;pointer-events:none}
.fl-map path{fill:none;stroke:var(--line);stroke-width:2;transition:stroke .4s,opacity .4s}
.fl-map path.on{stroke:var(--accent)}
.fl-map path.was{stroke:var(--faint)}
.fl-map circle{fill:var(--accent)}
.fl-n{position:absolute;width:190px;height:50px;border:1px solid var(--line);border-radius:9px;background:var(--surface);padding:6px 10px;font-size:12.5px;line-height:1.3;text-align:left;cursor:pointer;color:var(--faint);transition:color .4s,border-color .3s,box-shadow .3s;display:flex;flex-direction:column;justify-content:center}
.fl-n b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fl-n small{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fl-n.was{color:var(--ink)}
.fl-n.on{color:var(--ink);border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.fl-ft{border-top:1px solid var(--line);padding:10px 14px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 14px;align-items:start}
.fl-ct{display:flex;gap:6px;align-items:center}
.fl-ct .btn{min-height:38px;padding:6px 12px}
.fl-ct span{font-size:13px;color:var(--muted);white-space:nowrap}
.fl-tx{font-size:14px;min-height:5.8em}
.fl-tx p{margin:0 0 3px}.fl-tx .q{color:var(--muted);font-size:13px}
@media(max-width:700px){.fl-ft{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:reduce){.mx *,.fl *{transition:none!important;animation:none!important}}`;
  document.head.appendChild(el('<style>' + css.replace(/</g, '') + '</style>'));

  let C = null;              // context handed over by the page
  const E = (s) => C.esc(s);
  const words = (t) => String(t).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const readMs = (t) => Math.max(2600, Math.min(9000, 1400 + words(t) * 230));

  /* ---------- scenes: Today / What goes wrong / After the fix ---------- */
  const BEATS = ['Today', 'What goes wrong', 'After the fix'];
  const table = (cols, rows) => (b) => '<div class="mx-g" style="grid-template-columns:repeat(' + cols + ',auto)">' + rows(b).map((c) => '<div class="' + (c[1] || '') + '">' + c[0] + '</div>').join('') + '</div>';
  const nf = (x) => Math.round(x).toLocaleString('en-US');
  const pc = (x) => (x * 100).toFixed(1) + '%';
  const SC = {
    ratios(f) {
      const R = [['North', 10, 100], ['South', 5, 10]], num = 15, den = 110, name = f.blocks[0].name, avg = /avg|average/i.test((f.blocks[0].note || '').split('other:')[1] || f.blocks[0].note || '');
      const wrong = avg ? (0.1 + 0.5) / 2 : 0.6;
      return { ex: 1, say: ['Two rows of a ratio like <b>' + E(name) + '</b>. Each row is right: 10 ÷ 100 and 5 ÷ 10.',
        'The total row ' + (avg ? 'averages' : 'adds up') + ' the two percentages and shows <b>' + pc(wrong) + '</b>. The small South row counts as much as North, which is ten times bigger.',
        'The total is worked out again from its two parts: 15 ÷ 110 = <b>' + pc(num / den) + '</b>. That is the number to put on a board.'],
        draw: table(4, (b) => [['', 'hd'], ['Top', 'hd n'], ['Bottom', 'hd n'], ['Ratio', 'hd n'], ...R.flatMap((r) => [[r[0]], [r[1], 'n'], [r[2], 'n'], [pc(r[1] / r[2]), 'n']]),
          ['<b>Total</b>', b ? '' : 'off'], [num, b === 2 ? 'n good' : b ? 'n' : 'n off'], [den, b === 2 ? 'n good' : b ? 'n' : 'n off'], [b === 0 ? '…' : b === 1 ? pc(wrong) : pc(num / den), 'n ' + (b === 0 ? 'off' : b === 1 ? 'bad hit' : 'good hit')]]) };
    },
    currency(f) {
      const R = [['United Kingdom', '£', 80, 1.25], ['Germany', '€', 90, 1.1], ['United States', '$', 100, 1]], usd = R.reduce((a, r) => a + r[2] * r[3], 0);
      return { ex: 1, say: ['<b>' + E(f.blocks[0].name) + '</b> holds each country in its own currency. Row by row that is fine.',
        'Summed across countries, pounds, euros and dollars become <b>270</b>. It is not 270 of anything.',
        'The local total is left blank, and the cross-country total comes from the dollar metric: <b>$' + nf(usd) + '</b>.'],
        draw: table(3, (b) => [['', 'hd'], ['Local currency', 'hd n'], ['US dollars', 'hd n'], ...R.flatMap((r) => [[r[0]], [r[1] + r[2], 'n'], ['$' + nf(r[2] * r[3]), 'n' + (b === 2 ? '' : ' off')]]),
          ['<b>All countries</b>', b ? '' : 'off'], [b === 0 ? '…' : b === 1 ? '270' : 'blank', 'n ' + (b === 0 ? 'off' : b === 1 ? 'bad hit' : '')], ['$' + nf(usd), 'n ' + (b === 2 ? 'good hit' : 'off')]]) };
    },
    rls(f) {
      const it = ['North', 'South', 'West'], P = [['North lead', [0]], ['South lead', [1]], ['Finance lead', [0, 1, 2]]], what = (f.blocks[0] || { name: 'region' }).name.toLowerCase();
      return { ex: 1, say: ['Three people open the model. There is no rule about who sees which ' + E(what) + ', so everyone sees all of it.',
        'The regional leads can read each other’s numbers. Four of the nine views are ones their owner did not agree to share.',
        'A mapping of people to the items they own feeds an access rights metric. Each lead sees their own, and Finance still sees everything.'],
        draw: table(4, (b) => [['', 'hd'], ...it.map((x) => [x, 'hd']), ...P.flatMap((p) => [[p[0]], ...it.map((x, k) => { const own = p[1].includes(k); return [b === 2 && !own ? 'Hidden' : 'Sees it', own ? (b === 2 ? 'good' : '') : b === 1 ? 'bad hit' : b === 2 ? 'off' : '']; })])]) };
    },
    write(f) {
      const roles = f.blocks.map((b) => b.name).slice(0, 3), T = C.lineage(C.model), inp = C.model.metrics.filter((m) => m.input === 'ManualInput' && m.folder !== '/Security').map((m) => m.name).slice(0, 4);
      if (!inp.length || !roles.length) return null;
      const down = (n) => { const s = new Set(), go = (x) => Object.values(T.node).forEach((y) => { if (y.deps.includes(x) && !s.has(y.m.name)) { s.add(y.m.name); go(y.m.name); } }); go(n); return s.size; };
      const hit = inp.map((n) => [n, down(n)]).sort((a, b) => b[1] - a[1])[0], hk = inp.indexOf(hit[0]);
      return { say: ['These roles cannot build blocks, but they can write to every input: ' + inp.map((n) => '<b>' + E(n) + '</b>').join(', ') + '.',
        'One stray edit to <b>' + E(hit[0]) + '</b> ' + (hit[1] ? 'recalculates <b>' + C.plural(hit[1], 'block') + '</b> after it, for everyone who opens the model.' : 'changes the value for everyone who reads it.'),
        'Writing is off by default. You then open only the inputs each role is meant to fill. None is opened here, because that choice is yours.'],
        draw: table(inp.length + 1, (b) => [['', 'hd'], ...inp.map((n) => [E(n), 'hd']), ...roles.flatMap((r, i) => [[E(r)], ...inp.map((n, k) => [b === 2 ? 'Read only' : b === 1 && !i && k === hk ? 'Edited' : 'Can write', b === 2 ? 'good' : b === 1 && !i && k === hk ? 'bad hit' : ''])])]) };
    },
    imports(f) {
      const now = [120, 95, 110, 85], old = [100, 60, 90, 40], s = (a) => a.reduce((x, y) => x + y, 0), role = f.blocks[0].name;
      return { ex: 1, say: ['A sales table loaded this morning. It totals <b>' + s(now) + '</b>, and every metric reads from it.',
        'Someone with the <b>' + E(role) + '</b> role reruns the import with last month’s file. Every row is replaced, and the total falls to <b>' + s(old) + '</b>.',
        'That role can no longer run imports. The table changes only when its owner loads it, so the total stays at <b>' + s(now) + '</b>.'],
        draw: table(5, (b) => { const v = b === 1 ? old : now; return [['', 'hd'], ...['Jan', 'Feb', 'Mar', 'Apr'].map((x) => [x, 'hd n']), ['Sales table'], ...v.map((x) => [x, 'n' + (b === 1 ? ' bad hit' : '')]), ['Total'], [s(v), 'n ' + (b === 1 ? 'bad' : b === 2 ? 'good' : '')], ['', 'hd'], ['', 'hd'], ['', 'hd']]; }) };
    },
    folders() { return dots('folders'); },
    orphans(f) { return dots('orphans', new Set(f.blocks.map((b) => b.name))); },
    naming(f) {
      const off = new Set(f.blocks.map((b) => b.name)), all = C.model.metrics.map((m) => m.name).filter((n) => !/^Users/.test(n)).sort(), pick = [];
      [...off].sort().slice(0, 4).forEach((n) => { const i = all.indexOf(n); [all[i - 1], n, all[i + 1]].forEach((x) => x && !pick.includes(x) && pick.length < 10 && pick.push(x)); });
      const pre = (n) => n.split(' ')[0], view = pick.sort();
      return { say: ['Part of the metric list, in alphabetical order. A prefix tells you the stage before you open anything.',
        'These have no prefix, so you must open each one to learn whether it is an actual, a budget or a comparison.',
        'With the prefix of its stage in front, each one sorts next to the blocks it works with. Which stage it gets is your call, so it is marked “stage” here.'],
        draw: (b) => '<div class="mx-g" style="grid-template-columns:repeat(2,auto)">' + (b === 2 ? view.slice().sort((x, y) => off.has(x) - off.has(y)) : view).map((n) => '<div class="' + (off.has(n) ? (b === 1 ? 'bad hit' : b === 2 ? 'good hit' : '') : '') + '">' + (off.has(n) ? (b === 2 ? '<b>stage</b> ' : '') + E(n) : '<b>' + E(pre(n)) + '</b>' + E(n.slice(pre(n).length))) + '</div>').join('') + '</div>' };
    },
    copies(f) {
      const n = f.blocks.map((b) => b.name), src = (((C.lineage(C.model).node[n[0]] || {}).deps) || [])[0] || 'Source metric';
      return { say: ['<b>' + E(src) + '</b> and other detailed metrics are rolled up into ' + C.plural(n.length, 'more metric') + '. Each one is stored.',
        'When the source changes, all ' + n.length + ' recalculate too. Each is also one more name to choose between when you build a board.',
        'One stored metric, pivoted in a view, shows the same totals. Keep only the copies another formula needs, such as the bottom of a ratio.'],
        draw: (b) => '<div class="mx-c"><span class="' + (b === 1 ? 'hit' : b === 2 ? 'good' : '') + '">' + E(src) + '</span><em>→</em>' + n.map((x) => '<span class="' + (b === 1 ? 'bad hit' : b === 2 ? 'off' : '') + '">' + E(x) + '</span>').join('') + (b === 2 ? '<em>→</em><span class="good hit">Views of the source</span>' : '') + '</div>' };
    },
    storedratios(f) {
      const m = C.model.metrics.find((x) => x.name === f.blocks[0].name), N = 24, R = 9;
      return { say: ['<b>' + E(m.name) + '</b> is stored for every ' + E(m.dims.join(' × ')) + ': <b>' + nf(m.card) + '</b> cells. Each square stands for many of them.',
        'People read a ratio by month or by region, not for one product in one country. The marked squares are the kind they look at.',
        'Work the ratio out in the view that shows it, or store it on fewer dimensions. The rest no longer has to be kept.'],
        draw: (b) => '<div class="mx-g" style="grid-template-columns:repeat(' + N + ',14px);gap:3px">' + Array.from({ length: N * R }, (_, i) => { const top = i % 12 === 5 && Math.floor(i / N) % 4 === 1; return '<div style="padding:0;height:14px;border-radius:3px;background:' + (b && top ? 'var(--accent)' : 'var(--sunk)') + '" class="' + (b === 2 && !top ? 'off' : '') + '"></div>'; }).join('') + '</div>' };
    },
    literals(f) {
      const n = f.blocks.slice(0, 4), lit = (n[0].note || '').split(',')[0] || 'the rate';
      return { say: ['The number <b>' + E(lit) + '</b> is typed inside ' + (n.length > 1 ? 'these formulas' : 'this formula') + '.', 'The number changes. Someone must remember every formula that holds it, and one gets missed.', 'It lives in one settings metric. Change it once and every formula follows.'],
        draw: (b) => '<div class="mx-c">' + (b === 2 ? '<span class="good hit">Setting: ' + E(lit) + '</span><em>→</em>' : '') + n.map((x, i) => '<span class="' + (b === 1 ? (i === n.length - 1 ? 'bad hit' : '') : '') + '">' + E(x.name) + (b === 1 ? (i === n.length - 1 ? ': old number' : ': updated') : '') + '</span>').join('') + '</div>' };
    },
    overrides(f) {
      return { ex: 1, say: ['<b>' + E(f.blocks[0].name) + '</b> has a formula, but people can type over it. March was typed in.', 'A driver goes up 10%. Every month follows except March, which keeps the typed number and looks normal.', 'The adjustment sits in its own input, and the formula adds it. March follows the driver, and the adjustment stays visible.'],
        draw: table(4, (b) => { const k = b ? 1.1 : 1, v = [100, 100].map((x) => nf(x * k)); return [['', 'hd'], ['Jan', 'hd n'], ['Feb', 'hd n'], ['Mar', 'hd n'], ['Formula'], [v[0], 'n'], [v[1], 'n'], [b === 2 ? nf(130 * 1) : '120', 'n ' + (b === 1 ? 'bad hit' : b === 2 ? 'good hit' : '')], ['Adjustment', b === 2 ? '' : 'off'], [b === 2 ? 'blank' : '', 'n off'], [b === 2 ? 'blank' : '', 'n off'], [b === 2 ? '20' : '', 'n ' + (b === 2 ? 'good' : 'off')]]; }) };
    },
    errors(f) {
      const T = C.lineage(C.model), a = f.blocks[0].name, d = Object.values(T.node).filter((x) => x.deps.includes(a)).map((x) => x.m.name).slice(0, 4);
      return { say: ['<b>' + E(a) + '</b> has an error under its formula.', d.length ? 'Everything that reads it shows a blank or an old number, on to the boards.' : 'Nothing else reads it yet, so the damage stops here.', 'Fix the one furthest upstream first. The ones after it often clear on their own.'],
        draw: (b) => '<div class="mx-c"><span class="' + (b === 2 ? 'good hit' : 'bad') + '">' + E(a) + '</span>' + d.map((x) => '<em>→</em><span class="' + (b === 1 ? 'bad hit' : b === 2 ? 'good' : '') + '">' + E(x) + '</span>').join('') + '</div>' };
    },
  };
  /* every metric in the model as one square; the squares move, so the count never changes unless a block goes */
  function dots(kind, dead) {
    const ms = C.model.metrics.slice().sort((a, b) => (a.folder + a.name < b.folder + b.name ? -1 : 1)), groups = (fn) => { const g = new Map(); ms.forEach((m) => { const k = fn(m); g.set(k, (g.get(k) || []).concat(m)); }); return [...g].sort((a, b) => b[1].length - a[1].length); };
    const byF = groups((m) => m.folder || '/'), pre = {}; ms.forEach((m) => { const p = m.name.split(' ')[0]; if (/^[A-Z]{2,5}$/.test(p)) pre[p] = (pre[p] || 0) + 1; });
    const byP = groups((m) => { const p = m.name.split(' ')[0]; return pre[p] >= 3 ? p : 'No prefix'; });
    const lay = (g) => { const at = {}, W = 100 / g.length; g.forEach(([, l], k) => l.forEach((m, i) => { const per = g.length > 2 ? 5 : 12; at[m.name] = [k * W, i % per, Math.floor(i / per)]; })); return { at, heads: g.map(([n, l], k) => [n, l.length, k * W, W]) }; };
    const A = lay(byF), B = lay(kind === 'folders' ? byP : byF), big = byF[0];
    const say = kind === 'folders' ? ['Every square is a metric in this model, standing in its folder.', '<b>' + big[1].length + '</b> of ' + ms.length + ' share one folder, ' + E(big[0]) + '. Nothing shows which comes first or what feeds what.', 'The same ' + ms.length + ' metrics, grouped by the prefixes they already have. No formula changes when a block moves folder.']
      : ['Every square is a metric. They all recalculate when the data changes.', '<b>' + dead.size + '</b> of them are on no board and feed no other formula. They are still recalculated, and still listed when someone looks for the right number.', 'After a check of frames and views, removing them would leave <b>' + (ms.length - dead.size) + '</b> metrics, and each one would have a reader.'];
    return { say, dots: 1, draw: (b) => {
      const L = b === 2 ? B : A;
      return '<div class="mx-d">' + L.heads.map((h) => '<span style="left:' + h[2] + '%;top:0;max-width:' + (h[3] - 1) + '%">' + E(h[0]) + ' · ' + (b === 2 && kind === 'orphans' ? (byF.find((x) => x[0] === h[0])[1].filter((m) => !dead.has(m.name)).length) : h[1]) + '</span>').join('') +
        ms.map((m, i) => { const p = L.at[m.name], d = dead && dead.has(m.name); return '<i data-i="' + i + '" title="' + E(m.name) + '" class="' + (b === 1 && (d || (!dead && m.folder === big[0])) ? 'bad' : b === 2 && kind === 'folders' && m.folder === big[0] ? 'good' : '') + (b === 2 && d ? ' off' : '') + '" style="left:calc(' + p[0] + '% + ' + p[1] * 20 + 'px);top:' + (26 + p[2] * 20) + 'px"></i>'; }).join('') + '</div>';
    } };
  }
  function scene(f) {
    const make = SC[f.id]; if (!make) return null;
    let S; try { S = make(f); } catch (e) { return null; } if (!S) return null;
    const box = el('<div class="mx"><div class="mx-h"><h4>See why it matters</h4><small>' + (S.ex ? 'Made-up numbers, your block names' : 'Counts and names from this model') + '</small><span class="mx-b" role="group" aria-label="Scene step">' + BEATS.map((b, i) => '<button type="button" data-b="' + i + '">' + b + '</button>').join('') + '<button type="button" data-r aria-label="Replay the scene">Replay</button></span></div><p class="mx-say" aria-live="polite"></p><div class="mx-st"></div></div>');
    if (S.ex && C.model.source === 'sample') box.querySelector('small').textContent = 'Made-up numbers, real block names';
    const st = box.querySelector('.mx-st'); let tm = 0;
    const show = (b, first) => {
      box.querySelectorAll('[data-b]').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.b === b)));
      box.querySelector('.mx-say').innerHTML = S.say[b];
      const h = S.draw(b);
      if (S.dots && st.firstChild && !first) { // move the same squares instead of redrawing them
        const n = el(h), now = st.firstChild; now.querySelectorAll('span').forEach((x) => x.remove()); n.querySelectorAll('span').forEach((x) => now.prepend(x));
        n.querySelectorAll('i').forEach((x) => { const o = now.querySelector('i[data-i="' + x.dataset.i + '"]'); if (o) { o.style.cssText = x.style.cssText; o.className = x.className; } });
      } else st.innerHTML = h;
    };
    const play = (b) => { clearTimeout(tm); if (!box.isConnected) return; show(b, b === 0); if (b < 2 && !RM.matches) tm = setTimeout(() => play(b + 1), readMs(S.say[b])); };
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b) { clearTimeout(tm); show(+b.dataset.b); } else if (e.target.closest('[data-r]')) play(0); });
    show(0, true);
    return { box, play: () => play(0), stop: () => clearTimeout(tm) };
  }

  /* ---------- the score, if fixes land ---------- */
  function sim(done) {
    const pillar = {}, raw = [];
    C.PILLARS.forEach(([k]) => {
      const cs = C.result.checks.filter((c) => c.p === k && c.score != null), w = cs.reduce((a, c) => a + C.IMP[c.imp], 0);
      pillar[k] = cs.length ? (100 * cs.reduce((a, c) => a + C.IMP[c.imp] * (done.has(c.id) ? 1 : c.score), 0)) / w : null; if (pillar[k] != null) raw.push(Math.round(pillar[k]));
    });
    return { pillar, overall: raw.length ? raw.reduce((a, b) => a + b, 0) / raw.length : null };
  }
  function count(node, to) {
    clearInterval(node._t); const from = parseFloat(node.textContent) || 0; if (RM.matches || from === to) { node.textContent = to; return; }
    const t0 = performance.now(); node._t = setInterval(() => { const p = Math.min(1, (performance.now() - t0) / 700); node.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))); if (p >= 1) clearInterval(node._t); }, 30);
  }
  let climbT = 0;
  function paint(s) {
    count(document.querySelector('#overall'), Math.round(s.overall));
    C.PILLARS.forEach(([k]) => { const c = document.querySelector('.pl[data-p="' + k + '"]'), v = s.pillar[k]; if (!c || v == null) return; const r = Math.round(v), b = C.band(r); c.querySelector('.fill').style.height = Math.max(4, r) + '%'; c.querySelector('.fill').className = 'fill f-' + b; const n = c.querySelector('.num'); n.className = 'num ' + b; count(n, r); const vd = c.querySelector('.vd'); if (vd && C.VERDICT) vd.textContent = C.VERDICT[k](r); });
  }
  function climb(fixes) {
    clearTimeout(climbT); const old = document.querySelector('.cl'); if (old) old.remove(); if (!fixes.length || C.result.overall == null) return;
    const box = el('<div class="cl"><button type="button" class="btn">Watch the score climb</button><p class="cl-say" aria-live="polite"></p></div>'); document.querySelector('.overall').after(box);
    const btn = box.querySelector('button'), say = box.querySelector('p'); let on = false;
    const reset = () => { on = false; clearTimeout(climbT); btn.textContent = 'Watch the score climb'; paint(sim(new Set())); };
    const step = (k, done) => {
      if (!box.isConnected) return;
      if (k >= fixes.length) { say.innerHTML = 'All ' + C.plural(fixes.length, 'fix', 'fixes') + ' done: <b>' + Math.round(sim(done).overall) + '</b>. This assumes each fix fully passes its check, and that nothing else changes.'; btn.textContent = 'Back to today'; return; }
      const f = fixes[k], a = sim(done), d2 = new Set(done).add(f.id), z = sim(d2), nm = C.PILLARS.find((p) => p[0] === f.p)[1];
      say.innerHTML = 'Fix ' + (k + 1) + ': ' + E(f.title) + '. ' + nm + ' ' + Math.round(a.pillar[f.p]) + ' → <b>' + Math.round(z.pillar[f.p]) + '</b>, overall ' + Math.round(a.overall) + ' → <b>' + Math.round(z.overall) + '</b>.';
      paint(z); climbT = setTimeout(() => step(k + 1, d2), RM.matches ? 1800 : 2600);
    };
    btn.addEventListener('click', () => { if (on) { say.textContent = ''; reset(); } else { on = true; btn.textContent = 'Back to today'; step(0, new Set()); } });
  }

  /* ---------- a board number, played from its source ---------- */
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  function plain(n, T) {
    const f = C.stripComments(n.m.formula || '').replace(/\s+/g, ' ').trim(), out = [], has = (d) => n.m.dims.includes(d);
    const nm = (t) => t.replace(/'/g, '').replace(/^.*\./, '').trim();
    if (C.topLevelDivide(f) && n.deps.length >= 1) out.push(n.deps.length > 1 ? 'Divides ' + n.deps[0] + ' by ' + n.deps[1] + '.' : 'Divides one number by another.');
    else if (/^'[^']+'(\s*-\s*'[^']+')+$/.test(f)) out.push('Takes ' + n.deps[1] + ' away from ' + n.deps[0] + '.');
    (f.match(/\[[^\]]*\]/g) || []).forEach((m) => {
      let x; const a = (t) => t.split(',').map(nm).filter(Boolean);
      if ((x = m.match(/^\[REMOVE\s*(\w*)\s*:\s*(.*)\]$/))) out.push((/^(SUM|)$/.test(x[1]) ? 'Adds up every ' : x[1] + ' over every ') + list(a(x[2])) + ', so ' + (a(x[2]).length > 1 ? 'they are' : 'it is') + ' no longer on the result.');
      else if ((x = m.match(/^\[BY\s*(\w*)\s*:\s*->\s*(.*)\]$/))) out.push('Files the result under the item named in ' + nm(x[2]) + '.');
      else if ((x = m.match(/^\[BY\s*(\w*)\s*:\s*(.*->.*)\]$/))) out.push('Regroups ' + x[2].split('->').map(nm).join(' using ') + '.');
      else if ((x = m.match(/^\[BY\s*(\w*)\s*:\s*(.*)\]$/))) out.push((x[1] === 'SUM' ? 'Adds up by ' : x[1] === 'AVG' ? 'Averages by ' : x[1] === 'CONSTANT' ? 'Looks up by ' : 'Groups by ') + list(a(x[2])) + '.');
      else if ((x = m.match(/^\[FILTER\s*:\s*(.*)\]$/))) out.push('Keeps only cells where ' + nm(x[1]) + ' is true. The rest go blank.');
      else if ((x = m.match(/^\[SELECT\s*(?:\w*)\s*:\s*(.*)\]$/))) out.push('Reads the value of ' + nm(x[1]) + '.');
    });
    if (!out.length && /^IF\(/.test(f)) out.push('Tests a condition for each cell and returns one of two answers.');
    if (!out.length && /^ITEM\(/.test(f)) out.push('Finds the list item that matches each value, so later blocks can group by it.');
    if (!out.length && /IFDEFINED/.test(f)) out.push('Calculates only where the data exists.');
    return out.filter((x, i) => out.indexOf(x) === i).join(' ');
  }
  const OW = 190, OH = 50, GX = 64, GY = 14;
  function flow(T, name) {
    const N = new Map(); // key -> {key,name,kind,deps,lv}
    const walk = (nme) => { if (N.has(nme)) return N.get(nme).lv; const n = T.node[nme]; if (!n) return 0; const o = { key: nme, name: nme, n, deps: [], lv: 0 }; N.set(nme, o);
      n.src.forEach((s) => { if (!N.has(s)) N.set(s, { key: s, name: s, src: 1, deps: [], lv: 0 }); o.deps.push(s); o.lv = Math.max(o.lv, 1); });
      n.deps.forEach((d) => { if (!T.node[d]) return; o.deps.push(d); o.lv = Math.max(o.lv, walk(d) + 1); }); return o.lv; };
    walk(name); if (N.size < 2 || N.size > 40) return null;
    const cols = []; [...N.values()].forEach((o) => (cols[o.lv] = cols[o.lv] || []).push(o));
    const rows = Math.max(...cols.map((c) => (c || []).length)), H = rows * (OH + GY) + 26, W = cols.length * (OW + GX) - GX + 32;
    cols.forEach((c, x) => (c || []).forEach((o, i) => { o.x = 16 + x * (OW + GX); o.y = (H - (c.length * (OH + GY) - GY)) / 2 + i * (OH + GY); }));
    const order = cols.flat(), edges = [];
    order.forEach((o) => o.deps.forEach((d) => { const a = N.get(d), x1 = a.x + OW, y1 = a.y + OH / 2, x2 = o.x, y2 = o.y + OH / 2, m = (x2 - x1) / 2; edges.push({ a: d, b: o.key, d: 'M' + x1 + ' ' + y1 + 'C' + (x1 + m) + ' ' + y1 + ' ' + (x2 - m) + ' ' + y2 + ' ' + x2 + ' ' + y2 }); }));
    const kind = (o) => (o.src ? T.srcKind(o.key) : T.kindOf(o.n.m));
    const box = el('<div class="fl"><div class="fl-sc"><div class="fl-map" style="width:' + W + 'px;height:' + H + 'px"><svg width="' + W + '" height="' + H + '" aria-hidden="true">' + edges.map((e) => '<path d="' + e.d + '"/>').join('') + '</svg>' +
      order.map((o, i) => '<button type="button" class="fl-n" data-i="' + i + '" title="' + E(o.name) + '" style="left:' + o.x + 'px;top:' + o.y + 'px"><b>' + E(o.name) + '</b><small>' + E(kind(o)) + '</small></button>').join('') + '</div></div>' +
      '<div class="fl-ft"><div class="fl-ct"><button type="button" class="btn primary" data-a="play">Play from the source</button><button type="button" class="btn" data-a="prev" aria-label="Previous block">←</button><button type="button" class="btn" data-a="next" aria-label="Next block">→</button><span></span></div><div class="fl-tx" aria-live="polite"></div></div></div>');
    const paths = [...box.querySelectorAll('path')], nodes = [...box.querySelectorAll('.fl-n')], svg = box.querySelector('svg'), tx = box.querySelector('.fl-tx'), btn = box.querySelector('[data-a=play]'); let at = -1, tm = 0, on = false;
    const reads = (k) => order.filter((o) => o.deps.includes(k)).map((o) => o.name);
    const text = (o) => {
      const next = reads(o.key), to = next.length ? 'Read next by ' + list(next.slice(0, 3)) + (next.length > 3 ? ' and ' + (next.length - 3) + ' more' : '') + '.' : 'This is the number on the board.';
      if (o.src) return '<p><b>' + E(o.name) + '</b> ' + (/import/.test(kind(o)) ? 'arrives with the data load. If it is wrong here, every block after it is wrong too.' : 'is a property on a list, so changing it regroups numbers without touching a formula.') + '</p><p class="q">' + E(to) + '</p>';
      const m = o.n.m, deps = o.n.deps.map((d) => T.node[d]).filter(Boolean), before = [...new Set(deps.flatMap((d) => d.m.dims))], gone = before.filter((d) => !m.dims.includes(d)), add = deps.length ? m.dims.filter((d) => !before.includes(d)) : [];
      const pl = m.formula ? plain(o.n, T) : 'Typed in by a person. Everything after it follows whatever is entered.';
      return '<p><b>' + E(o.name) + '</b> ' + E(o.n.note ? o.n.note + '. ' : '') + E(pl) + '</p><p class="q">' + (m.dims.length ? 'One value per ' + E(m.dims.join(' × ')) : 'A single value') + (m.card ? ', ' + nf(m.card) + ' cells' : '') + '.' + (gone.length ? ' Leaves behind ' + E(list(gone)) + '.' : '') + (add.length ? ' Adds ' + E(list(add)) + '.' : '') + ' ' + E(to) + '</p>';
    };
    const show = (i) => {
      at = Math.max(0, Math.min(order.length - 1, i)); const o = order[at];
      nodes.forEach((x, k) => { x.classList.toggle('on', k === at); x.classList.toggle('was', k < at); });
      svg.querySelectorAll('circle').forEach((x) => x.remove());
      edges.forEach((e, k) => { const cur = e.b === o.key; paths[k].classList.toggle('on', cur); paths[k].classList.toggle('was', !cur && order.findIndex((q) => q.key === e.b) < at);
        if (cur && !RM.matches) for (let j = 0; j < 3; j++) { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 4); const L = paths[k].getTotalLength(), t0 = performance.now() + j * 260; c.style.opacity = 0; svg.appendChild(c); const go = () => { if (!c.isConnected) return; const p = (performance.now() - t0) / 1100; if (p >= 0) { const q = paths[k].getPointAtLength(L * Math.min(1, p)); c.setAttribute('cx', q.x); c.setAttribute('cy', q.y); c.style.opacity = p < 1 ? 1 : 0; } if (p < 1) requestAnimationFrame(go); else c.remove(); }; requestAnimationFrame(go); } });
      tx.innerHTML = text(o); box.querySelector('.fl-ct span').textContent = (at + 1) + ' of ' + order.length;
      const sc = box.querySelector('.fl-sc'); sc.scrollTo({ left: o.x - (sc.clientWidth - OW) / 2, behavior: RM.matches ? 'auto' : 'smooth' });
    };
    const stop = () => { on = false; clearTimeout(tm); btn.textContent = at >= order.length - 1 ? 'Play again' : 'Play from the source'; };
    const run = () => { if (!on || !box.isConnected) return; if (at >= order.length - 1) { stop(); return; } show(at + 1); tm = setTimeout(run, readMs(tx.textContent)); };
    box.addEventListener('click', (e) => { const a = e.target.closest('[data-a]'), n = e.target.closest('.fl-n'); if (n) { stop(); show(+n.dataset.i); return; } if (!a) return;
      if (a.dataset.a === 'play') { if (on) { stop(); btn.textContent = 'Play on'; } else { if (at >= order.length - 1) at = -1; on = true; btn.textContent = 'Pause'; run(); } } else { stop(); show(at + (a.dataset.a === 'next' ? 1 : -1)); } });
    nodes.forEach((x) => (x.classList.add('was'))); tx.innerHTML = '<p>' + C.plural(order.filter((o) => o.src).length, 'source') + ' and ' + C.plural(order.length - order.filter((o) => o.src).length, 'block') + ' make this number. Play it from the source, or click any block.</p>';
    return box;
  }

  window.MPMotion = { after(ctx) {
    C = ctx; const fixes = ctx.result.checks.filter((c) => c.gap > 0.001 && c.n > 0).sort((a, b) => b.priority - a.priority), base = sim(new Set()).overall;
    climb(fixes);
    document.querySelectorAll('#fixes li[data-id]').forEach((li) => {
      const f = fixes.find((x) => x.id === li.dataset.id); if (!f) return;
      const g = sim(new Set([f.id])).overall - base, tags = li.querySelector('.tags'); if (tags) tags.prepend(el('<span class="tg gain" title="Overall score if only this fix lands">' + (g >= 0.95 ? '+' + Math.round(g) + (Math.round(g) === 1 ? ' point' : ' points') : 'under 1 point') + '</span>'));
      const s = scene(f); if (!s) return; li.querySelector('.body').prepend(s.box);
      li.querySelector('details').addEventListener('toggle', (e) => { if (e.target.open) s.play(); else s.stop(); });
    });
    const T = ctx.lineage(ctx.model);
    document.querySelectorAll('#trList .tr-o').forEach((d) => { const name = d.querySelector('h3').textContent, b = flow(T, name); if (b) d.querySelector('.tree').before(b); });
  } };
})();
