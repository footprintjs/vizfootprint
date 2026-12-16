/** The word CHART as a chart: five letters, each carried by a bar, with one line of thought across the top. */
import { STEPS } from '../../copy.ts';
import type { Rect } from '../bars';
import { clamp, ease, lerp, win, type Point } from '../math';
import type { Pen } from '../pen';

const HEIGHTS = [0.3, 0.52, 0.38, 0.7, 1] as const;

export interface Letter {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface WordLook {
  /** How far up bar i has grown, 0 to 1. */
  readonly grow: (i: number) => number;
  /** How far letter i has come, 0 to 1. */
  readonly drop: (i: number) => number;
  /** Where letter i comes from. Without it, letters fall from above. */
  readonly from?: (i: number) => Letter;
  /** How much of the line is drawn. */
  readonly trail: number;
  readonly names?: number;
  readonly alpha?: number;
  /** Off once the next scene has taken the bars over. */
  readonly bars?: boolean;
  readonly clock?: number;
}

function layout(pen: Pen) {
  const size = pen.P ? 88 : 172;
  const gap = pen.P ? 8 : 14;
  const widths = STEPS.map(({ letter }) => pen.width(letter, size, 900));
  const bar = Math.max(...widths);
  const total = bar * 5 + gap * 4;
  const left = (pen.dw - total) / 2;
  const base = pen.P ? 398 : 500;
  const tall = pen.P ? 176 : 236;
  return { size, bar, base, cap: size * 0.72, x: (i: number) => left + i * (bar + gap), h: (i: number) => HEIGHTS[i]! * tall };
}

/** Where each bar stands, for the scene that picks the bars up next. */
export function wordBars(pen: Pen): readonly Rect[] {
  const { bar, base, x, h } = layout(pen);
  return HEIGHTS.map((_, i) => ({ x: x(i), y: base - h(i), w: bar, h: h(i) }));
}

export function drawWord(pen: Pen, look: WordLook) {
  const { size, bar, base, cap, x, h } = layout(pen);
  const th = pen.th;
  pen.faded(look.alpha ?? 1, () => {
    pen.box(x(0) - 14, base, x(4) + bar - x(0) + 28, 2.5, { r: 1, fill: th.ink, alpha: ease.out(look.grow(0)) });
    const tops: Point[] = [];
    STEPS.forEach(({ letter, verb }, i) => {
      const top = base - h(i) * ease.back(clamp(look.grow(i)));
      const fall = clamp(look.drop(i));
      const cx = x(i) + bar / 2;
      const start = look.from?.(i);
      const f = ease.inOut(fall);
      const at: Letter = start
        ? { x: lerp(start.x, cx, f), y: lerp(start.y, top - 3, f) - Math.sin(Math.PI * f) * 40, size: lerp(start.size, size, f) }
        : { x: cx, y: lerp(top - (pen.P ? 240 : 330), top - 3, ease.bounce(fall)), size };
      if (look.bars !== false) pen.box(x(i), top, bar, Math.max(0, base - top), { r: [4, 4, 0, 0], fill: i === 4 ? th.yellow : th.agent, alpha: look.grow(i) > 0 ? 1 : 0 });
      /* a falling letter fades in below the top of the stage, clear of the page's own header */
      if (fall > 0) pen.glyph(letter, at.x, at.y, at.size, { fill: th.ink, alpha: start ? 1 : win(cap * 0.5, cap * 1.1, at.y) });
      pen.sparks(cx, top, start ? win(0.8, 1, fall) : win(0.36, 0.95, fall), [th.yellow, th.agent], 40 + i, bar * 0.9, 12);
      pen.text(verb, cx, base + (pen.P ? 17 : 24), { size: pen.P ? 11 : 15, weight: 700, align: 'center', color: th.muted, alpha: look.names ?? 0 });
      tops.push([cx, top - 3 - cap - (pen.P ? 16 : 26)]);
    });
    const path: Point[] = [];
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 8; k++) path.push([lerp(tops[i]![0], tops[i + 1]![0], k / 8), lerp(tops[i]![1], tops[i + 1]![1], k / 8)]);
    }
    path.push(tops[4]!);
    const f = clamp(look.trail);
    if (f <= 0) return;
    pen.path(path, { color: th.ink, lw: pen.P ? 2.4 : 3.6, to: f });
    tops.forEach((p, i) => {
      const on = ease.back(win(i / 4 - 0.02, i / 4 + 0.1, f));
      const last = i === 4;
      const r = (pen.P ? 5 : 8) * (last ? 1.45 : 1) * on;
      if (last) pen.glow(p[0], p[1], r * 3.4, th.yellow, 0.5 * on * (0.8 + 0.2 * Math.sin((look.clock ?? 0) * 3)));
      pen.dot(p[0], p[1], r, last ? th.yellow : th.card);
      pen.ring(p[0], p[1], r, th.ink, pen.P ? 2 : 3);
    });
  });
}
