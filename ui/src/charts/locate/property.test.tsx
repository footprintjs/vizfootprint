// @vitest-environment jsdom
/**
 * GENERATED: for random data and random sizes, every drawn mark's answer lies
 * inside the plot area and is the box of the element drawn for it. The oracle
 * is the drawn element's own attributes and the chart's exported margins,
 * never the scales the chart answers from. The cases come from a seeded
 * generator (the `../../scheduler/property.test.ts` precedent), so a failure
 * names the seed that reproduces it.
 */
import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { locatePort, type LocatePort, type LocateQuestion, type Place } from '../../contract/locate.js';
import { VizScatter, PAD as SCATTER_PAD } from '../VizScatter.js';
import { VizHistogram, PAD as HIST_PAD } from '../VizHistogram.js';
import { VizBar, PAD as BAR_PAD } from '../VizBar.js';
import { VizLine } from '../VizLine.js';
import { VizHeatmap } from '../VizHeatmap.js';
import { VizBoxPlot, PAD as BOX_PAD } from '../VizBoxPlot.js';

afterEach(cleanup);

/** The svg drawn at its viewBox size at the page's origin, so a page pixel is a user unit. */
function layAtOrigin(container: HTMLElement): { readonly width: number; readonly height: number } | undefined {
  const svg = container.querySelector<SVGSVGElement>('svg');
  if (svg === null) return undefined;
  const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width, height }) as DOMRect;
  return { width, height };
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const SLACK = 1e-6;

/** A box answer equals the element's own box and lies inside the plot (a dot may reach past it by its radius). */
function check(place: Place, el: Element, plot: { left: number; right: number; top: number; bottom: number }, reach = 0): void {
  if (!place.found || place.kind !== 'box') throw new Error(JSON.stringify(place));
  const n = (name: string): number => Number(el.getAttribute(name));
  const own = el.tagName === 'circle' ? { left: n('cx') - n('r'), top: n('cy') - n('r'), width: 2 * n('r'), height: 2 * n('r') } : { left: n('x'), top: n('y'), width: n('width'), height: n('height') };
  expect(near(place.box.left, own.left) && near(place.box.top, own.top) && near(place.box.width, own.width) && near(place.box.height, own.height)).toBe(true);
  expect(place.box.left).toBeGreaterThanOrEqual(plot.left - reach - SLACK);
  expect(place.box.left + place.box.width).toBeLessThanOrEqual(plot.right + reach + SLACK);
  expect(place.box.top).toBeGreaterThanOrEqual(plot.top - reach - SLACK);
  expect(place.box.top + place.box.height).toBeLessThanOrEqual(plot.bottom + reach + SLACK);
}

const SEEDS = 40;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded case: a size, and a generator of whole numbers in a span. */
function caseOf(seed: number) {
  const random = mulberry32(seed);
  const int = (lo: number, hi: number): number => lo + Math.floor(random() * (hi - lo + 1));
  return { random, int, width: int(300, 900), height: int(220, 700) };
}

