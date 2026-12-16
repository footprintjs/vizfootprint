/** The five steps in a column, joined by footprints. */
import { STEPS } from '../../copy.ts';
import { curve, ease, win } from '../math';
import type { Pen } from '../pen';
import { T } from '../timeline';
import { walk } from './opening';
import type { Letter } from './word';

const columnOf = (pen: Pen) => (pen.P ? { x: 34, top: 32, step: 92, size: 42 } : { x: 110, top: 56, step: 108, size: 58 });

/** Where letter `i` sits on its tile, for the word that picks it up next. */
export function tileLetter(pen: Pen, i: number): Letter {
  const { x, top, step, size } = columnOf(pen);
  return { x, y: top + i * step + size * 0.26, size: size * 0.72 };
}

export function chainlist(pen: Pen, t: number) {
  if (t < T.chain - 0.02 || t > T.end + 0.3) return;
  const { P, th } = pen;
  const { x, top, step, size } = columnOf(pen);
  const words = 1 - win(T.end - 0.12, T.end + 0.02, t);
  const tiles = 1 - win(T.end, T.end + 0.24, t);
  STEPS.forEach(({ letter, line, why }, i) => {
    const at = T.chain + 0.08 + i * 0.32;
    const p = win(at, at + 0.26, t);
    const y = top + i * step;
    if (i > 0) {
      const sway = i % 2 ? 1 : -1;
      const path = curve([x, y - step + size * 0.62], [x + 16 * sway, y - step * 0.6], [x - 16 * sway, y - step * 0.42], [x, y - size * 0.66]);
      walk(pen, path, win(at - 0.2, at + 0.05, t), P ? 14 : 18, th.yellowDeep, { alpha: 0.95 * words, steps: 3 });
    }
    if (p <= 0) return;
    pen.within(x, y, () => {
      pen.box(-size / 2, -size / 2, size, size, { r: size * 0.26, fill: th.yellow, alpha: tiles });
      if (t < T.end) pen.glyph(letter, 0, size * 0.26, size * 0.72, { fill: '#18181b' });
    }, ease.back(p));
    const slide = (1 - ease.out(p)) * 18;
    pen.text(line, x + size * 0.82 + slide, y - (P ? 9 : 12), { size: P ? 17 : 25, weight: 760, base: 'middle', alpha: p * words });
    pen.text(why, x + size * 0.82 + slide, y + (P ? 11 : 16), { size: P ? 12.5 : 17, color: th.muted, base: 'middle', alpha: win(0.3, 1, p) * words });
  });
}
