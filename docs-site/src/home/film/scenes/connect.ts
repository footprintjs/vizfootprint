/** C: each chart says what it shows, and the agent reads that instead of a screenshot. */
import { AIRLINES, AIRPORTS, at as cell, share, type Airport } from '../../flights.ts';
import { CODES, drawBars, lerpRect, type Rect } from '../bars';
import { along, curve, ease, lerp, win, type Point } from '../math';
import type { Pen } from '../pen';
import { T } from '../timeline';
import { wordBars } from './word';

/** Airport positions, in degrees. */
const PLACES: Readonly<Record<Airport, Point>> = {
  'Los Angeles': [-118.41, 33.94],
  Phoenix: [-112.01, 33.43],
  'San Diego': [-117.19, 32.73],
  'San Francisco': [-122.38, 37.62],
  Seattle: [-122.31, 47.45],
};
/** The US west coast, from Cape Flattery to the Mexican border. */
const COAST: readonly Point[] = [
  [-124.72, 48.38], [-124.1, 46.9], [-124.0, 46.25], [-124.06, 44.6], [-124.56, 42.84], [-124.21, 41.75], [-124.41, 40.44],
  [-123.8, 39.3], [-123.02, 38.0], [-122.5, 37.75], [-121.95, 36.6], [-120.65, 35.15], [-120.47, 34.45], [-119.2, 34.15],
  [-118.4, 33.75], [-117.25, 32.85], [-117.12, 32.53],
];

const CARDS = [
  { title: 'Share delayed', by: 'VizFootprint', says: 'bars: airline, % delayed' },
  { title: 'Flights', by: 'D3', says: 'bars: airport, flights' },
  { title: 'Flights and delays', by: 'ECharts', says: 'dots: flights, % delayed' },
  { title: 'The five airports', by: 'Vega-Lite', says: 'map: airport' },
] as const;

export function cardRect(pen: Pen, i: number): Rect {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return pen.P
    ? { x: 4 + col * 180, y: 152 + row * 162, w: 172, h: 150 }
    : { x: 250 + col * 258, y: 24 + row * 262, w: 246, h: 246 };
}

const listRect = (pen: Pen): Rect => (pen.P ? { x: 72, y: 4, w: 284, h: 128 } : { x: 6, y: 40, w: 212, h: 190 });

/** The plot inside a card. The first card's plot is the one that grows in the next chapter. */
export function plotIn(pen: Pen, r: Rect): Rect {
  return pen.P
    ? { x: r.x + 28, y: r.y + 32, w: r.w - 40, h: r.h - 62 }
    : { x: r.x + 36, y: r.y + 50, w: r.w - 54, h: r.h - 84 };
}

function drawFlights(pen: Pen, r: Rect, size: number) {
  const totals = AIRPORTS.map((airport) => share((row) => row.airport === airport).flights);
  const top = Math.max(...totals);
  pen.box(r.x, r.y + r.h, r.w, 1.5, { r: 0, fill: pen.th.lineStrong });
  AIRPORTS.forEach((airport, i) => {
    const w = r.w / 5;
    const h = (totals[i]! / top) * r.h * 0.94;
    pen.box(r.x + i * w + w * 0.2, r.y + r.h - h, w * 0.6, h, { r: [3, 3, 0, 0], fill: pen.th.muted });
    pen.text(CODES[airport], r.x + (i + 0.5) * w, r.y + r.h + size * 1.5, { size: size * 0.9, color: pen.th.muted, align: 'center' });
  });
}

function drawDots(pen: Pen, r: Rect) {
  const th = pen.th;
  pen.box(r.x, r.y + r.h, r.w, 1.5, { r: 0, fill: th.lineStrong });
  pen.box(r.x, r.y, 1.5, r.h, { r: 0, fill: th.lineStrong });
  const lo = Math.log(180);
  const hi = Math.log(6500);
  for (const airline of AIRLINES) {
    for (const airport of AIRPORTS) {
      const s = cell(airline, airport);
      const x = r.x + ((Math.log(s.flights) - lo) / (hi - lo)) * r.w;
      const y = r.y + r.h - (s.rate / 0.31) * r.h;
      pen.dot(x, y, pen.P ? 4 : 5.5, th.card);
      pen.dot(x, y, pen.P ? 3.2 : 4.6, airline === 'Alaska' ? th.first : th.second);
    }
  }
}

function drawMap(pen: Pen, r: Rect, size: number) {
  const th = pen.th;
  /* pixels per degree north, and a little less per degree east, as at 40 degrees north */
  const k = (r.h + (pen.P ? 2 : 18)) / 16.4;
  const put = ([lon, lat]: Point): Point => [r.x + r.w * 0.1 + (lon + 124.8) * k * 0.77, r.y + 2 + (48.4 - lat) * k];
  pen.path(COAST.map(put), { color: th.lineStrong, lw: 2 });
  const nudge: Partial<Record<Airport, number>> = { 'Los Angeles': -2.5, 'San Diego': 3.5 };
  for (const airport of AIRPORTS) {
    const [x, y] = put(PLACES[airport]);
    pen.dot(x, y, size * 0.42, th.ink);
    pen.text(CODES[airport], x + size * 0.75, y + (nudge[airport] ?? 0), { size: size * 0.92, weight: 600, color: th.muted, base: 'middle' });
  }
}

