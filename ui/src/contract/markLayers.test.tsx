// @vitest-environment jsdom
/**
 * The renderers and a chart's three drawings (`../charts/markLayers`).
 *
 * | case                                          | answer                                                             |
 * |-----------------------------------------------|--------------------------------------------------------------------|
 * | an update with the same rows (a hover)        | the rows are not read again: the chart is handed the data it had   |
 * | an update with new rows, or another binding   | the rows are read again                                            |
 * | a draw in slices that fails, under a warning list | the sentence is an entry of the list, and of nothing else      |
 * | the hover of a row, through the contract      | lights that row's mark                                             |
 */
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySelection, lineRenderer, scatterRenderer, RENDERER_PROTOCOL_VERSION } from './index.js';
import type { MountedRenderer, RenderRow, RenderState, Renderer, RendererCallbacks } from './types.js';

vi.mock('../charts/markLayers/drawScheduler.js', () => ({
  sharedScheduler: (): Promise<never> => Promise.reject(new Error('offline')),
}));

afterEach(() => {
  document.body.innerHTML = '';
});

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });

function mounted(renderer: Renderer): { el: HTMLElement; m: MountedRenderer } {
  const el = document.createElement('div');
  document.body.appendChild(el);
  return { el, m: renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() }) };
}

const state = (rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, hover: readonly string[] | null = null): RenderState =>
  ({ rows, encodings, selection: emptySelection('v'), hover, theme: {}, size: { width: 400, height: 300 } });

/** `n` rows, and how often the value of each row's `y` was read. */
function counted(n: number) {
  let reads = 0;
  const rows: RenderRow[] = Array.from({ length: n }, (_, at) => Object.defineProperty({ id: `r${String(at)}`, x: at, alt: at * 2 }, 'y', { get: () => { reads += 1; return at % 3; }, enumerable: true }) as RenderRow);
  return { rows, reads: (): number => reads };
}

describe.each([
  ['scatterRenderer', (): Renderer => scatterRenderer(), 'circle.vzf-dot'],
  ['lineRenderer', (): Renderer => lineRenderer(), 'circle.vzf-line-dot'],
])('%s — the rows are read once per rows array and binding', (_name, renderer, dots) => {
  it('reads no row again for a hover, and lights the hovered row', () => {
    const { rows, reads } = counted(4);
    const { el, m } = mounted(renderer());
    const encodings = { x: 'x', y: 'y' };
    act(() => m.update(state(rows, encodings)));
    const first = reads();
    expect(first).toBeGreaterThanOrEqual(4);
    const nodes = [...el.querySelectorAll(dots)];
    expect(nodes).toHaveLength(4);
    act(() => m.update(state(rows, encodings, ['r2'])));
    expect(reads()).toBe(first);
    expect([...el.querySelectorAll(`${dots}.vzf-hovered`)]).toEqual([nodes[2]]);
    expect([...el.querySelectorAll(dots)]).toEqual(nodes);

    // new rows, however equal, are read
    act(() => m.update(state([...rows], encodings)));
    expect(reads()).toBeGreaterThan(first);
    // and so are the same rows under another binding
    const second = reads();
    act(() => m.update(state([...rows], { x: 'alt', y: 'y' })));
    expect(reads()).toBeGreaterThan(second);
    act(() => m.unmount());
  });
});

describe('a draw in slices that fails, under a warning list', () => {
  it.each([
    ['scatterRenderer', (): Renderer => scatterRenderer(), 'circle.vzf-dot'],
    ['lineRenderer', (): Renderer => lineRenderer(), 'circle.vzf-line-dot'],
  ])('%s says it in the list, keeps the points it has, and draws no note of its own', async (_name, renderer, dots) => {
    const rows: RenderRow[] = Array.from({ length: 10_001 }, (_, at) => ({ id: `r${String(at)}`, x: at, y: at % 7 }));
    const { el, m } = mounted(renderer());
    await act(async () => {
      m.update(state(rows, { x: 'x', y: 'y' }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    const words = 'the drawing failed at 1,000 of 10,001 points: the frame scheduler could not be started ("offline")';
    expect(el.querySelectorAll(dots)).toHaveLength(1_000);
    expect(el.textContent).toContain(words);
    // the list holds it; the chart draws no note of its own and its name does not repeat it
    expect(el.querySelector('.vzf-draw-note')).toBeNull();
    const chart = el.querySelector('svg.vzf-chart')!;
    expect(chart.textContent).not.toContain(words);
    expect(chart.getAttribute('aria-label')).not.toContain('the drawing failed');
    expect(chart.hasAttribute('aria-busy')).toBe(false);
    act(() => m.unmount());
  });
});
