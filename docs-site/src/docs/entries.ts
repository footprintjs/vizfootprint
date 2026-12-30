/** Every entry listed on the install page is imported by the site checks. */
export interface Entry {
  readonly from: string;
  readonly what: string;
}

export const LAYERS: readonly Entry[] = [
  { from: 'vizfootprint', what: 'The session, the steps, the links and the agent’s tools. No React.' },
  { from: 'vizfootprint/ui', what: 'React charts, the time bar, notes and the arrow.' },
  { from: 'vizfootprint/studio/workspace', what: 'Independent dashboard sheets and split panes.' },
  { from: 'vizfootprint/studio/report', what: 'Interactive reports with text linked to chart marks.' },
  { from: 'vizfootprint/vega-lite', what: 'Draws a single-view Vega-Lite spec inside a dashboard.' },
];

export const ENTRIES: readonly Entry[] = [
  { from: 'vizfootprint/session', what: 'The session itself, its paths and saved pictures.' },
  { from: 'vizfootprint/record', what: 'One path of a session as a Foottrace record, to walk back from an answer. Experimental.' },
  { from: 'vizfootprint/agent', what: 'Same tools as vizfootprint. For chart context alone use vizfootprint/ui/binding.' },
  { from: 'vizfootprint/mcp', what: 'The same tools over the Model Context Protocol.' },
  { from: 'vizfootprint/action-list', what: 'The charts in the one list of actions of your page. Experimental.' },
  { from: 'vizfootprint/data', what: 'Filters, groups and exact measures, in memory or in DuckDB.' },
  { from: 'vizfootprint/analysis', what: 'The layouts of a network, and what an analysis answers.' },
  { from: 'vizfootprint/calculations', what: 'The ready-made calculations, to bring along by name, and what you make your own with. Needs FootPrintJS.' },
  { from: 'vizfootprint/source', what: 'Where rows come from. Add `/file` to read files in Node.' },
  { from: 'vizfootprint/ui/context', what: 'Share the visible charts and their changes across a dashboard.' },
  { from: 'vizfootprint/ui/bar', what: 'A single bar chart for a lazy React import.' },
  { from: 'vizfootprint/ui/pointer', what: 'The arrow, and the tools that let an agent read and point at marks.' },
  { from: 'vizfootprint/ui/binding', what: 'Connect a chart you draw yourself.' },
  { from: 'vizfootprint/ui/history', what: 'Back, forward and bookmarks for your own controls. No React.' },
  { from: 'vizfootprint/ui/story', what: 'Bookmarks and notes as a story, in plain data.' },
  { from: 'vizfootprint/ui/compose', what: 'Parts for drawing your own chart.' },
  { from: 'vizfootprint/ui/accessibility', what: 'A data table and spoken values for any chart.' },
  { from: 'vizfootprint/ui/geo', what: 'Maps you can move around in.' },
  { from: 'vizfootprint/ui/screen', what: 'The screen tools’ menu and instructions, for a server.' },
];
