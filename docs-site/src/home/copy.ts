/**
 * Every word on the home page that changes with the view. Product, Technical and Business
 * describe the same library to different readers. The words change and nothing else does.
 */
import type { ChapterId } from './film/timeline.ts';

export const VIEWS = [
  { key: 'product', label: 'Product' },
  { key: 'technical', label: 'Technical' },
  { key: 'business', label: 'Business' },
] as const;
export type ViewKey = (typeof VIEWS)[number]['key'];
type InEveryView = Readonly<Record<ViewKey, string>>;

const same = (text: string): InEveryView => ({ product: text, technical: text, business: text });

export const LEDE: InEveryView = {
  product: 'Chat and charts on one screen. The agent points, filters and compares where you can see it. You can change any step, and the steps become the story.',
  technical: 'React charts that describe themselves to an agent, tools that act on the marks, and a log of every step. Bring your own model and your own chart library.',
  business: 'Your team and an AI agent look at the same charts. Every step is visible, anyone can change one, and the answer arrives with its evidence.',
};

export interface Caption {
  readonly h: string;
  readonly s: InEveryView;
}

export const CAPTIONS: Readonly<Record<ChapterId, Caption>> = {
  made: {
    h: 'Anyone can make a chart now.',
    s: same('Ask in the chat and one arrives, with an answer beside it.'),
  },
  dead: {
    h: 'Then it just sits there.',
    s: {
      product: 'It is a picture. You cannot press it, split it or ask it where the answer came from.',
      technical: 'The output is pixels or a spec in a message. No state, no selection, no link back to the rows.',
      business: 'The next question starts again from nothing, and nobody can check the first answer.',
    },
  },
  think: {
    h: 'People think on charts.',
    s: same('They point, compare, doubt and look again. The chart is where the thinking happens.'),
  },
  word: {
    h: 'Let the agent think there too.',
    s: same('The same charts and the same moves, where you can see them. Five steps.'),
  },
  c: {
    h: 'Connect the charts.',
    s: {
      product: 'Each chart tells the agent what it shows: the axes, the units, the filters, what is on screen now. No screenshots.',
      technical: 'Each mounted chart publishes a small typed description of its fields, scales, units and selection. Charts drawn with D3, visx, ECharts or Highcharts do it through an adapter.',
      business: 'The agent sees the charts your team sees, with the same filters. You keep the charts you already have.',
    },
  },
  h: {
    h: 'Hook each thought to a chart.',
    s: {
      product: 'It is a chain of thought you can see. Every step lands on the marks it is about.',
      technical: 'A step is a tool call that names a chart, a column and a value. A chart or column that is not there is refused, not guessed.',
      business: 'You do not take the answer on trust. You watch each step land on the chart it comes from.',
    },
  },
  a: {
    h: 'Adjust any step.',
    s: {
      product: 'Split it, filter it, change the chart. The agent carries on from what you did.',
      technical: 'Your press and the agent’s call are the same kind of step in one log. The next turn carries what changed.',
      business: 'The person who knows the business stays in the loop, with a hand on the chart.',
    },
  },
  turn: {
    h: 'One step can turn the answer round.',
    s: same('The first answer was true of the total and wrong at every airport. It took one person to ask the chart again.'),
  },
  r: {
    h: 'Retrace the path.',
    s: {
      product: 'Every step is kept, yours and the agent’s. Go back to one, try another way and compare the two.',
      technical: 'One log that only grows, with named paths. Seek, branch, compare and replay, with who asked and why on each step.',
      business: 'Nobody has to ask how you got there. The path is there to replay.',
    },
  },
  t: {
    h: 'Tell the story.',
    s: {
      product: 'Keep the steps that matter. Each sentence stays linked to its chart and opens it as it was.',
      technical: 'Bookmarks and notes become story data. A cited phrase opens its step and lights the marks it is about.',
      business: 'The report is made of the work itself, so every claim in it can be opened.',
    },
  },
  limit: {
    h: 'It shows the steps. It does not make them right.',
    s: same('You see what the agent did on the charts, not its private reasoning. A step can still be wrong. Now you can see which one.'),
  },
  chain: {
    h: 'Each step makes the next one possible.',
    s: same('Take one away and the thought has nowhere to land.'),
  },
  finale: {
    h: 'Chat and charts, one line of thought.',
    s: same('Yours and the agent’s, on the same charts, kept step by step.'),
  },
};

/** The five steps, and what each one is for. */
export const STEPS = [
  { letter: 'C', verb: 'Connect', line: 'Connect the charts,', why: 'so you both look at the same thing.' },
  { letter: 'H', verb: 'Hook', line: 'Hook each thought,', why: 'so you can see what the agent sees.' },
  { letter: 'A', verb: 'Adjust', line: 'Adjust any step,', why: 'so you stay in charge.' },
  { letter: 'R', verb: 'Retrace', line: 'Retrace the path,', why: 'so anyone can check it.' },
  { letter: 'T', verb: 'Tell', line: 'Tell the story,', why: 'so the answer arrives with its evidence.' },
] as const;

/** The line that hands one chapter to the next. */
export const NEXT: Partial<Readonly<Record<ChapterId, { readonly step: number; readonly to?: string }>>> = {
  c: { step: 0, to: 'H' },
  h: { step: 1, to: 'A' },
  turn: { step: 2, to: 'R' },
  r: { step: 3, to: 'T' },
  t: { step: 4 },
};

