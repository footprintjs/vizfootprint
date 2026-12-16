/**
 * The floor of the How it works page. Everything stands on one floor and is joined by pipes, one after the other.
 * The rows and the picks stand in one frame: both feed the screen, and, straight, the context. That is the first pipe of
 * the context. What was drawn can only come from the screen, so it has a second one. The person plugs those in, and then
 * the agent; the agent plugs in its tools.
 */
import { ease, lerp, win } from '../film/math.ts';

export interface Beat {
  readonly id: string;
  /** The name on the line of stops. */
  readonly name: string;
  readonly h: string;
  readonly s: string;
  readonly card: string;
  readonly ink: string;
}
const DARK = '#18181b';
const WHITE = '#ffffff';
export const BEATS: readonly Beat[] = [
  { id: 'start', name: 'Start', h: 'How a screen becomes context.', s: 'One pipe at a time.', card: WHITE, ink: DARK },
  { id: 'joined', name: 'Data and screen', h: 'These are connected.', s: 'Your rows and your picks go in, your dashboard draws them. You can work by hand, as always.', card: '#0b7d71', ink: WHITE },
  { id: 'comes', name: 'An agent comes', h: 'Then an agent comes, and asks.', s: 'What is on the screen? It needs context, not a picture to guess from.', card: '#2b5fd6', ink: WHITE },
  { id: 'context', name: 'Context', h: 'You plug in a context board.', s: 'Straight from your data: which version it is, and which step you are on. This comes first.', card: '#6747cb', ink: WHITE },
  { id: 'drawn', name: 'What was drawn', h: 'Then one from the dashboard.', s: 'It adds what was drawn: the charts, their bars, the axis, and what is picked. Your app decides what may be read.', card: '#ffc700', ink: DARK },
  { id: 'press', name: 'You press', h: 'You press a bar.', s: 'It is kept as a pick, next to your data. From there the dashboard and the context both update, side by side.', card: '#ff8a5c', ink: DARK },
  { id: 'data', name: 'New data', h: 'The data changes.', s: 'The same again: the dashboard and the context both update from it. So the context does not go stale, and it takes no AI call.', card: '#0b7d71', ink: WHITE },
  { id: 'ask', name: 'The agent reads', h: 'One more pipe, to the agent.', s: 'It asks when it needs to, and gets the context as it is now.', card: '#6747cb', ink: WHITE },
  { id: 'tools', name: 'Tools', h: 'It plugs one in too: its tools.', s: 'From the agent back to your screen. You decide what it may do.', card: '#ff8fab', ink: DARK },
  { id: 'acts', name: 'It acts', h: 'Now it can act.', s: 'Mocha waits longest, so it picks Mocha, and says why. The why is kept with the step; the agent can ask for it with a tool.', card: '#ffc700', ink: DARK },
  { id: 'again', name: 'It asks again', h: 'It asks again: what changed?', s: 'It gets only the readings that changed. The rest is not sent twice.', card: '#2b5fd6', ink: WHITE },
  { id: 'party', name: 'All connected', h: 'All connected.', s: 'Ready for collaborative analysis.', card: WHITE, ink: DARK },
];
export const LAST = BEATS.length - 1;
/** The night sky, and the day sky the floor wears when the page is light. */
export const SKY = '#1d1446';
export const DAY = '#cfe3ff';
/** The page's own choice of light or dark: the floor follows it. */
export const isDay = () => typeof document !== 'undefined' && document.documentElement.dataset.theme !== 'dark';
/** The last stop is a sunrise: how far it is, and the sky by then. */
export const dawnAt = (p: number) => win(LAST - 0.6, LAST - 0.04, p);
export const skyAt = (p: number, day = isDay()) => `color-mix(in oklab, ${day ? '#ffd9b8' : '#6a3a96'} ${(dawnAt(p) * 100).toFixed(1)}%, ${day ? DAY : SKY})`;
const i = (id: string) => BEATS.findIndex((beat) => beat.id === id);
export const AT = { comes: i('comes'), context: i('context'), drawn: i('drawn'), press: i('press'), data: i('data'), ask: i('ask'), tools: i('tools'), acts: i('acts'), again: i('again'), party: i('party') } as const;

