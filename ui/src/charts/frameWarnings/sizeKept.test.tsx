// @vitest-environment jsdom
/**
 * A renderer stays inside the size its host gave it: dashboards are grids, and a view that grew taller
 * when a warning came would shift the page. A plain view's list takes its room from the CHART, by a rule
 * (`listRoom`, never a measurement), so static HTML, jsdom and a browser give the same heights; a frame's
 * box has been the given size since 4.3.0.
 *
 * | case                                          | list box                          | chart                    |
 * |-----------------------------------------------|-----------------------------------|--------------------------|
 * | `listRoom`: 0 entries                         | 0 (no box)                        | the given height         |
 * | 1 entry / 3 entries                           | one line each + the list padding  | given − box              |
 * | many entries                                  | a third of the view (the cap)     | given − box              |
 * | the rule's numbers                            | the stylesheet's type, line height and padding | —           |
 * | scatter, line, bar, histogram, box plot: list | `listRoom(1, H)` tall, given width | box + chart = given height |
 * | the same, badge / no warning                  | none takes room                   | the given size           |
 * | layered frame, list                           | (frames keep their own law)        | the frame's box = given size |
 */
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { VizTheme } from '../../theme/VizTheme.js';
import { useViewRoom } from '../refusal/viewRoom.js';
import { ViewWarnings } from './WarningList.js';
import { LayerWarnings } from './markWarnings.js';
import { barRenderer, boxPlotRenderer, histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RenderRow, type ResolvedChannel } from '../../contract/types.js';
import type { WarningPlacement } from './WarningNotes.js';
import { LIST_LINE, LIST_PADDING, listRoom } from './MarginNotes.js';

const W = 300, H = 240, LIST = listRoom(1, H);
const dispose: (() => void)[] = [];
afterEach(() => { for (const fn of dispose.splice(0)) fn(); });

const y = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 12], bounds: [0, 5] } as ResolvedChannel;
const callbacks = () => ({ emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() });

function mount(renderer: Renderer, rows: readonly RenderRow[], encodings: Record<string, string>, extra: object = { frame: { y } }) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: callbacks(), layers: { dots: callbacks() } });
  dispose.push(() => { handle.unmount(); el.remove(); });
  handle.update({ rows, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: W, height: H }, ...extra });
  return el;
}

/** The chart's drawn size: its viewBox, which the stylesheet scales to the view's width. */
function drawn(el: Element): [number, number] {
  const [, , w, h] = el.querySelector('svg.vzf-chart')!.getAttribute('viewBox')!.split(' ').map(Number);
  return [w!, h!];
}

const KINDS: { kind: string; make: (o?: { warningPlacement: WarningPlacement }) => Renderer; rows: readonly RenderRow[]; quiet: readonly RenderRow[]; encodings: Record<string, string> }[] = [
  { kind: 'scatter', make: scatterRenderer, rows: [{ id: 'a', x: 1, y: 12 }], quiet: [{ id: 'a', x: 1, y: 2 }], encodings: { x: 'x', y: 'y' } },
  { kind: 'line', make: lineRenderer, rows: [{ x: 1, y: 12 }, { x: 2, y: 1 }], quiet: [{ x: 1, y: 2 }, { x: 2, y: 1 }], encodings: { x: 'x', y: 'y' } },
  { kind: 'bar', make: barRenderer, rows: [{ category: 'A', count: 12 }], quiet: [{ category: 'A', count: 2 }], encodings: { category: 'category', y: 'count' } },
  { kind: 'histogram', make: histogramRenderer, rows: [{ x0: 0, x1: 1, count: 12 }], quiet: [{ x0: 0, x1: 1, count: 2 }], encodings: { x: 'v', y: 'count' } },
  { kind: 'box plot', make: boxPlotRenderer, rows: [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 12, outliers: [], count: 4 }],
    quiet: [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 4.5, outliers: [], count: 4 }], encodings: { x: 'category', y: 'y' } },
];

it('the list box is one line per entry plus its padding, at most a third of the view, and none for no entry', () => {
  expect(listRoom(0, H)).toBe(0);
  expect(listRoom(1, H)).toBe(25);
  expect(listRoom(3, H)).toBe(57);
  expect(listRoom(20, H)).toBe(80);
  expect(listRoom(4, 100)).toBe(33);
});

