/** H and A: thoughts land on marks, a person asks the chart again, and the answer turns round. */
import { AIRLINES, AIRPORTS } from '../../flights.ts';
import { drawBars, lerpRect, markAt, wholeMark, wholeTop, type BarsLook, type Mark, type Rect } from '../bars';
import { curve, ease, lerp, travel, win, type Point } from '../math';
import type { Pen } from '../pen';
import { drawHook, drawStrip, hookFrom, stripOf } from '../thoughts';
import { T } from '../timeline';
import { cardRect, plotIn } from './connect';
import { GAP } from './opening';

const first = AIRLINES[0]!;
const second = AIRLINES[1]!;

/** Where the chart stands through these chapters. */
export const mainPlot = (pen: Pen): Rect =>
  pen.P ? { x: 36, y: 138, w: 314, h: 222 } : { x: 200, y: 176, w: 500, h: 262 };

/** A chart on its own card. */
export function chartCard(pen: Pen, r: Rect, size: number, look: BarsLook, stroke = pen.th.line) {
  const left = pen.P ? 30 : 44;
  pen.box(r.x - left, r.y - size * 3.5, r.w + left + (pen.P ? 8 : 22), r.h + size * 6.2, { r: 16, fill: pen.th.card, stroke, lw: stroke === pen.th.line ? 1 : 1.8, shadow: true });
  drawBars(pen, r, { size, title: 'Share of flights delayed', ...look });
}

/** From a card down to the side of a mark, so the line never crosses the mark's number. */
function sidePath(from: Point, mark: Mark, side: -1 | 1): Point[] {
  const x = side < 0 ? mark.x : mark.x + mark.w;
  const y = mark.y + Math.min(mark.h * 0.4, 28);
  return curve(from, [from[0], lerp(from[1], y, 0.72)], [x + side * 54, y], [x + side * 2, y]);
}

/** From a card down to a point it arrives at from above. */
function dropPath(from: Point, to: Point): Point[] {
  const dy = to[1] - from[1];
  return curve(from, [from[0], from[1] + dy * 0.55], [to[0], to[1] - dy * 0.5], to);
}

/** How many cards the strip has moved along. */
export function offsetAt(t: number) {
  return ease.inOut(win(T.a + 0.3, T.a + 0.6, t)) + ease.inOut(win(T.a + 1.72, T.a + 2.0, t)) + ease.inOut(win(T.turn + 0.95, T.turn + 1.25, t));
}

/** The chart as it stands at this moment, so the next chapter can pick it up unchanged. */
export function chartLook(t: number): BarsLook {
  const one = win(T.h + 0.92, T.h + 1.06, t) * (1 - win(T.h + 1.42, T.h + 1.56, t));
  const two = win(T.h + 1.48, T.h + 1.62, t) * (1 - win(T.h + 1.98, T.h + 2.12, t));
  const all = win(T.a + 2.1, T.a + 2.3, t) * (1 - win(T.turn + 0.5, T.turn + 0.7, t));
  const phoenix = win(T.turn + 1.5, T.turn + 1.7, t);
  return {
    split: win(T.a + 1.02, T.a + 1.68, t),
    volume: win(T.turn + 0.82, T.turn + 1.36, t),
    focus: (airline, airport) => {
      let dim = airline === first ? two : one;
      if (airline === second) dim = Math.max(dim, all * 0.7);
      if (!(airline === second && airport === 'Phoenix')) dim = Math.max(dim, phoenix * 0.8);
      return 1 - dim;
    },
  };
}

