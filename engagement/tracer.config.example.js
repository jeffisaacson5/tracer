/* The settings of one Tracer copy. One copy serves one client.
   Ask Claude Code to "set up this Tracer copy" and it fills this in with you (see SETUP.md).
   As shipped it is valid and shows only the built-in samples. */
window.TRACER_CONFIG = {
  schema: 1,

  /* client: the display name or a codename. Everyone the copy is shared with can read it. */
  engagement: { id: 'new-copy', name: 'New Tracer copy', client: null, owner: '', note: '' },

  pigment: {
    workspace: null,
    connector: 'Pigment',              /* must match the connector's name in claude.ai exactly. Each Pigment workspace needs its own connector */
    apps: { dev: { name: null, id: null }, prod: { name: null, id: null } }
  },

  /* The models in the switcher, in this order, before the samples. Each needs an id, a name, and one place to read from:
       pigment: '<application id>'            read live, through each viewer's own Pigment connection
       file: 'engagement/<name>.tracer.json'  saved in this copy; everyone who can open the copy can read it
     For example:
       { id: 'planning-dev', name: 'Planning (Dev)', tag: 'Dev', note: 'Where changes are built', pigment: '<application id>' },
       { id: 'planning', name: 'Planning', tag: 'Prod', note: 'What the business uses', pigment: '<application id>' } */
  models: [],
  defaultModel: 'workforce',           /* shown on first open: a sample id or a file model. Live models load when picked */

  /* tools this copy hides. The list below holds the pages this copy leaves out */
  tabs: { off: ['harness', 'plugin', 'surfaces', 'coach', 'costs', 'portfolio', 'frame-size', 'frame-matrix', 'pigment-frames', 'atlas-explainer', 'starter-kit', 'compare-tabs'] },
  data: {},                            /* for example atlas: 'engagement/atlas-data.js' */
  blueline: { models: [] },

  /* client names, people and app names: tools/strip_check.py makes sure they appear only in this folder */
  privateTerms: []
};