it('the rule reads the stylesheet\'s own numbers for the list', () => {
  const css = readFileSync(process.cwd().endsWith('/ui') ? 'src/styles.css' : 'ui/src/styles.css', 'utf8');
  const rule = /:where\(\.vzf\) \.vzf-frame-warnings \{([^}]*)\}/.exec(css)![1]!;
  const size = Number(/font-size: calc\((\d+)px \* var\(--vzf-text-scale, 1\)\);/.exec(rule)![1]);
  const lineHeight = Number(/line-height: ([\d.]+);/.exec(rule)![1]);
  const [top, bottom] = /padding: (\d+)px \S+ (\d+)px/.exec(rule)!.slice(1, 3).map(Number);
  expect(LIST_LINE).toBe(size * lineHeight);
  expect(LIST_PADDING).toBe(top! + bottom!);
});

it('scales only the lines, keeps the cap, and reserves the same room in a size refusal', () => {
  expect(listRoom(3, H, 1.25)).toBe(69);
  expect(listRoom(4, H, 1.25)).toBe(80);

  function Chart({ height }: { height: number }) {
    const { chartAt, size } = useViewRoom()!;
    return <>
      <LayerWarnings texts={['Outside the axis']} />
      <output data-drawn={height} data-predicted={chartAt(size, 1).height} />
    </>;
  }
  const view = (scale: string) => (
    <VizTheme tokens={{ typography: { scale } }}>
      <ViewWarnings viewId="v" width={W} height={H} plot={{ left: 0, top: 0, right: W, bottom: H }}>
        {height => <Chart height={height} />}
      </ViewWarnings>
    </VizTheme>
  );
  const container = document.createElement('div');
  const root = createRoot(container);
  dispose.push(() => root.unmount());
  for (const [scale, expected] of [['1', 25], ['1.25', 29], ['1', 25]] as const) {
    flushSync(() => root.render(view(scale)));
    const list = container.querySelector<HTMLElement>('.vzf-view-warnings')!;
    const chart = container.querySelector('output')!;
    expect(list.style.height).toBe(`${expected}px`);
    expect(chart.dataset.drawn).toBe(String(H - expected));
    expect(chart.dataset.predicted).toBe(chart.dataset.drawn);
  }
});

it('a renderer root reserves scaled list height for its numeric theme token', () => {
  const el = mount(scatterRenderer(), [{ id: 'a', x: 1, y: 12 }], { x: 'x', y: 'y' },
    { frame: { y }, theme: { '--vzf-text-scale': '1.25' } });
  expect(el.querySelector<HTMLElement>('.vzf-view-warnings')!.style.height).toBe('29px');
  expect(drawn(el)).toEqual([W, H - 29]);
});

it.each(KINDS)('a $kind with a warning list keeps the given box: the chart is drawn shorter by the list', ({ make, rows, encodings }) => {
  const el = mount(make(), rows, encodings);
  const list = el.querySelector<HTMLElement>('.vzf-view-warnings')!;
  expect(list.querySelectorAll('li')).toHaveLength(1);
  expect([list.style.width, list.style.height]).toEqual([`${String(W)}px`, `${String(LIST)}px`]);
  expect(list.querySelector('ul')!.tabIndex).toBe(0);
  expect(drawn(el)).toEqual([W, H - LIST]);
  expect(LIST + drawn(el)[1]).toBe(H);
});

it.each(KINDS)('a $kind with a badge, or with no warning, draws its chart at the given size', ({ make, rows, quiet, encodings }) => {
  expect(drawn(mount(make({ warningPlacement: 'badge' }), rows, encodings))).toEqual([W, H]);
  const plain = mount(make(), quiet, encodings);
  expect(plain.querySelector('.vzf-view-warnings')).toBeNull();
  expect(drawn(plain)).toEqual([W, H]);
});

it('a layered frame with a warning list keeps its box at the given size', () => {
  const rows = [{ id: 'a', x: 1, y: 12 }];
  const el = mount(layeredRenderer({ layers: { dots: { kind: 'point' } } }), rows, { x: 'x', y: 'y' },
    { layers: [{ layerId: 'dots', table: 't', rows, encodings: { x: 'x', y: 'y' } }], frame: { y } });
  expect(el.querySelectorAll('ul.vzf-frame-warnings li')).toHaveLength(1);
  const box = el.querySelector<HTMLElement>('[data-vzf="frame"]')!;
  expect([box.style.width, box.style.height]).toEqual([`${String(W)}px`, `${String(H)}px`]);
});