export interface Layer {
  readonly name: string;
  readonly does: InEveryView;
  readonly alone: string;
  readonly from: string;
}

/** From the ground up. Each one works without the ones after it. */
export const LAYERS: readonly Layer[] = [
  {
    name: 'Data',
    does: {
      product: 'Reads, filters and groups your rows.',
      technical: 'Rows in memory, or an optional DuckDB engine. One set of filters reaches every table.',
      business: 'Works on the tables you already have.',
    },
    alone: 'Alone: filter, group and measure rows, with no dashboard.',
    from: 'vizfootprint/data',
  },
  {
    name: 'Charts',
    does: {
      product: 'Charts that can say what they show. Use these, or keep your own.',
      technical: 'Built-in React charts, and adapters for D3, visx, ECharts and Highcharts.',
      business: 'Keep the charts your team knows.',
    },
    alone: 'Alone: data in, events out, with no session.',
    from: 'vizfootprint-ui',
  },
  {
    name: 'Steps',
    does: {
      product: 'Keeps every change: what it was, who asked and why.',
      technical: 'A log that only grows, with named paths. Seek, branch, compare and replay.',
      business: 'A record of how each answer was reached.',
    },
    alone: 'Alone: history for a dashboard with no agent.',
    from: 'vizfootprint',
  },
  {
    name: 'Agent',
    does: {
      product: 'Lets an agent look, point and press, where you can see it.',
      technical: 'Nine tools for any model that can call tools, the same nine over MCP, and an arrow that shows each call.',
      business: 'An assistant that works on the screen you are looking at.',
    },
    alone: 'Alone: the same tools in a script, with no screen.',
    from: 'vizfootprint/agent',
  },
  {
    name: 'Story',
    does: {
      product: 'Turns the steps worth keeping into a page.',
      technical: 'Bookmarks and notes become sections and slides, as plain data.',
      business: 'A report whose sentences open the charts they came from.',
    },
    alone: 'Needs the steps under it, and no agent.',
    from: 'vizfootprint-ui/story',
  },
];

/** What to ask of any chart an AI gives you, this library included. */
export const FOUR: readonly { readonly ask: string; readonly picture: string; readonly here: string }[] = [
  {
    ask: 'Can I press it?',
    picture: 'No. To change the chart you ask again, in words.',
    here: 'Every bar is a control, for you and for the agent.',
  },
  {
    ask: 'Which marks did this sentence come from?',
    picture: 'The words and the chart sit side by side. Nothing joins them.',
    here: 'The words link to a step. Point at them and the marks light up.',
  },
  {
    ask: 'Can I change one step and go on from there?',
    picture: 'You start the conversation again.',
    here: 'Go back, change it, and keep both paths.',
  },
  {
    ask: 'Can someone check it next month?',
    picture: 'They have the picture and the answer.',
    here: 'They can replay each step, with who asked for it and why.',
  },
];

const DEMO = 'https://footprintjs.github.io/vizfootprint-demos/';

export const DEMOS: readonly { readonly h: string; readonly s: string; readonly href: string }[] = [
  { h: 'Weekly disease reports', s: 'Public CDC counts on linked maps and charts. An empty cell keeps the reason the report gave.', href: `${DEMO}nndss/?example=period` },
  { h: 'Bring your own charts', s: 'The same data in D3, visx, ECharts and Highcharts, read by the same agent tools.', href: `${DEMO}recipes/binding/` },
  { h: 'Go back and try another way', s: 'Filter, step back, choose differently, then move between the two paths.', href: `${DEMO}recipes/binding/?history` },
  { h: '37 custom charts', s: 'Sankey, error bars, a 3D scatter and more. Press a mark and the screen tool points at it.', href: `${DEMO}recipes/catalog/` },
  { h: 'Four prices a day', s: 'Candlesticks with a price and a guide line you can change and watch.', href: `${DEMO}recipes/prices/` },
  { h: 'Eight views of one week', s: 'Five days of sales as areas, splines, a waterfall, a treemap and more.', href: `${DEMO}recipes/custom/` },
];

export const QUESTIONS: readonly { readonly q: string; readonly a: string }[] = [
  {
    q: 'Does it need an AI model?',
    a: 'No. The charts, the linked filters, the history and the story all work without one. When you want an agent, you connect your own model and the library gives it the tools.',
  },
  {
    q: 'Do I have to replace my charts?',
    a: 'No. Charts drawn with D3, visx, ECharts or Highcharts connect through an adapter, and any other chart can describe itself. The agent reads what the chart shows, and the arrow can go to marks drawn as SVG.',
  },
  {
    q: 'Is this the model’s real chain of thought?',
    a: 'It is the part you can check: each thing the agent did on the charts, in order, with the reason it gave. The model’s private reasoning is not shown, and this library does not claim to show it.',
  },
  {
    q: 'Does it make the answers right?',
    a: 'No. A step can still be wrong. What changes is that you can see which step, change it, and carry on from there.',
  },
  {
    q: 'What does the agent get to see?',
    a: 'What your app allows. It reads the names of the charts and fields, the filters in force and the marks on the screen. Your app chooses the model, the permissions and how long anything is kept.',
  },
  {
    q: 'Can it ask before it changes something?',
    a: 'Yes. The arrow can wait on the chart until a person says yes or no. Try it above with “Ask me before you change a chart”.',
  },
  {
    q: 'Is it ready to use?',
    a: 'It is in beta and it is tested hard, but the interface can still change between major versions. Each change is listed in the changelog with what to do about it.',
  },
];
