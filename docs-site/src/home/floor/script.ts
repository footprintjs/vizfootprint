/**
 * The floor of the How it works page. Everything stands on one floor and is joined by pipes, one after the other:
 * the data and the screen already are; the person plugs in the context, and then the agent; the agent plugs in its tools.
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
  { id: 'joined', name: 'Data and screen', h: 'These two are connected.', s: 'Your data goes in, your screen draws it. You can work by hand, as always.', card: '#0b7d71', ink: WHITE },
  { id: 'comes', name: 'An agent comes', h: 'Then an agent comes, and asks.', s: 'What is on the screen? It needs context, not a picture to guess from.', card: '#2b5fd6', ink: WHITE },
  { id: 'context', name: 'Context', h: 'You plug in a context board.', s: 'The screen writes down what it drew, in words and numbers. Your app decides what may be read.', card: '#6747cb', ink: WHITE },
  { id: 'press', name: 'You press', h: 'You press a bar.', s: 'The screen draws again, and the context is written again, at once.', card: '#ffc700', ink: DARK },
  { id: 'data', name: 'New data', h: 'The data changes.', s: 'It runs through the same pipes. That is why the context does not go stale. It takes no AI call.', card: '#0b7d71', ink: WHITE },
  { id: 'ask', name: 'The agent reads', h: 'One more pipe, to the agent.', s: 'It asks when it needs to, and gets the context as it is now.', card: '#6747cb', ink: WHITE },
  { id: 'tools', name: 'Tools', h: 'It plugs one in too: its tools.', s: 'From the agent back to your screen. You decide what it may do.', card: '#ff8fab', ink: DARK },
  { id: 'acts', name: 'It acts', h: 'Now it can act.', s: 'Mocha waits longest, so it picks Mocha, and says why. The context follows.', card: '#ffc700', ink: DARK },
  { id: 'again', name: 'It asks again', h: 'It asks again: what changed?', s: 'It gets only the readings that changed. The rest is not sent twice.', card: '#2b5fd6', ink: WHITE },
  { id: 'party', name: 'All connected', h: 'All connected.', s: 'You, your data, your screen and the agent, on the same page.', card: WHITE, ink: DARK },
];
export const LAST = BEATS.length - 1;
export const SKY = '#1d1446';
const i = (id: string) => BEATS.findIndex((beat) => beat.id === id);
export const AT = { comes: i('comes'), context: i('context'), press: i('press'), data: i('data'), ask: i('ask'), tools: i('tools'), acts: i('acts'), again: i('again'), party: i('party') } as const;

/** The cafe: orders and the average wait in minutes, by drink. Then new orders come in, and the wait for Mocha grows. */
export const DRINKS = [['Latte', 58, 6.1], ['Tea', 32, 6.3], ['Mocha', 30, 9.8], ['Cocoa', 24, 7.7]] as const;
export const [TEA, MOCHA] = [1, 2];
export const LATER = 11.4;
/** The lines of the context board: what each says, and from when. Changes land just before their stop. */
export const LINES: readonly { readonly name: string; readonly says: readonly (readonly [from: number, text: string])[] }[] = [
  { name: 'chart', says: [[AT.context, 'bar chart, 4 bars']] },
  { name: 'wait', says: [[AT.context, '0 to 9.8 min'], [AT.data, '0 to 11.4 min']] },
  { name: 'picked', says: [[AT.context, 'nothing'], [AT.press, 'Tea'], [AT.acts, 'Mocha']] },
  { name: 'last step', says: [[AT.context, 'none yet'], [AT.press, 's1, by a person'], [AT.acts, 's2, by the agent']] },
  { name: 'reason', says: [[AT.context, 'none given'], [AT.press, 'a first look'], [AT.acts, 'it waits longest']] },
];
/** What the agent has been given, turn by turn: how many readings of the four. The live board below does it for real. */
export const TURNS = [[AT.ask, 'Turn 1', 'all 4 readings'], [AT.again, 'Turn 2', 'the 2 that changed']] as const;

