/** T: three steps become three pages, and every sentence keeps its thread to the chart. */
import { AIRPORTS } from '../../flights.ts';
import { drawBars, pairTop, type BarsLook, type Rect } from '../bars';
import { curve, ease, lerp, travel, win, type Point } from '../math';
import type { Pen } from '../pen';
import { T } from '../timeline';
import { drawRail, nodeAt } from './rail';

interface Page {
  /** The step it opens, counted from 0. */
  readonly step: number;
  readonly before: string;
  readonly cited: string;
  readonly after: string;
  readonly look: BarsLook;
}

const PAGES: readonly Page[] = [
  { step: 2, before: 'In total, ', cited: 'America West', after: ' is late less often.', look: { split: 0, focus: (airline) => (airline === 'America West' ? 1 : 0.25) } },
  { step: 4, before: 'But Alaska wins at ', cited: 'all five airports', after: '.', look: { split: 1, focus: (airline) => (airline === 'Alaska' ? 1 : 0.35) } },
  { step: 5, before: 'Most America West flights used ', cited: 'Phoenix', after: ', where few run late.', look: { split: 1, volume: 1, focus: (airline, airport) => (airline === 'America West' && airport === 'Phoenix' ? 1 : 0.22) } },
];

function pageRect(pen: Pen, i: number, t: number): Rect {
  if (!pen.P) return { x: 14 + i * 248, y: 24, w: 236, h: 346 };
  /* on a phone the pages go by one at a time */
  const at = ease.inOut(win(T.t + 1.0, T.t + 1.3, t)) + ease.inOut(win(T.t + 2.05, T.t + 2.35, t));
  return { x: 48 + (i - at) * 284, y: 6, w: 264, h: 282 };
}

/** Words that wrap, with one phrase marked. Returns the middle of the phrase's underline. */
function sentence(pen: Pen, page: Page, x: number, y: number, maxW: number, size: number, lit: number): Point {
  const split = (text: string, on: boolean) => text.trim().split(' ').filter(Boolean).map((word) => ({ word, on, tight: false }));
  const after = split(page.after, false);
  /* a full stop belongs to the word before it */
  if (after.length && !page.after.startsWith(' ')) after[0]!.tight = true;
  const space = pen.width(' ', size, 720);
  let cx = x;
  let cy = y;
  let mid: [number, number, number] = [0, 0, 0];
  for (const { word, on, tight } of [...split(page.before, false), ...split(page.cited, true), ...after]) {
    const width = pen.width(word, size, 720);
    if (tight) cx -= space;
    else if (cx > x && cx + width > x + maxW) {
      cx = x;
      cy += size * 1.26;
    }
    if (on) {
      pen.box(cx - 1, cy + size * 0.62, width + 2, size * 0.5, { r: 2, fill: pen.th.yellow, alpha: 0.45 + 0.55 * lit });
      mid = [mid[0] + cx + width / 2, mid[1] + cy + size, mid[2] + 1];
    }
    pen.text(word, cx, cy, { size, weight: 720, base: 'top' });
    cx += width + space;
  }
  return [mid[0] / Math.max(1, mid[2]), mid[1] / Math.max(1, mid[2])];
}

