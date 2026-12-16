/** R: the steps stay. Go back to one, try another way, and put the two side by side. */
import { lerpRect, type BarsLook, type Rect } from '../bars';
import { ease, lerp, travel, win, type Point } from '../math';
import type { Pen } from '../pen';
import { THOUGHTS, cardAt, drawThought, stripOf } from '../thoughts';
import { T } from '../timeline';
import { chartCard, chartLook, mainPlot, offsetAt } from './hook';
import { branchEnd, drawRail, nodeAt, railPoint } from './rail';

/** The handle's place on the line: back from step 6 to step 3. */
const heldAt = (t: number) => lerp(5, 2, ease.inOut(win(T.r + 0.56, T.r + 1.3, t)));

export function retrace(pen: Pen, t: number) {
  if (t < T.r || t > T.t + 0.3) return;
  const { P, th } = pen;
  const out = win(T.t - 0.02, T.t + 0.22, t);
  const fold = ease.inOut(win(T.r, T.r + 0.36, t));
  const pos = heldAt(t);

  /* the chart follows the handle */
  const middle: Rect = P ? { x: 36, y: 50, w: 314, h: 212 } : { x: 200, y: 88, w: 500, h: 258 };
  const left: Rect = P ? { x: 34, y: 60, w: 134, h: 176 } : { x: 52, y: 88, w: 288, h: 218 };
  const right: Rect = P ? { x: 216, y: 60, w: 134, h: 176 } : { x: 434, y: 88, w: 288, h: 218 };
  const apart = ease.inOut(win(T.r + 2.2, T.r + 2.5, t));
  const drop = win(T.r + 1.74, T.r + 2.06, t);
  const size = lerp(P ? 10.5 : 13, P ? 9 : 11.5, apart);
  const now: BarsLook = pos > 4.98 && t < T.r + 0.5
    ? chartLook(T.r)
    : {
        split: win(2.1, 2.9, pos),
        volume: win(4.1, 4.9, pos),
        drop,
        focus: (airline, airport) => {
          if (pos > 4.5) return airline === 'America West' && airport === 'Phoenix' ? 1 : 0.2;
          if (pos > 3.6) return airline === 'Alaska' ? 1 : 0.35;
          return 1;
        },
      };
  pen.faded(1 - out, () => {
    if (apart > 0) {
      /* it comes out from behind the other card, never from under the caption */
      pen.faded(apart, () => chartCard(pen, { ...left, x: left.x + (1 - apart) * 60 }, size, { split: 1, title: 'By airport', focus: (airline) => (airline === 'Alaska' ? 1 : 0.4), values: P ? 0 : 1 }, th.agent));
    }
    const r = lerpRect(lerpRect(mainPlot(pen), middle, fold), right, apart);
    chartCard(pen, r, size, { ...now, title: drop > 0.4 ? 'Without Phoenix' : 'Share of flights delayed' }, drop > 0.4 ? th.yellowDeep : th.line);
    pen.chip(pen.dw / 2, P ? 288 : 388, 'Two ways round, one answer: Alaska', {
      size: P ? 12 : 16,
      fg: th.bg,
      bg: th.ink,
      border: th.ink,
      alpha: win(T.r + 2.62, T.r + 2.8, t),
      scale: ease.back(win(T.r + 2.62, T.r + 2.84, t)),
    });
  });

  /* the cards fold into steps on a line */
  const strip = stripOf(pen);
  const offset = offsetAt(T.r);
  THOUGHTS.forEach((thought, i) => {
    if (i < offset - 0.5) return;
    const from = cardAt(strip, i, offset);
    const to = nodeAt(pen, i);
    const x = lerp(from[0] + strip.w / 2, to[0], fold) - strip.w / 2;
    const y = lerp(from[1] + strip.h / 2, to[1], fold) - strip.h / 2;
    drawThought(pen, strip, thought, [x, y], { alpha: 1 - win(0.5, 0.95, fold), scale: lerp(1, 0.16, fold) });
  });
  drawRail(pen, {
    shown: (i) => win(T.r + 0.2 + (5 - i) * 0.03, T.r + 0.46 + (5 - i) * 0.03, t),
    at: pos,
    branch: win(T.r + 1.4, T.r + 1.74, t),
  });
  const last = nodeAt(pen, 5);
  pen.text('first path', last[0] + (P ? 8 : 28), last[1] + (P ? 26 : 0), { size: P ? 11 : 13.5, weight: 680, base: 'middle', align: P ? 'right' : 'left', color: th.muted, alpha: win(T.r + 0.4, T.r + 0.6, t) * (1 - out) });

  /* what the step under the handle says */
  const step = THOUGHTS[Math.round(pos)]!;
  const line = t > T.r + 1.5 ? 'You: leave out Phoenix and look again' : `${step.by === 'agent' ? 'Agent' : 'You'}: ${step.text}`;
  const says = { size: P ? 11.5 : 13.5, weight: 650, color: th.muted, alpha: win(T.r + 0.5, T.r + 0.64, t) * (1 - out) };
  if (P) pen.para(line, 20, 432, 320, says);
  else pen.para(line, 110, 514, 344, says);

  /* the handle */
  const end = branchEnd(pen);
  const p = railPoint(pen, pos);
  const onto = ease.inOut(win(T.r + 1.36, T.r + 1.7, t));
  const held: Point = [lerp(p[0], end[0], onto), lerp(p[1], end[1], onto)];
  const hand = travel([
    [T.r + 0.1, pen.dw + 20, pen.dh + 10],
    [T.r + 0.46, held[0] + 5, held[1] + 5],
    [T.r + 2.0, held[0] + 5, held[1] + 5],
    [T.r + 2.5, held[0] + (P ? 100 : 170), held[1] + (P ? 22 : 4)],
  ], t);
  const grip = win(T.r + 0.5, T.r + 0.6, t) * (1 - win(T.r + 1.9, T.r + 2.1, t));
  pen.ring(held[0], held[1], (P ? 16 : 23) * grip, th.yellowDeep, 3.5, grip);
  pen.cursor(hand[0], hand[1], { alpha: win(T.r + 0.12, T.r + 0.3, t) * (1 - out), name: 'you', press: grip > 0.5 ? 0.35 : 0, size: P ? 0.95 : 1.15 });
}
