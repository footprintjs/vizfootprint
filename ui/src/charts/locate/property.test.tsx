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
import { locatePort, type Place } from '../../contract/locate.js';
import { VizScatter, PAD as SCATTER_PAD } from '../VizScatter.js';
import { VizHistogram, PAD as HIST_PAD } from '../VizHistogram.js';
import { VizBar, PAD as BAR_PAD } from '../VizBar.js';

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