describe('every drawn mark answers its own box, inside the plot', () => {
  it('scatter, on a linear or a logarithmic x', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { random, int, width, height } = caseOf(seed);
      const log = random() < 0.5;
      const port = locatePort();
      const data = Array.from({ length: int(1, 30) }, (_, i) => {
        const x = (random() - 0.5) * 2e4;
        return { id: `p${i}`, x: log ? Math.abs(x) + 0.5 : x, y: (random() - 0.5) * 2e4, rowIds: [`r${i}`] };
      });
      const { container } = render(<VizScatter data={data} width={width} height={height} locate={port} {...(log ? { domain: { transform: { x: 'log' as const } } } : {})} />);
      if (layAtOrigin(container) === undefined) continue; // refused for room: no plot, nothing drawn
      // notes may push the plot's top down, never up: the margin box bounds it
      const plot = { left: SCATTER_PAD.l, right: width - SCATTER_PAD.r, top: SCATTER_PAD.t, bottom: height - SCATTER_PAD.b };
      const dots = [...container.querySelectorAll('circle.vzf-dot')];
      expect(dots, `seed ${seed}`).toHaveLength(data.length);
      dots.forEach((dot, i) => check(port.locate({ kind: 'mark', mark: { by: 'row', id: `r${i}` } }), dot, plot, Number(dot.getAttribute('r'))));
    }
  });

  it('histogram, on random edges and counts', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { int, width, height } = caseOf(seed);
      const port = locatePort();
      let edge = 0;
      const bins = Array.from({ length: int(1, 20) }, (_, i) => { const x0 = edge; edge += int(1, 50); return { x0, x1: edge, count: int(0, 500), rowIds: [`r${i}`] }; });
      const { container } = render(<VizHistogram data={bins} width={width} height={height} locate={port} />);
      if (layAtOrigin(container) === undefined) continue;
      const hit = container.querySelector('rect.vzf-hist-hit')!;
      const plot = { left: HIST_PAD.l, right: width - HIST_PAD.r, top: Number(hit.getAttribute('y')), bottom: height - HIST_PAD.b };
      const bars = [...container.querySelectorAll('rect.vzf-histbar')];
      expect(bars, `seed ${seed}`).toHaveLength(bins.length);
      // a bar is drawn from 1 px inside its bin's left edge and at least 1 px wide, so a last bin narrower than
      // 3 px reaches up to 2 px past the plot's edge: the answer is still the drawn bar, never a narrowed one
      bars.forEach((bar, i) => check(port.locate({ kind: 'mark', mark: { by: 'bin', x0: bins[i]!.x0 } }), bar, plot, 2));
    }
  });

  it('bar, on random categories and counts', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { int, width, height } = caseOf(seed);
      const port = locatePort();
      const data = Array.from({ length: int(1, 12) }, (_, i) => ({ category: `c${i}`, count: int(0, 96) }));
      const { container } = render(<VizBar data={data} width={width} height={height} locate={port} />);
      if (layAtOrigin(container) === undefined) continue;
      const axis = container.querySelector('line.vzf-axis')!;
      const bars = [...container.querySelectorAll('rect.vzf-barrect')];
      expect(bars, `seed ${seed}`).toHaveLength(data.length);
      // the tallest bar's top is the plot's ceiling, and the axis line its floor
      const plot = { left: BAR_PAD.l, right: width - BAR_PAD.r, top: Math.min(...bars.map((b) => Number(b.getAttribute('y')))), bottom: Number(axis.getAttribute('y1')) };
      bars.forEach((bar, i) => check(port.locate({ kind: 'mark', mark: { by: 'category', category: data[i]!.category } }), bar, plot));
    }
  });
});

describe('GENERATED: a heatmap cell, by its bucket and its row, is the rect drawn for it', () => {
  it('over random small tables: every drawn cell is found as its own rect; a range of two buckets, or part of one, is no cell', () => {
    let asked = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { random, int, width, height } = caseOf(seed);
      const port = locatePort();
      // random edges, random rows, and each cell given or left out at random (one left out is still drawn, empty)
      const edges = [int(-50, 50)];
      for (let i = int(1, 6); i > 0; i--) edges.push(edges[edges.length - 1]! + int(1, 40));
      const rows = Array.from({ length: int(1, 6) }, (_, i) => `row ${i}`);
      const data = rows.flatMap((y) => edges.slice(1).map((x1, i) => ({ x0: edges[i]!, x1, y, count: int(0, 9) }))).filter(() => random() < 0.8);
      if (data.length === 0) continue;
      const { container } = render(<VizHeatmap data={data} width={width} height={height} locate={port} />);
      if (layAtOrigin(container) === undefined) continue;
      const rects = [...container.querySelectorAll('rect.vzf-heatcell')];
      // the oracle: each drawn rect, named by its own `data-cell` and the edge that follows its low edge in the data
      const highOf = new Map(data.map((c) => [c.x0, c.x1]));
      for (const rect of rects) {
        const [low, y] = rect.getAttribute('data-cell')!.split('|') as [string, string];
        const x0 = Number(low);
        const n = (name: string): number => Number(rect.getAttribute(name));
        const place = port.locate({ kind: 'mark', mark: { by: 'cell', x: [x0, highOf.get(x0)!], y } });
        if (!place.found || place.kind !== 'box') throw new Error(`seed ${seed}: ${JSON.stringify(place)}`);
        expect(near(place.box.left, n('x')) && near(place.box.top, n('y')) && near(place.box.width, n('width')) && near(place.box.height, n('height')), `seed ${seed}`).toBe(true);
        asked++;
      }
      // a range of two neighbouring buckets, or the first half of one, names no cell
      const columns = [...new Set(data.map((c) => c.x0))].sort((a, b) => a - b);
      if (columns.length > 1) expect(port.locate({ kind: 'mark', mark: { by: 'cell', x: [columns[0]!, highOf.get(columns[1]!)!], y: data[0]!.y } }), `seed ${seed}`).toMatchObject({ found: false, reason: 'no-mark' });
      const [x0, x1] = [columns[0]!, highOf.get(columns[0]!)!];
      if (x1 - x0 > 1) expect(port.locate({ kind: 'mark', mark: { by: 'cell', x: [x0, (x0 + x1) / 2], y: data[0]!.y } }), `seed ${seed}`).toMatchObject({ found: false, reason: 'no-mark' });
    }
    expect(asked).toBeGreaterThan(SEEDS);
  });
});