export function tell(pen: Pen, t: number) {
  if (t < T.t - 0.02 || t > T.limit + 0.1) return;
  const { P, th } = pen;
  const out = win(T.limit - 0.08, T.limit + 0.08, t);
  const lit = win(T.t + 1.62, T.t + 1.8, t) * (1 - win(T.t + 2.6, T.t + 2.8, t));
  /* the next scene takes the steps over as it starts */
  if (t < T.limit) drawRail(pen, { shown: () => 1, at: 5, branch: 1 - win(T.t + 0.1, T.t + 0.3, t) });
  pen.faded(1 - out, () => {
    let phrase: Point = [0, 0];
    let plot2: Rect = { x: 0, y: 0, w: 1, h: 1 };
    PAGES.forEach((page, i) => {
      const p = win(T.t + 0.2 + i * 0.22, T.t + 0.62 + i * 0.22, t);
      if (p <= 0) return;
      const r = pageRect(pen, i, t);
      const node = nodeAt(pen, page.step);
      const f = ease.out(p);
      const cx = lerp(node[0], r.x + r.w / 2, f);
      const cy = lerp(node[1], r.y + r.h / 2, f);
      const k = lerp(0.08, 1, f);
      const size = P ? 17 : 17.5;
      const plot: Rect = P
        ? { x: -r.w / 2 + 22, y: -r.h / 2 + 120, w: r.w - 44, h: r.h - 152 }
        : { x: -r.w / 2 + 20, y: -r.h / 2 + 156, w: r.w - 40, h: r.h - 194 };
      /* the thread back to the step */
      const top: Point = [cx, cy + (r.h / 2) * k];
      pen.path(curve(top, [top[0], top[1] + 34], [node[0], node[1] - 44], [node[0], node[1] - (P ? 12 : 17)]), { color: th.agent, lw: 2, alpha: 0.75 * win(0.6, 1, p), dash: [2, 5] });
      pen.within(cx, cy, () => {
        pen.box(-r.w / 2, -r.h / 2, r.w, r.h, { r: 14, fill: th.card, stroke: i === 1 && lit > 0 ? th.yellowDeep : th.line, lw: i === 1 && lit > 0 ? 2 : 1, shadow: true });
        pen.text(`${i + 1}`, -r.w / 2 + 18, -r.h / 2 + 16, { size: 12, weight: 760, color: th.faint, base: 'top' });
        const mid = sentence(pen, page, -r.w / 2 + 18, -r.h / 2 + 38, r.w - 34, size, i === 1 ? lit : 0);
        const look: BarsLook = i === 1
          ? { ...page.look, focus: (airline) => (airline === 'Alaska' ? 1 : lerp(0.35, 0.12, lit)) }
          : page.look;
        drawBars(pen, plot, { ...look, size: P ? 9.5 : 10, axis: 0, values: i === 1 ? 0 : 1 });
        if (i === 1) {
          phrase = [cx + mid[0] * k, cy + mid[1] * k];
          plot2 = { x: cx + plot.x * k, y: cy + plot.y * k, w: plot.w * k, h: plot.h * k };
        }
      }, k);
    });

    /* press a phrase, and its marks answer */
    if (lit > 0) {
      AIRPORTS.forEach((airport, i) => {
        const to = pairTop(plot2, 'Alaska', airport, { split: 1 });
        const path = curve([phrase[0], phrase[1] + 4], [phrase[0], phrase[1] + 40], [to[0], to[1] - 44], [to[0], to[1] - 3]);
        pen.path(path, { color: th.yellowDeep, lw: 2, to: ease.inOut(win(T.t + 1.66 + i * 0.04, T.t + 1.94 + i * 0.04, t)), alpha: lit });
        pen.ring(to[0], to[1] - 2, 6 * ease.back(win(T.t + 1.9 + i * 0.04, T.t + 2.02 + i * 0.04, t)), th.yellowDeep, 2.4, lit);
      });
    }
    const rest: Point = P ? [300, 300] : [420, 400];
    const hand = travel([
      [T.t + 1.16, pen.dw + 20, pen.dh],
      [T.t + 1.52, phrase[0] + 4, phrase[1] + 2],
      [T.t + 2.5, phrase[0] + 4, phrase[1] + 2],
      [T.t + 2.86, rest[0], rest[1]],
    ], t);
    pen.ripple(phrase[0] + 4, phrase[1] + 2, win(T.t + 1.56, T.t + 1.8, t), 32, th.yellowDeep);
    pen.cursor(hand[0], hand[1], { alpha: win(T.t + 1.16, T.t + 1.3, t) * (1 - win(T.t + 2.7, T.t + 2.86, t)), name: P ? undefined : 'a reader', size: P ? 0.95 : 1.15 });
  });
}
