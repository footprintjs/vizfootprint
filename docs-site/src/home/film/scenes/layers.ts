/** The last shot: the word comes back, and its five bars open into the five layers it stands on. */
import { ease, lerp, win, type Point } from '../math';
import type { Pen } from '../pen';
import { T } from '../timeline';
import { tileLetter } from './chainlist';
import { drawWord, wordBars } from './word';

const LAYERS = [
  { name: 'Data', has: 'rows in memory or in DuckDB' },
  { name: 'Charts', has: 'ours, or the library you use now' },
  { name: 'Steps', has: 'one log: who, what and why' },
  { name: 'Agent', has: 'reads, points, filters, asks first' },
  { name: 'Story', has: 'notes, reports and slides' },
] as const;

export function finale(pen: Pen, t: number, clock: number) {
  if (t < T.end) return;
  if (t < T.layers + 0.1) {
    drawWord(pen, {
      grow: (i) => win(T.end + 0.02 + i * 0.05, T.end + 0.32 + i * 0.05, t),
      drop: (i) => win(T.end + 0.02 + i * 0.05, T.end + 0.46 + i * 0.05, t),
      from: (i) => tileLetter(pen, i),
      trail: win(T.end + 0.62, T.end + 0.86, t),
      names: win(T.end + 0.72, T.end + 0.92, t),
      alpha: 1 - win(T.layers - 0.06, T.layers + 0.08, t),
      bars: t < T.layers - 0.06,
      clock,
    });
  }
  if (t >= T.layers - 0.06) stack(pen, t, clock);
}

function stack(pen: Pen, t: number, clock: number) {
  const { P, th } = pen;
  const cx = P ? 112 : 270;
  const half = P ? 100 : 196;
  const deep = P ? 30 : 54;
  const step = P ? 80 : 88;
  const base = P ? 408 : 452;
  const thick = P ? 9 : 14;
  const at = (i: number) => base - i * step;
  const bars = wordBars(pen);

  /* the line of thought runs up through every layer */
  const rise = win(T.layers + 1.3, T.layers + 1.9, t);
  LAYERS.forEach((layer, i) => {
    /* the bar rises and flattens, slides into the stack, and opens */
    const p = win(T.layers - 0.06 + (4 - i) * 0.05, T.layers + 0.8 + (4 - i) * 0.05, t);
    const lift = ease.inOut(win(0, 0.46, p));
    const slide = ease.inOut(win(0.3, 0.72, p));
    const open = ease.out(win(0.6, 1, p));
    const named = win(0.86, 1, p);
    const bar = bars[i]!;
    const x = lerp(bar.x + bar.w / 2, cx, slide);
    const y = lerp(bar.y, at(i), lift);
    const wide = lerp(bar.w / 2, half, slide);
    const d = deep * open;
    const h = lerp(bar.h, thick, lift);
    const story = i === 4;
    const edge = story ? th.yellow : th.agent;
    const top: Point[] = [[x - wide, y], [x, y - d], [x + wide, y], [x, y + d]];
    pen.shape([[x - wide, y], [x, y + d], [x + wide, y], [x + wide, y + h], [x, y + d + h], [x - wide, y + h]], { fill: edge });
    pen.shape([[x + wide, y], [x, y + d], [x, y + d + h], [x + wide, y + h]], { fill: story ? th.yellowInk : th.agentDeep, alpha: open * (story ? 0.55 : 1) });
    if (open > 0) {
      const pulse = visit(clock, i) * win(0.9, 1, rise);
      pen.shape(top, { fill: story ? th.yellow : th.card, stroke: story ? th.yellowDeep : th.agent, lw: 1.8 });
      pen.shape(top, { fill: story ? '#ffffff' : th.agent, alpha: 0.16 * pulse });
      pen.faded(win(0.5, 1, open), () => contents(pen, i, cx, y, half, deep));
    }
    const lx = P ? 222 : 506;
    pen.path([[cx + half + 5, y], [lx - 8, y]], { color: th.lineStrong, lw: 1.5, to: named });
    pen.text(layer.name, lx, y - (P ? 7 : 9), { size: P ? 15 : 21, weight: 760, base: 'middle', alpha: named });
    if (P) pen.para(layer.has, lx, y + 4, 134, { size: 10.6, color: th.muted, alpha: named, lh: 13 });
    else pen.text(layer.has, lx, y + 13, { size: 14, color: th.muted, base: 'middle', alpha: named });
  });
  const line: Point[] = [[cx, at(0)], [cx, at(4)]];
  pen.path(line, { color: th.ink, lw: P ? 2 : 3, to: ease.inOut(rise), alpha: 0.85, dash: [1, 7] });
  LAYERS.forEach((_, i) => {
    const on = ease.back(win(i / 5, i / 5 + 0.2, rise));
    pen.dot(cx, at(i), (P ? 4.5 : 7) * on, i === 4 ? '#ffffff' : th.yellow);
    pen.ring(cx, at(i), (P ? 4.5 : 7) * on, '#18181b', 2);
  });
  if (rise >= 1) pen.comet(line, (clock * 0.42) % 1.25, th.yellowDeep, 1, P ? 2.6 : 3.6);

  /* two hands on the same stack */
  const both = win(T.layers + 1.7, T.layers + 2.1, t);
  pen.agent(P ? 190 : cx + half * 0.56, at(3) + (P ? 4 : 10), P ? 34 : 56, { clock, alpha: both, look: [cx, at(1)], happy: 1 });
  pen.cursor(cx - half * 0.66, at(1) - (P ? 10 : 8) + Math.sin(clock * 1.4) * 2, { alpha: both, name: 'you', size: P ? 0.85 : 1.1 });
  pen.chip(P ? 180 : 380, P ? 459 : 542, 'Built in layers. Use one, or all of them.', { size: P ? 11.5 : 14.5, fg: th.bg, bg: th.ink, border: th.ink, alpha: both, scale: ease.back(both) });
}