describe('GENERATED: a box plot box, by its category, is the rect drawn for it, inside the plot', () => {
  it('over random summaries', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { int, width, height } = caseOf(seed);
      const port = locatePort();
      const data = Array.from({ length: int(1, 8) }, (_, i) => {
        const [lo, q1, median, q3, hi] = Array.from({ length: 5 }, () => int(-500, 500)).sort((a, b) => a - b) as [number, number, number, number, number];
        return { category: `c${i}`, q1, median, q3, whiskerLo: lo, whiskerHi: hi, outliers: [], count: int(1, 50) };
      });
      const { container } = render(<VizBoxPlot data={data} width={width} height={height} locate={port} />);
      if (layAtOrigin(container) === undefined) continue;
      const boxes = [...container.querySelectorAll('rect.vzf-box')];
      expect(boxes, `seed ${seed}`).toHaveLength(data.length);
      const plot = { left: BOX_PAD.l, right: width - BOX_PAD.r, top: BOX_PAD.t, bottom: height - BOX_PAD.b };
      // a box is at least 6 px wide, so in a slot narrower than that it reaches past the plot's side by up to 3 px
      boxes.forEach((el, i) => check(port.locate({ kind: 'mark', mark: { by: 'category', category: data[i]!.category } }), el, plot, 3));
    }
  });
});

/** A found place's numbers, every one. */
const numbersOf = (place: Place): number[] => (!place.found ? [] : place.kind === 'position' ? [place.point.x, place.point.y] : [place.box.left, place.box.top, place.box.width, place.box.height]);

/** Ask a spread of questions on both channels and check that nothing found holds a number that is not finite. */
function askAround(port: LocatePort, random: () => number, seed: number, extra: readonly LocateQuestion[]): void {
  const value = (): number => (random() - 0.5) * 2e4;
  const questions: LocateQuestion[] = [
    ...extra,
    ...(['x', 'y'] as const).flatMap((channel): LocateQuestion[] => [{ kind: 'value', channel, value: value() }, { kind: 'range', channel, from: value(), to: value() }]),
    { kind: 'box', x: [value(), value()], y: [value(), value()] },
  ];
  for (const q of questions) expect(numbersOf(port.locate(q)).every(Number.isFinite), `seed ${seed}: ${JSON.stringify(q)}`).toBe(true);
}

