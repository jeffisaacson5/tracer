/* Proof Run, the part people see. It adds a "Numbers checked" line to a build plan's options (plan panel, Choose and
   Compare overlays) and opens a dialog where every option runs on the same small test set beside a known answer.
   It reads window.__blockflow and never changes the plans. Nothing is stored and nothing leaves the page. */
(function () {
  'use strict';
  var B = window.__blockflow, SETS = window.BF_PROOFS || {}, Core = window.BFProofCore;
  if (!B || !Core || !window.PigmentCalc || B.PROJECT) return;      /* the test sets fit the sample model only */
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var usd = function (v) { return (v < 0 ? '−' : '') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US'); };
  var signed = function (v) { return (v > 0 ? '+' : '') + usd(v); };
  var pct = function (v) { return (Math.round(v * 1000) / 10) + '%'; };
  var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };

  var css = '' +
    '.cmp-t .pr-line{font-size:11.5px;padding:4px 6px}.fork-ov.cmp .cmp-t th,.fork-ov.cmp .cmp-t td{padding-left:8px;padding-right:8px}.fork-ov.cmp .acts .btn{height:auto;min-height:28px;white-space:normal;text-align:left}.pr-line{display:flex;align-items:center;gap:6px;font-size:12px;line-height:16px;padding:5px 8px;border-radius:8px;background:var(--wash)}.pr-line b{font-weight:600}' +
    '.pr-ic{flex:none;width:16px;height:16px;border-radius:50%;display:inline-grid;place-items:center;font:700 10px/1 var(--font);color:var(--surface)}' +
    '.pr-match .pr-ic{background:var(--pos)}.pr-off .pr-ic{background:var(--neg)}.pr-unchecked .pr-ic{background:var(--fg-3)}' +
    '.pr-line.pr-match{background:var(--pos-10)}.pr-line.pr-off{background:var(--neg-10)}' +
    '.pr-box{margin:10px 0;padding:12px;border:1px solid var(--border-2);border-radius:12px;background:var(--surface)}.pr-box h4{margin:0 0 4px;font:600 13px/18px var(--font)}.pr-box p{margin:0 0 8px;font-size:12px;line-height:17px;color:var(--fg-2)}.pr-box .pr-line{margin-bottom:4px}.pr-box .btn{margin-top:6px}' +
    '.pr-foot{display:flex;align-items:center;gap:10px;margin:10px -16px -12px;padding:8px 16px;position:sticky;bottom:-12px;background:var(--surface);border-top:1px solid var(--border);font-size:12px;line-height:16px;color:var(--fg-2)}.pr-foot .btn{flex:none}' +
    'dialog.pr{width:min(1080px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);padding:0;border:1px solid var(--border-2);border-radius:16px;background:var(--surface);color:var(--fg);box-shadow:var(--shadow-lg);overflow:hidden}' +
    'dialog.pr[open]{display:flex;flex-direction:column}dialog.pr::backdrop{background:rgba(31,30,29,.45)}' +
    '.pr-h{display:flex;gap:12px;align-items:flex-start;padding:16px 20px 12px;border-bottom:1px solid var(--border)}.pr-h h2{margin:0;font:600 18px/24px var(--font)}.pr-h p{margin:2px 0 0;color:var(--fg-2);max-width:72ch}.pr-h .sp{flex:1}.pr-h .btn{flex:none}' +
    '.pr-b{overflow:auto;padding:14px 20px 20px;min-height:0}' +
    '.pr-ctl{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end}.pr-ctl label{display:grid;gap:3px;font-size:12px;color:var(--fg-2)}.pr-ctl input,.pr-ctl select{font:inherit;font-size:13px;height:30px;padding:0 8px;border:1px solid var(--input);border-radius:8px;background:var(--surface);color:var(--fg)}.pr-ctl input{width:72px}.pr-ctl .sp{flex:1}' +
    '.pr-want{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:14px 0 8px;padding:10px 14px;border-radius:12px;background:var(--surface-2,var(--wash));border:1px solid var(--border)}.pr-want b{font:600 20px/26px var(--font);font-variant-numeric:tabular-nums}.pr-want span{color:var(--fg-2);font-size:12.5px}' +
    '.pr-lane{border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-top:10px}.pr-lane.twist{border-style:dashed;border-color:var(--cau)}' +
    '.pr-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.pr-top h3{margin:0;font:600 14px/20px var(--font)}.pr-tag{font-size:11.5px;color:var(--fg-2);border:1px solid var(--border-2);border-radius:999px;padding:0 8px}.pr-top .sp{flex:1}.pr-tot{font:600 16px/22px var(--font);font-variant-numeric:tabular-nums}' +
    '.pr-v{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;padding:3px 10px 3px 4px;border-radius:999px;opacity:0;transition:opacity .25s}.pr-lane.done .pr-v{opacity:1}.pr-match .pr-v{background:var(--pos-10);color:var(--pos-ink)}.pr-off .pr-v{background:var(--neg-10);color:var(--neg-ink)}.pr-unchecked .pr-v{background:var(--wash);color:var(--fg-2)}' +
    '.pr-ms{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:3px;margin-top:10px}.pr-m{border-radius:6px;padding:4px 2px;text-align:center;background:var(--wash);font-size:11px;line-height:15px;color:var(--fg-3);transition:background .2s,color .2s}.pr-m i{display:block;font-style:normal;font-weight:600;font-variant-numeric:tabular-nums;visibility:hidden}.pr-m.hit i{visibility:visible}.pr-m.hit.ok{background:var(--pos-10);color:var(--pos-ink)}.pr-m.hit.no{background:var(--neg-10);color:var(--neg-ink)}.pr-m.hit.act{background:var(--wash-2);color:var(--fg-2)}' +
    '.pr-say{margin:10px 0 0;font-size:13px;line-height:19px;max-width:82ch;opacity:0;transition:opacity .3s}.pr-lane.done .pr-say,.pr-lane.done .pr-gap{opacity:1}' +
    '.pr-gap{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;opacity:0;transition:opacity .3s}.pr-gap span{font-size:12px;padding:2px 8px;border-radius:8px;background:var(--neg-10);color:var(--neg-ink);font-variant-numeric:tabular-nums}' +
    '.pr h3.pr-sh{margin:20px 0 6px;font:600 14px/20px var(--font)}.pr-tw{overflow-x:auto}.pr-t{width:100%;border-collapse:collapse;font-size:12.5px;line-height:18px}.pr-t th,.pr-t td{padding:6px 10px;border-bottom:1px solid var(--border);text-align:left;font-weight:400}.pr-t thead th{color:var(--fg-2);vertical-align:bottom}.pr-t .r{text-align:right;font-variant-numeric:tabular-nums}.pr-t tfoot td{font-weight:600}.pr-t .y{color:var(--pos-ink);font-weight:600}.pr-t .n{color:var(--neg-ink);font-weight:600}' +
    '.pr details{margin-top:16px;border-top:1px solid var(--border);padding-top:10px}.pr summary{cursor:pointer;font-weight:600}.pr .pr-note{font-size:12.5px;line-height:18px;color:var(--fg-2);max-width:82ch;margin:8px 0 0}' +
    '@media (max-width:700px){.pr-ms{grid-template-columns:repeat(6,minmax(0,1fr))}.pr-h,.pr-b{padding-left:14px;padding-right:14px}}' +
    '@media (prefers-reduced-motion:reduce){.pr-m,.pr-v,.pr-say,.pr-gap{transition:none}}';
  var st = document.createElement('style'); st.id = 'bf-proof-css'; st.textContent = css; document.head.appendChild(st);

  var base = {};                                                     /* the default run of each plan, calculated once */
  function planOf(id) { return B.PLANS.filter(function (p) { return p.id === id; })[0]; }
  function baseRun(id) {
    if (!base[id]) { try { base[id] = Core.run(SETS[id], B.BLOCKS, planOf(id)); } catch (e) { base[id] = { failed: true, options: [] }; } }
    return base[id];
  }
  /* which plan is on screen: the one with a test set whose option ids are the ones shown */
  function planFor(ids) {
    return Object.keys(SETS).filter(function (id) { var p = planOf(id); return p && p.fork && p.fork.options.map(function (o) { return o.id; }).join() === ids.join(); })[0];
  }

  /* ---------- words ---------- */
  var ICON = { match: '✓', off: '✕', unchecked: '?' };
  function verdict(r, test) {
    if (r.status === 'unchecked') return 'Not checked';
    if (r.status === 'match') return 'Matches the known answer';
    if (Math.abs(r.diff) >= 0.5) return usd(Math.abs(r.diff)) + (r.diff < 0 ? ' short' : ' over') + (test ? ' on the test set' : '');
    return 'Total matches, a check fails';
  }
  function shortLine(r) { return verdict(r, true) + (r.status === 'match' && r.typed > 10 ? ', ' + r.typed + ' typed values' : ''); }
  function lineHTML(r) { return '<div class="pr-line pr-' + r.status + '"><span class="pr-ic" aria-hidden="true">' + ICON[r.status] + '</span><span>' + esc(shortLine(r)) + '</span></div>'; }
  function say(set, r, run) {
    if (r.status === 'unchecked') return 'The calculator could not run this option, so it has no result either way. ' + r.why;
    var M = set.months, f = r.first, stale = r.id === 'override' && r.status !== 'match';
    if (r.status === 'match') return r.typed > 10
      ? 'Every month and person matches, but only because ' + r.typed + ' salaries were typed in correctly. Change a rate or the start month above and they go stale.'
      : 'Every month and person matches, from ' + plural(r.typed, 'typed value') + '. Change a rate or the start month above and it still matches.';
    if (stale && f) return 'The typed salaries still hold the first set of raises. For ' + f.who + ' in ' + M[f.m] + ', ' + f.line.label.toLowerCase() + (f.line.key === 'benefits' ? ' come' : ' comes') + ' out at ' + usd(f.got) + ' and should be ' + usd(f.want) + '. Someone has to retype them.';
    if (!f && Math.abs(r.diff) >= 0.5) return 'Each person’s cost is right, but ' + set.report + ' does not add them up correctly.';
    if (!f) return 'The forecast total still matches, because the report reads payroll actuals until ' + M[set.firstForecast - 1] + '. Only the start-month check catches this one.';
    var s = 'First difference: ' + f.who + ' in ' + M[f.m] + '. ' + f.line.label + (f.line.key === 'benefits' ? ' come' : ' comes') + ' out at ' + usd(f.got) + ' and should be ' + usd(f.want) + '.';
    if (f.line.key !== 'pay' && r.checks[3].ok) s += ' Pay itself is right, but ' + f.line.blocks[0] + ' reads COMP_Salary_Monthly, which doesn’t hold the raise in this design.';
    if (r.diff < 0 && r.uplift > 0) s += ' In total, ' + pct(-r.diff / r.uplift) + ' of what the raise should cost is missing.';
    return s;
  }

  /* ---------- the dialog ---------- */
  var D = null, cur = null, timers = [];
  function stop() { timers.forEach(clearTimeout); timers = []; }
  function open(id) {
    var set = SETS[id], play = document.querySelector('#plPlay'); if (!set || !planOf(id)) return;
    if (play && play.getAttribute('aria-label') === 'Pause') play.click();                /* hold the walkthrough underneath */
    if (!D) {
      D = document.createElement('dialog'); D.className = 'pr'; D.setAttribute('aria-labelledby', 'prTitle'); document.body.appendChild(D);
      D.addEventListener('keydown', function (e) { e.stopPropagation(); });
      D.addEventListener('close', stop);
      D.addEventListener('click', function (e) {
        if (e.target === D || e.target.closest('[data-pr="close"]')) { D.close(); return; }
        if (e.target.closest('[data-pr="run"]')) draw(true);
        if (e.target.closest('[data-pr="reset"]')) { cur.input = JSON.parse(JSON.stringify(cur.set.defaults)); cur.mistake = ''; controls(); draw(true); }
      });
      D.addEventListener('change', function (e) {
        var t = e.target, k = t.dataset.in; if (!k) return;
        if (k === 'month') cur.input.month = +t.value;
        else if (k === 'mistake') cur.mistake = t.value;
        else { var v = Math.min(25, Math.max(0, parseFloat(t.value) || 0)); t.value = v; cur.input.rate[k] = v / 100; }
        draw(true);
      });
    }
    cur = { id: id, set: set, plan: planOf(id), input: JSON.parse(JSON.stringify(set.defaults)), mistake: '' };
    D.innerHTML = '<div class="pr-h"><div><h2 id="prTitle">Proof Run: ' + esc(set.title) + '</h2><p>Each option’s own formulas run on ' + set.people.length + ' invented people. The answer sheet is worked out separately, person by person, without any formulas.</p></div><span class="sp"></span><button type="button" class="btn btn-outline btn-sm" data-pr="close">Close</button></div>' +
      '<div class="pr-b"><div class="pr-ctl" id="prCtl"></div><div id="prOut" aria-live="off"></div></div>';
    controls(); D.showModal(); draw(true);
  }
  function controls() {
    var s = cur.set, i = cur.input;
    D.querySelector('#prCtl').innerHTML = s.levels.map(function (l) { return '<label>Raise, ' + l + ' (%)<input type="number" min="0" max="25" step="0.5" data-in="' + l + '" value="' + Math.round(i.rate[l] * 1000) / 10 + '"></label>'; }).join('') +
      '<label>Raise starts<select data-in="month">' + s.months.map(function (m, k) { return k < s.firstForecast ? '' : '<option value="' + k + '"' + (k === i.month ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
      '<label>Plant a mistake in Claude’s pick<select data-in="mistake"><option value="">None</option>' + s.mistakes.map(function (m) { return '<option value="' + m.id + '"' + (m.id === cur.mistake ? ' selected' : '') + '>' + esc(m.label) + '</option>'; }).join('') + '</select></label>' +
      '<span class="sp"></span><button type="button" class="btn btn-outline btn-sm" data-pr="reset">Reset</button><button type="button" class="btn btn-primary btn-sm" data-pr="run">Run again</button>';
  }
  function laneHTML(r) {
    var s = cur.set, F = s.firstForecast;
    var tag = r.twist ? 'Planted mistake' : r.rec ? 'Claude’s pick' : '';
    return '<section class="pr-lane pr-' + r.status + (r.twist ? ' twist' : '') + '"><div class="pr-top"><h3>' + esc(r.label) + '</h3>' + (tag ? '<span class="pr-tag">' + tag + '</span>' : '') + '<span class="sp"></span>' +
      (r.status === 'unchecked' ? '' : '<span class="pr-tot" data-tot>$0</span>') + '<span class="pr-v"><span class="pr-ic" aria-hidden="true">' + ICON[r.status] + '</span>' + esc(verdict(r)) + '</span></div>' +
      (r.months.length ? '<div class="pr-ms">' + r.months.map(function (m, k) { var a = k < F; return '<div class="pr-m ' + (a && m.ok ? 'act' : m.ok ? 'ok' : 'no') + '">' + s.months[k].slice(0, 3) + '<i>' + (m.ok ? (a ? 'actual' : '✓') : signed(m.got - m.want)) + '</i></div>'; }).join('') + '</div>' : '') +
      '<p class="pr-say">' + esc(say(s, r)) + '</p>' +
      (r.gap.length ? '<div class="pr-gap">' + r.gap.map(function (g) { return '<span>' + esc(g.label) + ' ' + signed(g.d) + '</span>'; }).join('') + '</div>' : '') + '</section>';
  }
  function draw(animate) {
    stop();
    var s = cur.set, run, out = D.querySelector('#prOut'), F = s.firstForecast;
    try { run = Core.run(s, B.BLOCKS, cur.plan, cur.input, cur.mistake); }
    catch (e) { out.innerHTML = '<p class="pr-note">Proof Run could not start: ' + esc(e && e.message || 'the test set does not fit this model.') + '</p>'; return; }
    var O = run.options, ok = O.filter(function (r) { return r.status !== 'unchecked'; }), want = run.answer.report.slice(F).reduce(function (a, b) { return a + b; }, 0);
    var names = ok.length ? ok[0].checks.map(function (c) { return c.label; }) : [];
    out.innerHTML = '<div class="pr-want"><b>' + usd(want) + '</b><span>Known answer: workforce cost in the Q3 Forecast, ' + s.months[F].replace(' 26', '') + ' to ' + s.months[s.months.length - 1] + '</span></div>' + O.map(laneHTML).join('') +
      (names.length ? '<h3 class="pr-sh">What was checked</h3><div class="pr-tw"><table class="pr-t"><thead><tr><th></th>' + O.map(function (r) { return '<th>' + esc(r.label) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        names.map(function (n, k) { return '<tr><td>' + esc(n) + '</td>' + O.map(function (r) { var c = r.checks[k]; return '<td class="' + (!c ? '' : c.ok ? 'y' : 'n') + '">' + (!c ? 'Not checked' : c.ok ? '✓ Yes' : '✕ No') + '</td>'; }).join('') + '</tr>'; }).join('') +
        '<tr><td>Values someone has to type</td>' + O.map(function (r) { return '<td>' + (r.typed == null ? 'Not checked' : r.typed) + '</td>'; }).join('') + '</tr>' +
        '<tr><td>Formulas changed or added</td>' + O.map(function (r) { return '<td>' + (r.edits == null ? 'Not checked' : formulas(r)) + '</td>'; }).join('') + '</tr></tbody></table></div>' : '') + sheet(run, want) +
      '<p class="pr-note">This calculator covers part of Pigment’s formula language, and the test set is small. A match here means the design adds up; the same checks still need to run in Pigment after the build. The dollar effects in the walkthrough are estimates for the full sample company, not results of this run.</p>';
    var lanes = [].slice.call(out.querySelectorAll('.pr-lane')), N = s.months.length, quick = !animate || RM.matches;
    var step = function (m) {
      lanes.forEach(function (el, i) {
        var r = O[i], c = el.querySelectorAll('.pr-m')[m]; if (c) c.classList.add('hit');
        var t = el.querySelector('[data-tot]'); if (t && m >= F) t.textContent = usd(r.report.slice(F, m + 1).reduce(function (a, b) { return a + b; }, 0));
        if (m === N - 1) el.classList.add('done');
      });
    };
    for (var m = 0; m < N; m++) { if (quick) step(m); else (function (k) { timers.push(setTimeout(function () { step(k); }, 250 + k * 140)); })(m); }
  }
  function formulas(r) {
    var o = cur.plan.fork.options.filter(function (x) { return x.id === (r.twist ? 'inline' : r.id); })[0] || cur.plan.fork.options.filter(function (x) { return x.rec; })[0];
    var b = Core.blocksFor(B.BLOCKS, cur.plan, r.twist ? cur.plan.fork.options.filter(function (x) { return x.rec; })[0] : o);
    return b.edits.length + b.made.filter(function (n) { return b.by[n].f; }).length;
  }
  function sheet(run, want) {
    var s = cur.set, F = s.firstForecast, i = cur.input;
    var rows = run.answer.people.map(function (p, k) {
      var P = s.people[k], on = p.months.filter(function (x, m) { return x && m >= F; }), before = on.length ? p.months.filter(Boolean)[0].pay : 0, raw = P.annual * (P.cur === 'GBP' ? 1.25 : 1) / 12;
      var pay = 0, extra = 0; on.forEach(function (x) { pay += x.pay; extra += x.benefits + x.tax + x.bonus + x.k401 + x.equity; });
      return '<tr><td>' + p.id + '</td><td>' + P.level + ', ' + P.loc + ', ' + P.dept + '</td><td>' + P.note + '</td><td class="r">' + usd(raw) + '</td><td class="r">' + pct(i.rate[P.level]) + '</td><td class="r">' + usd(raw * (1 + i.rate[P.level])) + '</td><td class="r">' + on.length + '</td><td class="r">' + usd(pay) + '</td><td class="r">' + usd(extra) + '</td><td class="r">' + usd(pay + extra) + '</td></tr>';
    }).join('');
    return '<details><summary>See the answer sheet</summary><p class="pr-note">Pay is multiplied by the raise from ' + s.months[i.month] + ', then benefits, payroll tax, bonus, 401k and equity are added for each forecast month worked. Pounds are converted at 1.25.</p><div class="pr-tw"><table class="pr-t"><thead><tr><th>Person</th><th>Who</th><th>Why they are here</th><th class="r">Monthly pay</th><th class="r">Raise</th><th class="r">After raise</th><th class="r">Forecast months</th><th class="r">Pay</th><th class="r">On top</th><th class="r">Total</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><td colspan="9">Known answer</td><td class="r">' + usd(want) + '</td></tr></tfoot></table></div></details>';
  }

  /* ---------- where it shows up in Blockflow ---------- */
  function panel(sec) {
    var btns = [].slice.call(sec.querySelectorAll('.opt-row[data-opt]')), id = planFor(btns.map(function (b) { return b.dataset.opt; }));
    if (!id) return;
    var r = baseRun(id); if (r.failed) return;
    var box = document.createElement('div'); box.className = 'pr-box';
    box.innerHTML = '<h4>Numbers checked by Proof Run</h4><p>Each option’s formulas, calculated on a small test set and compared with a known answer.</p>' + r.options.map(function (o) { return '<div class="pr-line pr-' + o.status + '"><span class="pr-ic" aria-hidden="true">' + ICON[o.status] + '</span><span><b>' + esc(o.label) + ':</b> ' + esc(shortLine(o).replace(/^[A-Z]/, function (c) { return c.toLowerCase(); })) + '</span></div>'; }).join('') + '<button type="button" class="btn btn-primary btn-sm" data-proof="' + id + '">Open Proof Run</button>';
    sec.querySelector('.opt-list').after(box);
  }
  function fork(ov) {
    var cmp = ov.classList.contains('cmp'), els = [].slice.call(ov.querySelectorAll(cmp ? 'tr.acts [data-fk]' : '.fk-opt[data-o]')), id = planFor(els.map(function (e) { return cmp ? e.dataset.fk : e.dataset.o; }));
    if (!id) return;
    var r = baseRun(id); if (r.failed) return;
    if (cmp) {
      var tr = document.createElement('tr'); tr.innerHTML = '<th>Numbers checked</th>' + r.options.map(function (o) { return '<td' + (o.rec ? ' class="on"' : '') + '>' + lineHTML(o) + '</td>'; }).join('');
      ov.querySelector('.cmp-t tbody').prepend(tr);
    } else els.forEach(function (e, i) { var d = document.createElement('div'); d.innerHTML = lineHTML(r.options[i]); (e.querySelector('.fk-sc') || e.querySelector('.fk-meta')).before(d.firstChild); });
    var f = document.createElement('div'); f.className = 'pr-foot'; f.innerHTML = '<button type="button" class="btn btn-secondary btn-sm" data-proof="' + id + '">Open Proof Run</button><span>The checks are calculated on a small test set. The other scores are Claude’s judgement.</span>';
    ov.appendChild(f);
  }
  var due = false;
  function scan() {
    due = false;
    document.querySelectorAll('.opts:not([data-pr-on])').forEach(function (s) { s.dataset.prOn = '1'; panel(s); });
    document.querySelectorAll('.fork-ov:not([data-pr-on])').forEach(function (o) { o.dataset.prOn = '1'; fork(o); });
  }
  new MutationObserver(function () { if (!due) { due = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-proof]'); if (b) { e.preventDefault(); e.stopPropagation(); open(b.dataset.proof); } }, true);
  window.BFProof = { open: open, run: function (id) { return baseRun(id); } };
  scan();
})();