/** The cafe: orders and the average wait in minutes, by drink. Then new orders come in, and the wait for Mocha grows. */
export const DRINKS = [['Latte', 58, 6.1], ['Tea', 32, 6.3], ['Mocha', 30, 9.8], ['Cocoa', 24, 7.7]] as const;
export const [TEA, MOCHA] = [1, 2];
export const LATER = 11.4;
/** The second chart: orders by shop, and how many of them are the picked drink. The new orders for Mocha come in at North. */
export const SHOPS = [['North', 35, { Tea: 3, Mocha: 11 }], ['South', 83, { Tea: 29, Mocha: 8 }], ['East', 26, { Tea: 0, Mocha: 11 }]] as const;
export const MORE = 6;
/** A line of a board: what it says, and from when. */
export interface Line { readonly name: string; readonly says: readonly (readonly [from: number, text: string])[] }
/** The board of picks. A press is kept here first; the screen and the context both follow from it. */
export const PICKS: readonly Line[] = [
  { name: 'filter', says: [[-1, 'none']] },
  { name: 'picked', says: [[-1, 'nothing'], [AT.press, 'Tea'], [AT.acts, 'Mocha']] },
  { name: 'by', says: [[-1, 'nobody yet'], [AT.press, 'a person'], [AT.acts, 'the agent']] },
  { name: 'why', says: [[-1, 'none given'], [AT.press, 'a first look'], [AT.acts, 'it waits longest']] },
];
/** The lines of the context board, and the pipe each comes through. Changes land just before their stop. */
export const LINES: readonly (Line & { readonly pipe: 'context' | 'direct' })[] = [
  { name: 'data', pipe: 'direct', says: [[AT.context, 'version 1'], [AT.data, 'version 2']] },
  { name: 'step', pipe: 'direct', says: [[AT.context, 'none yet'], [AT.press, 's1'], [AT.acts, 's2']] },
  { name: 'charts', pipe: 'context', says: [[AT.drawn, '2, with 7 bars']] },
  { name: 'wait', pipe: 'context', says: [[AT.drawn, '0 to 9.8 min'], [AT.data, '0 to 11.4 min']] },
  { name: 'picked', pipe: 'context', says: [[AT.drawn, 'nothing'], [AT.press, 'Tea'], [AT.acts, 'Mocha']] },
];
/** What the agent has been given, turn by turn: how many readings of the four. The live board below does it for real. */
export const TURNS = [[AT.ask, 'Turn 1', 'all 4 waits'], [AT.again, 'Turn 2', 'the 2 that changed']] as const;

/** Where things stand on the floor, from left to right. */
export const X = { data: -14.1, picks: -9.45, screen: -0.75, context: 9.9, agent: 18.3 } as const;
type V = readonly [number, number, number];
export type PipeId = 'data' | 'context' | 'direct' | 'ask' | 'tools';
/** When something goes through, and whether it goes from the far end back. */
export type Run = readonly [from: number, to: number, back?: 'back'];
export interface Pipe {
  readonly id: PipeId;
  readonly colour: string;
  /** The plugs at both ends. `lie`: where it lies on the floor between them. `over`: how high it goes over what is between. */
  readonly from: V;
  readonly to: V;
  readonly lie?: readonly V[];
  readonly over?: number;
  /** Who carries it over, and from when to when. Nobody: it was there. */
  readonly by?: 'person' | 'agent';
  readonly carried: readonly [number, number];
  readonly runs: readonly Run[];
}
const upTo = (stop: number, from: number, to: number) => [stop - 1 + from, stop - 1 + to] as const;
const back = (stop: number, from: number, to: number) => [...upTo(stop, from, to), 'back'] as const;
/** A press goes back to the picks, and then both ways at once; so does a change of the rows. */
export const PIPES: readonly Pipe[] = [
  { id: 'data', colour: '#16b8a3', from: [X.picks + 2.3, 1.5, -0.9], to: [X.screen - 3.95, 1.5, -0.9], carried: [-2, -1], runs: [upTo(1, 0.35, 0.8), back(AT.press, 0.54, 0.62), upTo(AT.press, 0.68, 0.76), upTo(AT.data, 0.6, 0.7), back(AT.acts, 0.66, 0.71), upTo(AT.acts, 0.75, 0.81)] },
  { id: 'context', colour: '#ffc700', from: [X.screen + 3.95, 1.5, -0.9], to: [X.context - 2.9, 1.5, -0.9], by: 'person', carried: upTo(AT.drawn, 0.3, 0.76), runs: [upTo(AT.drawn, 0.82, 0.92), upTo(AT.press, 0.83, 0.92), upTo(AT.data, 0.8, 0.92), upTo(AT.acts, 0.85, 0.92)] },
  { id: 'direct', colour: '#16b8a3', from: [X.data + 1.9, 5.45, -1.6], to: [X.context - 1.5, 5.8, -1.6], over: 6.75, by: 'person', carried: upTo(AT.context, 0.44, 0.8), runs: [upTo(AT.context, 0.84, 0.92), upTo(AT.press, 0.68, 0.92), upTo(AT.data, 0.6, 0.92), upTo(AT.acts, 0.75, 0.92)] },
  { id: 'ask', colour: '#8f74ff', from: [X.context + 2.9, 1.5, -0.9], to: [X.agent - 2.2, 1.5, -0.9], by: 'person', carried: upTo(AT.ask, 0.55, 0.8), runs: [upTo(AT.ask, 0.85, 0.94), upTo(AT.again, 0.83, 0.93)] },
  { id: 'tools', colour: '#ff6f94', from: [X.agent - 1.2, 0.75, -0.5], to: [X.screen + 3, 0.75, -0.75], lie: [[X.agent - 1.6, 0.32, 1.6], [X.agent - 4.4, 0.3, 2.7], [X.screen + 6.6, 0.3, 2.7], [X.screen + 3.6, 0.32, 1.6]], by: 'agent', carried: upTo(AT.tools, 0.22, 0.86), runs: [upTo(AT.acts, 0.18, 0.42)] },
];

