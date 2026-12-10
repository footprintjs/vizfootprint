// @vitest-environment jsdom
/**
 * Every notice a chart draws, and where it goes. Found by searching the charts for every `<text>` and
 * part that draws words (`vzf-*-note`, `MarginNotes`, `excludedNote`, `undatedNote`, `zeroGuideNotes`, `crowdedMarksNote`,
 * `outsideNotes`, the date-order band, the frame caption, the y-target label, the legend notes).
 *
 * | notice                                      | drawn by                               | with a collection (plain view, frame)      | used directly / static markup |
 * |---------------------------------------------|----------------------------------------|--------------------------------------------|-------------------------------|
 * | a value outside the span an axis was given  | scatter, line, bar, histogram, box, heatmap | an entry, counted on the badge        | margin stack (marginNotes.test) |
 * | marks a pointer cannot separate             | bar, band line                         | an entry, counted on the badge             | margin stack                  |
 * | values a logarithmic axis cannot place      | scatter, line, histogram, heatmap      | an entry, counted on the badge (was svg text before) | margin stack        |
 * | dated values that name no moment            | line                                   | an entry, counted on the badge             | margin stack                  |
 * | points whose x cell is missing              | line                                   | an entry, counted on the badge, before the undated one | margin stack      |
 * | a zero guide refused in words               | scatter, line                          | an entry, counted on the badge (was svg text before) | margin stack        |
 * | a zero guide refused on the frame's own axis| VizFrame's merged guide                | the frame's own entry, first, naming no layer (was svg text and the frame's name) | the frame's top margin, and its name |
 * | text/time date order (date-order band)      | line, VizFrame                         | kept: its own reserved band above the plot, sized by the date-order model with its own refusal | same |
 * | which scale is which (two-axis caption)     | VizFrame                               | kept: a caption strip below the axis, naming the scales, not a limit | same |
 * | a declared y reference's label and status   | every chart with `yTarget`             | kept: the label of a mark the host declared, drawn with that mark | same |
 * | "no … under the current selection"          | map and heatmap legends                | kept: the legend's own state               | same                          |
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RenderRow, type ResolvedChannel } from '../../contract/types.js';
import { VizFrame, type VizFrameLayer } from '../VizFrame.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';

/** A line used directly, with two dates that name no moment (a lenient reader's spellings). */
const VizLineDirect = () => <VizLine data={[{ date: '2026-04-01', value: 1 }, { date: '04/02/2026', value: 2 }, { date: '2026-04-31', value: 3 }, { date: '2026-04-05', value: 4 }]} width={520} />;

const dispose: (() => void)[] = [];
afterEach(() => { for (const fn of dispose.splice(0)) fn(); cleanup(); });

const entries = (el: Element) => [...el.querySelectorAll('ul.vzf-frame-warnings li')].map(li => li.textContent ?? '');
const toggle = (el: Element) => el.querySelector<HTMLButtonElement>('button.vzf-warning-toggle');
const drawnNotes = (el: Element) => el.querySelectorAll('svg [class$="-note"]');
const quantitative = (domain: [number, number], extra: object = {}) => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain, ...extra }) as ResolvedChannel;

function mount(renderer: Renderer, rows: readonly RenderRow[], encodings: Record<string, string>, extra: object = {}) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  dispose.push(() => { handle.unmount(); el.remove(); });
  handle.update({ rows, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 300, height: 220 }, ...extra });
  return el;
}

const LOG = '1 value is not drawn: a logarithmic axis has no place for zero or a negative number';

it('a plain scatter counts what a logarithm could not place with what stands outside its bounds, and draws neither', () => {
  const el = mount(scatterRenderer({ warningPlacement: 'badge' }), [{ id: 'a', x: 1, y: -3 }, { id: 'b', x: 2, y: 100 }], { x: 'x', y: 'y' },
    { frame: { y: quantitative([1, 100], { transform: 'log', bounds: [1, 5] }) } });
  expect(toggle(el)!.textContent).toBe('2 warnings');
  expect(entries(el)).toEqual([`v — ${LOG}`, expect.stringMatching(/^v — y has 1 value outside its declared bounds \[1, 5\]/)]);
  expect(drawnNotes(el)).toHaveLength(0);
  expect(el.querySelector('svg.vzf-scatter')!.getAttribute('aria-label')).toBe('scatter of y against x');
});

it('a plain line lists its log, zero-guide and outside sentences in the order its name used to read them', () => {
  const el = mount(lineRenderer(), [{ x: 1, y: 0 }, { x: 2, y: 30 }, { x: 3, y: 3000 }], { x: 'x', y: 'y' },
    { frame: { y: quantitative([30, 3000], { transform: 'log', zeroGuide: true, bounds: [30, 300] }) } });
  expect(entries(el)).toEqual([
    `v — ${LOG}`,
    'v — y was asked for a zero guide, and a logarithmic axis has no zero — drop "zeroGuide", or draw this channel linearly',
    expect.stringMatching(/^v — y has 1 value outside its declared bounds \[30, 300\]/),
  ]);
  expect(drawnNotes(el)).toHaveLength(0);
});