export function hook(pen: Pen, t: number, clock: number) {
  if (t < T.h - 0.05 || t > T.r + 0.1) return;
  const { P, th } = pen;
  const strip = stripOf(pen);
  const offset = offsetAt(t);
  const look = chartLook(t);
  const size = P ? 10.5 : 13;
  const away = (a: number, b: number) => 1 - win(a, b, t);
  const from = (i: number) => hookFrom(strip, i, offset);

  /* the first chart of the last chapter grows into this one */
  const r = lerpRect(plotIn(pen, cardRect(pen, 0)), mainPlot(pen), ease.inOut(win(T.h + 0.02, T.h + 0.36, t)));
  const tall = markAt(r, second, 'Phoenix', look);

  /** Each thought lands on its marks. */
  const threads = () => {
    drawHook(pen, sidePath(from(0), wholeMark(r, first, look), -1), win(T.h + 0.66, T.h + 0.98, t), th.agent, { alpha: away(T.h + 1.4, T.h + 1.56) });
    drawHook(pen, sidePath(from(1), wholeMark(r, second, look), -1), win(T.h + 1.24, T.h + 1.54, t), th.agent, { alpha: away(T.h + 1.98, T.h + 2.12) });
    const between = away(T.a + 0.6, T.a + 0.74);
    if (t > T.h + 1.86 && between > 0) {
      const a = wholeTop(r, first, look);
      const b = wholeTop(r, second, look);
      const y = Math.min(a[1], b[1]) - (P ? 26 : 34);
      const mid = (a[0] + b[0]) / 2;
      const gap = win(T.h + 2.1, T.h + 2.32, t);
      const span = ease.out(gap) / 2;
      drawHook(pen, dropPath(from(2), [mid, y - 2]), win(T.h + 1.86, T.h + 2.14, t), th.agent, { alpha: between, ring: 5 });
      pen.path([[a[0], y + 8], [a[0], y], [b[0], y], [b[0], y + 8]], { color: th.agent, lw: 2, from: 0.5 - span, to: 0.5 + span, alpha: between });
      pen.chip(mid, y + (P ? 17 : 22), P ? GAP : `${GAP} lower`, { size: P ? 10 : 12.5, fg: th.ink, alpha: between * win(0.6, 1, gap) });
    }
    if (t > T.a + 1.9) {
      /* one thought, five marks: a line across the top with a drop to each */
      const on = away(T.turn + 0.5, T.turn + 0.66);
      const y = r.y - (P ? 4 : 5);
      const drops = AIRPORTS.map((airport): Point => {
        const m = markAt(r, first, airport, look);
        return [m.x + m.w / 2, m.y - (P ? 19 : 23)];
      });
      const join: Point = [from(4)[0], y];
      const spread = ease.out(win(T.a + 2.2, T.a + 2.42, t));
      drawHook(pen, [from(4), join], win(T.a + 2.0, T.a + 2.22, t), th.agent, { alpha: on, ring: 0, lw: 1.8 });
      pen.path([[lerp(join[0], drops[0]![0], spread), y], [lerp(join[0], drops[4]![0], spread), y]], { color: th.agent, lw: 1.8, alpha: on * Math.min(1, spread * 4) });
      drops.forEach((to, i) => drawHook(pen, [[to[0], y], to], win(T.a + 2.3 + (4 - i) * 0.05, T.a + 2.5 + (4 - i) * 0.05, t), th.agent, { alpha: on, ring: P ? 3.6 : 4.4, lw: 1.8 }));
    }
    drawHook(pen, sidePath(from(5), tall, 1), win(T.turn + 1.4, T.turn + 1.7, t), th.agent, { ring: 6 });
  };
  pen.faded(win(T.h + 0.02, T.h + 0.16, t), () => chartCard(pen, r, size, { ...look, between: threads }));

  /* the cards of the chain */
  const cardIn = [
    win(T.h + 0.42, T.h + 0.74, t),
    win(T.h + 1.06, T.h + 1.38, t),
    win(T.h + 1.64, T.h + 1.96, t),
    win(T.a + 0.46, T.a + 0.8, t),
    win(T.a + 1.86, T.a + 2.16, t),
    win(T.turn + 1.14, T.turn + 1.46, t),
  ];
  drawStrip(pen, strip, offset, (i) => cardIn[i]!, (i) => (i === 2 ? { note: 'only in total', noteOn: win(T.a + 1.66, T.a + 1.82, t) } : {}));

  /* a person steps in: the chart's own control, and what it offers */
  const splitBy: Point = P ? [308, 122] : [652, 152];
  const open = win(T.a + 0.7, T.a + 0.86, t) * away(T.a + 1.16, T.a + 1.28);
  pen.chip(splitBy[0], splitBy[1], 'Split by ▾', { size: P ? 10 : 12, fg: th.ink, border: th.lineStrong, alpha: win(T.a + 0.04, T.a + 0.2, t) * away(T.a + 1.16, T.a + 1.28) });
  const menu: Rect = P ? { x: 230, y: 138, w: 118, h: 70 } : { x: 552, y: 172, w: 150, h: 80 };
  const row = (i: number) => menu.y + (P ? 19 : 22) + i * (P ? 30 : 35);
  if (open > 0) {
    pen.within(splitBy[0], menu.y, () => {
      pen.box(menu.x - splitBy[0], 0, menu.w, menu.h, { r: 11, fill: th.card, stroke: th.lineStrong, shadow: true });
      pen.box(menu.x - splitBy[0] + 5, 6, menu.w - 10, P ? 26 : 31, { r: 7, fill: th.yellow, alpha: 0.55 * win(T.a + 0.86, T.a + 0.94, t) });
      ['Airport', 'Nothing'].forEach((name, i) => pen.text(name, menu.x - splitBy[0] + 15, row(i) - menu.y, { size: P ? 12 : 14.5, weight: 680, base: 'middle', color: i === 0 ? th.ink : th.muted }));
    }, lerp(0.7, 1, ease.back(open)));
  }

  /* and the agent asks before it changes the view */
  const ask = win(T.turn + 0.1, T.turn + 0.3, t) * away(T.turn + 0.8, T.turn + 0.92);
  const box: Rect = P ? { x: 78, y: 206, w: 236, h: 84 } : { x: 300, y: 250, w: 304, h: 96 };
  const yes: Point = [box.x + box.w / 2 - 39, box.y + box.h - 20];
  const base = P ? 464 : 546;
  if (ask > 0) {
    pen.within(box.x + box.w / 2, box.y + box.h / 2, () => {
      const { w, h } = box;
      pen.box(-w / 2, -h / 2, w, h, { r: 14, fill: th.card, stroke: th.agent, lw: 1.8, shadow: true });
      pen.chip(-w / 2 + (P ? 30 : 36), -h / 2, 'agent', { size: P ? 9.5 : 11, fg: '#ffffff', bg: '#6747cb', border: '#6747cb' });
      pen.text('Then why is the total the other way round?', 0, -h / 2 + 20, { size: P ? 10.5 : 12.8, color: th.muted, weight: 600, align: 'center', base: 'middle' });
      pen.text('Show the number of flights instead?', 0, -h / 2 + (P ? 37 : 41), { size: P ? 11.5 : 14.5, weight: 720, align: 'center', base: 'middle' });
      pen.box(-72, h / 2 - 32, 66, 24, { r: 12, fill: th.ink });
      pen.text('Yes', -39, h / 2 - 19.5, { size: 12, weight: 700, color: th.bg, align: 'center', base: 'middle' });
      pen.box(6, h / 2 - 32, 66, 24, { r: 12, fill: th.card, stroke: th.lineStrong });
      pen.text('No', 39, h / 2 - 19.5, { size: 12, weight: 700, color: th.muted, align: 'center', base: 'middle' });
    }, ease.back(ask));
  }

  /* the agent, watching its own marks */
  const ahead: Point = t < T.h + 1.2 ? wholeTop(r, first, look) : t < T.a ? wholeTop(r, second, look) : t < T.turn + 1 ? [r.x + r.w * 0.5, r.y + r.h * 0.4] : [tall.x, tall.y];
  pen.agent(P ? 26 : 72, base, P ? 42 : 96, { clock, look: ahead, alpha: win(T.h + 0.1, T.h + 0.36, t), happy: win(T.a + 2.2, T.a + 2.5, t) });

  /* the answer, once it has turned round */
  const plate = win(T.turn + 1.86, T.turn + 2.14, t);
  if (plate > 0) {
    const p: Rect = P ? { x: 58, y: 418, w: 294, h: 44 } : { x: 168, y: 494, w: 540, h: 48 };
    pen.faded(ease.out(plate), () => pen.within(0, (1 - ease.out(plate)) * 24, () => {
      pen.box(p.x, p.y + 5, p.w, p.h, { r: 12, fill: th.yellowDeep });
      pen.box(p.x, p.y, p.w, p.h, { r: 12, fill: th.card, stroke: th.yellow, lw: 1.6 });
      pen.text(`${first}, at every airport. Phoenix hid it in the total.`, p.x + p.w / 2, p.y + p.h / 2 + 1, { size: P ? 11.4 : 18, weight: 720, align: 'center', base: 'middle' });
    }));
  }

  /* your hand */
  const door: Point = P ? [326, 436] : [716, 512];
  const hand = travel([
    [T.a + 0.1, pen.dw + 30, pen.dh],
    [T.a + 0.5, splitBy[0] + 10, splitBy[1] + 3],
    [T.a + 0.72, splitBy[0] + 10, splitBy[1] + 3],
    [T.a + 0.92, menu.x + 78, row(0) + 2],
    [T.a + 1.1, menu.x + 78, row(0) + 2],
    [T.a + 1.5, ...door],
    [T.turn + 0.3, ...door],
    [T.turn + 0.58, yes[0] + 6, yes[1] + 3],
    [T.turn + 0.78, yes[0] + 6, yes[1] + 3],
    [T.turn + 1.2, ...door],
  ], t);
  const presses = [T.a + 0.62, T.a + 1.02, T.turn + 0.66];
  const press = Math.max(...presses.map((at) => win(at, at + 0.06, t) * away(at + 0.06, at + 0.12)));
  presses.forEach((at) => pen.ripple(hand[0], hand[1], win(at + 0.02, at + 0.24, t), 34, th.yellowDeep));
  pen.cursor(hand[0], hand[1], { alpha: win(T.a + 0.1, T.a + 0.24, t) * away(T.turn + 1.2, T.turn + 1.4), press, name: 'you', size: P ? 0.95 : 1.15 });
}
