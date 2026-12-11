// @vitest-environment jsdom
/**
 * A SELECTED BIN OF AN OVERLAID HISTOGRAM is marked without hiding the data. It wears the ordinary
 * histogram's selection (an ink stroke, 2 px, round the bar, which keeps its own paint): here an
 * outline with no fill round the bar the bin would draw, as tall as its tallest group, drawn under
 * the group outlines. The library's selection law (`hover/README.md`): a selected mark wears an ink
 * stroke; nothing is painted over a mark. Vega-Lite marks an interval selection over bins on the
 * bars themselves (a condition on the mark's colour), never with a cover across the plot.
 *
 * | case                                             | before                                                              | after                                                                         |
 * |--------------------------------------------------|---------------------------------------------------------------------|-------------------------------------------------------------------------------|
 * | an interval selection over bins 15–65, two groups | each selected bin a full-height column: 8% ink fill, 2 px stroke    | an outline, no fill, round the bin's tallest group, under every group outline |
 * | the outline's place                              | the plot's full height                                              | where the ungrouped histogram's selected bar of that count stands, to the pixel |
 * | the bin's column (press, keyboard, words)        | wore `vzf-selected` and the paint                                   | no paint; `aria-pressed` when its press would clear, as on the ungrouped one  |
 * | a selected bin whose groups all count 0          | a full-height painted column                                        | an outline of the least height (4 px) on the baseline: seen selected          |
 * | plain renderer and frame layer                   | the same column                                                     | the same outline through both doors                                           |
 * | a grouped histogram with no selection            | drawn                                                               | byte-identical (fingerprints captured on main a7ac975)                        |
 * | the ungrouped histogram, a selected bar ≥ 4 px   | selected bar stroked                                                | unchanged                                                                     |
 * | the ungrouped histogram, a selected bin of 0     | a bar of no height, stroke and all not drawn: no selection seen     | the same least-height outline on the baseline                                 |
 */
import { createHash } from 'node:crypto';
import { withoutBrushEdges } from '../../primitives/brushEdges.coverage.helpers.js';
import { withoutColumnHooks } from '../columnHooks.coverage.helpers.js';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MIN_SELECTED_HEIGHT } from '../selectedBin.js';
import { emptySelection, histogramRenderer, layeredRenderer, RENDERER_PROTOCOL_VERSION, type RenderLayer, type RenderRow, type RenderState, type RendererCallbacks } from '../../contract/index.js';

// seven bins of ten from 5 to 75; 2024 has no row for 55–65, and 65–75 counts nothing in either group
const EDGES = [5, 15, 25, 35, 45, 55, 65];
const COUNTS: Record<string, readonly (number | null)[]> = { 2023: [3, 8, 2, 6, 4, 0, 0], 2024: [5, 4, 9, 1, 7, null, 0] };
const ROWS: readonly RenderRow[] = Object.entries(COUNTS).flatMap(([year, counts]) =>
  counts.flatMap((count, i) => (count === null ? [] : [{ x0: EDGES[i]!, x1: EDGES[i]! + 10, year, count }])));
const GROUPED = { x: 'value', group: 'year' };
/** Each bin's tallest group: the ungrouped histogram these outlines must match. */
const TALLEST: readonly RenderRow[] = EDGES.map((x0, i) => ({ x0, x1: x0 + 10, count: Math.max(...Object.values(COUNTS).map((c) => c[i] ?? 0)) }));

const interval = (lo: number, hi: number): RenderState['selection'] =>
  ({ ...emptySelection('v'), clauses: new Map([['v', { kind: 'interval' as const, field: 'value', value: [lo, hi] as [number, number], predicate: () => true }]]) });

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

function plain(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, selection: RenderState['selection']): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  const m = histogramRenderer().mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
  cleanups.push(() => m.unmount());
  m.update({ rows, encodings, selection, hover: null, theme: {}, size: { width: 420, height: 320 } });
  return el;
}