/** A light that visits each layer in turn. */
function visit(clock: number, i: number) {
  const f = ((clock * 0.42) % 1.25) * 4;
  return Math.max(0, 1 - Math.abs(f - i) * 1.6);
}

/** A hint of what each layer holds, drawn flat on its plate. */
function contents(pen: Pen, i: number, cx: number, y: number, half: number, deep: number) {
  const th = pen.th;
  /** u runs along the right-hand edge and v along the left-hand one, both -1 to 1. */
  const on = (u: number, v: number): Point => [cx + (u - v) * half * 0.5, y + (u + v) * deep * 0.5];
  const quad = (u0: number, v0: number, u1: number, v1: number) => [on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)];
  if (i === 0) {
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) pen.shape(quad(-0.78 + k * 0.4, -0.62 + r * 0.44, -0.48 + k * 0.4, -0.34 + r * 0.44), { fill: k === 0 ? th.agent : th.lineStrong, alpha: k === 0 ? 0.7 : 0.8 });
  }
  if (i === 1) {
    [0.35, 0.6, 0.45, 0.85].forEach((h, k) => {
      const [x, b] = on(-0.6 + k * 0.28, 0.5 - k * 0.28);
      const w = half * 0.1;
      const tall = deep * h * 1.1;
      pen.box(x - w / 2 - half * 0.28, b - tall, w, tall, { r: [2, 2, 0, 0], fill: k === 3 ? th.second : th.first });
    });
  }
  if (i === 2) {
    const path = [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7].map((u) => on(u, 0.46));
    pen.path(path, { color: th.lineStrong, lw: 2.4 });
    path.forEach((p, k) => pen.dot(p[0], p[1], half * 0.035, k === 3 ? th.yellow : th.agent));
  }
  if (i === 4) {
    for (let k = 0; k < 3; k++) pen.shape(quad(-0.8 + k * 0.56, -0.5, -0.36 + k * 0.56, 0.4), { fill: '#ffffff', stroke: th.yellowInk, lw: 1.2 });
  }
}
