/* Model performance: built-in sample. A read-only snapshot of the Lumina sample model's metadata
   (block names, folders, dimensions, formulas, aggregators, roles), taken 13 Dec 2026. No cell values. */
window.MP_SAMPLE = (function () {
  var C = '/3. Calculations', S = '/0. Settings';
  var PCM = ['Product', 'Country', 'Channel', 'Month'], PCMo = ['Product', 'Country', 'Month'];
  /* [name, folder, type, dims, formula, aggTime, aggOther, onBoard, input, percentFormat, cardinality] */
  var M = [
    ['AVB Variance USD', C, 'Decimal', PCMo, "'AVB Actual Net Revenue USD' - 'AVB Budget Net Revenue USD'", 'Sum', 'Sum', 0, 'Formula', 0, 6597],
    ['BUD FX Rate', C, 'Decimal', ['Currency', 'Month'], "'Sales Budget'.'Budget FX Rate'[BY AVG: 'Sales Budget'.Currency, 'Sales Budget'.Month]", 'Avg', 'Avg', 0, 'Formula', 0, null],
    ['ACT Channel Share Pct', C, 'Decimal', ['Channel', 'Month'], "'ACT Net Revenue USD by Channel' / 'ACT Total Net Revenue USD'", 'Avg', 'Sum', 1, 'Formula', 1, null],
    ['BUD Units', C, 'Integer', PCMo, "// Add up budget units\n'Sales Budget'.'Budget Units'[BY SUM: 'Sales Budget'.Product, 'Sales Budget'.Country, 'Sales Budget'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 8949],
    ['FX Impact USD', C, 'Decimal', ['Country', 'Month'], "// Reported USD revenue minus constant-currency USD revenue\nIFDEFINED('ACT Net Revenue USD at Budget FX', 'ACT Net Revenue USD by Country' - 'ACT Net Revenue USD at Budget FX')", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['ACT Net Revenue USD by Channel', C, 'Decimal', ['Channel', 'Month'], "'ACT Net Revenue USD'[REMOVE SUM: Product, Country]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['SET Budget Version', S, 'Dimension', [], '', '', '', 0, 'ManualInput', 0, null],
    ['AVB Variance Pct', C, 'Decimal', PCMo, "'AVB Variance USD' / 'AVB Budget Net Revenue USD'", 'Avg', 'Avg', 0, 'Formula', 1, 6597],
    ['BUD Net Revenue LC', C, 'Decimal', PCMo, "// Add up budget revenue in local currency\n'Sales Budget'.'Budget Net Revenue LC'[BY SUM: 'Sales Budget'.Product, 'Sales Budget'.Country, 'Sales Budget'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 8949],
    ['ACT Discount USD', C, 'Decimal', PCM, "'ACT Gross Revenue USD' - 'ACT Net Revenue USD'", 'Sum', 'Sum', 0, 'Formula', 0, 27135],
    ['ACT Net Revenue USD by Product', C, 'Decimal', ['Product', 'Month'], "'ACT Net Revenue USD'[REMOVE SUM: Country, Channel]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['ACT Net Revenue USD by Country', C, 'Decimal', ['Country', 'Month'], "'ACT Net Revenue USD'[REMOVE SUM: Product, Channel]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['SET Budget Start Month', S, 'Dimension', [], '', '', '', 0, 'ManualInput', 0, null],
    ['ACT Net Revenue USD', C, 'Decimal', PCM, "// Add up net revenue in US dollars from every sale\n'Sales Actuals'.'Net Revenue USD'[BY SUM: 'Sales Actuals'.Product, 'Sales Actuals'.Country, 'Sales Actuals'.Channel, 'Sales Actuals'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 27135],
    ['ACT Net Revenue LC by Country', C, 'Decimal', ['Country', 'Month'], "'ACT Net Revenue LC'[REMOVE SUM: Product, Channel]", 'Sum', 'Blank', 0, 'Formula', 0, null],
    ['ACT Net Revenue USD at Budget FX', C, 'Decimal', ['Country', 'Month'], "// Local-currency actuals divided by the country's budget rate\n'ACT Net Revenue LC by Country' / 'BUD FX Rate'[BY CONSTANT: Country.Currency]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['SET Is Comparison Month', S, 'Boolean', ['Month'], "// TRUE between the budget start month and the last actual month\nIF(Month.'Start Date' >= 'SET Budget Start Month'.'Start Date' AND Month.'Start Date' <= 'SET Last Actual Month'.'Start Date', TRUE, BLANK)", 'Any', 'Any', 0, 'Formula', 0, null],
    ['SET Frame Config', S, 'Text', ['Frame Setting'], '', 'First', 'First', 0, 'ManualInput', 0, null],
    ['Successor Net Revenue USD', C, 'Decimal', ['Product', 'Month'], "// Move each new generation's revenue onto the product it replaces\n'ACT Net Revenue USD by Product'[BY SUM: Product.Replaces]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['SET Last Actual Month', S, 'Dimension', [], '', '', '', 0, 'ManualInput', 0, null],
    ['SET Actual Version', S, 'Dimension', [], '', '', '', 0, 'ManualInput', 0, null],
    ['AVB Actual Net Revenue USD', C, 'Decimal', PCMo, "'ACT Net Revenue USD'[REMOVE SUM: Channel][FILTER: 'SET Is Comparison Month']", 'Sum', 'Sum', 0, 'Formula', 0, 6597],
    ['ACT Units', C, 'Integer', PCM, "// Add up units from every sale\n'Sales Actuals'.Units[BY SUM: 'Sales Actuals'.Product, 'Sales Actuals'.Country, 'Sales Actuals'.Channel, 'Sales Actuals'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 27135],
    ['Units by Version', C, 'Integer', ['Version', 'Product', 'Country', 'Month'], "// Actual units on the Actual version, budget units on the Budget version\n'ACT Units'[REMOVE SUM: Channel][BY SUM: -> 'SET Actual Version'] + 'BUD Units'[BY SUM: -> 'SET Budget Version']", 'Sum', 'Sum', 0, 'Formula', 0, 18138],
    ['Product Age Months', C, 'Integer', ['Product', 'Month'], "// Months between the launch date and the start of the month\nIFDEFINED('ACT Net Revenue USD by Product', MONTHDIF(Product.'Launch Date'[ADD: Month], Month.'Start Date'[ADD: Product]))", 'Max', 'Max', 0, 'Formula', 0, null],
    ['ACT Total Net Revenue USD', C, 'Decimal', ['Month'], "'ACT Net Revenue USD'[REMOVE SUM: Product, Country, Channel]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['ACT Net Revenue USD by Product Age', C, 'Decimal', ['Product', 'Months Since Launch'], "'ACT Net Revenue USD by Product'[BY SUM: Month -> 'Product Age Map']", 'Sum', 'Sum', 1, 'Formula', 0, null],
    ['ACT Units by Product Age', C, 'Integer', ['Product', 'Months Since Launch'], "'ACT Units by Product'[BY SUM: Month -> 'Product Age Map']", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['ACT Units by Product', C, 'Integer', ['Product', 'Month'], "'ACT Units'[REMOVE SUM: Country, Channel]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['Net Revenue USD by Version', C, 'Decimal', ['Version', 'Product', 'Country', 'Month'], "// Actuals on the Actual version, the budget on the Budget version\n'ACT Net Revenue USD'[REMOVE SUM: Channel][BY SUM: -> 'SET Actual Version'] + 'BUD Net Revenue USD'[BY SUM: -> 'SET Budget Version']", 'Sum', 'Sum', 1, 'Formula', 0, 18138],
    ['Predecessor Net Revenue USD', C, 'Decimal', ['Product', 'Month'], "// Read the revenue of the product named in Replaces\n'ACT Net Revenue USD by Product'[SELECT: Product.Replaces]", 'Sum', 'Sum', 0, 'Formula', 0, null],
    ['Product Age Map', C, 'Dimension', ['Product', 'Month'], "ITEM('Product Age Months', 'Months Since Launch'.Months)", 'First', 'First', 0, 'Formula', 0, null],
    ['BUD Net Revenue USD', C, 'Decimal', PCMo, "// Add up budget revenue in US dollars\n'Sales Budget'.'Budget Net Revenue USD'[BY SUM: 'Sales Budget'.Product, 'Sales Budget'.Country, 'Sales Budget'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 8949],
    ['ACT Gross Revenue USD', C, 'Decimal', PCM, "// Add up gross revenue in US dollars from every sale\n'Sales Actuals'.'Gross Revenue USD'[BY SUM: 'Sales Actuals'.Product, 'Sales Actuals'.Country, 'Sales Actuals'.Channel, 'Sales Actuals'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 27135],
    ['ACT Net Revenue LC', C, 'Decimal', PCM, "// Add up net revenue in local currency from every sale\n'Sales Actuals'.'Net Revenue LC'[BY SUM: 'Sales Actuals'.Product, 'Sales Actuals'.Country, 'Sales Actuals'.Channel, 'Sales Actuals'.Month]", 'Sum', 'Sum', 0, 'Formula', 0, 27135],
    ['ACT FX Rate', C, 'Decimal', ['Currency', 'Month'], "'Sales Actuals'.'FX Rate'[BY AVG: 'Sales Actuals'.Currency, 'Sales Actuals'.Month]", 'Avg', 'Avg', 0, 'Formula', 0, null],
    ['AVB Budget Net Revenue USD', C, 'Decimal', PCMo, "'BUD Net Revenue USD'[FILTER: 'SET Is Comparison Month']", 'Sum', 'Sum', 0, 'Formula', 0, 6597],
    ['Revenue Flow USD', C, 'Decimal', ['Factory Country', 'Region', 'Channel', 'Category', 'Month'], "// Re-cut revenue: products by factory country and category, countries by region\n'ACT Net Revenue USD'[BY SUM: Product.'Factory Country', Country.Region, Product.Category]", 'Sum', 'Sum', 1, 'Formula', 0, null],
    ['Users roles', '/Security', 'Dimension', ['User'], '', '', '', 0, 'ManualInput', 0, null],
    ['ACT Discount Pct', C, 'Decimal', PCM, "'ACT Discount USD' / 'ACT Gross Revenue USD'", 'Avg', 'Avg', 0, 'Formula', 1, 27135]
  ];
  var dims = ['Channel', 'Version', 'Currency', 'Role', 'Region', 'Price Tier', 'Campaign', 'Month', 'Frame Setting', 'Category', 'Year', 'Product Range', 'Country', 'Quarter', 'Product', 'Quarter of Year', 'Month of Year', 'Frame Change Requests', 'Market Tier', 'Months Since Launch', 'Factory Country'];
  var R = function (n, admin, p) { return { name: n, admin: admin, perms: p }; };
  return {
    source: 'sample',
    app: 'Lumina sample model',
    asOf: '13 Dec 2026',
    metrics: M.map(function (r) {
      return { name: r[0], folder: r[1], type: r[2], dims: r[3], formula: r[4], aggT: r[5], aggO: r[6], onBoard: !!r[7], input: r[8], pct: !!r[9], card: r[10], desc: true, inError: false, override: false, everyone: false };
    }),
    lists: dims.map(function (n) { return { name: n, kind: 'Dimension' }; }).concat([{ name: 'Sales Actuals', kind: 'TransactionList' }, { name: 'Sales Budget', kind: 'TransactionList' }]),
    issues: [],
    timed: [],
    timedChecked: true,
    roles: [
      R('Admin', true, []),
      R('Reader', false, ['OpenApplication', 'UseAiAgents', 'ReadYesByDefault', 'WriteNever']),
      R('Designer', false, ['OpenApplication', 'CloneData', 'UseAiAgents', 'RunImport', 'ConfigureView', 'ScheduleImport', 'ConfigureFolder', 'OpenBlock', 'ReadYesByDefault', 'WriteYesByDefault']),
      R('Modeler', false, ['ConfigureCalendar', 'OpenApplication', 'OpenFormulaPlayground', 'ConfigureAutomations', 'UseAiAnalysis', 'CloneData', 'ConfigureAiAgents', 'UseAiAgents', 'ConfigureImport', 'RunImport', 'ConfigureBlock', 'ConfigureView', 'ScheduleImport', 'ConfigureFolder', 'OpenBlock', 'AddListItem', 'RemoveListItem', 'ReorderListItem', 'ReadYesByDefault', 'WriteYesByDefault']),
      R('Contributor', false, ['OpenApplication', 'CloneData', 'UseAiAgents', 'RunImport', 'ScheduleImport', 'OpenBlock', 'ReadYesByDefault', 'WriteYesByDefault'])
    ]
  };
})();
