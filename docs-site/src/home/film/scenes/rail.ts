/** The steps as a line: the same six thoughts, kept in order, with room for a second path. */
import { along, clamp, curve, ease, lerp, win, type Point } from '../math';
import type { Pen } from '../pen';
import { THOUGHTS, colorOf } from '../thoughts';

export const nodeAt = (pen: Pen, i: number): Point => (pen.P ? [30 + i * 60, 338] : [124 + i * 106, 450]);
export const branchEnd = (pen: Pen): Point => (pen.P ? [210, 404] : [486, 522]);

/** The way out of step 3 and down to the second path. */
export function branchPath(pen: Pen): Point[] {
  const a = nodeAt(pen, 2);
  const b = branchEnd(pen);
  const mid = lerp(a[0], b[0], 0.45);
  return curve(a, [mid, a[1]], [mid, b[1]], b);
}

/** Where the handle is. Whole numbers are steps. */
export function railPoint(pen: Pen, pos: number): Point {
  const i = clamp(Math.floor(pos), 0, 4);
  const a = nodeAt(pen, i);
  const b = nodeAt(pen, i + 1);
  return [lerp(a[0], b[0], pos - i), a[1]];
}

export interface RailLook {
  readonly alpha?: number;
  /** How far in each step is. */
  readonly shown: (i: number) => number;
  /** The step the screen is showing. */
  readonly at?: number;
  readonly branch?: number;
}

export function drawRail(pen: Pen, look: RailLook) {
  const th = pen.th;
  const r = pen.P ? 11 : 16;
  pen.faded(look.alpha ?? 1, () => {
    const line = win(0, 1, look.shown(0));
    const a = nodeAt(pen, 0);
    const b = nodeAt(pen, 5);
    pen.path([a, b], { color: th.lineStrong, lw: pen.P ? 3 : 4, to: line });
    if (look.at !== undefined) pen.path([a, railPoint(pen, look.at)], { color: th.ink, lw: pen.P ? 3 : 4, alpha: line });
    const branch = clamp(look.branch ?? 0);
    if (branch > 0) {
      const path = branchPath(pen);
      const f = ease.inOut(win(0, 0.7, branch));
      pen.path(path, { color: th.yellowDeep, lw: pen.P ? 3 : 4, to: f });
      const end = along(path, 1);
      const on = ease.back(win(0.6, 1, branch));
      pen.dot(end[0], end[1], r * on, th.yellow);
      pen.ring(end[0], end[1], r * on, th.ink, 1.6);
      pen.text('4', end[0], end[1] + 0.5, { size: r * 0.95, weight: 800, color: '#18181b', align: 'center', base: 'middle', alpha: win(0.8, 1, branch) });
      pen.text('without Phoenix', end[0] + r + 9, end[1], { size: pen.P ? 11 : 13.5, weight: 680, base: 'middle', alpha: win(0.7, 1, branch) });
    }
    THOUGHTS.forEach((thought, i) => {
      const p = ease.back(clamp(look.shown(i)));
      if (p <= 0) return;
      const [x, y] = nodeAt(pen, i);
      const past = look.at === undefined || i <= look.at + 0.02;
      pen.dot(x, y, r * p, past ? colorOf(pen, thought.by) : th.card);
      pen.ring(x, y, r * p, past ? (thought.by === 'person' ? th.ink : th.agentDeep) : th.lineStrong, 1.6);
      pen.text(String(thought.n), x, y + 0.5, { size: r * 0.95, weight: 800, color: past ? (thought.by === 'agent' ? '#ffffff' : '#18181b') : th.faint, align: 'center', base: 'middle', alpha: p });
    });
  });
}
