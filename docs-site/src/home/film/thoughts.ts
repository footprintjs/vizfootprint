/** The chain of thought: one card per step, the agent's in violet and the person's in yellow. */
import { AIRLINES, overall, percent, weight } from '../flights.ts';
import { clamp, ease, lerp, win, type Point } from './math';
import type { Pen } from './pen';

export interface Thought {
  readonly n: number;
  readonly by: 'agent' | 'person';
  readonly text: string;
}

const [first, second] = AIRLINES;

export const THOUGHTS: readonly Thought[] = [
  { n: 1, by: 'agent', text: `${first}: ${percent(overall(first!).rate)} delayed` },
  { n: 2, by: 'agent', text: `${second}: ${percent(overall(second!).rate)} delayed` },
  { n: 3, by: 'agent', text: `So ${second} is late less often` },
  { n: 4, by: 'person', text: 'Is that true at every airport?' },
  { n: 5, by: 'agent', text: `No. ${first} is late less often at all five` },
  { n: 6, by: 'agent', text: `${percent(weight(second!, 'Phoenix'), 0)} of ${second}’s flights used Phoenix` },
];

export const colorOf = (pen: Pen, by: Thought['by']) => (by === 'agent' ? pen.th.agent : pen.th.yellow);

export interface Strip {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly gap: number;
  readonly size: number;
}

export const stripOf = (pen: Pen): Strip =>
  pen.P ? { x: 2, y: 0, w: 113, h: 74, gap: 8.5, size: 10.4 } : { x: 40, y: 8, w: 200, h: 74, gap: 30, size: 13.6 };

/** Where card `i` sits once the strip has moved along by `offset` cards. */
export function cardAt(strip: Strip, i: number, offset: number): Point {
  return [strip.x + (i - offset) * (strip.w + strip.gap), strip.y];
}

/** The bottom middle of a card, where its line to the chart starts. */
export function hookFrom(strip: Strip, i: number, offset: number): Point {
  const [x, y] = cardAt(strip, i, offset);
  return [x + strip.w / 2, y + strip.h + 4];
}

export interface CardLook {
  readonly alpha?: number;
  readonly scale?: number;
  /** A short amber note across the card's foot. */
  readonly note?: string;
  readonly noteOn?: number;
  readonly typed?: number;
}

export function drawThought(pen: Pen, strip: Strip, thought: Thought, at: Point, look: CardLook = {}) {
  const a = look.alpha ?? 1;
  if (a <= 0) return;
  const th = pen.th;
  const color = colorOf(pen, thought.by);
  const { w, h, size } = strip;
  pen.within(at[0] + w / 2, at[1] + h / 2, () => {
    pen.box(-w / 2, -h / 2, w, h, { r: 11, fill: th.card, stroke: color, lw: 1.6, alpha: a, shadow: true });
    const r = size * 0.82;
    const bx = -w / 2 + r + 8;
    const by = -h / 2 + r + 8;
    pen.dot(bx, by, r, color, a);
    pen.text(String(thought.n), bx, by + 0.5, { size: size * 0.95, weight: 800, color: thought.by === 'agent' ? '#ffffff' : '#18181b', align: 'center', base: 'middle', alpha: a });
    pen.text(thought.by === 'agent' ? 'agent' : 'you', bx + r + 6, by + 0.5, { size: size * 0.78, weight: 700, color: th.muted, base: 'middle', alpha: a });
    pen.para(thought.text, -w / 2 + 9, -h / 2 + r * 2 + 13, w - 16, { size, weight: 680, lh: size * 1.2, alpha: a, shown: look.typed });
    if (look.note && (look.noteOn ?? 0) > 0) {
      pen.chip(0, h / 2 + size * 0.5, look.note, { size: size * 0.8, fg: th.amber, border: th.amber, alpha: a * look.noteOn!, scale: lerp(0.7, 1, ease.back(clamp(look.noteOn!))) });
    }
  }, look.scale ?? 1);
}

/** The strip of cards with their links. `shown` says how far in each card is, 0 to 1. */
export function drawStrip(pen: Pen, strip: Strip, offset: number, shown: (i: number) => number, looks: (i: number) => CardLook = () => ({})) {
  const right = pen.dw + 40;
  THOUGHTS.forEach((thought, i) => {
    const p = shown(i);
    if (p <= 0) return;
    const at = cardAt(strip, i, offset);
    const inside = win(-strip.w * 0.95, -strip.w * 0.1, at[0]) * (1 - win(right - strip.w * 0.4, right, at[0]));
    if (i > 0) {
      const from = cardAt(strip, i - 1, offset);
      const y = strip.y + strip.h / 2;
      const edge = win(-strip.w * 0.6, 0, from[0] + strip.w * 0.2);
      pen.path([[from[0] + strip.w + 2, y], [at[0] - 2, y]], { color: pen.th.lineStrong, lw: 2.5, alpha: edge, to: win(0, 0.4, p) });
    }
    const q = win(0.25, 1, p);
    drawThought(pen, strip, thought, [at[0], at[1] + (1 - ease.out(q)) * 14], { ...looks(i), alpha: ease.out(q) * inside, scale: lerp(0.9, 1, ease.back(q)) });
  });
}

/** A line from a thought to the mark it is about, ending in a ring. */
export function drawHook(pen: Pen, path: readonly Point[], p: number, color: string, o: { alpha?: number; ring?: number; lw?: number } = {}) {
  const a = o.alpha ?? 1;
  if (p <= 0 || a <= 0) return;
  const f = ease.inOut(clamp(p));
  pen.path(path, { color, lw: o.lw ?? 2, alpha: a, to: f });
  pen.comet(path, f, color, a);
  const end = path[path.length - 1]!;
  const landed = win(0.86, 1, p);
  const r = o.ring ?? 8;
  pen.ring(end[0], end[1], r * ease.back(landed), color, 2.4, a * landed);
  pen.dot(end[0], end[1], 2.6, color, a * landed);
}