describe('GENERATED: data with NaN, infinities and nulls mixed in never gives a place that is not finite', () => {
  /** A value from a pool where one in three is not a finite number (NaN, +∞, −∞ or null). */
  const messy = (random: () => number, int: (lo: number, hi: number) => number, lo: number, hi: number): number => {
    const pick = random();
    return pick < 0.08 ? Number.NaN : pick < 0.16 ? Number.POSITIVE_INFINITY : pick < 0.24 ? Number.NEGATIVE_INFINITY : pick < 0.33 ? (null as unknown as number) : int(lo, hi);
  };
  const finite = (v: number): boolean => v === null || Number.isFinite(v);

  it('scatter and line: a mark whose value is NaN or infinite has no place; every place found is finite', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { random, int, width, height } = caseOf(seed);
      const points = Array.from({ length: int(1, 20) }, (_, i) => ({ id: `p${i}`, x: messy(random, int, -500, 500), y: messy(random, int, -500, 500), rowIds: [`r${i}`] }));
      const scatter = locatePort();
      const a = render(<VizScatter data={points} width={width} height={height} locate={scatter} />);
      if (layAtOrigin(a.container) !== undefined) {
        points.forEach((p, i) => {
          const place = scatter.locate({ kind: 'mark', mark: { by: 'row', id: `r${i}` } });
          if (!finite(p.x) || !finite(p.y)) expect(place.found, `seed ${seed}: ${JSON.stringify(p)}`).toBe(false);
        });
        askAround(scatter, random, seed, points.map((_, i) => ({ kind: 'mark', mark: { by: 'row', id: `r${i}` } })));
      }
      cleanup();
      const line = locatePort();
      const run = points.map((p, i) => ({ at: i, value: p.y, rowIds: [`r${i}`] }));
      const b = render(<VizLine data={run} width={width} height={height} locate={line} />);
      if (layAtOrigin(b.container) === undefined) continue;
      run.forEach((p, i) => {
        const place = line.locate({ kind: 'mark', mark: { by: 'row', id: `r${i}` } });
        if (!finite(p.value)) expect(place.found, `seed ${seed}: line ${JSON.stringify(p)}`).toBe(false);
      });
      askAround(line, random, seed, run.map((_, i) => ({ kind: 'mark', mark: { by: 'row', id: `r${i}` } })));
    }
  });

  it('bar and histogram: counts that are not finite give no place that is not finite', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      cleanup();
      const { random, int, width, height } = caseOf(seed);
      const bars = Array.from({ length: int(1, 10) }, (_, i) => ({ category: `c${i}`, count: messy(random, int, 0, 90), rowIds: [`r${i}`] }));
      const bar = locatePort();
      const a = render(<VizBar data={bars} width={width} height={height} locate={bar} />);
      if (layAtOrigin(a.container) !== undefined) askAround(bar, random, seed, bars.flatMap((b, i): LocateQuestion[] => [{ kind: 'mark', mark: { by: 'row', id: `r${i}` } }, { kind: 'mark', mark: { by: 'category', category: b.category } }]));
      cleanup();
      let edge = 0;
      const bins = Array.from({ length: int(1, 10) }, (_, i) => { const x0 = edge; edge += int(1, 40); return { x0, x1: edge, count: messy(random, int, 0, 90), rowIds: [`r${i}`] }; });
      const histogram = locatePort();
      const b = render(<VizHistogram data={bins} width={width} height={height} locate={histogram} />);
      if (layAtOrigin(b.container) === undefined) continue;
      askAround(histogram, random, seed, bins.flatMap((g, i): LocateQuestion[] => [{ kind: 'mark', mark: { by: 'row', id: `r${i}` } }, { kind: 'mark', mark: { by: 'bin', x0: g.x0 } }]));
    }
  });
});

describe('GENERATED: a date string is placed exactly when the day exists', () => {
  it('on a dated line: an existing day lands where its epoch does, an impossible one is not placeable', () => {
    const port = locatePort();
    const { container } = render(<VizLine data={[{ date: '1999-12-01', value: 1 }, { date: '2031-01-31', value: 2 }]} locate={port} />);
    layAtOrigin(container);
    const random = mulberry32(7);
    const int = (lo: number, hi: number): number => lo + Math.floor(random() * (hi - lo + 1));
    const two = (n: number): string => String(n).padStart(2, '0');
    let valid = 0;
    for (let k = 0; k < 400; k++) {
      const [y, m, d] = [int(2000, 2030), int(0, 13), int(0, 32)];
      // the oracle: the calendar as the Date object counts it — day 0 of the next month is this month's last day
      const exists = m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
      const iso = `${y}-${two(m)}-${two(d)}`;
      const place = port.locate({ kind: 'value', channel: 'x', value: iso });
      if (exists) {
        valid++;
        expect(place, iso).toEqual(port.locate({ kind: 'value', channel: 'x', value: Date.UTC(y, m - 1, d) }));
        expect(place.found, iso).toBe(true);
      } else expect(place, iso).toMatchObject({ found: false, reason: 'not-placeable' });
    }
    // both kinds were asked
    expect(valid).toBeGreaterThan(50);
    expect(valid).toBeLessThan(350);
  });
});
