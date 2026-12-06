// @vitest-environment jsdom
/**
 * THE BRIDGE, BOTH WAYS.
 *
 * | case                                                  | after                                                             |
 * |-------------------------------------------------------|-------------------------------------------------------------------|
 * | a first-party adapter mounted framework-free in a <g> | its chart drawn inside the <g>, by a React root of its own        |
 * | … then updated with new rows                          | redrawn synchronously, the old marks gone                         |
 * | … then unmounted                                      | the <g> is empty                                                  |
 * | a first-party adapter drawn by a frame                | its React mark inline (the markup fingerprints: markup.test.tsx)  |
 * | any other adapter drawn by a frame                    | through its own mount (custom.test.tsx)                           |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySelection } from '../selection.js';
import type { MarkDraw } from '../markDraw.js';
import type { RenderRow } from '../types.js';
import { defaultLayerAdapters } from './defaults.js';

afterEach(() => {
  document.body.innerHTML = '';
});

const ROWS: Readonly<Record<string, { readonly rows: readonly RenderRow[]; readonly encodings: Readonly<Record<string, string>>; readonly more: readonly RenderRow[] }>> = {
  line: { rows: [{ x: 1, y: 2 }, { x: 2, y: 4 }], encodings: { x: 'x', y: 'y' }, more: [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 1 }] },
  point: { rows: [{ id: 'a', x: 1, y: 2 }], encodings: { x: 'x', y: 'y' }, more: [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 5 }] },
  bar: { rows: [{ k: 'A', count: 3 }], encodings: { category: 'k', y: 'count' }, more: [{ k: 'A', count: 3 }, { k: 'B', count: 5 }] },
  histogram: { rows: [{ x0: 0, x1: 1, count: 3 }], encodings: { x: 'x0', y: 'count' }, more: [{ x0: 0, x1: 1, count: 3 }, { x0: 1, x1: 2, count: 4 }] },
  boxplot: { rows: [{ category: 'A', q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, count: 3 }], encodings: { x: 'category', y: 'median' }, more: [{ category: 'A', q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, count: 3 }, { category: 'B', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, count: 3 }] },
};

const drawOf = (rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>): MarkDraw => ({
  viewId: 'v', rows, encodings, selection: emptySelection('v'), hover: null, width: 300, height: 200,
  callbacks: { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() }, domain: {}, axes: true,
});

describe('a first-party adapter mounted framework-free', () => {
  it.each(defaultLayerAdapters.map((adapter) => ({ kind: adapter.kind, adapter })))('$kind draws its chart into the <g>, redraws on update, and leaves it empty on unmount', ({ kind, adapter }) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.append(g);
    document.body.append(svg);
    const { rows, encodings, more } = ROWS[kind]!;
    const checked = adapter.check({ kind });
    if (!('spec' in checked)) throw new Error(checked.refused);
    const mounted = adapter.mount(g, drawOf(rows, encodings), checked.spec, { report: vi.fn() });
    const chart = g.querySelector('svg.vzf-chart');
    expect(chart).not.toBeNull();
    // drawn in the SVG namespace, so the browser draws it as SVG and not as unknown HTML
    expect(chart!.namespaceURI).toBe('http://www.w3.org/2000/svg');
    const before = g.innerHTML;
    mounted.update(drawOf(more, encodings));
    expect(g.innerHTML).not.toBe(before);
    mounted.unmount();
    expect(g.childNodes).toHaveLength(0);
  });
});