/** Where things stand on the floor, from left to right. */
export const X = { data: -10.2, screen: -2.2, context: 7, agent: 15.4 } as const;
type V = readonly [number, number, number];
export type PipeId = 'data' | 'context' | 'ask' | 'tools';
export interface Pipe {
  readonly id: PipeId;
  readonly colour: string;
  /** The plugs at both ends. `lie`: where it lies on the floor between them. */
  readonly from: V;
  readonly to: V;
  readonly lie?: readonly V[];
  /** Who carries it over, and from when to when. Nobody: it was there. */
  readonly by?: 'person' | 'agent';
  readonly carried: readonly [number, number];
  /** When something goes through. */
  readonly runs: readonly (readonly [number, number])[];
}
const upTo = (stop: number, from: number, to: number) => [stop - 1 + from, stop - 1 + to] as const;
export const PIPES: readonly Pipe[] = [
  { id: 'data', colour: '#16b8a3', from: [X.data + 2.65, 1.5, -0.9], to: [X.screen - 2.5, 1.5, -0.9], carried: [-2, -1], runs: [upTo(1, 0.35, 0.8), upTo(AT.data, 0.7, 0.8)] },
  { id: 'context', colour: '#ffc700', from: [X.screen + 2.5, 1.5, -0.9], to: [X.context - 2.9, 1.5, -0.9], by: 'person', carried: upTo(AT.context, 0.2, 0.8), runs: [upTo(AT.context, 0.83, 0.92), upTo(AT.press, 0.86, 0.94), upTo(AT.data, 0.85, 0.93), upTo(AT.acts, 0.84, 0.93)] },
  { id: 'ask', colour: '#8f74ff', from: [X.context + 2.9, 1.5, -0.9], to: [X.agent - 2.2, 1.5, -0.9], by: 'person', carried: upTo(AT.ask, 0.55, 0.8), runs: [upTo(AT.ask, 0.85, 0.94), upTo(AT.again, 0.83, 0.93)] },
  { id: 'tools', colour: '#ff6f94', from: [X.agent - 1.2, 0.75, -0.5], to: [X.screen + 1.2, 0.75, -0.75], lie: [[X.agent - 1.6, 0.32, 1.6], [X.agent - 4.4, 0.3, 2.7], [X.screen + 5, 0.3, 2.7], [X.screen + 1.8, 0.32, 1.6]], by: 'agent', carried: upTo(AT.tools, 0.22, 0.86), runs: [upTo(AT.acts, 0.2, 0.5)] },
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
const [byScreen, byRows] = [X.screen - 3.2, X.data + 3.35];
const PERSON = [
  ...stay(0, 1.15, -6.2), ...stay(1.8, 2.2, 0.9), ...stay(2.78, 3.15, 3.5), ...stay(3.76, 4.15, byScreen), ...stay(4.5, 5.1, byRows),
  ...stay(5.5, 5.55, X.context + 3.3), ...stay(5.78, 6.15, X.agent - 2.9), ...stay(6.95, 8.15, byScreen), ...stay(8.8, 9.15, X.context + 3.6), [9.8, 1.9],
];
const AGENT = [
  ...stay(0, 1.2, 24), ...stay(1.84, 2.12, 3.1), ...stay(2.55, 5.2, X.context + 3.6), ...stay(5.6, 6.12, X.agent + 2.5), [6.22, X.agent - 1.1],
  ...stay(6.84, 8.15, X.screen + 2.9), ...stay(8.8, 9.15, X.context + 4.75), [9.8, 3.1],
];
export const personAt = (p: number) => through(PERSON, p);
export const agentAt = (p: number) => through(AGENT, p);
/** Hand in hand, from the last question on. */
export const holding = (p: number) => win(AT.again - 0.75, AT.again - 0.65, p);

/** Where the camera looks: when, the middle, and how much of the floor is to be seen. On a phone it follows what moves. */
const WIDE = [[0, -6.1, 20], [1, -6.1, 18.5], [2, 0.6, 18.5], [3, 2.6, 19], [4, 2, 19.5], [5, -1.4, 25], [6, 10.6, 19.5], [7, 5.6, 27], [8, 2, 19.5], [9, 10.6, 19.5], [10, 2.5, 35]];
const NARROW = [[0, -6.2, 14], [1, -6.2, 13.6], [2, 1.4, 8.6], [3, 6.8, 7.2], [3.7, -2.9, 7.4], [3.84, -2.9, 7.4], [4, 6.8, 7.2], [4.62, -9.2, 8], [4.72, -9.2, 8], [4.82, -2.9, 8], [5, 6.8, 7.2], [6, 14, 8], [7, -1.4, 8], [7.84, -2, 7.6], [8, 6.8, 7.2], [9, 14, 8], [10, 2.5, 15]];
export const lookAt = (p: number, narrow: boolean) => {
  const keys = narrow ? NARROW : WIDE;
  return { x: through(keys, p, 1), wide: through(keys, p, 2) };
};
