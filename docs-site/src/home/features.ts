/** What the library does, by the names people look for. Each feature is shown by the working part itself. */
import { DEMO } from './demos.ts';

export interface Feature {
  readonly id: string;
  readonly name: string;
  /** A few words for its card. */
  readonly card: string;
  /** The line under the name. */
  readonly says: string;
  /** What is in it, a name and a few words at a time. */
  readonly inside: readonly (readonly [name: string, says: string])[];
  /** What to see: a live component of the gallery, or a picture of a demo too large for this page. */
  readonly shows: { readonly piece: string; readonly agent?: boolean; readonly reads?: boolean } | { readonly picture: string; readonly w: number; readonly h: number; readonly alt: string };
  /** What to press in it. */
  readonly press: string;
  /** The docs page, by its name. */
  readonly page: string;
  readonly demo: { readonly name: string; readonly at: string };
}

/** In the order of the road: first what a person has alone, then what an agent adds. */
export const FEATURES: readonly Feature[] = [
  {
    id: 'history', name: 'History', card: 'Who did what, and why', says: 'Every change on a chart is a step. Nothing is overwritten.',
    inside: [
      ['Accountable', 'A person or the agent: each step says who, and the reason they gave.'],
      ['Audit trail', 'What changed, on which chart, and who said yes. Keep it as text.'],
      ['Undo and branches', 'Go back, try another way, and compare the two.'],
      ['Ask why', 'For any chart or result, list the steps and inputs behind it.'],
    ],
    shows: { piece: 'record', agent: true }, press: 'Press a bar, let the agent pick, then step back.',
    page: 'accountability', demo: { name: 'Walk two ways', at: '/components/branches/' },
  },
  {
    id: 'your-charts', name: 'Your chart library', card: 'D3, visx, ECharts, Highcharts', says: 'Keep the charts you have. They get history, context and the agent too.',
    inside: [
      ['Adapters', 'D3, visx, ECharts and Highcharts.'],
      ['Vega-Lite', 'Your spec, drawn as one chart of the dashboard.'],
      ['Your own SVG', 'Say what you drew, and the rest works.'],
    ],
    shows: { picture: 'point', w: 1200, h: 765, alt: 'One bar chart with a button for each of four chart libraries, and an arrow on a bar.' }, press: 'In the demo, change the library. The dashboard stays the same.',
    page: 'your-charts', demo: { name: 'One dashboard, four libraries', at: `${DEMO}recipes/binding/` },
  },
  {
    id: 'charts-and-maps', name: 'Charts and maps', card: 'Ready-made, or in blocks', says: 'Or use ours. Ready-made charts, and the blocks to build the one nobody ships.',
    inside: [
      ['Charts', 'Bars, lines, scatters, box plots, heatmaps, networks, candlesticks and more.'],
      ['Maps', 'Areas, roads, places and names, each a layer. Or a globe.'],
      ['Building blocks', 'Axes, marks, scales and a drag to pick.'],
    ],
    shows: { piece: 'maplayers', agent: true }, press: 'Turn a layer off, zoom in, then press a part of town.',
    page: 'your-charts', demo: { name: 'See every component', at: '/components/#charts' },
  },
  {
    id: 'linked-charts', name: 'Linked charts', card: 'Pick one, the rest answer', says: 'Pick in one, and the others answer. No wiring.',
    inside: [
      ['Filter', 'Drop the rows outside the pick.'],
      ['Highlight', 'Keep them all, and dim the rest.'],
      ['Move or outline', 'Go to the picked part, or mark the same value.'],
      ['Draw a filter', 'A box, a lasso or a circle on a map.'],
    ],
    shows: { piece: 'linked', agent: true }, press: 'Pick a drink, then a shop.',
    page: 'ideas', demo: { name: 'Draw around a few states', at: `${DEMO}nndss/?example=filter` },
  },
  {
    id: 'context-binding', name: 'Context Binding', card: 'Your screen, in words', says: 'The agent knows what is on your screen. In words and numbers, not a screenshot.',
    inside: [
      ['What is drawn', 'The chart, its axes, units, range and marks.'],
      ['What you picked', 'Your filters and your last step, as you make them.'],
      ['Only what moved', 'After the first look it gets the changes, not the whole page again.'],
      ['Your limits', 'Your app decides what is sent. Values can stay out.'],
    ],
    shows: { piece: 'bar', agent: true, reads: true }, press: 'Press a bar, and watch the dark strip.',
    page: 'inside', demo: { name: 'See it in four chart libraries', at: `${DEMO}recipes/binding/` },
  },
  {
    id: 'agent-on-screen', name: 'Agent on screen', card: 'It points, you agree', says: 'It points before it presses, so you can follow. And it can wait for your yes.',
    inside: [
      ['Tools', 'Pick, filter, go back, compare, explain: nine tools, the same moves you have.'],
      ['An arrow', 'It goes to the mark first. Then the step lands.'],
      ['Your yes or no', 'With approval on, nothing changes until you agree.'],
      ['Your framework', 'LangChain, LangGraph, Strands, Mistral, AgentFootprint or MCP.'],
    ],
    shows: { piece: 'arrow' }, press: 'Press “Agent, show me Mocha”.',
    page: 'on-screen', demo: { name: 'One map, five frameworks', at: `${DEMO}nndss/` },
  },
  {
    id: 'accessible', name: 'Accessible by default', card: 'By eye, key or ear', says: 'What an agent can read, a screen reader can read too.',
    inside: [
      ['Keyboard', 'Reach and press any mark without a mouse.'],
      ['Screen reader', 'Marks have names, and changes are spoken.'],
      ['Data table', 'The numbers of the drawing, one press away.'],
      ['Less motion', 'When the device asks for it.'],
    ],
    shows: { piece: 'reader' }, press: 'Open the data table, then pick a bar with Tab and Enter.',
    page: 'accessibility', demo: { name: 'A bike station, for everyone', at: `${DEMO}recipes/accessible/` },
  },
  {
    id: 'story-building', name: 'Story building', card: 'Words tied to charts', says: 'Keep the steps that matter, and they become something to share.',
    inside: [
      ['Slides', 'One step to a slide, with the live chart on it.'],
      ['Article', 'A page to scroll. Each linked phrase opens the chart behind it.'],
      ['Notes', 'By a person or the agent, each citing the step it rests on.'],
      ['One file', 'Story, charts and data in a single page you can send.'],
    ],
    shows: { piece: 'article' }, press: 'Press an underlined word. The chart goes to its proof.',
    page: 'history', demo: { name: 'See the slides', at: '/components/slides/' },
  },
  {
    id: 'large-data', name: 'Large data', card: 'Same charts, more rows', says: 'Start with rows in memory. Move when they no longer fit. The charts stay the same.',
    inside: [
      ['In the browser', 'In memory, or in DuckDB.'],
      ['On your server', 'Counting happens there, and only the answer comes back.'],
      ['The plan first', 'See where a large query will run before it does.'],
      ['Columns without code', 'Formulas, groups and trends are declared. Nobody runs generated code.'],
    ],
    shows: { picture: 'engine', w: 1200, h: 765, alt: 'Choices of table size, and the plan for each.' }, press: 'In the demo, press 5M rows and read the plan.',
    page: 'packages', demo: { name: 'Plan a large query', at: `${DEMO}nndss/?example=engine` },
  },
  {
    id: 'honest-gaps', name: 'Honest gaps', card: 'Missing is not zero', says: 'A chart never looks more certain than your data.',
    inside: [
      ['Missing is not zero', 'A measured zero and a missing number are drawn, and named, apart.'],
      ['No guessing', 'A wrong name or a chart that has changed is refused, with the reason.'],
      ['Axes that fit', 'A column that cannot sit on an axis is stopped before it is drawn.'],
    ],
    shows: { piece: 'gaps' }, press: 'South sold nothing. East, in grey, has not reported. Tick the box when it does.',
    page: 'limits', demo: { name: 'See the gaps on a real map', at: `${DEMO}nndss/?example=counts` },
  },
];

/** Smaller things that are easy to miss. */
export const ALSO_IN: readonly (readonly [name: string, says: string])[] = [
  ['No agent needed', 'Everything here works by hand, with no model and no key.'],
  ['A dashboard is data', 'One plain object you can keep, compare and test.'],
  ['New charts, checked', 'An agent can propose a chart. Your app checks it before it is drawn.'],
  ['Saved findings', 'Reopen a finding and the dashboard is back at that moment.'],
  ['Runs where you do', 'In the browser or on a Node server. React is only for the charts.'],
  ['Take what you need', 'Each layer has its own import.'],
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
