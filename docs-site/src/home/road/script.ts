/**
 * The road of the features page, as plain numbers: where the stops are, what colour each one is, and who
 * stands where at any point of the walk. Nothing here draws, so the page, the 3D scene and the checks share it.
 */
import { FEATURES } from '../features.ts';
import { clamp, ease, lerp, win } from '../film/math.ts';

export interface Stop {
  /** A feature's id, or one of the three that are not a feature. */
  readonly id: string;
  readonly name: string;
  readonly line: string;
  /** The card and its ink; the same colour is in the model beside it. */
  readonly card: string;
  readonly ink: string;
  readonly sky: string;
  readonly land: string;
  readonly hill: string;
  /** Words on this sky are light. */
  readonly dark?: boolean;
}
type Colours = Omit<Stop, 'id' | 'name' | 'line'>;
const DARK = '#18181b';
const COLOURS: Record<string, Colours> = {
  start: { card: '#ffffff', ink: DARK, sky: '#f6f1e7', land: '#ffd75e', hill: '#ffe6a1' },
  history: { card: '#ffc700', ink: DARK, sky: '#fff0bf', land: '#ffcf33', hill: '#ffe08a' },
  'your-charts': { card: '#ff7a5c', ink: DARK, sky: '#ffe0d4', land: '#ff9a7d', hill: '#ffc0ab' },
  'charts-and-maps': { card: '#087a70', ink: '#ffffff', sky: '#cdeee8', land: '#3fb8a9', hill: '#93dace' },
  'linked-charts': { card: '#2b5fd6', ink: '#ffffff', sky: '#d6e4ff', land: '#6d9bf5', hill: '#acc7fb' },
  meet: { card: '#ff8fab', ink: DARK, sky: '#ffe0e8', land: '#ff9db5', hill: '#ffc5d3' },
  'context-binding': { card: '#6747cb', ink: '#ffffff', sky: '#e3daff', land: '#9d84f0', hill: '#c6b6fa' },
  'agent-on-screen': { card: '#c3b4ff', ink: DARK, sky: '#1d1446', land: '#5a3fc0', hill: '#3a2884', dark: true },
  accessible: { card: '#17713d', ink: '#ffffff', sky: '#d9f2dc', land: '#62c17f', hill: '#a6deb4' },
  'story-building': { card: '#ffa24d', ink: DARK, sky: '#ffe3c7', land: '#ffb573', hill: '#ffd0a3' },
  'large-data': { card: '#6bd5ff', ink: DARK, sky: '#0e1030', land: '#2d3f8f', hill: '#1d2861', dark: true },
  'honest-gaps': { card: '#18181b', ink: '#ffffff', sky: '#eceae5', land: '#c9c5bc', hill: '#dcd8d0' },
  end: { card: '#ffffff', ink: DARK, sky: '#ebe4ff', land: '#ffc700', hill: '#c5b4fa' },
};
const coloured = (id: string, name: string, line: string): Stop => ({ id, name, line, ...COLOURS[id]! });
const features = FEATURES.map(({ id, name, card }) => coloured(id, name, card));
/** The agent joins before the first feature that needs one. */
export const MEET = 1 + FEATURES.findIndex(({ id }) => id === 'context-binding');
export const STOPS: readonly Stop[] = [
  coloured('start', 'Start', ''),
  ...features.slice(0, MEET - 1),
  coloured('meet', 'An agent joins', 'Only if you want one. Everything so far works by hand.'),
  ...features.slice(MEET - 1),
  coloured('end', 'The end', ''),
];
export const LAST = STOPS.length - 1;

export const GAP = 17;
const REST = 0.2; // the part of the way, at each end, where they stand
/** How high the road is. It is level at every stop. */
const HUMPS = [1.1, -0.8, 1.5, 0.7, -0.7, 1.2, -0.9, 1.4, 0.8, -1, 1.3, 1];
export function high(x: number) {
  const i = Math.floor(x / GAP);
  if (i < 0 || i >= LAST) return 0;
  return HUMPS[i % HUMPS.length]! * Math.sin(Math.PI * win(0.24, 0.76, x / GAP - i)) ** 2 + 0;
}

/** Speeds up, keeps going, slows down. */
const pace = (u: number) => {
  const r = 0.2;
  const v = 1 / (1 - r);
  return u < r ? (v * u * u) / (2 * r) : u > 1 - r ? 1 - (v * (1 - u) ** 2) / (2 * r) : v * (u - r / 2);
};
export interface Spot {
  /** Where the middle of the two is. */
  readonly x: number;
  /** 0 standing, 1 walking. */
  readonly going: number;
}
/** Where they are when the page is `p` stops down the road. */
export function spotAt(p: number): Spot {
  const i = Math.min(LAST - 1, Math.floor(clamp(p, 0, LAST)));
  const u = win(REST, 1 - REST, clamp(p, 0, LAST) - i);
  return { x: (i + pace(u)) * GAP, going: clamp(Math.min(u, 1 - u) / 0.08) };
}
/** How far in front of the meeting place the agent still is. It walks up from the other side. */
export const coming = (p: number) => (p >= MEET ? 0 : 13 * (1 - pace(win(MEET - 1 + REST, MEET - REST, p))));
/** The two hold hands from when they meet until they walk on. */
export const shaking = (p: number) => ease.inOut(win(MEET - REST - 0.02, MEET - REST + 0.08, p)) * (1 - ease.inOut(win(MEET + 0.1, MEET + REST, p)));
/** How much of a stop's model has come up. It stays up once they have passed. */
export const grown = (i: number, p: number) => (i === 0 ? 1 : win(i - 0.62, i - 0.24, p));
/** The stop whose card is shown, or -1 between two. */
export const cardAt = (p: number) => (Math.abs(p - Math.round(p)) < 0.3 ? Math.round(p) : -1);

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const blend = (a: string, b: string, f: number) => `#${hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i]!, f)).toString(16).padStart(2, '0')).join('')}`;
/** A colour of the world at a point between two stops. */
export function colourAt(p: number, of: 'sky' | 'land' | 'hill') {
  const at = clamp(p, 0, LAST);
  const i = Math.min(LAST - 1, Math.floor(at));
  return blend(STOPS[i]![of], STOPS[i + 1]![of], ease.inOut(win(0.25, 0.75, at - i)));
}
export const darkAt = (p: number) => {
  const at = clamp(p, 0, LAST);
  const i = Math.min(LAST - 1, Math.floor(at));
  return lerp(STOPS[i]!.dark ? 1 : 0, STOPS[i + 1]!.dark ? 1 : 0, ease.inOut(win(0.25, 0.75, at - i)));
};
