/** What the library does, a verb at a time: the line that says it, the page that explains it, the demo that shows it. */
const DEMO = 'https://footprintjs.github.io/vizfootprint-demos/';

export interface Feature {
  readonly verb: string;
  /** What people already call it. */
  readonly known: string;
  readonly says: string;
  /** The docs page, by its name. */
  readonly page: string;
  /** Where to try it: a demo's address, or a place on the home page. */
  readonly demo: { readonly name: string; readonly at: string };
}

export const FEATURES: readonly { readonly title: string; readonly items: readonly Feature[] }[] = [
  {
    title: 'For the person',
    items: [
      { verb: 'Draw', known: 'Charts and maps', says: 'Bars, lines, scatters, maps and more in React. Or keep your D3, visx, ECharts or Highcharts.', page: 'your-charts', demo: { name: 'Same data, four chart libraries', at: `${DEMO}recipes/binding/` } },
      { verb: 'Link', known: 'Cross-filtering', says: 'Pick a bar and the other charts follow. You say how each pair responds.', page: 'ideas', demo: { name: 'Draw a filter on disease data', at: `${DEMO}nndss/?example=filter` } },
      { verb: 'Read', known: 'Accessibility', says: 'Keyboard, screen reader, a table of the numbers, and less motion when asked.', page: 'accessibility', demo: { name: 'Bike share, with a data table', at: `${DEMO}recipes/accessible/` } },
      { verb: 'Grow', known: 'Large tables', says: 'Start with rows in memory. Move to DuckDB when they no longer fit.', page: 'packages', demo: { name: 'Plan a large query', at: `${DEMO}nndss/?example=engine` } },
    ],
  },
  {
    title: 'For the agent',
    items: [
      { verb: 'Describe', known: 'Screen context', says: 'Each chart tells the agent what it shows: axes, units, filters, marks. No screenshots.', page: 'how-it-works', demo: { name: 'Change a value, see what the agent reads', at: `${DEMO}recipes/binding/` } },
      { verb: 'Act', known: 'Tool calling', says: 'The moves you make on a chart are tools the agent can call. A wrong name is refused, not guessed.', page: 'agent', demo: { name: 'A suggested pick on a US map', at: `${DEMO}nndss/` } },
      { verb: 'Show', known: 'On-screen actions', says: 'An arrow goes to the mark before the step lands, so you can follow.', page: 'on-screen', demo: { name: 'Watch the guide press a bar', at: '#try' } },
      { verb: 'Plug in', known: 'LangChain, Strands, Mistral, MCP', says: 'The same tools in the agent framework you already use.', page: 'frameworks', demo: { name: 'One map, five frameworks', at: `${DEMO}nndss/` } },
    ],
  },
  {
    title: 'For the answer',
    items: [
      { verb: 'Ask', known: 'Human in the loop', says: 'The agent can wait on the chart until a person says yes.', page: 'on-screen', demo: { name: 'Tick “Ask me before you change a chart”', at: '#try' } },
      { verb: 'Retrace', known: 'Undo, branches, replay', says: 'Go back to any step, try another way and compare the two.', page: 'history', demo: { name: 'Two ways to reach step 3', at: `${DEMO}recipes/binding/?history` } },
      { verb: 'Account', known: 'Audit trail', says: 'Each step keeps what changed, who asked, the reason they gave and who said yes.', page: 'accountability', demo: { name: 'Replay a finding', at: `${DEMO}nndss/?example=replay` } },
      { verb: 'Tell', known: 'Data stories', says: 'Keep the steps that matter. Each sentence opens the chart it came from.', page: 'history', demo: { name: 'Press “Tell it as a story”', at: '#try' } },
    ],
  },
];

/** What happens between your rows and an agent that acts on them. */
export const INSIDE = [
  { h: 'Load', s: 'Your rows go in once. The library reads the columns, their types and the key.' },
  { h: 'Draw', s: 'The chart draws for you, and writes down what it drew: axes, units, marks and filters.' },
  { h: 'Read', s: 'The agent gets that as context it can reason on. After the first look, only what changed.' },
  { h: 'Act', s: 'A pick, a filter or a step back is a tool. The agent calls it, the chart moves, and it reads again.' },
] as const;

/** What people ask before they put an agent on a screen that matters. */
export const TRUST = [
  { h: 'Accountable', s: 'Who changed the chart, why, and who said yes. With a plain table of what that covers in the EU AI Act, and what it does not.', page: 'accountability' },
  { h: 'Accessible', s: 'The words an agent reads help people too: keyboard, screen reader, and a table of the numbers.', page: 'accessibility' },
  { h: 'Works with your agent', s: 'LangChain, LangGraph, Strands, Mistral, AgentFootprint, or anything that speaks MCP.', page: 'frameworks' },
] as const;
