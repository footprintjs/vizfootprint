// @vitest-environment jsdom
/**
 * The renderers and a chart's three drawings (`../charts/markLayers`).
 *
 * THE ROWS ARE THE HOST'S, AND IT MAY CHANGE THEM WHERE THEY STAND. Every
 * update reads again the cells the marks are drawn from, and the picture is
 * the one a fresh mount would draw from the rows as they are now.
 *
 * | case                                              | answer                                                              |
 * |---------------------------------------------------|---------------------------------------------------------------------|
 * | an update with the same rows (a hover)            | each cell read once, to compare; nothing derived, the marks kept    |
 * | a new array of the same rows                      | the same                                                            |
 * | a row pushed onto the same array                  | one more mark                                                       |
 * | a cell edited where it stands                     | the mark moves                                                      |
 * | the rows put in another order, in the same array  | the picture of that order                                           |
 * | a row taken off the same array                    | one mark fewer                                                      |
 * | another binding                                   | the rows are read under it                                          |
 * | a cell only a selection reads, edited (scatter)   | the point is dimmed, or bright, as the cell now says                |
 * | two layers of one kind that speak with one bundle | each keeps its own marks                                            |
 * | a draw in slices that fails, under a warning list | the sentence is an entry of the list, and of nothing else           |
 * | the hover of a row, through the contract          | lights that row's mark                                              |
 */
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySelection, layeredRenderer, lineRenderer, scatterRenderer, RENDERER_PROTOCOL_VERSION } from './index.js';
import type { MountedRenderer, RenderLayer, RenderRow, RenderState, Renderer, RendererCallbacks, ResolvedChannel } from './types.js';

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

/** A row the host may change where it stands. */
type Row = Record<string, unknown>;

/** `n` rows, and how often the value of each row's `y` was read. */
function counted(n: number) {
  let reads = 0;
  const row = (at: number): Row => Object.defineProperty({ id: `r${String(at)}`, x: at, alt: at * at }, 'y', { get: () => { reads += 1; return at % 3; }, enumerable: true });
  const rows: Row[] = Array.from({ length: n }, (_, at) => row(at));
  return { rows, row, reads: (): number => reads };
}

/** Where each mark stands and how it is dressed, and each path: what a reader of the chart sees of the data. */
const picture = (el: Element, dots: string): readonly unknown[] => [
  ...[...el.querySelectorAll(dots)].map((dot) => [dot.getAttribute('cx'), dot.getAttribute('cy'), dot.getAttribute('class')]),
  ...[...el.querySelectorAll('path.vzf-line-path')].map((path) => path.getAttribute('d')),
];

describe.each([
  ['scatterRenderer', (): Renderer => scatterRenderer(), 'circle.vzf-dot'],
  ['lineRenderer', (): Renderer => lineRenderer(), 'circle.vzf-line-dot'],
])('%s: every update reads the rows again, and builds marks only when they read differently', (_name, renderer, dots) => {
  const encodings = { x: 'x', y: 'y' };

  /** What a fresh mount draws from these rows as they are now. */
  function fresh(rows: readonly Row[], bound: Readonly<Record<string, string>> = encodings): readonly unknown[] {
    const { el, m } = mounted(renderer());
    act(() => m.update(state(rows.map((r) => ({ ...r })), bound)));
    const drawn = picture(el, dots);
    act(() => m.unmount());
    return drawn;
  }

  it('reads each cell once for a hover and derives nothing, and lights the hovered row', () => {
    const { rows, reads } = counted(4);
    const { el, m } = mounted(renderer());
    act(() => m.update(state(rows, encodings)));
    const first = reads();
    const nodes = [...el.querySelectorAll(dots)];
    expect(nodes).toHaveLength(4);
    act(() => m.update(state(rows, encodings, ['r2'])));
    // one read a row, to compare: a derivation would read each again
    expect(reads() - first).toBe(4);
    expect([...el.querySelectorAll(`${dots}.vzf-hovered`)]).toEqual([nodes[2]]);
    expect([...el.querySelectorAll(dots)]).toEqual(nodes);

    // a new array of the same rows is the same rows
    act(() => m.update(state([...rows], encodings)));
    expect(reads() - first).toBe(8);
    // the same rows under another binding are read under it
    const before = picture(el, dots);
    act(() => m.update(state(rows, { x: 'alt', y: 'y' })));
    expect(reads() - first).toBeGreaterThan(12);
    expect(picture(el, dots)).toEqual(fresh(rows, { x: 'alt', y: 'y' }));
    expect(picture(el, dots)).not.toEqual(before);
    act(() => m.unmount());
  });

  it.each<[string, (rows: Row[]) => void, number]>([
    ['a row pushed onto the same array', (rows) => { rows.push({ id: 'r5', x: 5, y: 1 }); }, 6],
    ['a row taken off the same array', (rows) => { rows.pop(); }, 4],
    ['a cell edited where it stands', (rows) => { rows[1]!['y'] = 7; }, 5],
    ['the rows put in another order, in the same array', (rows) => { rows.reverse(); }, 5],
    ['a sort of the same array', (rows) => { rows.sort((a, b) => (a['y'] as number) - (b['y'] as number)); }, 5],
  ])('draws %s as a fresh mount would', (_what, change, count) => {
    const rows: Row[] = Array.from({ length: 5 }, (_, at) => ({ id: `r${String(at)}`, x: at, y: (at * 2) % 5 }));
    const { el, m } = mounted(renderer());
    act(() => m.update(state(rows, encodings)));
    expect(picture(el, dots)).toEqual(fresh(rows));
    change(rows);
    act(() => m.update(state(rows, encodings)));
    expect(el.querySelectorAll(dots)).toHaveLength(count);
    expect(picture(el, dots)).toEqual(fresh(rows));
    // and the hover finds the rows where they now are
    act(() => m.update(state(rows, encodings, ['r0'])));
    const at = rows.findIndex((r) => r['id'] === 'r0');
    const lit = [...el.querySelectorAll(dots)].filter((dot) => dot.classList.contains('vzf-hovered'));
    expect(lit).toHaveLength(1);
    expect([lit[0]!.getAttribute('cx'), lit[0]!.getAttribute('cy')]).toEqual((fresh(rows)[dots === 'circle.vzf-dot' ? at : [...rows].sort((a, b) => (a['x'] as number) - (b['x'] as number)).findIndex((r) => r['id'] === 'r0')] as unknown[]).slice(0, 2));
    act(() => m.unmount());
  });
});

