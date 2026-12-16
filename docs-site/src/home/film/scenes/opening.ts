/** Why: a chart arrives in a chat, turns out to be a picture, and is then set free. */
import { AIRLINES, overall, percent } from '../../flights.ts';
import { drawBars, wholeMark, wholeTop, type Rect } from '../bars';
import { along, curve, ease, lerp, rng, travel, win, type Point } from '../math';
import type { Pen } from '../pen';
import { T } from '../timeline';
import { drawWord } from './word';

const QUESTION = 'Which airline is late less often?';
const first = AIRLINES[0]!;
const second = AIRLINES[1]!;
const ANSWER = `${second}. ${percent(overall(second).rate)} of its flights were delayed, against ${percent(overall(first).rate)} for ${first}.`;
/** The gap between the two airlines, in points. */
export const GAP = `${((overall(first).rate - overall(second).rate) * 100).toFixed(1)} points`;

/** Feet along a path, left and right in turn. */
export function walk(pen: Pen, path: readonly Point[], f: number, size: number, color: string, o: { alpha?: number; steps?: number; edge?: string } = {}) {
  const steps = o.steps ?? 9;
  for (let i = 0; i < steps; i++) {
    const at = (i + 0.5) / steps;
    if (at > f) return;
    const p = along(path, at);
    const q = along(path, Math.min(1, at + 0.02));
    const turn = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2;
    const side = i % 2 ? 1 : -1;
    pen.foot(p[0] + Math.cos(turn) * side * size * 0.32, p[1] + Math.sin(turn) * side * size * 0.32, size, turn, side, color, (o.alpha ?? 1) * win(at, at + 0.04, f), o.edge);
  }
}

/** The chat a chart arrives in, like any other. */
function chat(pen: Pen, panel: Rect, t: number) {
  const { P, th } = pen;
  pen.box(panel.x, panel.y, panel.w, panel.h, { r: 18, fill: th.card, stroke: th.line, shadow: true });
  pen.dot(panel.x + 22, panel.y + 22, 6, th.faint);
  pen.text('Any AI chat', panel.x + 36, panel.y + 22.5, { size: P ? 11 : 12.5, weight: 700, color: th.muted, base: 'middle' });
  pen.box(panel.x + 1, panel.y + 43, panel.w - 2, 1, { r: 0, fill: th.line });
  const asked = ease.back(win(T.made + 0.12, T.made + 0.36, t));
  if (asked > 0) {
    const size = P ? 13 : 15.5;
    const w = pen.width(QUESTION, size, 650) + 32;
    const h = P ? 34 : 40;
    pen.within(panel.x + panel.w - 20 - w / 2, panel.y + (P ? 70 : 78), () => {
      pen.box(-w / 2, -h / 2, w, h, { r: [h / 2, h / 2, 5, h / 2], fill: th.ink });
      pen.text(QUESTION, 0, 0.5, { size, weight: 650, color: th.bg, align: 'center', base: 'middle' });
    }, asked);
  }
  pen.para(ANSWER, panel.x + 24, panel.y + (P ? 100 : 116), panel.w - 48, { size: P ? 13.5 : 16, weight: 560, shown: win(T.made + 0.4, T.made + 0.85, t) });
}

