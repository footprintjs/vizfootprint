/**
 * The film's one chart. Ten marks, two airlines by five airports, in three arrangements:
 *
 *   whole   each airline's five marks stand together as one bar, at its overall share
 *   split   the marks part into five pairs, each at its own share
 *   volume  the same pairs, now as tall as the number of flights
 *
 * The ten marks never change identity, so every change of view is a move you can follow.
 */
import { AIRLINES, AIRPORTS, at, count, overall, percent, without, type Airline, type Airport } from '../flights.ts';
import { clamp, ease, lerp, win, type Point } from './math';
import type { Pen } from './pen';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const lerpRect = (a: Rect, b: Rect, f: number): Rect => ({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), w: lerp(a.w, b.w, f), h: lerp(a.h, b.h, f) });

export interface BarsLook {
  /** 0 is whole, 1 is split by airport. */
  readonly split?: number;
  /** 0 is the share delayed, 1 is the number of flights. */
  readonly volume?: number;
  /** Leaves Phoenix out of the whole bars. */
  readonly drop?: number;
  /** 0 is a flat grey picture, 1 is the live chart. */
  readonly live?: number;
  /** How strongly each mark stands out. Nothing given means every mark does. */
  readonly focus?: (airline: Airline, airport: Airport) => number;
  readonly alpha?: number;
  /** The numbers on the marks. */
  readonly values?: number;
  readonly axis?: number;
  readonly title?: string;
  readonly grow?: number;
  readonly size?: number;
  /** Drawn above the marks and behind the words, so a line never strikes a number out. */
  readonly between?: () => void;
}

export type Mark = Rect;

type AirportNames = Readonly<Record<Airport, string>>;
const SHORT: AirportNames = {
  'Los Angeles': 'L.A.',
  Phoenix: 'Phoenix',
  'San Diego': 'San Diego',
  'San Francisco': 'San Fran.',
  Seattle: 'Seattle',
};
/** The airports' own codes, for a small chart. */
export const CODES: AirportNames = {
  'Los Angeles': 'LAX',
  Phoenix: 'PHX',
  'San Diego': 'SAN',
  'San Francisco': 'SFO',
  Seattle: 'SEA',
};

/** Names when they fit side by side, codes when they do not. */
function namesFor(pen: Pen, room: number, size: number): AirportNames {
  return AIRPORTS.some((airport) => pen.width(SHORT[airport], size, 600) > room - 5) ? CODES : SHORT;
}

const WHOLE_TOP = 0.2;
const SPLIT_TOP = 0.33;
const VOLUME_TOP = 5600;
const FLIGHTS_TITLE = 'Number of flights';

/** Where one mark stands, for a given arrangement. */
export function markAt(r: Rect, airline: Airline, airport: Airport, look: BarsLook = {}): Mark {
  const a = AIRLINES.indexOf(airline);
  const p = AIRPORTS.indexOf(airport);
  const split = ease.inOut(win(p * 0.06 + a * 0.04, p * 0.06 + a * 0.04 + 0.66, look.split ?? 0));
  const volume = ease.inOut(clamp(look.volume ?? 0));
  const drop = ease.inOut(clamp(look.drop ?? 0));
  const grow = ease.out(clamp(look.grow ?? 1));
  const top = lerp(WHOLE_TOP, SPLIT_TOP, ease.inOut(clamp(look.split ?? 0)));

  const barW = Math.min(r.w * 0.2, 112);
  const slice = barW / 5;
  const left = r.x + r.w * (a === 0 ? 0.3 : 0.7) - barW / 2;
  const phoenix = AIRPORTS.indexOf('Phoenix');
  const gone = p === phoenix ? drop : 0;
  const shift = p > phoenix ? -slice * drop : 0;
  const wholeRate = lerp(overall(airline).rate, without(airline, 'Phoenix').rate, drop);
  const whole = { x: left + p * slice + shift + (slice * drop) / 2, w: slice * (1 - gone), h: (wholeRate / top) * r.h };

  const group = r.w / 5;
  const thin = Math.min(group * 0.3, 26);
  const centre = r.x + group * (p + 0.5);
  const cell = at(airline, airport);
  const pair = {
    x: a === 0 ? centre - thin - 1 : centre + 1,
    w: thin,
    h: lerp((cell.rate / top) * r.h, (cell.flights / VOLUME_TOP) * r.h, volume),
  };

  const h = lerp(whole.h, pair.h, split) * grow;
  const hop = Math.sin(Math.PI * split) * r.h * 0.07;
  return { x: lerp(whole.x, pair.x, split), w: lerp(whole.w, pair.w, split), h, y: r.y + r.h - h - hop };
}

