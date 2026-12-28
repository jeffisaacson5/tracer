/* Blockflow build options: for each sample build plan, the point where the build could go more than one way,
   Claude's recommended path and the alternatives, each a playable branch with its own steps and tradeoffs.
   Scores are 1–5, higher is better, and are Claude's judgement for this sample model, not measurements.
   Every step may carry:
     why:  [['+'|'−', text], ...]  on the recommended path: why this beats the alternatives here
     vs:   [['+'|'−', text], ...]  on an alternative: what it gains or loses against Claude's pick
   A step of kind 'lens' replays one transformation in Formula Lens: sample cells before and after the step.
   Loaded before blockflow.html's main script; the plans pick their fork up by id. */
(function () {
  'use strict';
  var MONTHS = ['Jan 26', 'Feb 26', 'Mar 26', 'Apr 26', 'May 26', 'Jun 26'];
  var row = function (v, n) { var a = []; for (var i = 0; i < (n || 6); i++) a.push(v); return a; };
  var stepUp = function (v, pct, from) { return row(v).map(function (x, i) { return i >= from ? Math.round(x * (1 + pct)) : x; }); };

  var CRIT = [['speed', 'Speed to build'], ['perf', 'Model performance'], ['audit', 'Easy to audit'], ['flex', 'Flexible for planners'], ['acc', 'Right numbers downstream']];

  window.BF_FORKS = {
    /* ---------------- Merit increases ---------------- */
    merit: function (base) {
      var S = base.steps;
      return {
        at: 2, focus: ['m_salary'], criteria: CRIT,
        question: 'Where should the merit uplift live?',
        because: 'Benefits, payroll tax, bonus and 401k are all driven by COMP_Salary_Monthly. Putting merit inside salary means every one of them picks it up with no extra edits, and the formula stays as sparse as it is today.',
        options: [
          { id: 'inline', label: 'Inside salary', rec: true,
            pitch: 'Two inputs, then multiply the merit factor into COMP_Salary_Monthly from the effective month.',
            scores: { speed: 4, perf: 5, audit: 3, flex: 3, acc: 5 },
            pros: ['Every salary-driven cost (benefits, tax, bonus, 401k) includes merit automatically', 'One formula edit, no new calculated metric'],
            cons: ['Merit is not its own line: to see it you compare versions or read the formula'] },
          { id: 'separate', label: 'Separate merit line',
            pitch: 'Keep salary as base pay and add a COMP_Merit_Uplift metric into employee cost.',
            scores: { speed: 3, perf: 4, audit: 5, flex: 4, acc: 2 },
            pros: ['Merit shows as its own line on boards and in variance', 'Turning merit off is one term, salary never changes'],
            cons: ['Benefits, tax, bonus and 401k miss the uplift unless each is edited too', 'One more calculated metric at Employee × Month × Version'],
            summary: 'Adds the same two inputs plus COMP_Merit_Uplift, a calculated metric that holds only the raise. COMP_Employee_Cost adds it as a new term, so salary stays base pay and merit is visible on its own line.',
            tokens: { input: 236000, cached: 181000, output: 13400 },
            risks: [['warn', 'Loaded cost is understated: benefits, payroll tax, bonus and 401k still read base salary.', 'About $94K of the Q3 Forecast uplift is missing compared with the recommended path. Fixing it means four more formula edits, which is the cost of keeping merit separate.', 'Your call · accuracy'], ['ok', 'Actual months are protected the same way as the recommended path.', 'RPT_Workforce_Cost still reads payroll actuals up to SET_Switchover_Month.', 'Not a problem']],
            steps: [
              S[2], S[3],
              { kind: 'create', title: 'Create COMP_Merit_Uplift', narr: 'A calculated metric that holds only the raise, by employee and month.',
                create: { id: 'n_merit_up', name: 'COMP_Merit_Uplift', type: 'metric', folder: 'comp', dims: ['Employee', 'Month', 'Version'], deps: ['m_salary', 'n_merit_rate', 'n_merit_month'],
                  f: "IF(Month.'Start Date' >= SET_Merit_Month,\n   COMP_Salary_Monthly\n   * COMP_Merit_Rate[BY: Employee.'Job Level'])", desc: 'The merit raise on its own, from the effective month.' },
                vs: [['+', 'Merit is a block you can chart, filter and switch off on its own.'], ['−', 'A new metric as big as salary itself: Employee × Month × Version.']],
                tools: [{ n: 'validate_formula', a: 'COMP_Merit_Uplift, proposed formula' }, { n: 'create_metric', a: 'COMP_Merit_Uplift with formula' }], skills: ['writing-pigment-formulas', 'writing-performant-formulas'] },
              { kind: 'lens', title: 'See the uplift as its own line', target: 'n_merit_up', narr: 'Formula Lens replays COMP_Merit_Uplift on three sample employees: blank until April, then only the raise.',
                lens: { rowDim: 'Employee', rows: ['E-0915 · L3', 'E-0877 · L5', 'E-0721 · L7'], cols: MONTHS, fmt: '$',
                  before: [row(null), row(null), row(null)],
                  after: [[null, null, null, 320, 320, 320], [null, null, null, 385, 385, 385], [null, null, null, 450, 450, 450]],
                  mark: { col: 3, label: 'SET_Merit_Month = Apr 26' },
                  explain: 'Apr 26, E-0915: 8,000 × 4.0% = 320. Salary itself stays 8,000.' },
                vs: [['−', 'COMP_Benefits still reads 8,000, not 8,320, so benefits miss the raise.']] },
              { kind: 'edit', title: 'Add the uplift to COMP_Employee_Cost', target: 'm_empcost', addDeps: ['n_merit_up'], narr: 'One more term in fully loaded cost. Salary and everything priced off salary stay as they are.',
                after: "COMP_Salary_Monthly + COMP_Merit_Uplift + COMP_Benefits\n  + COMP_Payroll_Tax + COMP_Bonus + COMP_401k_Match\n  + COMP_Equity_Expense",
                vs: [['−', 'Benefits, tax, bonus and 401k are not uplifted. That is about $94K of Q3 Forecast cost the recommended path catches.']],
                tools: [{ n: 'validate_formula', a: 'COMP_Employee_Cost, proposed formula' }, { n: 'bulk_update_metrics', a: 'COMP_Employee_Cost · formula' }], skills: ['writing-pigment-formulas'] },
              { kind: 'impact', title: 'Recalculate downstream', from: 'm_empcost', narr: 'Employee cost, workforce cost, the boards and the FP&A Hub recalculate. Salary-driven blocks do not move.' },
              S[6],
              { kind: 'verify', title: 'Check the forecast moved and actuals didn’t', focus: ['m_wfcost'], narr: 'The same check as the recommended path, by version and month.',
                result: 'Q3 Forecast, Apr–Dec 26: +$318K (+2.2%). Budget FY27: +$0.91M. Actual months: no change.',
                vs: [['−', '$94K lower than the recommended path, because loaded costs are not uplifted.']],
                tools: [{ n: 'fetch_metric_data', a: 'RPT_Workforce_Cost by Version, Month' }], skills: ['analyzing-pigment-data'] },
              { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'Two inputs, one new calculated metric and one edit to employee cost. Salary is untouched.' }
            ] },
          { id: 'override', label: 'Planner overrides',
            pitch: 'No merit logic: planners type the new salary per employee where it changes.',
            scores: { speed: 5, perf: 2, audit: 2, flex: 5, acc: 3 },
            pros: ['Total control: any raise, any month, any person', 'Smallest formula change'],
            cons: ['About 1,284 employees × 9 months to enter, and no driver to explain the numbers', 'A dense input metric slows the model and goes stale when the roster changes'],
            summary: 'Adds COMP_Salary_Override, an input by Employee, Month and Version. COMP_Salary_Monthly uses the override where one is entered and base salary everywhere else.',
            tokens: { input: 158000, cached: 121000, output: 6800 },
            risks: [['warn', 'Nothing explains the numbers: an override is a typed value, not a rate and a month.', 'Reviewers cannot tell a merit raise from a promotion or a typo. Claude would add a comment column, but it is still manual.', 'Your call · audit'], ['warn', 'Dense input: every override cell is stored.', 'At 1,284 employees, 9 forecast months and 2 versions that is up to 23K stored cells.', 'Watch performance']],
            steps: [
              { kind: 'create', title: 'Create COMP_Salary_Override', narr: 'An input metric by employee, month and version where planners type the new monthly salary.',
                create: { id: 'n_sal_ovr', name: 'COMP_Salary_Override', type: 'metric', folder: 'comp', dims: ['Employee', 'Month', 'Version'], input: true, dt: 'Number · $', desc: 'Planner-entered monthly salary, where it differs from base.' },
                vs: [['+', 'Any change for any person in any month.'], ['−', 'Three dimensions of input: the biggest input metric in the model.']],
                tools: [{ n: 'create_metric', a: 'COMP_Salary_Override · input, Employee × Month × Version' }], skills: ['creating-metrics-and-tables'] },
              { kind: 'edit', title: 'Use the override in COMP_Salary_Monthly', target: 'm_salary', addDeps: ['n_sal_ovr'], narr: 'Where an override is entered it wins, otherwise salary is base pay as today.',
                after: "IF(HC_Active_Flag,\n   IFDEFINED(COMP_Salary_Override,\n             COMP_Salary_Override,\n             COMP_Base_Salary / 12))",
                vs: [['+', 'Benefits and tax still follow salary, so loaded cost is right where overrides are entered.'], ['−', 'No rule: the model cannot say why a number changed.']],
                tools: [{ n: 'validate_formula', a: 'COMP_Salary_Monthly, proposed formula' }, { n: 'bulk_update_metrics', a: 'COMP_Salary_Monthly · formula' }], skills: ['writing-pigment-formulas'] },
              { kind: 'manual', title: 'Planners enter the new salaries', focus: ['n_sal_ovr'], narr: 'This step is FP&A’s. Every employee who gets a raise needs a value in every forecast month from April.',
                text: 'Enter a monthly salary for each person and month that changes. Copy forward across months.', owner: 'FP&A · about 2 days',
                vs: [['−', 'Two days of typing versus one rate per job level on the recommended path.']] },
              S[5],
              { kind: 'verify', title: 'Check the forecast moved and actuals didn’t', focus: ['m_wfcost'], narr: 'The check only shows what planners entered.',
                result: 'Depends on what was typed. With the same raises entered: Q3 Forecast +$412K. Actual months: no change.',
                tools: [{ n: 'fetch_metric_data', a: 'RPT_Workforce_Cost by Version, Month' }], skills: ['analyzing-pigment-data'] },
              { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'One big input metric and a one-line formula edit. The work moves from the model to the planners.' }
            ] }
        ]
      };
    },

    /* ---------------- Attrition fix ---------------- */
    attrition: function (base) {
      var S = base.steps;
      return {
        at: 3, focus: ['m_attrition'], criteria: CRIT,
        question: 'Where should actual months stop counting attrition?',
        because: 'The bug is in HC_Attrition, and five blocks read it: backfills, ending headcount, the headcount bridge, attrition vs plan and the risk scan. Fixing it at the source corrects all five in every version.',
        options: [
          { id: 'source', label: 'Fix HC_Attrition', rec: true,
            pitch: 'Wrap HC_Attrition in the switchover test so actual months are blank.',
            scores: { speed: 4, perf: 5, audit: 4, flex: 4, acc: 5 },
            pros: ['Fixes every block that reads attrition, in every version', 'Blank actual months also make the metric sparser'],
            cons: ['Touches a block five others read, so the downstream check matters'] },
          { id: 'ending', label: 'Patch ending headcount',
            pitch: 'Leave attrition alone and read the roster count for actual months in HC_Ending_Headcount.',
            scores: { speed: 4, perf: 4, audit: 3, flex: 3, acc: 2 },
            pros: ['Ending headcount ties to Workday by construction'],
            cons: ['Backfills, the headcount bridge and attrition vs plan are still wrong in actual months', 'The bridge no longer foots: opening + hires − leavers ≠ closing'],
            summary: 'HC_Ending_Headcount reads the roster count up to the switchover and the roll-forward after it. HC_Attrition is unchanged.',
            tokens: { input: 128000, cached: 94000, output: 5600 },
            risks: [['warn', 'HIRE_Backfills still plans 14 replacements for leavers who already left.', 'Those phantom backfills raise forecast hiring cost by about $1.1M a year.', 'Not fixed'], ['warn', 'Headcount Bridge stops footing in actual months.', 'Leavers are still counted, but closing headcount ignores them.', 'Not fixed']],
            steps: [
              { kind: 'edit', title: 'Read the roster for actual months', target: 'm_ending', addDeps: ['m_switch'], narr: 'Up to the switchover, ending headcount is the roster count. After it, the roll-forward as today.',
                after: "IF(Month.'Start Date' <= SET_Switchover_Month,\n   HC_Existing_HC,\n   HC_Existing_HC\n   + CUMULATE(HIRE_New_Hires[REMOVE: 'Job Level'] + HIRE_Backfills\n              - HC_Attrition, Month))",
                vs: [['+', 'Ending headcount matches Workday in actual months whatever attrition says.'], ['−', 'HC_Attrition still has 14.2 phantom leavers, and HIRE_Backfills replaces them.']],
                tools: [{ n: 'validate_formula', a: 'HC_Ending_Headcount, proposed formula' }, { n: 'bulk_update_metrics', a: 'HC_Ending_Headcount · formula' }], skills: ['writing-pigment-formulas', 'building-versions-and-planning-cycles'] },
              { kind: 'impact', title: 'Recalculate downstream', from: 'm_ending', narr: 'Cost per head, average headcount and the boards move. Backfills and the bridge do not.' },
              { kind: 'verify', title: 'Confirm it ties to Workday', focus: ['m_ending', 'm_backfills'], narr: 'The same query as before, plus a look at backfills.',
                result: 'Oct 26, Actual: 1,284, matching Workday. HIRE_Backfills, Q3 Forecast: still 14 extra hires (≈ $1.1M a year).',
                vs: [['−', 'The visible number is fixed, the cause is not.']],
                tools: [{ n: 'fetch_metric_data', a: 'HC_Ending_Headcount · Version: Actual' }, { n: 'fetch_metric_data', a: 'HIRE_Backfills · Q3 Forecast' }], skills: ['analyzing-pigment-data'] }
            ] },
          { id: 'rate', label: 'Zero the rate for actuals',
            pitch: 'No formula change: set ASM_Attrition_Rate to 0 for the Actual version.',
            scores: { speed: 5, perf: 5, audit: 2, flex: 1, acc: 2 },
            pros: ['Two minutes, no formula touched'],
            cons: ['Forecast versions still double count their actual months (Jan–Jun in Q3 Forecast)', 'Breaks silently the next time someone enters a rate for Actual'],
            summary: 'Sets ASM_Attrition_Rate to 0 for the Actual version on the Assumptions board. Nothing else changes.',
            tokens: { input: 84000, cached: 63000, output: 2400 },
            risks: [['warn', 'Q3 Forecast still counts attrition in Jan–Jun 26, which are actual months in that version.', 'Q3 Forecast ending headcount stays about 9 heads low.', 'Not fixed'], ['warn', 'A data fix with no guard.', 'Anyone who types a rate for Actual brings the bug back.', 'Fragile']],
            steps: [
              { kind: 'edit', title: 'Set the Actual rate to zero', target: 'm_attr', focus: ['m_attr', 'b_assump'], narr: 'A data change on the Assumptions board, not a formula change.',
                text: 'ASM_Attrition_Rate, Version Actual: 0% for every department. Forecast versions keep their rates.',
                vs: [['+', 'Fastest possible fix, nothing to review in a formula.'], ['−', 'Only the Actual version: forecast versions keep the bug in their actual months.']],
                tools: [{ n: 'set_metric_input', a: 'ASM_Attrition_Rate · Version: Actual → 0%' }], skills: ['building-versions-and-planning-cycles'] },
              { kind: 'impact', title: 'Recalculate downstream', from: 'm_attr', narr: 'Attrition and everything after it recalculates, for the Actual version only.' },
              { kind: 'verify', title: 'Confirm it ties to Workday', focus: ['m_ending'], narr: 'Actual ties. Claude also checks the forecast version.',
                result: 'Oct 26, Actual: 1,284, matching Workday. Q3 Forecast, Jun 26: still 9 heads below the roster.',
                vs: [['−', 'Half fixed: the forecast version is still wrong.']],
                tools: [{ n: 'fetch_metric_data', a: 'HC_Ending_Headcount · Actual, Q3 Forecast' }], skills: ['analyzing-pigment-data'] }
            ] }
        ]
      };
    },

    /* ---------------- Contractor cost ---------------- */
    contractors: function (base) {
      var S = base.steps;
      return {
        at: 1, focus: ['m_wfcost'], criteria: CRIT,
        question: 'How much contractor model should we build?',
        because: 'You asked for invoices, planning by vendor and reporting. Only the full module does all three, and it follows the actual/forecast switchover pattern the rest of the model already uses.',
        options: [
          { id: 'full', label: 'Full module', rec: true,
            pitch: 'Vendor list, NetSuite invoices, actual and planned spend, rolled into workforce cost.',
            scores: { speed: 2, perf: 4, audit: 5, flex: 5, acc: 5 },
            pros: ['Actuals from invoices, plans by vendor, variance between them', 'Same switchover pattern as the rest of the model'],
            cons: ['Needs a Pigment admin for the NetSuite mapping', 'Biggest build: 11 steps'] },
          { id: 'lite', label: 'Plan only, by department',
            pitch: 'One input metric by department, added to workforce cost after the switchover.',
            scores: { speed: 5, perf: 5, audit: 3, flex: 2, acc: 2 },
            pros: ['About an hour, no integration, no admin', 'Easy to grow into the full module later'],
            cons: ['No actuals, so no variance against what was really spent', 'No vendor detail'],
            summary: 'CTR_Planned_Spend, an input by Department, Location, Month and Version, is added to RPT_Workforce_Cost after the switchover month. No lists, no invoices.',
            tokens: { input: 142000, cached: 108000, output: 6900 },
            risks: [['warn', 'Actual months still leave contractors out.', 'Workforce cost actuals stay understated by about $380K a month.', 'Your call · scope'], ['ok', 'Nothing moves until budget owners enter spend.', 'The input starts empty.', 'Not a problem']],
            steps: [
              { kind: 'create', title: 'Create CTR_Planned_Spend', narr: 'An input metric where budget owners plan contractor spend by department.',
                create: { id: 'n_ctr_lite', name: 'CTR_Planned_Spend', type: 'metric', folder: 'set', dims: ['Department', 'Location', 'Month', 'Version'], input: true, dt: 'Number · $', desc: 'Planned contractor spend by department.' },
                vs: [['+', 'Four dimensions, no Vendor: small and quick to fill.'], ['−', 'Planners cannot see or plan by vendor.']],
                tools: [{ n: 'create_metric', a: 'CTR_Planned_Spend · input' }, { n: 'bulk_update_metrics', a: 'format: Currency, $K' }], skills: ['creating-metrics-and-tables'] },
              { kind: 'edit', title: 'Add planned spend to RPT_Workforce_Cost', target: 'm_wfcost', addDeps: ['n_ctr_lite'], narr: 'Contractors join workforce cost in forecast months only.',
                after: "IF(Month.'Start Date' <= SET_Switchover_Month,\n   COMP_Actual_Total,\n   COMP_Employee_Cost[BY SUM: Employee.Department, Employee.Location]\n     + HIRE_New_Hire_Cost + HIRE_Recruiting_Cost[ADD: Location]\n     + CTR_Planned_Spend)",
                vs: [['−', 'Actual months have no contractor line, so actual vs plan jumps at the switchover.']],
                tools: [{ n: 'validate_formula', a: 'RPT_Workforce_Cost, proposed formula' }, { n: 'bulk_update_metrics', a: 'RPT_Workforce_Cost · formula' }], skills: ['writing-pigment-formulas'] },
              { kind: 'lens', title: 'See where contractors appear', target: 'm_wfcost', narr: 'Formula Lens replays workforce cost for two departments: forecast months gain the planned spend, actual months do not.',
                lens: { rowDim: 'Department', rows: ['Engineering', 'Sales'], cols: MONTHS, fmt: '$K',
                  before: [[1420, 1431, 1440, 1452, 1458, 1466], [610, 612, 618, 622, 625, 630]],
                  after: [[1420, 1431, 1440, 1532, 1538, 1546], [610, 612, 618, 637, 640, 645]],
                  mark: { col: 3, label: 'Switchover · forecast from Apr 26' },
                  explain: 'Apr 26, Engineering: 1,452 + 80 planned contractor spend = 1,532. Jan–Mar: no contractor line.' },
                vs: [['−', 'Jan–Mar actuals still leave contractors out.']] },
              { kind: 'impact', title: 'Recalculate downstream', from: 'm_wfcost', narr: 'Cost per head, variance, the summary table, the overview board and the FP&A Hub recalculate.' },
              { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'One input in Settings and one edit in Reporting.' }
            ] },
          { id: 'asemp', label: 'Contractors as employees',
            pitch: 'Load contingent workers from Workday into Employee and reuse the comp logic.',
            scores: { speed: 3, perf: 3, audit: 3, flex: 3, acc: 2 },
            pros: ['Reuses every comp and headcount formula', 'One list of people for HR and Finance'],
            cons: ['Headcount and cost per head now include contractors', 'Benefits and payroll tax rates must be switched off for them, formula by formula'],
            summary: 'Workday sends contingent workers into the Employee list with Employment Type = Contractor. Benefits and payroll tax skip them. Everything else treats them as staff.',
            tokens: { input: 266000, cached: 205000, output: 15200 },
            risks: [['warn', 'HC_Ending_Headcount rises by about 210 contractors.', 'The Sales Capacity app reads ending headcount and would count contractors as quota-carrying reps.', 'Needs a filter'], ['stop', 'Needs a Workday admin to add contingent workers to the feed.', 'Claude cannot change the Workday export.', 'Needs an admin']],
            steps: [
              { kind: 'discover', title: 'Check how Employment Type is used', focus: ['d_emptype', 'd_employee'], narr: 'Contractors would ride on the existing Employment Type list.', finding: 'Employment Type has Full time and Part time. No formula filters on it yet.',
                tools: [{ n: 'get_list_items', a: 'Employment Type' }, { n: 'get_list_dependencies', a: 'Employment Type' }], skills: ['creating-dimensions-and-hierarchies'],
                vs: [['+', 'No new lists: contractors reuse Employee.']] },
              { kind: 'manual', title: 'Add contingent workers to the Workday feed', focus: ['s_workday', 'w_workers'], narr: 'This step is a Workday admin’s.', text: 'Include contingent workers in the WORKERS export with worker type = Contractor.', owner: 'Workday admin · about 1 hour' },
              { kind: 'edit', title: 'Skip benefits for contractors', target: 'm_benefits', addDeps: ['d_emptype'], narr: 'Contractors get no benefits, so the rate is switched off for them.',
                after: "IF(Employee.'Employment Type' <> \"Contractor\",\n   COMP_Salary_Monthly * ASM_Benefits_Rate[BY: Employee.Location])",
                vs: [['−', 'One of several guards: payroll tax, bonus and 401k need the same edit.']],
                tools: [{ n: 'validate_formula', a: 'COMP_Benefits, proposed formula' }, { n: 'bulk_update_metrics', a: 'COMP_Benefits · formula' }], skills: ['writing-pigment-formulas'] },
              { kind: 'edit', title: 'Skip payroll tax for contractors', target: 'm_tax', addDeps: ['d_emptype'], narr: 'The same guard on payroll tax.',
                after: "IF(Employee.'Employment Type' <> \"Contractor\",\n   COMP_Salary_Monthly * ASM_Payroll_Tax_Rate[BY: Employee.Location])",
                tools: [{ n: 'bulk_update_metrics', a: 'COMP_Payroll_Tax · formula' }], skills: ['writing-pigment-formulas'] },
              { kind: 'impact', title: 'Recalculate downstream', from: 'm_benefits', narr: 'Employee cost, workforce cost, headcount and every board recalculate.' },
              { kind: 'verify', title: 'Check headcount and cost', focus: ['m_ending', 'm_cph'], narr: 'Claude checks what moved besides cost.',
                result: 'RPT_Workforce_Cost +$4.6M a year. HC_Ending_Headcount +210. RPT_Cost_per_Head −9%.',
                vs: [['−', 'Cost per head falls because contractors are counted as heads, which misleads every per-head metric.']],
                tools: [{ n: 'fetch_metric_data', a: 'HC_Ending_Headcount, RPT_Cost_per_Head · Q3 Forecast' }], skills: ['analyzing-pigment-data'] },
              { kind: 'summary', title: 'What changes, at module level', level: 2, narr: 'No new blocks, two guarded formulas and a bigger Employee list. Headcount now means people, not staff.' }
            ] }
        ]
      };
    }
  };

  /* Formula Lens replays for the recommended paths, inserted right after the step they explain. */
  window.BF_LENS = {
    merit: { after: 'Apply the uplift in COMP_Salary_Monthly', step: { kind: 'lens', title: 'See the uplift in Formula Lens', target: 'm_salary',
      narr: 'Formula Lens replays COMP_Salary_Monthly on three sample employees in Q3 Forecast. Nothing changes until April, then each job level gets its own rate.',
      lens: { rowDim: 'Employee', rows: ['E-0915 · L3', 'E-0877 · L5', 'E-0721 · L7'], cols: MONTHS, fmt: '$',
        before: [row(8000), row(11000), row(15000)],
        after: [stepUp(8000, 0.04, 3), stepUp(11000, 0.035, 3), stepUp(15000, 0.03, 3)],
        mark: { col: 3, label: 'SET_Merit_Month = Apr 26' },
        explain: 'Apr 26, E-0915 (L3): 8,000 × (1 + 4.0%) = 8,320. Jan–Mar are before the merit month, so they stay 8,000.' },
      why: [['+', 'COMP_Benefits reads 8,320 from April too, so benefits, tax, bonus and 401k all include the raise.']] } },
    attrition: { after: 'Limit attrition to forecast months', step: { kind: 'lens', title: 'See actual months go blank', target: 'm_attrition',
      narr: 'Formula Lens replays HC_Attrition for two departments. Up to the switchover the cells go blank, because those leavers are already off the roster.',
      lens: { rowDim: 'Department', rows: ['Engineering', 'Sales'], cols: MONTHS, fmt: '0.0',
        before: [[1.6, 1.6, 1.7, 1.7, 1.7, 1.8], [0.9, 0.9, 0.9, 1.0, 1.0, 1.0]],
        after: [[null, null, null, 1.7, 1.7, 1.8], [null, null, null, 1.0, 1.0, 1.0]],
        mark: { col: 3, label: 'SET_Switchover_Month = Mar 26' },
        explain: 'Jan 26, Engineering: was 1.6 leavers on top of the roster’s own drop. Now blank. Apr onward: 420 heads × 4.9% ÷ 12 = 1.7.' },
      why: [['+', 'HIRE_Backfills reads these cells, so phantom backfills disappear in the same edit.']] } },
    contractors: { after: 'Create CTR_Contractor_Cost', step: { kind: 'lens', title: 'See actual and planned spend meet', target: 'n_ctr_cost',
      narr: 'Formula Lens replays CTR_Contractor_Cost for two departments: invoices up to the switchover, planned spend after it.',
      lens: { rowDim: 'Department', rows: ['Engineering', 'Sales'], cols: MONTHS, fmt: '$K',
        before: [row(null), row(null)],
        after: [[74, 81, 77, 80, 80, 85], [14, 16, 15, 15, 15, 15]],
        mark: { col: 3, label: 'Switchover · forecast from Apr 26' },
        explain: 'Jan 26, Engineering: 74 from 6 NetSuite invoices. Apr 26: 80 typed by the budget owner in CTR_Planned_Spend.' },
      why: [['+', 'Actual months are real invoices, so actual vs plan works from day one.']] } }
  };
})();