export function opening(pen: Pen, t: number, clock: number) {
  if (t < T.made - 0.3 || t > T.c + 0.1) return;
  const { P, dw, th } = pen;
  const panel: Rect = P ? { x: 8, y: 2, w: 344, h: 462 } : { x: 120, y: 6, w: 520, h: 546 };

  const enter = ease.out(win(T.made - 0.25, T.made + 0.15, t));
  const lift = ease.inOut(win(T.dead, T.dead + 0.4, t));
  const live = ease.inOut(win(T.think, T.think + 0.4, t));
  const leave = win(T.word, T.word + 0.3, t);
  pen.faded(enter * lerp(1, 0.16, lift) * (1 - win(T.think, T.think + 0.3, t)), () => chat(pen, { ...panel, y: panel.y + (1 - enter) * 40 }, t));

  /* the chart: a picture, until it is not */
  const size = P ? { w: 300, h: 250 } : { w: 440, h: 320 };
  const from: Point = [dw / 2, panel.y + (P ? 320 : 362)];
  const to: Point = [dw / 2, P ? 222 : 262];
  const pop = win(T.made + 0.78, T.made + 1.1, t);
  const shake = [0.62, 0.9, 1.15].reduce((sum, at) => {
    const f = win(T.dead + at, T.dead + at + 0.14, t);
    return sum + (f > 0 && f < 1 ? Math.sin(f * 26) * 4 * (1 - f) : 0);
  }, 0);
  const cx = lerp(from[0], to[0], lift) + shake;
  const cy = lerp(from[1], to[1], lift);
  const scale = lerp(0.84, P ? 1.06 : 1.12, lift) * lerp(1, P ? 1.04 : 1.08, live) * (pop < 1 ? ease.back(pop) : 1);
  const tilt = lerp(0, -0.055, lift) * (1 - live);
  const plot: Rect = { x: -size.w / 2 + 52, y: -size.h / 2 + 62, w: size.w - 78, h: size.h - 106 };

  /* a person looks at one bar, then the other, then the gap between them */
  const looked = [win(T.think + 0.46, T.think + 0.54, t), win(T.think + 0.74, T.think + 0.82, t), win(T.think + 0.98, T.think + 1.06, t)] as const;
  const onlySecond = looked[0] * (1 - looked[1]);
  const onlyFirst = looked[1] * (1 - looked[2]);
  if (pop > 0 && leave < 1) {
    pen.faded(1 - leave, () => pen.within(cx, cy, () => {
      pen.box(-size.w / 2, -size.h / 2, size.w, size.h, { r: lerp(3, 16, live), fill: live > 0.5 ? th.card : th.cardAlt, stroke: live > 0.5 ? th.agent : th.lineStrong, lw: live > 0.5 ? 1.8 : 1, shadow: true });
      drawBars(pen, plot, {
        live,
        title: 'Share of flights delayed',
        size: P ? 10.5 : 12,
        focus: live < 0.5 ? undefined : (airline) => 1 - (airline === first ? onlySecond : onlyFirst) * 0.85,
      });
      pen.text('chart.png', size.w / 2 - 12, size.h / 2 - 10, { size: 10.5, mono: true, color: th.faint, align: 'right', alpha: lift * (1 - live) });
      const a = wholeTop(plot, first);
      const b = wholeTop(plot, second);
      const y = Math.min(a[1], b[1]) - 34;
      const span = ease.out(win(T.think + 1.0, T.think + 1.16, t));
      if (span > 0) {
        pen.path([[a[0], y + 8], [a[0], y], [b[0], y], [b[0], y + 8]], { color: th.ink, lw: 1.8, to: span });
        pen.chip((a[0] + b[0]) / 2, y, GAP, { size: 11.5, fg: th.ink, alpha: win(0.5, 1, span) });
      }
    }, scale, tilt));
  }

  const onChart = (p: Point): Point => [cx + p[0] * scale, cy + p[1] * scale];
  const middle = (airline: typeof first): Point => {
    const m = wholeMark(plot, airline);
    return onChart([m.x + m.w / 2, m.y + m.h * 0.55]);
  };
  const onSecond = middle(second);
  const onFirst = middle(first);
  const corner = onChart([0, -size.h / 2 + 34]);

  /* the questions that cannot take hold */
  const falls = [
    { at: 0.62, from: onSecond, text: 'Which flights?' },
    { at: 0.9, from: onFirst, text: 'At every airport?' },
    { at: 1.15, from: corner, text: 'Who checked this?' },
  ];
  falls.forEach(({ at, from: p, text }, i) => {
    const f = win(T.dead + at, T.dead + at + 0.62, t);
    if (f <= 0 || f >= 1 || live > 0) return;
    const R = rng(90 + i);
    const g = win(0.2, 1, f);
    const side = i === 1 ? -1 : 1;
    pen.chip(p[0] + side * (26 + 64 * g), p[1] - 18 + 430 * g * g, text, {
      size: P ? 12 : 14,
      fg: th.ink,
      border: th.lineStrong,
      scale: ease.back(win(0, 0.12, f)),
      turn: side * g * (0.5 + R() * 0.5),
      alpha: 1 - win(0.75, 1, f),
    });
  });

  /* your hand, and where it has been */
  if (t > T.dead + 0.2 && leave < 1) {
    const door: Point = P ? [304, 436] : [592, 520];
    const at = travel([
      [T.dead + 0.2, dw + 30, pen.dh - 20],
      [T.dead + 0.56, ...onSecond],
      [T.dead + 0.7, ...onSecond],
      [T.dead + 0.86, ...onFirst],
      [T.dead + 0.98, ...onFirst],
      [T.dead + 1.12, ...corner],
      [T.think, ...corner],
      [T.think + 0.2, ...door],
      [T.think + 0.46, ...onSecond],
      [T.think + 0.58, ...onSecond],
      [T.think + 0.76, ...onFirst],
      [T.think + 0.88, ...onFirst],
      [T.think + 1.2, ...door],
    ], t);
    const press = [0.58, 0.88, 1.12].reduce((m, p) => Math.max(m, win(T.dead + p, T.dead + p + 0.08, t) * (1 - win(T.dead + p + 0.08, T.dead + p + 0.16, t))), 0);
    for (const [p, q] of [[0.6, onSecond], [0.88, onFirst], [1.13, corner]] as const) pen.ripple(q[0], q[1], win(T.dead + p, T.dead + p + 0.2, t), 26, th.muted);
    for (const [p, q] of [[0.48, onSecond], [0.78, onFirst]] as const) pen.ripple(q[0], q[1], win(T.think + p, T.think + p + 0.24, t), 34, '#ffffff');
    if (live > 0) {
      const feet = { alpha: 1 - leave, edge: 'rgba(24,24,27,0.62)' };
      const foot = P ? 17 : 23;
      walk(pen, curve([door[0], door[1] - 12], [door[0], onSecond[1] + 70], [onSecond[0] + 70, onSecond[1] + 6], [onSecond[0] + 8, onSecond[1] + 2]), win(T.think + 0.22, T.think + 0.48, t), foot, th.yellow, { ...feet, steps: P ? 5 : 6 });
      walk(pen, curve([onSecond[0] - 16, onSecond[1]], [onSecond[0] - 60, onSecond[1] - 14], [onFirst[0] + 60, onFirst[1] - 14], [onFirst[0] + 4, onFirst[1]]), win(T.think + 0.58, T.think + 0.78, t), foot, th.yellow, { ...feet, steps: P ? 5 : 6 });
    }
    const asks = win(T.think + 1.12, T.think + 1.26, t);
    pen.chip(door[0] - (P ? 122 : 150), door[1] + (P ? 6 : 8), 'Is that true at every airport?', {
      size: P ? 12.5 : 15,
      fg: '#18181b',
      bg: th.yellow,
      border: th.yellowDeep,
      alpha: asks * (1 - leave),
      scale: ease.back(win(T.think + 1.12, T.think + 1.3, t)),
    });
    pen.cursor(at[0], at[1], { alpha: win(T.dead + 0.2, T.dead + 0.35, t) * (1 - leave), press, name: live > 0.5 ? 'you' : undefined, size: P ? 0.95 : 1.15 });
  }

  /* five steps, and then five panels: the next scene takes the bars */
  if (t > T.word) {
    drawWord(pen, {
      grow: (i) => win(T.word + 0.12 + i * 0.06, T.word + 0.42 + i * 0.06, t),
      drop: (i) => win(T.word + 0.3 + i * 0.08, T.word + 0.72 + i * 0.08, t),
      trail: win(T.word + 0.82, T.word + 1.08, t),
      alpha: 1 - win(T.c - 0.1, T.c + 0.04, t),
      bars: t < T.c - 0.1,
      clock,
    });
  }
}