/** An airline's five marks together, as its one whole bar. */
export function wholeMark(r: Rect, airline: Airline, look: BarsLook = {}): Mark {
  const first = markAt(r, airline, 'Los Angeles', look);
  const last = markAt(r, airline, 'Seattle', look);
  const y = Math.min(first.y, last.y);
  return { x: first.x, y, w: last.x + last.w - first.x, h: r.y + r.h - y };
}

/** The top middle of an airline's whole bar. */
export function wholeTop(r: Rect, airline: Airline, look: BarsLook = {}): Point {
  const m = wholeMark(r, airline, look);
  return [m.x + m.w / 2, m.y];
}

export function pairTop(r: Rect, airline: Airline, airport: Airport, look: BarsLook = {}): Point {
  const m = markAt(r, airline, airport, look);
  return [m.x + m.w / 2, m.y];
}

/** Grey for a picture, the airline's own colour for a live chart. */
function paint(pen: Pen, airline: Airline, live: number) {
  return live < 0.5 ? pen.th.faint : airline === 'Alaska' ? pen.th.first : pen.th.second;
}

export function drawBars(pen: Pen, r: Rect, look: BarsLook = {}) {
  pen.faded(look.alpha ?? 1, () => {
    drawGrid(pen, r, look);
    drawMarks(pen, r, look);
    look.between?.();
    drawWords(pen, r, look);
  });
}

const strengthOf = (look: BarsLook, airline: Airline, airport: Airport) => lerp(0.2, 1, look.focus ? clamp(look.focus(airline, airport)) : 1);

interface Tick {
  readonly y: number;
  readonly label: string;
  readonly on: number;
}

/** The axis is quiet, and it rescales in place. */
function ticks(r: Rect, look: BarsLook): Tick[] {
  const split = clamp(look.split ?? 0);
  const volume = clamp(look.volume ?? 0);
  const axis = clamp(look.axis ?? 1);
  const base = r.y + r.h;
  const top = lerp(WHOLE_TOP, SPLIT_TOP, ease.inOut(split));
  const shares = [0.1, 0.2, 0.3].filter((tick) => tick <= top + 1e-6);
  return [
    ...shares.map((tick) => ({ y: base - (tick / top) * r.h, label: percent(tick, 0), on: (1 - volume) * axis * (tick > 0.2 ? split : 1) })),
    ...[2000, 4000].map((tick) => ({ y: base - (tick / VOLUME_TOP) * r.h, label: count(tick), on: volume * axis })),
  ].filter(({ on }) => on > 0);
}

function drawGrid(pen: Pen, r: Rect, look: BarsLook) {
  for (const { y, on } of ticks(r, look)) pen.box(r.x, y, r.w, 1, { r: 0, fill: pen.th.line, alpha: on });
  pen.box(r.x, r.y + r.h, r.w, 1.5, { r: 0, fill: pen.th.lineStrong });
}

function drawMarks(pen: Pen, r: Rect, look: BarsLook) {
  const split = clamp(look.split ?? 0);
  for (const airline of AIRLINES) {
    const fill = paint(pen, airline, clamp(look.live ?? 1));
    if (split < 0.02) {
      /* one airline, one bar: no seams */
      const m = wholeMark(r, airline, look);
      pen.box(m.x, m.y, m.w, m.h, { r: [5, 5, 0, 0], fill, alpha: strengthOf(look, airline, 'Los Angeles') });
      continue;
    }
    for (const airport of AIRPORTS) {
      const m = markAt(r, airline, airport, look);
      const round = Math.min(4, m.w / 2) * Math.min(1, split * 3);
      pen.box(m.x, m.y, m.w, m.h, { r: [round, round, 0, 0], fill, alpha: strengthOf(look, airline, airport) });
    }
  }
}

