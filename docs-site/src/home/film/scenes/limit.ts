/** The limit: the steps are shown, the model's own reasoning is not, and a step can be wrong. */
import type { Rect } from '../bars';
import { ease, lerp, win, type Point } from '../math';
import type { Pen } from '../pen';
import { THOUGHTS } from '../thoughts';
import { T } from '../timeline';
import { nodeAt } from './rail';

export function limit(pen: Pen, t: number) {
  if (t < T.limit || t > T.chain + 0.1) return;
  const { P, th } = pen;
  const out = win(T.chain - 0.1, T.chain + 0.06, t);
  const secret: Rect = P ? { x: 8, y: 10, w: 344, h: 92 } : { x: 60, y: 34, w: 640, h: 112 };
  const list: Rect = P ? { x: 8, y: 120, w: 344, h: 340 } : { x: 60, y: 174, w: 640, h: 360 };
  const row = P ? 47 : 49;
  const rowAt = (i: number): Point => [list.x + (P ? 28 : 44), list.y + (P ? 62 : 76) + i * row];

  pen.faded(1 - out, () => {
    /* what nobody can check */
    const a = ease.out(win(T.limit + 0.3, T.limit + 0.56, t));
    const left = secret.x + (P ? 58 : 82);
    const mid = secret.y + secret.h / 2;
    pen.faded(a, () => {
      pen.box(secret.x, secret.y + (1 - a) * 18, secret.w, secret.h, { r: 16, fill: th.cardAlt, stroke: th.faint, lw: 1.6, dash: [7, 6] });
      pen.lock(secret.x + (P ? 30 : 44), mid, P ? 1.5 : 2.1, th.muted);
      pen.text('The model’s private reasoning', left, mid - (P ? 11 : 13), { size: P ? 14.5 : 20, weight: 740, base: 'middle', color: th.muted });
      pen.text(P ? 'Not shown. Nobody can check it.' : 'Not shown, because nobody can check it.', left, mid + (P ? 11 : 14), { size: P ? 12 : 15, base: 'middle', color: th.muted });
    });

    /* what anybody can: the steps leave their line and become a list */
    const b = ease.out(win(T.limit + 0.16, T.limit + 0.44, t));
    pen.faded(b, () => {
      pen.box(list.x, list.y + (1 - b) * 18, list.w, list.h, { r: 16, fill: th.card, stroke: th.agent, lw: 1.8, shadow: true });
      pen.text('What was done on the charts', list.x + (P ? 16 : 26), list.y + (P ? 24 : 34), { size: P ? 14.5 : 20, weight: 740, base: 'middle' });
    });
    const line = 1 - win(T.limit, T.limit + 0.12, t);
    pen.path([nodeAt(pen, 0), nodeAt(pen, 5)], { color: th.ink, lw: P ? 3 : 4, alpha: line });
    const flag = win(T.limit + 1.02, T.limit + 1.24, t);
    THOUGHTS.forEach((thought, i) => {
      const f = ease.inOut(win(T.limit + 0.02 + i * 0.03, T.limit + 0.46 + i * 0.03, t));
      const there = win(T.limit + 0.44 + i * 0.05, T.limit + 0.62 + i * 0.05, t);
      const node = nodeAt(pen, i);
      const [tx, ty] = rowAt(i);
      const [x, y] = [lerp(node[0], tx, f), lerp(node[1], ty, f)];
      const r = lerp(P ? 11 : 16, P ? 11 : 14, f);
      const wrong = i === 2 ? flag : 0;
      pen.box(list.x + (P ? 8 : 14), ty - row / 2 + 3, list.w - (P ? 16 : 28), row - 6, { r: 10, fill: th.amber, alpha: 0.12 * wrong });
      if (i > 0) pen.box(tx - 1, ty - row + r, 2, row - r * 2, { r: 1, fill: th.lineStrong, alpha: there });
      pen.dot(x, y, r, thought.by === 'agent' ? th.agent : th.yellow);
      pen.ring(x, y, r, thought.by === 'agent' ? th.agentDeep : th.ink, 1.6, 1 - f);
      pen.text(String(thought.n), x, y + 0.5, { size: r * 0.95, weight: 800, color: thought.by === 'agent' ? '#ffffff' : '#18181b', align: 'center', base: 'middle' });
      pen.text(thought.text, tx + (P ? 19 : 28) + (1 - ease.out(there)) * 14, ty, { size: P ? 12 : 16, weight: 640, base: 'middle', alpha: there });
      pen.chip(list.x + list.w - (P ? 46 : 92), P ? ty - row / 2 + 2 : ty, P ? 'total only' : 'true of the total only', { size: P ? 9.5 : 12.5, fg: th.amber, border: th.amber, alpha: wrong, scale: ease.back(wrong) });
    });
  });
}