describe('scatterRenderer: a cell only a selection reads', () => {
  it('dims a point, and lights it again, as the cell edited where it stands now says', () => {
    const rows: Row[] = [{ id: 'a', x: 1, y: 1, kind: 'in' }, { id: 'b', x: 2, y: 2, kind: 'in' }];
    const selection: RenderState['selection'] = { ...emptySelection('v'), clauses: new Map([['other', { kind: 'point' as const, field: 'kind', value: 'in', predicate: (row: RenderRow) => row['kind'] === 'in' }]]) };
    const pushed = (): RenderState => ({ ...state(rows, { x: 'x', y: 'y' }), selection });
    const { el, m } = mounted(scatterRenderer());
    act(() => m.update(pushed()));
    const dim = (): readonly boolean[] => [...el.querySelectorAll('circle.vzf-dot')].map((dot) => dot.classList.contains('vzf-dim'));
    expect(dim()).toEqual([false, false]);
    rows[1]!['kind'] = 'out';
    act(() => m.update(pushed()));
    expect(dim()).toEqual([false, true]);
    rows[1]!['kind'] = 'in';
    act(() => m.update(pushed()));
    expect(dim()).toEqual([false, false]);
    act(() => m.unmount());
  });
});

describe('layeredRenderer: two layers of one kind that speak with one bundle', () => {
  it('keeps the marks of each, and reads each layer\'s rows once an update', () => {
    const one = counted(3);
    const other = counted(2);
    const el = document.createElement('div');
    document.body.appendChild(el);
    // no bundle a layer: both speak with the view's
    const m = layeredRenderer({ layers: { a: { kind: 'point' }, b: { kind: 'point' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
    const layers: RenderLayer[] = [
      { layerId: 'a', table: 't', rows: one.rows, encodings: { x: 'x', y: 'y' } },
      { layerId: 'b', table: 'u', rows: other.rows, encodings: { x: 'x', y: 'y' } },
    ];
    // one x and one y for the stack, as a host folds them
    const shared = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain } as ResolvedChannel);
    const pushed = (hover: readonly string[] | null = null): RenderState => ({ ...state([], {}, hover), layers, frame: { x: shared([0, 4]), y: shared([0, 3]) } });
    act(() => m.update(pushed()));
    expect(el.querySelectorAll('circle.vzf-dot')).toHaveLength(5);
    const first = [one.reads(), other.reads()];
    act(() => m.update(pushed(['r1'])));
    // each compared, neither derived again: a layer that took the other's place would read its rows three times
    expect([one.reads() - first[0]!, other.reads() - first[1]!]).toEqual([3, 2]);
    expect(el.querySelectorAll('circle.vzf-dot.vzf-hovered')).toHaveLength(2);
    // a row pushed onto one layer's array is one more point of that layer
    one.rows.push(one.row(3));
    act(() => m.update(pushed()));
    expect(el.querySelectorAll('[data-layer="a"] circle.vzf-dot')).toHaveLength(4);
    expect(el.querySelectorAll('[data-layer="b"] circle.vzf-dot')).toHaveLength(2);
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
