/* Tracer config loader (core). The only place core code learns about the engagement.
   Load order in a page:  <script src="../engagement/tracer.config.js"></script>
                          <script src="../shared/tracer-config.js"></script>
   Then: TracerConfig.url('samples/x.json') -> absolute URL from Tracer's root
         TracerConfig.data('atlas')         -> URL of the engagement's file, or the sample's, or null
         TracerConfig.script('beliefs')     -> writes a <script> for that data (call while the page is parsing) */
(function () {
  var me = document.currentScript;
  var ROOT = new URL('..', me ? me.src : location.href).href;
  var C = window.TRACER_CONFIG || { schema: 1, engagement: { id: 'none', name: 'No engagement' }, data: {} };
  /* built-in samples: part of core, fictional, safe to share */
  var SAMPLES = {
    beliefs: 'samples/beliefs-data.js',
    decision: 'samples/decision-data.js',
    formulaStats: 'samples/formula-stats-data.js',
    modelPerformance: 'samples/model-performance-data.js',
    workshop: 'samples/workshop-data.js',
    clips: 'samples/clips-data.js',
    ripple: null,
    atlas: null,
    pigmentFrames: null,
    usage: null
  };
  var BLUELINE_SAMPLES = [
    { id: 'lumina', n: 'Lumina Revenue Outlook (sample)', file: 'samples/blueline-models/lumina.json' },
    { id: 'lumina_dbt', n: 'Lumina with its dbt warehouse (sample)', file: 'samples/blueline-models/lumina_dbt.json', layers: 'samples/blueline-models/lumina.json' },
    { id: 'jaffle', n: 'Jaffle Shop (dbt Labs demo)', file: 'samples/blueline-models/jaffle.json' }
  ];
  /* the models the switcher always offers, after the engagement's own. builtin: Blockflow, Build Studio and Spec to
     build hold a richer hand-built copy of it, and use that copy. */
  var MODEL_SAMPLES = [
    { id: 'workforce', name: 'Workforce Planning', tag: 'Sample', note: 'Headcount, pay and attrition, with build plans', stats: 'workforce', builtin: true },
    { id: 'lumina', name: 'Lumina Revenue Outlook', tag: 'Sample', note: 'Bookings to a revenue forecast', drawing: 'samples/blueline-models/lumina.json', blueline: 'lumina', stats: 'lumina', performance: true }
  ];
  function url(p) { return p == null ? null : new URL(p, ROOT).href; }
  function dataPath(key) { var d = C.data || {}; return Object.prototype.hasOwnProperty.call(d, key) ? d[key] : SAMPLES[key]; }
  window.TracerConfig = {
    root: ROOT,
    config: C,
    engagement: C.engagement || {},
    pigment: C.pigment || {},
    /* the display name of this client's Pigment connector in claude.ai; each Pigment workspace needs its own */
    connector: String((C.pigment && C.pigment.connector) || 'Pigment'),
    url: url,
    data: function (key) { return url(dataPath(key)); },
    isSample: function (key) { return dataPath(key) === SAMPLES[key]; },
    script: function (key) { var u = url(dataPath(key)); if (u) document.write('<script src="' + u + '"><\/script>'); },
    tabOn: function (id) { return !((C.tabs && C.tabs.off) || []).includes(id); },
    bluelineModels: function () {
      var own = ((C.blueline && C.blueline.models) || []).map(function (m) { return Object.assign({}, m); });
      return own.concat(BLUELINE_SAMPLES.map(function (m) { return Object.assign({}, m); }))
        .map(function (m) { m.file = url(m.file); if (m.layers) m.layers = url(m.layers); return m; });
    },
    /* every model this copy can show: see "models" in engagement/tracer.config.example.js for the fields */
    models: function () {
      var own = (C.models || []).filter(function (m) { return m && m.id && m.name; }).map(function (m) { return Object.assign({}, m, { group: 'client' }); });
      var ids = own.map(function (m) { return m.id; });
      return own.concat(MODEL_SAMPLES.filter(function (m) { return ids.indexOf(m.id) < 0; }).map(function (m) { return Object.assign({}, m, { group: 'sample' }); }));
    },
    samples: { trends: url('samples/blueline-models/lumina-trends.json') }
  };
})();