/** Through a list of moments, softly from each to the next. */
const through = (keys: readonly (readonly number[])[], p: number, which = 1) => {
  const n = keys.findIndex(([when]) => when! > p);
  if (n === 0) return keys[0]![which]!;
  if (n < 0) return keys.at(-1)![which]!;
  const [a, b] = [keys[n - 1]!, keys[n]!];
  return lerp(a[which]!, b[which]!, ease.inOut(win(a[0]!, b[0]!, p)));
};
const stay = (from: number, to: number, x: number) => [[from, x], [to, x]] as const;
const [byScreen, bySource] = [X.screen - 4.65, X.picks + 3.1];
const PERSON = [
  ...stay(0, 1.15, -6), ...stay(1.8, 2.2, X.context - 6), ...stay(2.42, 2.45, X.data + 1.5), ...stay(2.8, 2.84, X.context - 2.1), ...stay(2.96, 3.12, X.context - 3.9), ...stay(3.27, 3.31, X.screen + 3.4), ...stay(3.76, 4.15, X.context - 3.5), ...stay(4.4, 5.15, byScreen), ...stay(5.45, 6.15, bySource),
  ...stay(6.5, 6.55, X.context + 3.3), ...stay(6.78, 7.15, X.agent - 2.9), ...stay(7.95, 9.15, byScreen), ...stay(9.8, 10.15, X.context + 3.6), [10.8, X.context - 5],
];
const AGENT = [
  ...stay(0, 1.2, 24), ...stay(1.84, 2.12, X.context - 3.8), ...stay(2.55, 6.2, X.context + 3.6), ...stay(6.6, 7.12, X.agent + 2.5), [7.22, X.agent - 1.1],
  ...stay(7.84, 9.15, X.screen + 4.5), ...stay(9.8, 10.15, X.context + 4.75), [10.8, X.context - 3.8],
];
export const personAt = (p: number) => through(PERSON, p);
export const agentAt = (p: number) => through(AGENT, p);
/** Hand in hand, from the last question on. */
export const holding = (p: number) => win(AT.again - 0.75, AT.again - 0.65, p);

/** Where the camera looks: when, the middle, and how much of the floor is to be seen. On a phone it follows what moves. */
const WIDE = [[0, -6.9, 22.6], [1, -6.9, 21.6], [2, 2.4, 19.5], [2.38, -1.7, 32.5], [3, -1.7, 32.5], [4, 4.4, 23], [5, 0.9, 27.5], [6, -1.7, 32.5], [7, 12.9, 22.5], [8, 7.6, 29.5], [9, 2.2, 29.5], [10, 12.9, 22.5], [11, 1.7, 41]];
const NARROW = [
  [0, -4.3, 15.8], [1, -4.3, 15.2], [2, 4.2, 9.6], [2.4, -11.6, 10], [2.47, -11.6, 10], [2.8, 7.5, 9.6], [3, 8.3, 9], [3.3, 4, 9], [3.76, 8.4, 8.4], [4, 9.7, 7.2],
  [4.45, -2.4, 9], [4.52, -2.4, 9], [4.64, -8, 8.6], [4.7, -8, 8.6], [4.8, -0.8, 9.4], [4.84, -0.8, 9.4], [5, 9.7, 7.2], [5.44, -13, 8], [5.6, -13, 8], [5.74, -1.4, 9], [6, 9.7, 7.2], [7, 16.9, 8],
  [8, 2.6, 8.4], [8.64, -0.4, 9.4], [8.72, -8, 8.6], [8.77, -8, 8.6], [8.85, -0.8, 9.4], [8.87, -0.8, 9.4], [9, 9.7, 7.2], [10, 16.9, 8], [11, 4.6, 17.5],
];
export const lookAt = (p: number, narrow: boolean) => {
  const keys = narrow ? NARROW : WIDE;
  return { x: through(keys, p, 1), wide: through(keys, p, 2) };
};