it('a plain histogram lists the bins a logarithm could not place', () => {
  const el = mount(histogramRenderer({ warningPlacement: 'badge' }), [{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 10, count: 5 }], { x: 'v' },
    { frame: { x: quantitative([0, 10], { transform: 'log' }) } });
  expect(toggle(el)!.textContent).toBe('1 warning');
  expect(entries(el)).toEqual([`v — ${LOG}`]);
  expect(drawnNotes(el)).toHaveLength(0);
});

it('a plain line lists the dated values it could not place, and draws none of them', () => {
  const el = mount(lineRenderer({ warningPlacement: 'badge' }), [{ d: '2026-04-01', y: 1 }, { d: 'Apr 2 2026', y: 2 }, { d: '2026-04-03', y: 3 }], { x: 'd', y: 'y' });
  expect(toggle(el)!.textContent).toBe('1 warning');
  expect(entries(el)).toEqual(['v — 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)']);
  expect(drawnNotes(el)).toHaveLength(0);
  expect(el.querySelectorAll('circle.vzf-line-dot')).toHaveLength(2);
});

it('a plain line lists a missing x apart from a date it cannot read, as the doors do, missing first', () => {
  const el = mount(lineRenderer({ warningPlacement: 'badge' }), [{ d: '2026-04-01', y: 1 }, { d: null, y: 2 }, { d: 'Apr 2 2026', y: 3 }, { d: '2026-04-03', y: 4 }], { x: 'd', y: 'y' });
  expect(toggle(el)!.textContent).toBe('2 warnings');
  expect(entries(el)).toEqual(['v — 1 point is not drawn: it has no value to draw', 'v — 1 value is not drawn: it cannot be placed as a date (an ISO 8601 date such as 2020-01-05)']);
  expect(el.querySelectorAll('circle.vzf-line-dot')).toHaveLength(2);
});

it('a line used directly draws the same sentence in its own margin, and says it in its name', () => {
  render(<VizLineDirect />);
  const note = document.querySelector('svg text.vzf-undated-note');
  expect(note!.textContent).toBe('2 values are not drawn: they cannot be placed as a date (an ISO 8601 date such as 2020-01-05)');
  expect(document.querySelector('svg.vzf-line')!.getAttribute('aria-label')).toContain(' — 2 values are not drawn: they cannot be placed as a date');
});

const dots: VizFrameLayer = { layerId: 'dots', kind: 'point', render: draw => <VizScatter width={draw.width} height={draw.height} axes={draw.axes} domain={{ x: [12, 48], y: [0, 10] }} data={[{ id: 'one', x: 20, y: 5 }]} /> };
const offZero = { x: [12, 48], y: [0, 10], zeroGuide: { x: true } } as const;
const ZERO = 'x was asked for a zero guide, but its axis runs [12, 48] — zero is not a place on it, so there is no line to draw';

it('a mounted frame lists its own zero-guide refusal first, naming no layer, and counts it on the badge', () => {
  const { container } = render(<VizFrame layers={[dots]} x={{ scale: 'quantitative' }} y={{ scale: 'quantitative' }} domain={offZero} warningPlacement="badge" />);
  expect(toggle(container)!.textContent).toBe('1 warning');
  const item = container.querySelector('ul.vzf-frame-warnings li')!;
  expect(item.innerHTML).toBe(ZERO);
  expect(container.querySelector('.vzf-frame-guide .vzf-zero-note')).toBeNull();
  expect(container.querySelector('[data-vzf="frame"]')!.getAttribute('aria-label')).toBe('1 layers on one frame');
});

it('a frame in static markup keeps its zero-guide words in its margin and in its name', () => {
  const el = document.createElement('div');
  el.innerHTML = renderToString(<VizFrame layers={[dots]} x={{ scale: 'quantitative' }} y={{ scale: 'quantitative' }} domain={offZero} />);
  expect(el.querySelector('.vzf-frame-guide .vzf-zero-note')!.textContent).toBe(ZERO);
  expect(el.querySelector('[data-vzf="frame"]')!.getAttribute('aria-label')).toBe(`1 layers on one frame — ${ZERO}`);
  expect(el.querySelector('ul')).toBeNull();
});

it('a frame through the layered renderer counts its layers\' log sentences on the badge', () => {
  const rows = [{ id: 'a', x: 1, y: -3 }, { id: 'b', x: 2, y: 4 }];
  const el = mount(layeredRenderer({ layers: { dots: { kind: 'point' } }, warningPlacement: 'badge' }), rows, { x: 'x', y: 'y' },
    { layers: [{ layerId: 'dots', table: 't', rows, encodings: { x: 'x', y: 'y' } }], frame: { y: quantitative([1, 10], { transform: 'log' }) } });
  expect(toggle(el)!.textContent).toBe('1 warning');
  expect(entries(el)).toEqual([`dots — ${LOG}`]);
  expect(drawnNotes(el)).toHaveLength(0);
});