function framed(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, selection: RenderState['selection']): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  const m = layeredRenderer({ layers: { h: { kind: 'histogram' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { h: callbacks() } });
  const layer: RenderLayer = { layerId: 'h', table: 't', rows, encodings };
  cleanups.push(() => m.unmount());
  m.update({ rows: [], encodings: {}, selection, hover: null, theme: {}, size: { width: 420, height: 320 }, layers: [layer] });
  return el;
}

const outlines = (el: Element) => [...el.querySelectorAll('rect.vzf-hist-selected')];
const columns = (el: Element) => [...el.querySelectorAll('rect.vzf-hist-hit')];
const box = (r: Element) => ['x', 'y', 'width', 'height'].map((a) => r.getAttribute(a));
const fingerprint = (text: string): string => `${createHash('sha256').update(text).digest('hex')} · ${String(text.length)} bytes`;

describe.each([
  ['the plain renderer', plain],
  ['a frame layer', framed],
] as const)('a selected bin of an overlaid histogram, through %s', (_door, draw) => {
  it('is outlined round its tallest group, one outline per selected bin, and no column is painted', () => {
    const el = draw(ROWS, GROUPED, interval(15, 65));
    // pressed says what a press does: a press on one of these bins lands that bin alone, so none is pressed
    expect(columns(el).map((c) => c.getAttribute('aria-pressed'))).toEqual(Array(7).fill('false'));
    expect(columns(el).map((c) => c.getAttribute('class'))).toEqual(Array(7).fill('vzf-hist-hit'));
    expect(outlines(el)).toHaveLength(5);
    expect(outlines(el).every((r) => r.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('outlines a selected bin whose groups all count zero at the least height, on the baseline', () => {
    const el = draw(ROWS, GROUPED, interval(15, 65));
    // 55–65 is selected but counts nothing (2023's 0, no 2024 row)
    const empty = outlines(el)[4]!;
    const column = columns(el)[5]!;
    expect(Number(empty.getAttribute('height'))).toBe(MIN_SELECTED_HEIGHT);
    expect(Number(empty.getAttribute('y')) + MIN_SELECTED_HEIGHT).toBeCloseTo(Number(column.getAttribute('y')) + Number(column.getAttribute('height')), 9);
    expect(Number(empty.getAttribute('x'))).toBeCloseTo(Number(column.getAttribute('x')) + 1, 9);
  });

  it('stands on the baseline, inside its column, and no taller than it', () => {
    const el = draw(ROWS, GROUPED, interval(15, 65));
    // the outlined bins are the five inside the range, 15–65
    const pressed = columns(el).slice(1, 6);
    expect(outlines(el)).toHaveLength(5);
    const bottom = (r: Element): number => Number(r.getAttribute('y')) + Number(r.getAttribute('height'));
    outlines(el).forEach((outline, i) => {
      expect(bottom(outline)).toBeCloseTo(bottom(pressed[i]!), 9);
      expect(Number(outline.getAttribute('x'))).toBeCloseTo(Number(pressed[i]!.getAttribute('x')) + 1, 9);
      expect(Number(outline.getAttribute('height'))).toBeLessThanOrEqual(Number(pressed[i]!.getAttribute('height')));
    });
  });

  it('is drawn under every group outline, so it covers none of them', () => {
    const el = draw(ROWS, GROUPED, interval(15, 65));
    const marks = [...el.querySelectorAll('rect.vzf-hist-selected, path.vzf-histstep')].map((m) => m.tagName.toLowerCase());
    expect(marks).toEqual(['rect', 'rect', 'rect', 'rect', 'rect', 'path', 'path']);
  });
});

it('stands where the ungrouped histogram\'s selection of that count stands, to the pixel, on one frame', () => {
  // a frame draws the key beside the plot, so the grouped and ungrouped layer share one plot box. The
  // ungrouped selection is the stroked bar, or the least-height outline where the bar is too short to carry it.
  const grouped = framed(ROWS, GROUPED, interval(15, 65));
  const ungrouped = framed(TALLEST, { x: 'value' }, interval(15, 65));
  const marks = [...ungrouped.querySelectorAll('rect.vzf-histbar.vzf-selected, rect.vzf-hist-selected')].filter((r) => r.classList.contains('vzf-hist-selected') || Number(r.getAttribute('height')) >= MIN_SELECTED_HEIGHT);
  expect(marks).toHaveLength(5);
  expect(outlines(grouped).map(box)).toEqual(marks.map(box));
});

describe('a selected bin of the ordinary histogram', () => {
  const BARS: readonly RenderRow[] = [{ x0: 0, x1: 10, count: 6 }, { x0: 10, x1: 20, count: 0 }];
  it('that counts nothing wears the least-height outline on the baseline, where its bar of no height draws nothing', () => {
    const el = plain(BARS, { x: 'value' }, interval(10, 20));
    const bar = el.querySelectorAll('rect.vzf-histbar')[1]!;
    expect(bar.getAttribute('height')).toBe('0');
    expect(outlines(el)).toHaveLength(1);
    expect(Number(outlines(el)[0]!.getAttribute('height'))).toBe(MIN_SELECTED_HEIGHT);
    expect(Number(outlines(el)[0]!.getAttribute('y')) + MIN_SELECTED_HEIGHT).toBeCloseTo(Number(bar.getAttribute('y')), 9);
    expect(outlines(el)[0]!.getAttribute('x')).toBe(bar.getAttribute('x'));
  });

  it('whose bar carries its stroke wears no outline beside it', () => {
    expect(outlines(plain(BARS, { x: 'value' }, interval(0, 10)))).toHaveLength(0);
  });
});

describe('a grouped histogram with no selection', () => {
  // captured on main a7ac975, before this change, from these exact draws
  it.each([
    ['the plain renderer', plain, '7c356d8b63fd526d932935abc9e5a25e16bee5f723dfd96ef09e3fb67df69222 · 5084 bytes'],
    ['a frame layer', framed, '6d94076556984441724586a029b511d6a4a2e027118187b136f089dc79366bcd · 5543 bytes'],
  ] as const)('draws the markup it drew before, through %s', (_door, draw, expected) => {
    const el = draw(ROWS, GROUPED, emptySelection('v'));
    expect(outlines(el)).toHaveLength(0);
    // the keyboard brush edges, drawn since the keyboard path, and the hooks that name a column, drawn since a look
    // at a whole column can be shown, are removed: the pin is the rest
    expect(fingerprint(withoutBrushEdges(withoutColumnHooks(el)))).toBe(expected);
  });
});

describe('the stylesheet', () => {
  const css = readFileSync(process.cwd().endsWith('/ui') ? 'src/styles.css' : 'ui/src/styles.css', 'utf8');
  it('outlines a selected bin with no fill and paints no column', () => {
    expect(/\.vzf-hist-selected \{[^}]*fill: none;[^}]*stroke: var\(--vzf-ink\);[^}]*stroke-width: 2;/.test(css)).toBe(true);
    expect(css.includes('.vzf-hist-hit.vzf-selected')).toBe(false);
  });
});