/** The five bars of the word open into the agent's list and the four charts. */
function openBars(pen: Pen, t: number) {
  const f = ease.inOut(win(T.c - 0.1, T.c + 0.3, t));
  const fade = 1 - win(T.c + 0.22, T.c + 0.42, t);
  if (t < T.c - 0.1 || fade <= 0) return;
  const to = [listRect(pen), cardRect(pen, 0), cardRect(pen, 2), cardRect(pen, 1), cardRect(pen, 3)];
  wordBars(pen).forEach((bar, i) => {
    const r = lerpRect(bar, to[i]!, f);
    pen.box(r.x, r.y, r.w, r.h, { r: lerp(4, 13, f), fill: i === 4 ? pen.th.yellow : pen.th.agent, alpha: fade });
  });
}

export function connect(pen: Pen, t: number, clock: number) {
  if (t < T.c - 0.1 || t > T.h + 0.35) return;
  const { P, th } = pen;
  const out = win(T.h - 0.02, T.h + 0.26, t);
  const size = P ? 9.5 : 11.5;
  const arrive = win(T.c + 0.16, T.c + 0.36, t);
  openBars(pen, t);

  /* the agent, and what it has been told */
  const me: Point = P ? [34, 138] : [112, 520];
  const list = listRect(pen);
  pen.faded(arrive * (1 - out), () => {
    pen.box(list.x, list.y, list.w, list.h, { r: 13, fill: th.card, stroke: th.agent, lw: 1.6, shadow: true });
    pen.text('What the agent reads', list.x + 14, list.y + (P ? 19 : 25), { size: P ? 11 : 13, weight: 720 });
    const path: Point[] = P ? curve([me[0] + 18, 90], [me[0] + 26, 80], [60, 74], [list.x - 2, 70]) : [[me[0], 396], [me[0], list.y + list.h + 4]];
    pen.path(path, { color: th.agent, lw: 2, dash: [2, 6], to: win(T.c + 0.4, T.c + 0.6, t) });
  });

  /* the charts, and the words each one sends */
  CARDS.forEach((card, i) => {
    const r = cardRect(pen, i);
    if (arrive <= 0) return;
    const gone = i === 0 ? win(T.h + 0.02, T.h + 0.2, t) : out;
    pen.faded(arrive * (1 - gone), () => {
      pen.box(r.x, r.y, r.w, r.h, { r: 13, fill: th.card, stroke: th.line, shadow: true });
      pen.text(card.title, r.x + 13, r.y + (P ? 18 : 25), { size: P ? 10.5 : 13, weight: 700 });
      pen.text(card.by, r.x + r.w - 12, r.y + (P ? 18 : 25), { size: P ? 8.5 : 10.5, weight: 600, mono: true, color: th.muted, align: 'right' });
      const plot = plotIn(pen, r);
      if (i === 0) drawBars(pen, plot, { size, axis: P ? 0 : 1 });
      if (i === 1) drawFlights(pen, plot, size);
      if (i === 2) drawDots(pen, plot);
      if (i === 3) drawMap(pen, plot, size);
    });

    /* one line of description travels to the agent */
    const go = win(T.c + 0.74 + i * 0.16, T.c + 1.16 + i * 0.16, t);
    const row: Point = P ? [list.x + 14, list.y + 42 + i * 22] : [list.x + 14, list.y + 56 + i * 34];
    const start: Point = [r.x + 16, r.y + r.h - 8];
    const line = curve(start, [start[0] - 40, start[1] + (P ? -40 : 40)], [row[0] + 120, row[1] + (P ? 60 : 90)], row);
    if (go > 0) {
      const f = ease.inOut(go);
      const pos = along(line, f);
      const says = { size: P ? 10.5 : 11.5, weight: 600, mono: true } as const;
      pen.faded(1 - out, () => {
        pen.path(line, { color: th.agent, lw: 1.6, alpha: 0.5 * (1 - win(0.9, 1, go)), from: Math.max(0, f - 0.5), to: f });
        pen.box(pos[0] - 9, pos[1] - says.size, pen.width(card.says, says.size, says.weight, true) + 30, says.size * 2, { r: says.size, fill: th.card, stroke: th.agent, lw: 1.4, alpha: 1 - win(0.8, 1, go) });
        pen.dot(pos[0] + 3, pos[1], P ? 3 : 3.6, th.agent);
        pen.text(card.says, pos[0] + 13, pos[1] + 0.5, { ...says, base: 'middle' });
      });
    }

    /* and the chart becomes something the agent can use */
    const tool = win(T.c + 1.74 + i * 0.07, T.c + 1.98 + i * 0.07, t);
    pen.chip(r.x + r.w / 2, r.y + r.h + (P ? 1 : 4), 'point · filter · compare', {
      size: P ? 8.8 : 11,
      fg: '#ffffff',
      bg: '#6747cb',
      border: '#6747cb',
      alpha: tool * (1 - out),
      scale: ease.back(tool),
    });
  });

  const told = CARDS.filter((_, i) => t > T.c + 1.16 + i * 0.16).length;
  pen.agent(me[0], me[1], P ? 46 : 104, {
    clock,
    alpha: arrive * (1 - out),
    look: t > T.c + 0.74 ? [P ? 200 : 420, P ? 300 : 260] : undefined,
    happy: Math.min(1, told / 4),
  });
  if (!P) pen.text('the agent', me[0], me[1] + 24, { size: 12, weight: 650, color: th.muted, align: 'center', alpha: arrive * (1 - out) });
}
