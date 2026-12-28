/* Blockflow: design from a need.
   A walkthrough that starts where real design starts: one user story. It plays three steps before any building:
     need   the story, who asked and how they will judge it
     trace  how today's model already serves it, block by block, in the order the data moves
     gap    each acceptance check run against today's model: what holds, what fails and where the new piece would go
   Then it hands over to the build plan's own steps, including the fork of design options (blockflow-options.js).
   Stories whose needs are met play as tours of the current architecture, with no build.
   Stories and people come from blockflow-layers-data.js (loaded first). The check results and the role of each block
   below are Claude's reading of the sample model's formulas; every number matches the sample plans.
   Loaded before blockflow.html's main script. Exposes:
     window.BF_NEED      = { addPlans(PLANS), wire(PLANS), listHTML(PLANS), detailHTML(p), storyOf(p) }
     window.BF_STEP_EXT  = { bind(api), kinds:{ need, trace, gap, access }, dur(s), clear() } */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var D = function () { return window.BF_LAYERS_SAMPLE || { stories: [], people: [], roles: [], rules: [] }; };
  var story = function (id) { return D().stories.find(function (s) { return s.id === id; }); };
  var person = function (id) { return D().people.find(function (p) { return p.id === id; }); };
  var initials = function (n) { return String(n || '').split(/\s+/).map(function (w) { return w[0] || ''; }).join('').slice(0, 2).toUpperCase(); };

  /* Build patterns tab (apps/build-patterns.html#<key>): the general recipe behind each need */
  var PATTERNS = { 'actuals-then-forecast': 'Actuals, then forecast', 'rolling-balance': 'Rolling balance', 'headcount-from-dates': 'Headcount from dates', 'spread-a-target': 'Spread a target', currency: 'Currency conversion', ratios: 'Ratios and totals', overrides: 'Overrides', 'timing-shift': 'Timing shifts', 'keep-it-sparse': 'Blank, not zero' };
  function patHTML(n) {
    if (!n || !n.patterns || !n.patterns.length) return '';
    return '<div class="nc-pat"><span>Build pattern</span>' + n.patterns.map(function (k) { return '<button type="button" class="bp-link" data-bp="' + esc(k) + '">' + esc(PATTERNS[k] || k) + ' ▸</button>'; }).join('') + '</div>';
  }
  function openPattern(key) {
    try {
      var P = window.parent, A = P && P !== window && P.__atlas;
      if (A && A.show) {
        var view = P.document.getElementById('view-build-patterns');
        var f = view && view.querySelector('iframe.app-frame');
        if (view && !f && view.dataset.src) view.dataset.src = view.dataset.src.split('#')[0] + '#' + key;
        A.show('build-patterns');
        f = view && view.querySelector('iframe.app-frame');
        if (f && f.dataset.loaded) { try { f.contentWindow.location.hash = key; } catch (e) {} }
        else if (f) f.addEventListener('load', function () { try { f.contentWindow.location.hash = key; } catch (e) {} }, { once: true });
        return;
      }
    } catch (e) {}
    window.open('build-patterns.html#' + encodeURIComponent(key), '_blank');
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-bp]'); if (b) { e.preventDefault(); e.stopPropagation(); openPattern(b.dataset.bp); } }, true);

  /* ---------- Claude's reading of each need against today's model ---------- */
  var NEEDS = {
    'US-01': { patterns: ['actuals-then-forecast'], tour: true,
      path: [['t_payroll', 'Payroll journal lines land from the mart: one row per employee and GL account.'], ['m_acttotal', 'Actual payroll, bonus and benefits, summed by department and month.'], ['m_empcost', 'The forecast side: fully loaded cost per employee.'], ['m_switch', 'The month where actuals stop and the forecast starts.'], ['m_wfcost', 'Picks actuals up to the switchover and the forecast after it.'], ['tb_summary', 'Cost, headcount and cost per head side by side.'], ['b_overview', 'Where the finance lead reads it each month.']],
      checks: [[true, 'Months up to the switchover equal payroll actuals', 'RPT_Workforce_Cost returns COMP_Actual_Total whenever Month ≤ SET_Switchover_Month.'], [true, 'Later months equal employee cost plus hiring', 'After the switchover it sums COMP_Employee_Cost by department and location, then adds new-hire and recruiting cost.']],
      verdict: 'Served today. Nothing to build: this is the spine every other need hangs off.' },
    'US-02': { patterns: ['headcount-from-dates'], tour: true,
      path: [['t_reqs', 'Approved requisitions that are not filled yet, with a target start.'], ['m_reqstarts', 'Counts open reqs by their target start month.'], ['m_planned', 'Hires department heads type on top of open reqs.'], ['m_newhires', 'Open-req starts plus planned hires.'], ['m_bench', 'A salary benchmark per job level and location.'], ['m_hirecost', 'Cumulates hires by month and prices them at the benchmark.'], ['b_hiring', 'Where department heads enter and see it.']],
      checks: [[true, 'A new hire changes cost from its start month', 'HIRE_New_Hire_Cost cumulates hires by month, so cost starts in the start month and carries on.'], [true, 'I can only edit my own department', 'ACC_Department_Access limits a head to their own department.']],
      verdict: 'Served today. A good pattern to copy: input, driver, cumulative cost, one board.' },
    'US-03': { patterns: ['rolling-balance', 'actuals-then-forecast'], plan: 'attrition',
      path: [['m_existing', 'Opening headcount from the roster.'], ['m_newhires', 'Hires from open reqs and plans.'], ['m_attrition', 'Leavers: existing headcount × attrition rate ÷ 12, every month.'], ['m_backfills', 'Replacements for leavers, after the hiring lag.'], ['m_ending', 'Closing headcount: opening + cumulative hires + backfills − leavers.'], ['tb_bridge', 'The bridge the HR partner reads.'], ['b_hcreview', 'Monthly review board.']],
      checks: [[true, 'Opening + hires + backfills − leavers = closing', 'The bridge foots by construction: HC_Ending_Headcount is built from exactly those four terms.'], [false, 'Closing headcount matches Workday in actual months', 'Claude’s added check. Oct 26: Pigment 1,270, Workday 1,284. Attrition is applied again in months the roster already reflects.', true]],
      gapAt: 'm_attrition', gapLabel: 'Switchover test',
      verdict: 'Met on paper, wrong in practice. The bridge foots, but leavers are counted twice in actual months.' },
    'US-04': { tour: true,
      path: [['m_attr', 'Annual attrition rate by department and version, typed by FP&A.'], ['m_existing', 'Headcount the rate applies to.'], ['m_attrition', 'Existing headcount × rate ÷ 12.'], ['m_hirelag', 'Months between a leaver and their replacement.'], ['m_backfills', 'Leavers replaced after the lag.'], ['b_assump', 'Where FP&A sets the rates.']],
      checks: [[true, 'A rate change moves only its own department and version', 'ASM_Attrition_Rate is by Department and Version, and HC_Attrition multiplies cell by cell, so nothing leaks across.']],
      verdict: 'Served today. One caution: the same chain double counts actual months, which is what the attrition fix plan is for.' },
    'US-05': { patterns: ['keep-it-sparse'], plan: 'merit',
      path: [['d_joblevel', 'Job levels exist, and every employee carries one.'], ['m_base', 'Annual base salary per employee, converted to USD.'], ['m_salary', 'Monthly salary: base ÷ 12 while active. No raise, no effective month.'], ['m_benefits', 'Priced off salary, so it will follow whatever salary does.'], ['m_empcost', 'Fully loaded cost per employee.'], ['m_switch', 'Actuals stop here.'], ['m_wfcost', 'Reads payroll actuals up to the switchover, so actual months are already protected.']],
      checks: [[false, 'Nothing changes before April', 'Nothing changes at all today: COMP_Salary_Monthly = IF(HC_Active_Flag, COMP_Base_Salary / 12) has no raise and no effective month.'], [true, 'Actual months stay the same', 'Already safe: RPT_Workforce_Cost reads COMP_Actual_Total up to SET_Switchover_Month, so a forecast change cannot reach actuals.'], [false, 'The raise differs by job level', 'Claude’s added check. No rate by Job Level exists yet, but Employee has a Job Level property, so a rate can be read with BY.', true]],
      gapAt: 'm_salary', gapLabel: 'Merit rate + month',
      verdict: 'Half there. The protection for actuals already exists; the raise itself is missing.' },
    'US-06': { tour: true,
      path: [['m_wfcost', 'Workforce cost for every version.'], ['m_var', 'Q3 Forecast minus Budget FY27, by department and month.'], ['b_overview', 'Shows the variance next to cost.'], ['c_variance', 'Claude writes the story behind the biggest moves.']],
      checks: [[true, 'Variance = Q3 Forecast − Budget FY27', 'RPT_Budget_Variance selects the two versions of RPT_Workforce_Cost and subtracts them.']],
      verdict: 'Served today.' },
    'US-07': { plan: 'contractors',
      path: [['s_netsuite', 'NetSuite already lands every GL line nightly.'], ['w_gl', 'Contractor invoices post here, but nothing downstream reads them for workforce cost.'], ['m_wfcost', 'Employees, new hires and recruiting only.'], ['b_overview', 'So the board shows employee cost only.']],
      checks: [[false, 'Actuals come from vendor invoices', 'No block reads vendor invoices: Payroll Actuals holds employee payroll only.'], [false, 'Planned spend is entered by vendor', 'There is no Vendor list and no contractor input anywhere in the model.']],
      gapAt: 'm_wfcost', gapLabel: 'Contractor cost',
      verdict: 'Not served. The data exists upstream in NetSuite; the model never picks it up.' },
    'US-08': { patterns: ['headcount-from-dates'], tour: true,
      path: [['t_reqs', 'Every approved req, with Target Start and Days Open.'], ['m_reqstarts', 'Reqs counted by target start month.'], ['m_ttf', 'Average days open by department.'], ['b_hcreview', 'Time to fill on the review board.'], ['c_hiring', 'A weekly Claude check compares reqs with planned starts.']],
      checks: [[true, 'Every approved req shows its target start and days open', 'Open Reqs carries both columns and RPT_Time_to_Fill averages Days Open by department.'], [false, 'Late starts are flagged in the model', 'Claude’s added check. Only the weekly Claude check warns; no block compares Target Start with today, so the board can’t show it.', true]],
      gapAt: 'm_ttf', gapLabel: 'Late-start flag',
      verdict: 'Partly served. No plan is drafted yet.',
      ask: 'Draft a build plan for US-08: flag open reqs whose Target Start is within 30 days but still open more than 45 days, by department, on the Headcount Review board. Give me two or three design options with tradeoffs.' },
    'US-09': { plan: 'privacy',
      path: [['t_payroll', 'Payroll rows are under the pay rule.'], ['m_salary', 'Pay per person, also under the pay rule.'], ['m_empcost', 'Under the pay rule.'], ['m_wfcost', 'Department totals only, but it reads the two blocks above, so it inherits their rule.'], ['b_overview', 'The board a department head opens.']],
      checks: [[false, 'I see cost for my department', 'RPT_Workforce_Cost inherits the pay rule from COMP_Employee_Cost and Payroll Actuals, so every month is hidden from department heads.'], [true, 'I cannot open any block with pay per person', 'ACC_Pay_Access hides the 11 pay blocks from department heads.']],
      gapAt: 'm_wfcost', gapLabel: 'Department-level access',
      verdict: 'The privacy half works too well: it also hides the total the head needs.' }
  };

  /* ---------- a fourth plan: pay privacy, with three designs ---------- */
  var PRIVACY = { id: 'privacy', title: 'Let department heads see cost, not pay', status: 'draft', created: 'Today · 2:10 PM', model: 'opus',
    ask: 'Department heads should see their own department’s cost without seeing anyone’s pay.',
    summary: 'RPT_Workforce_Cost holds department totals, but it inherits the pay rule from the per-person blocks it reads, so heads see nothing. The fix stops that inheritance at the department total and applies the department rule instead, with a guard for teams so small that the total would reveal one person’s pay.',
    tokens: { input: 118000, cached: 87000, output: 5400 },
    risks: [['warn', 'A department of one or two people shows a total that is close to one person’s pay.', 'In the sample, Sales has one person. The guard step hides totals for teams under three people; heads of those teams see the department total only after the switchover.', 'Handled · small-team guard'], ['ok', 'No per-person block changes access.', 'ACC_Pay_Access keeps all 11 pay blocks hidden from heads; only the department total changes.', 'Not a problem']],
    steps: [
      { kind: 'discover', title: 'Read the access rules', focus: ['m_wfcost', 'm_empcost'], narr: 'Claude reads the roles and the two access rules before touching anything.', finding: 'ACC_Pay_Access hides 11 pay blocks from every role except Modeler and Compensation partner. RPT_Workforce_Cost reads COMP_Employee_Cost and, through COMP_Actual_Total, Payroll Actuals.', tools: [{ n: 'list_roles', a: 'application: Workforce Planning' }, { n: 'get_role_list_permissions', a: 'role: Contributor' }], skills: ['understanding-pigment-modeling'] },
      { kind: 'query', title: 'Reproduce it as a department head', focus: ['m_wfcost'], narr: 'Claude queries the metric the way the Engineering head would see it.', result: 'As Department head (Engineering): every month of RPT_Workforce_Cost is hidden. Forecast months read COMP_Employee_Cost and actual months read Payroll Actuals, both under the pay rule.', tools: [{ n: 'fetch_metric_data', a: 'RPT_Workforce_Cost · as role: Department head (Engineering)' }], skills: ['analyzing-pigment-data'] },
      { kind: 'access', title: 'Stop RPT_Workforce_Cost inheriting the pay rule', target: 'm_wfcost', narr: 'A department total holds no single person’s pay, so it can follow the department rule instead of the pay rule.', lock: { open: ['m_wfcost'], keep: ['m_salary', 'm_empcost', 't_payroll'], role: 'head', text: 'Access inheritance off on RPT_Workforce_Cost. The 11 pay blocks stay hidden.' }, tools: [{ n: 'bulk_update_metrics', a: 'RPT_Workforce_Cost · access inheritance: off' }], skills: ['understanding-pigment-modeling'] },
      { kind: 'access', title: 'Apply the department rule', target: 'm_wfcost', focus: ['m_wfcost', 'd_department'], narr: 'ACC_Department_Access already exists for hiring; the same rule now limits workforce cost to the head’s own department.', lock: { open: ['m_wfcost'], keep: [], role: 'head', text: 'Engineering head → Engineering rows only.' }, tools: [{ n: 'set_metric_input', a: 'ACC_Department_Access · applies to RPT_Workforce_Cost' }], skills: ['understanding-pigment-modeling'] },
      { kind: 'create', title: 'Create RPT_Cost_Visible', narr: 'A guard: departments with fewer than three people show blank, so no total gives away one person’s pay.', create: { id: 'n_cost_vis', name: 'RPT_Cost_Visible', type: 'metric', folder: 'rpt', dims: ['Department', 'Location', 'Month', 'Version'], deps: ['m_wfcost', 'm_existing'], f: 'IF(HC_Existing_HC >= 3, RPT_Workforce_Cost)', desc: 'Workforce cost, blank for teams under three people.' }, tools: [{ n: 'validate_formula', a: 'RPT_Cost_Visible, proposed formula' }, { n: 'create_metric', a: 'RPT_Cost_Visible with formula' }], skills: ['writing-pigment-formulas'] },
      { kind: 'board', title: 'Point the department view at the guarded metric', target: 'b_overview', addDeps: ['n_cost_vis'], widget: 'a department cost view on RPT_Cost_Visible', narr: 'Heads read the guarded metric; finance keeps the full one.', tools: [{ n: 'create_view', a: 'RPT_Cost_Visible · rows: Department, columns: Month' }, { n: 'update_board_widgets', a: 'board: Workforce Overview, add: 1 widget' }], skills: ['designing-boards-and-views'] },
      { kind: 'verify', title: 'Check it as every role', focus: ['n_cost_vis', 'm_salary'], narr: 'Claude repeats the query as each role and tries to open a pay block as a head.', result: 'Engineering head: Engineering cost, all months. COMP_Salary_Monthly: no access. Sales head: blank (1 person). Finance lead: every department. Executive: every department.', tools: [{ n: 'fetch_metric_data', a: 'RPT_Cost_Visible · as each role' }, { n: 'fetch_metric_data', a: 'COMP_Salary_Monthly · as Department head' }], skills: ['analyzing-pigment-data'] },
      { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'One access setting, one rule, one guard metric and one board view. No per-person block changes.' }
    ] };

  window.BF_FORKS = window.BF_FORKS || {};
  window.BF_FORKS.privacy = function (base) {
    var S = base.steps;
    return { at: 2, focus: ['m_wfcost'],
      criteria: [['speed', 'Speed to build'], ['perf', 'Model performance'], ['audit', 'Easy to audit'], ['flex', 'Live numbers'], ['acc', 'Pay stays private']],
      question: 'How should heads reach a total built from private pay?',
      because: 'The total holds no single person’s pay, so letting it follow the department rule is both live and safe, once small teams are guarded. The other two designs either expose pay or go stale.',
      options: [
        { id: 'inherit', label: 'Stop inheritance at the total', rec: true, pitch: 'Department totals follow the department rule; per-person pay keeps the pay rule. Small teams are guarded.',
          scores: { speed: 4, perf: 5, audit: 4, flex: 5, acc: 5 }, pros: ['Live numbers, one model, one cost metric', 'No per-person block changes access'], cons: ['Someone must re-check inheritance when new pay blocks are added'] },
        { id: 'grant', label: 'Give heads pay access', pitch: 'Widen the pay rule so each head can read pay for their own department.',
          scores: { speed: 5, perf: 5, audit: 3, flex: 5, acc: 1 }, pros: ['Two minutes: one rule change'], cons: ['Heads can open COMP_Salary_Monthly and read each person’s pay', 'Breaks the second half of the need'],
          summary: 'ACC_Pay_Access is set to TRUE for each head on their own department’s employees. Workforce cost becomes visible because the pay underneath it is.',
          tokens: { input: 64000, cached: 48000, output: 1900 },
          risks: [['stop', 'Heads see pay per person for their own team.', 'This contradicts the story’s own acceptance check, and probably the client’s pay policy.', 'Fails the need']],
          steps: [
            { kind: 'access', title: 'Widen the pay rule to each head’s department', target: 'm_salary', focus: ['m_salary', 'm_empcost', 'm_wfcost'], narr: 'One change to ACC_Pay_Access by user and department.', lock: { open: ['m_salary', 'm_empcost', 'm_wfcost', 't_payroll'], keep: [], leak: ['m_salary', 'm_empcost', 't_payroll'], role: 'head', text: 'Engineering head can now read pay for Engineering employees.' },
              vs: [['+', 'Fastest: no new blocks, no inheritance setting.'], ['−', 'The head can open COMP_Salary_Monthly and see each person’s pay.']], tools: [{ n: 'set_metric_input', a: 'ACC_Pay_Access · Department heads → own department = TRUE' }], skills: ['understanding-pigment-modeling'] },
            { kind: 'verify', title: 'Check it as a department head', focus: ['m_wfcost', 'm_salary'], narr: 'The cost shows, and so does everything under it.', result: 'Engineering head: Engineering cost, all months. COMP_Salary_Monthly: 3 salaries visible.',
              vs: [['−', 'Fails “I cannot open any block with pay per person”.']], tools: [{ n: 'fetch_metric_data', a: 'COMP_Salary_Monthly · as Department head' }], skills: ['analyzing-pigment-data'] },
            { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'One rule change. The need is half met and the other half is broken.' }
          ] },
        { id: 'snapshot', label: 'Nightly snapshot', pitch: 'Copy department totals into an input metric each night; heads read the copy.',
          scores: { speed: 3, perf: 4, audit: 3, flex: 2, acc: 5 }, pros: ['No change to any access rule', 'A clear, separate block for heads'], cons: ['Numbers lag until the next copy runs', 'One more block and a schedule to look after'],
          summary: 'RPT_Dept_Cost_Snapshot is an input metric by Department, Location, Month and Version. A metric-to-metric copy fills it from RPT_Workforce_Cost every night; heads read only the snapshot.',
          tokens: { input: 142000, cached: 106000, output: 6600 },
          risks: [['warn', 'Heads see yesterday’s numbers.', 'A hire typed at 10 AM shows in their cost the next morning. Fine for monthly reviews, awkward in a planning meeting.', 'Your call · freshness'], ['warn', 'The small-team problem is still there.', 'The snapshot copies totals as they are; the same guard is needed.', 'Needs the guard']],
          steps: [
            { kind: 'create', title: 'Create RPT_Dept_Cost_Snapshot', narr: 'An input metric with the same shape as workforce cost, holding copied values.', create: { id: 'n_cost_snap', name: 'RPT_Dept_Cost_Snapshot', type: 'metric', folder: 'rpt', dims: ['Department', 'Location', 'Month', 'Version'], input: true, dt: 'Number · $', desc: 'Department cost copied from RPT_Workforce_Cost each night.' },
              vs: [['+', 'An input holds values, not a formula, so it carries no inherited rule.'], ['−', 'A second cost number that can drift from the first.']], tools: [{ n: 'create_metric', a: 'RPT_Dept_Cost_Snapshot · input' }], skills: ['creating-metrics-and-tables'] },
            { kind: 'access', title: 'Apply the department rule to the snapshot', target: 'n_cost_snap', focus: ['n_cost_snap', 'd_department'], narr: 'Heads see their own department in the copy.', lock: { open: ['n_cost_snap'], keep: ['m_wfcost', 'm_salary', 'm_empcost'], role: 'head', text: 'Engineering head → Engineering rows of the snapshot only.' }, tools: [{ n: 'set_metric_input', a: 'ACC_Department_Access · applies to RPT_Dept_Cost_Snapshot' }], skills: ['understanding-pigment-modeling'] },
            { kind: 'manual', title: 'Schedule the nightly copy', focus: ['n_cost_snap', 'm_wfcost'], narr: 'This step is a Pigment admin’s: the copy runs as a scheduled data flow.', text: 'Add a metric-to-metric copy from RPT_Workforce_Cost to RPT_Dept_Cost_Snapshot to the nightly flow, after the people data load.', owner: 'Pigment admin · about 15 min',
              vs: [['−', 'Numbers move once a night instead of as you type.']] },
            { kind: 'board', title: 'Point the department view at the snapshot', target: 'b_overview', addDeps: ['n_cost_snap'], widget: 'a department cost view on the snapshot', narr: 'Heads read the snapshot on the board they already use.', tools: [{ n: 'create_view', a: 'RPT_Dept_Cost_Snapshot · rows: Department' }, { n: 'update_board_widgets', a: 'board: Workforce Overview, add: 1 widget' }], skills: ['designing-boards-and-views'] },
            { kind: 'verify', title: 'Check it as a department head', focus: ['n_cost_snap'], narr: 'The copy shows; pay stays hidden.', result: 'Engineering head: Engineering cost as of last night. COMP_Salary_Monthly: no access. Sales head: one person’s pay as a total, unless guarded.',
              vs: [['−', 'Yesterday’s numbers, and the small-team guard is still needed.']], tools: [{ n: 'fetch_metric_data', a: 'RPT_Dept_Cost_Snapshot · as Department head' }], skills: ['analyzing-pigment-data'] },
            { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'One input metric, one rule, one scheduled copy and one board view.' }
          ] }
      ] };
  };

  /* ---------- prelude steps and tours ---------- */
  function prelude(id) {
    var st = story(id), n = NEEDS[id]; if (!st || !n) return [];
    var ids = n.path.map(function (x) { return x[0]; });
    var who = person(st.by);
    return [
      { kind: 'need', title: 'The need: ' + st.want, story: id, focus: st.ids, level: 4, narr: 'As a ' + st.as + ', I want to ' + st.want + ', so ' + st.so + '.' + (who ? ' Asked by ' + who.n + '.' : '') },
      { kind: 'trace', title: 'How today’s model serves it', story: id, focus: ids, level: 4, narr: 'The blocks this need touches today, in the order the data moves. ' + ids.length + ' blocks from ' + n.path[0][0].split('_')[0].replace(/^./, function (c) { return c; }) + ' to the board.' },
      { kind: 'gap', title: n.tour ? 'Checks against today’s model' : 'Where it falls short', story: id, focus: [n.gapAt || ids[ids.length - 1]], level: 4, narr: n.verdict }
    ];
  }
  function fixNarr(steps) { steps[1].narr = 'The blocks this need touches today, in the order the data moves.'; return steps; }
  function tourPlan(id) {
    var st = story(id), n = NEEDS[id];
    return { id: 'need-' + id, hidden: true, tour: true, need: id, title: st.want.charAt(0).toUpperCase() + st.want.slice(1), status: 'tour', created: 'User story ' + id, model: 'opus',
      ask: 'As a ' + st.as + ', I want to ' + st.want + ', so ' + st.so + '.', summary: n.verdict,
      tokens: { input: 0, cached: 0, output: 0 }, risks: [], actual: true,
      steps: fixNarr(prelude(id)).concat([{ kind: 'summary', title: n.ask ? 'Next: ask Claude for design options' : 'Where this sits in the model', level: 2, narr: n.ask ? 'No plan is drafted for this need yet. Copy the prompt from the plan panel into Claude Code to get two or three designs, then they play here like the others.' : 'Zoomed out: the stages this need crosses, from source data to the board.' }]) };
  }
  window.BF_NEED = {
    NEEDS: NEEDS,
    addPlans: function (PLANS) {
      if (!PLANS.some(function (p) { return p.id === 'privacy'; })) PLANS.push(PRIVACY);
    },
    wire: function (PLANS) {
      Object.keys(NEEDS).forEach(function (id) {
        var n = NEEDS[id]; if (!story(id)) return;
        if (n.tour) { if (!PLANS.some(function (p) { return p.id === 'need-' + id; })) PLANS.push(tourPlan(id)); return; }
        var p = PLANS.find(function (x) { return x.id === n.plan; }); if (!p || p.need) return;
        var pre = fixNarr(prelude(id)); p.need = id; p.steps.unshift.apply(p.steps, pre);
        if (p.fork) p.fork.at += pre.length;
      });
    },
    storyOf: function (p) { return p && p.need ? story(p.need) : null; },
    listHTML: function (PLANS) {
      var rows = D().stories.filter(function (s) { return NEEDS[s.id]; }).map(function (s) {
        var n = NEEDS[s.id], pid = n.tour ? 'need-' + s.id : n.plan, p = PLANS.find(function (x) { return x.id === pid; }); if (!p) return '';
        var st = s.id === 'US-03' ? 'partly' : s.status, lbl = { met: 'Served', partly: 'Partly', gap: 'Gap' }[st] || st;
        return '<button class="need-row" data-act="need-play" data-id="' + esc(pid) + '"><span class="nr-st ' + esc(st) + '">' + esc(lbl) + '</span><span class="nr-txt"><b>' + esc(s.as) + '</b> wants to ' + esc(s.want) + '</span><span class="nr-go">' + (n.tour ? 'Tour' : 'Design') + ' ▸</span></button>';
      }).join('');
      if (!rows) return '';
      return '<section class="sec need-sec"><h3 class="sec-h"><span>Start from a need</span><span>' + D().stories.filter(function (s) { return NEEDS[s.id]; }).length + '</span></h3><p class="note" style="margin:0 0 8px">Pick a user story. The walkthrough shows how today’s model serves it, where it falls short, and then the ways to close the gap.</p><div class="need-list">' + rows + '</div></section>';
    },
    detailHTML: function (p) {
      var s = this.storyOf(p); if (!s) return '';
      var n = NEEDS[s.id], who = person(s.by);
      return '<div class="need-card"><div class="nc-top"><span class="nc-av">' + esc(initials(s.as)) + '</span><div><div class="eyebrow">User story ' + esc(s.id) + ' · ' + esc({ must: 'Must have', should: 'Should have', could: 'Could have' }[s.pri] || s.pri) + '</div><div class="nc-as">As a <b>' + esc(s.as) + '</b></div></div></div>' +
        '<p class="nc-want">I want to ' + esc(s.want) + ', <span>so ' + esc(s.so) + '.</span></p>' +
        '<ul class="nc-ok">' + n.checks.map(function (c) { return '<li class="' + (c[0] ? 'ok' : 'no') + '"><i>' + (c[0] ? '✓' : '✕') + '</i><span><b>' + esc(c[1]) + '</b>' + (c[3] ? ' <em>Claude’s check</em>' : '') + '<br>' + esc(c[2]) + '</span></li>'; }).join('') + '</ul>' +
        (who ? '<div class="nc-by">Asked by ' + esc(who.n) + ', ' + esc(who.t) + '</div>' : '') +
        patHTML(n) +
        (n.ask ? '<div class="nc-ask"><div class="eyebrow">Prompt for Claude Code</div><pre>' + esc(n.ask) + '</pre><button class="btn btn-outline btn-sm" data-act="need-copy" data-id="' + esc(s.id) + '">Copy prompt</button></div>' : '') + '</div>';
    }
  };

  /* ---------- step animations ---------- */
  var A = null, T = [];
  var later = function (fn, ms) { T.push(setTimeout(fn, A && A.RM() ? 0 : ms)); };
  function clear() {
    T.forEach(clearTimeout); T = [];
    if (!A) return;
    A.ovHost.querySelectorAll('.need-ov,.gap-ov,.acc-ov').forEach(function (x) { x.remove(); });
    A.layerFront.querySelectorAll('.tr-tag,.gap-ghost,.acc-lock,.tr-spine').forEach(function (x) { x.remove(); });
    document.querySelectorAll('[data-tr]').forEach(function (x) { x.removeAttribute('data-tr'); });
  }
  function rectOf(id) { var M = A.currentModel(), k = A.keyOf(M, id, A.effLevel()); return k && A.lastR().rects.get(k); }
  function entOf(id) { var M = A.currentModel(), k = A.keyOf(M, id, A.effLevel()), e = k && A.ents.get(k); return e && e.el; }
  function mark(id, v) { var el = entOf(id); if (el) el.setAttribute('data-tr', v); }

  function needStep(s) {
    var st = story(s.story), n = NEEDS[s.story]; if (!st) return;
    var who = person(st.by);
    var el = document.createElement('div'); el.className = 'need-ov';
    var words = ('I want to ' + st.want + ',').split(' ');
    el.innerHTML = '<div class="nd-card"><div class="nd-top"><span class="nd-av">' + esc(initials(st.as)) + '</span><div class="nd-who"><div class="eyebrow">User story ' + esc(st.id) + '</div><div>As a <b>' + esc(st.as) + '</b></div></div><span class="nd-pri ' + esc(st.pri) + '">' + esc({ must: 'Must have', should: 'Should have', could: 'Could have' }[st.pri] || st.pri) + '</span></div>' +
      '<p class="nd-want">' + words.map(function (w, i) { return '<span style="--i:' + i + '">' + esc(w) + '</span>'; }).join(' ') + '</p>' +
      '<p class="nd-so">so ' + esc(st.so) + '.</p>' +
      '<div class="nd-ok"><div class="eyebrow">Done when</div>' + st.ok.map(function (o, i) { return '<div class="nd-c" style="--i:' + i + '"><i></i>' + esc(o) + '</div>'; }).join('') + '</div>' +
      (who ? '<div class="nd-by">Asked by ' + esc(who.n) + ' · ' + esc(who.t) + '</div>' : '') + '</div>';
    A.ovHost.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    (st.ids || []).forEach(function (id, k) { later(function () { mark(id, 'touch'); }, 900 + k * 120); });
  }

  function traceStep(s) {
    var n = NEEDS[s.story]; if (!n) return;
    var per = A.RM() ? 0 : 1500;
    n.path.forEach(function (x, k) {
      later(function () {
        var id = x[0], r = rectOf(id); if (!r) return;
        var pr = k && rectOf(n.path[k - 1][0]);
        var box = pr ? A.unionR(r, pr) : r;
        if (box.w > 900 || box.h > 520) box = r;
        A.fitRect(A.padR({ x: box.x, y: box.y, w: box.w, h: box.h + 70 }, 150, 110), { maxK: 1.05, minK: .8, dur: A.RM() ? 0 : 850 });
        if (k) { var prev = n.path[k - 1][0]; A.fly(prev, id, 900); spine(rectOf(prev), r); }
        mark(id, 'on');
        if (k) mark(n.path[k - 1][0], 'done');
        var tag = document.createElement('div'); tag.className = 'tr-tag'; tag.innerHTML = '<b>' + (k + 1) + '</b><span>' + esc(x[1]) + '</span>';
        tag.style.transform = 'translate(' + Math.round(r.x) + 'px,' + Math.round(r.y + r.h + 8) + 'px)';
        A.layerFront.appendChild(tag);
        A.layerFront.querySelectorAll('.tr-tag.cur').forEach(function (t) { t.classList.remove('cur'); t.classList.add('past'); });
        requestAnimationFrame(function () { tag.classList.add('cur'); });
      }, 500 + k * per);
    });
    /* end on the whole route, so the spine and its numbered tags read as one picture */
    if (!A.RM()) later(function () {
      var box = null; n.path.forEach(function (x) { var r = rectOf(x[0]); if (r) box = A.unionR(box, r); });
      if (box) A.fitRect(A.padR({ x: box.x, y: box.y, w: box.w, h: box.h + 60 }, 80, 90), { maxK: 1, minK: .2, dur: 1100 });
    }, 500 + n.path.length * per + 300);
  }

  /* a glowing line that grows from block to block as the trace moves, so the whole route stays on screen */
  function spine(a, b) {
    if (!a || !b) return;
    var svg = A.layerFront.querySelector('svg.tr-spine');
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'tr-spine'); A.layerFront.insertBefore(svg, A.layerFront.firstChild); }
    var fwd = b.x >= a.x + a.w - 4;
    var x1 = fwd ? a.x + a.w : a.x + a.w / 2, y1 = fwd ? a.y + a.h / 2 : a.y + a.h;
    var x2 = fwd ? b.x : b.x + b.w / 2, y2 = fwd ? b.y + b.h / 2 : b.y;
    var dx = Math.max(40, Math.abs(x2 - x1) * .45);
    var d = fwd ? 'M' + x1 + ',' + y1 + ' C' + (x1 + dx) + ',' + y1 + ' ' + (x2 - dx) + ',' + y2 + ' ' + x2 + ',' + y2
                : 'M' + x1 + ',' + y1 + ' C' + x1 + ',' + (y1 + 60) + ' ' + x2 + ',' + (y2 - 60) + ' ' + x2 + ',' + y2;
    ['glow', 'line'].forEach(function (c) {
      var pth = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pth.setAttribute('d', d); pth.setAttribute('class', c); svg.appendChild(pth);
      var L = pth.getTotalLength ? pth.getTotalLength() : 600;
      pth.style.strokeDasharray = L; pth.style.strokeDashoffset = A.RM() ? 0 : L;
      if (!A.RM()) requestAnimationFrame(function () { requestAnimationFrame(function () { pth.style.strokeDashoffset = 0; }); });
    });
  }

  function gapStep(s) {
    var st = story(s.story), n = NEEDS[s.story]; if (!st || !n) return;
    n.path.forEach(function (x) { mark(x[0], 'done'); });
    var el = document.createElement('div'); el.className = 'gap-ov';
    el.innerHTML = '<div class="gp-head"><span class="kind k-gap">' + (n.tour ? 'Checks' : 'Gap') + '</span><b>' + esc(n.tour ? 'Checked against today’s model' : 'Where today’s model falls short') + '</b></div>' +
      n.checks.map(function (c, i) { return '<div class="gp-row ' + (c[0] ? 'ok' : 'no') + '" style="--i:' + i + '"><i class="gp-mark">' + (c[0] ? '✓' : '✕') + '</i><div><b>' + esc(c[1]) + '</b>' + (c[3] ? ' <em>Claude’s check</em>' : '') + '<p>' + esc(c[2]) + '</p></div></div>'; }).join('') +
      '<p class="gp-verdict">' + esc(n.verdict) + '</p>' + patHTML(n);
    A.ovHost.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    if (n.gapAt) later(function () {
      var r = rectOf(n.gapAt); if (!r) return;
      var g = document.createElement('div'); g.className = 'gap-ghost';
      g.innerHTML = '<span class="gg-plus">+</span><span>' + esc(n.gapLabel) + '</span>';
      g.style.transform = 'translate(' + Math.round(r.x + r.w + 26) + 'px,' + Math.round(r.y) + 'px)';
      g.style.width = Math.round(r.w) + 'px'; g.style.height = Math.round(r.h) + 'px';
      A.layerFront.appendChild(g);
      requestAnimationFrame(function () { g.classList.add('show'); });
      mark(n.gapAt, 'gap');
    }, 400 + n.checks.length * 650);
  }

  function accessStep(s, p) {
    var L = s.lock; if (!L) return;
    var role = D().roles.find(function (r) { return r.id === L.role; }) || { n: 'Department head' };
    L.keep.forEach(function (id, k) { later(function () { lockTag(id, 'closed'); }, 300 + k * 160); });
    function leak(id) { return (L.leak || []).indexOf(id) >= 0; }
    L.open.forEach(function (id, k) { later(function () { lockTag(id, leak(id) ? 'leak' : 'open'); }, 700 + L.keep.length * 160 + k * 260); });
    later(function () {
      var box = null; L.open.concat(L.keep).forEach(function (id) { var r = rectOf(id); if (r) box = A.unionR(box, r); });
      if (box && (box.w > 1000 || box.h > 600)) { box = null; L.open.forEach(function (id) { var r = rectOf(id); if (r) box = A.unionR(box, r); }); }
      if (box) A.fitRect(A.padR({ x: box.x, y: box.y - 30, w: box.w, h: box.h + 30 }, 170, 150), { maxK: 1.05, minK: .55, dur: A.RM() ? 0 : 850 });
    }, 420);
    var el = document.createElement('div'); el.className = 'acc-ov';
    el.innerHTML = '<div class="ac-role"><span class="nd-av">' + esc(initials(role.n)) + '</span><div><div class="eyebrow">Seen as</div><b>' + esc(role.n) + '</b></div></div>' +
      '<div class="ac-cols"><div><div class="eyebrow">Can see</div>' + L.open.map(function (id) { return '<div class="ac-b open' + (leak(id) ? ' leak' : '') + '">' + brk(name(id)) + (leak(id) ? '<em>pay per person</em>' : '') + '</div>'; }).join('') + '</div>' +
      '<div><div class="eyebrow">Stays hidden</div>' + (L.keep.length ? L.keep.map(function (id) { return '<div class="ac-b closed">' + brk(name(id)) + '</div>'; }).join('') : '<div class="muted" style="font-size:12px">No change</div>') + '</div></div>' +
      '<p class="ac-note">' + esc(L.text) + '</p>';
    A.ovHost.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
  }
  function brk(t) { return esc(t).replace(/_/g, '_<wbr>'); }
  function name(id) { var M = A.currentModel(); return M.byId[id] ? M.byId[id].name : id; }
  function lockTag(id, how) {
    var r = rectOf(id); if (!r) return;
    var t = document.createElement('div'); t.className = 'acc-lock ' + how;
    t.innerHTML = how === 'leak' ? '<svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 2 15 14H1Z" fill="currentColor"/><path d="M8 6.5v3.2M8 11.4v.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>Pay visible' : how === 'open' ? '<svg viewBox="0 0 16 16" width="12" height="12"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5-.3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>Visible' : '<svg viewBox="0 0 16 16" width="12" height="12"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>Hidden';
    t.style.transform = 'translate(' + Math.round(r.x + r.w - 70) + 'px,' + Math.round(r.y - 12) + 'px)';
    A.layerFront.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    mark(id, how === 'open' ? 'open' : 'closed');
  }

  window.BF_STEP_EXT = {
    bind: function (api) { A = api; },
    clear: clear,
    kinds: { need: needStep, trace: traceStep, gap: gapStep, access: accessStep },
    dur: function (s) {
      if (s.kind === 'need') return 7600;
      if (s.kind === 'trace') { var n = NEEDS[s.story]; return 1800 + (n ? n.path.length : 4) * 1500 + 2600; }
      if (s.kind === 'gap') { var g = NEEDS[s.story]; return 4200 + (g ? g.checks.length : 1) * 2200; }
      if (s.kind === 'access') return 6800;
      return 0;
    }
  };
})();