function drawWords(pen: Pen, r: Rect, look: BarsLook) {
  const th = pen.th;
  const split = clamp(look.split ?? 0);
  const volume = clamp(look.volume ?? 0);
  const values = clamp(look.values ?? 1);
  const size = look.size ?? 11;
  const base = r.y + r.h;
  const grey = clamp(look.live ?? 1) < 0.5;
  const ink = grey ? th.muted : th.ink;
  const halo = look.between ? th.card : undefined;

  for (const { y, label, on } of ticks(r, look)) pen.text(label, r.x - 6, y, { size: size * 0.9, color: th.faint, align: 'right', base: 'middle', alpha: on, halo });

  /* whole: the airline's name under its bar and its share on top */
  const whole = clamp(1 - split * 4);
  const room = r.w * 0.4;
  const wanted = AIRLINES.reduce((sum, airline) => sum + pen.width(airline, size * 1.12, 650), 0) / 2 + 8;
  const nameSize = size * 1.12 * Math.min(1, room / wanted);
  for (const airline of AIRLINES) {
    const [x, y] = wholeTop(r, airline, look);
    pen.text(airline, x, base + size * 1.7, { size: nameSize, weight: 650, color: ink, align: 'center', alpha: whole });
    /* a number shows only while its bar stands still, so no in-between value is ever on screen */
    const drop = clamp(look.drop ?? 0);
    const rate = (drop < 0.5 ? overall(airline) : without(airline, 'Phoenix')).rate;
    const still = drop < 0.5 ? 1 - win(0, 0.15, drop) : win(0.9, 1, drop);
    pen.text(percent(rate), x, y - size * 0.6, { size: size * 1.45, weight: 760, color: ink, align: 'center', alpha: whole * values * still, halo });
  }

  /* split: a small number on each mark, and the airports along the foot */
  const settled = win(0.86, 1, split) * values;
  const flights = volume > 0.5;
  for (const airline of AIRLINES) {
    for (const airport of AIRPORTS) {
      const m = markAt(r, airline, airport, look);
      const tallest = (airline === 'America West' && airport === 'Phoenix') || (airline === 'Alaska' && airport === 'Seattle');
      const label = !flights ? (at(airline, airport).rate * 100).toFixed(1) : tallest ? count(at(airline, airport).flights) : '';
      pen.text(label, m.x + m.w / 2, m.y - size * 0.45, {
        size: size * (flights ? 1.15 : 0.88),
        weight: flights ? 760 : 600,
        color: flights ? th.ink : th.muted,
        align: 'center',
        alpha: settled * (flights ? win(0.8, 1, volume) : 1 - win(0, 0.2, volume)) * strengthOf(look, airline, airport),
        halo,
      });
    }
  }
  const apart = win(0.6, 1, split);
  const names = namesFor(pen, r.w / 5, size);
  AIRPORTS.forEach((airport, p) => pen.text(names[airport], r.x + (r.w / 5) * (p + 0.5), base + size * 1.6, { size, weight: 600, color: th.muted, align: 'center', alpha: apart }));

  if (!look.title) return;
  const title = { size: size * 1.12, weight: 700, halo };
  const y = r.y - size * 1.5;
  pen.text(look.title, r.x, y, { ...title, color: ink, alpha: 1 - win(0.2, 0.5, volume) });
  pen.text(FLIGHTS_TITLE, r.x, y, { ...title, alpha: win(0.5, 0.8, volume) });

  /* the key arrives beside the title once the names leave the bars, if there is room for it */
  const step = (airline: Airline) => size * 2.4 + pen.width(airline, size, 600);
  let x = r.x + Math.max(pen.width(look.title, title.size, 700), volume > 0 ? pen.width(FLIGHTS_TITLE, title.size, 700) : 0) + size * 1.6;
  if (x + AIRLINES.reduce((sum, airline) => sum + step(airline), -size * 1.2) > r.x + r.w + size * 0.5) return;
  for (const airline of AIRLINES) {
    pen.box(x, y - size * 0.82, size * 0.85, size * 0.85, { r: 2, fill: paint(pen, airline, clamp(look.live ?? 1)), alpha: apart });
    pen.text(airline, x + size * 1.2, y, { size, weight: 600, color: th.muted, alpha: apart, halo });
    x += step(airline);
  }
}
