// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { locatePort, type BarFrame, type MarkFrame } from '../contract/locate.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { VizBar, type VizBarProps } from './VizBar.js';
import { barScale } from './barGeometry.js';

polyfillPointerEvent();
afterEach(cleanup);

const data = [-5, 0, 10].map((count, index) => ({ category: 'ABC'[index]!, count, rowCount: 1, rowIds: [String(index)] }));
const measure = { field: 'change', label: 'Change', unit: 'ms' };
function mount(props: Partial<VizBarProps> = {}) {
  const context = createDashboardContext();
  const locate = locatePort(), onEmit = vi.fn();
  let bars: () => BarFrame | undefined, marks: () => MarkFrame | undefined;
  const { container } = render(<DashboardContextProvider context={context}>
    <VizBar width={580} height={320} data={data} measure={measure} locate={locate} onEmit={onEmit}
      markScreen={{ attach(read) { marks = read; return () => {}; } }}
      screen={{ attach(read) { bars = read; return () => {}; } }} {...props} />
  </DashboardContextProvider>);
  const svg = container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 580, height: 320 }) as DOMRect;
  const rects = [...container.querySelectorAll('.vzf-barrect')];
  const outputs = rects.map(rect => ({
    left: Number(rect.getAttribute('x')), top: Number(rect.getAttribute('y')),
    width: Number(rect.getAttribute('width')), height: Number(rect.getAttribute('height')),
  }));
  const row = (id: string) => locate.locate({ kind: 'mark', mark: { by: 'row', id } });
  return { svg, rects, outputs, bars: () => bars()!.bars, marks: () => marks()!.marks, chart: context.read().charts[0]!, row, locate, onEmit };
}

it('uses the signed baseline for drawing, location, hover, press, both screen APIs and the chart context', () => {
  const { svg, rects, outputs, row, locate, bars, marks, chart, onEmit } = mount({ hover: { hovered: new Set(['0']) } });
  // 252 px for [-5, 10], zero at 188. A negative bar descends from that line.
  expect(outputs.map(r => [r.top, r.height])).toEqual([[188, 84], [188, 0], [20, 168]]);
  expect(svg.querySelector('.vzf-axis')!.getAttribute('y1')).toBe('188');
  expect(rects[0]!.getAttribute('aria-label')).toBe('select A (-5 ms) — hovered');
  expect(rects[0]!.querySelector('title')!.textContent).toContain('-5 ms');
  expect(chart.channels.y).toMatchObject({ ...measure, domain: [-5, 10] });
  expect(bars()).toMatchObject([{ measure: -5 }, { measure: 0 }, { measure: 10 }]);
  expect(marks()).toMatchObject([{ measure: -5 }, { measure: 10 }]);
  expect(row('0')).toEqual({ found: true, kind: 'box', box: outputs[0] });
  expect(locate.locate({ kind: 'value', channel: 'y', field: 'change', value: -5 })).toMatchObject({ found: true, point: { y: 272 } });
  fireEvent.click(rects[0]!);
  expect(onEmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rawValue: 'A' }));
  onEmit.mockClear();
  svg.getScreenCTM = () => ({ inverse: () => ({ a: 0, b: -1, c: 1, d: 0, e: 0, f: 320 }) }) as DOMMatrix;
  fireEvent.pointerDown(rects[0]!, { clientX: 90, clientY: 126 });
  fireEvent.pointerMove(svg, { clientX: 90, clientY: 478 });
  fireEvent.pointerUp(svg, { clientX: 90, clientY: 478 });
  expect(onEmit).toHaveBeenCalledTimes(1);
  expect(onEmit.mock.calls[0]![0].rawValue).toEqual({ values: ['A', 'B', 'C'] });
});

it.each([
  [[-4, -2], [-4, 0], [252, 126]],
  [[0, 0], [0, 1], [0, 0]],
  [[2, 4], [0, 4], [126, 252]],
  [[-1e308, 1e308], [-1e308, 1e308], [126, 126]],
])('includes zero for %j without overflowing', (values, domain, heights) => {
  const { outputs, chart } = mount({ data: values.map((count, i) => ({ category: String(i), count })) });
  expect(chart.channels.y!.domain).toEqual(domain);
  expect(outputs.map(r => r.height)).toEqual(heights);
  expect(barScale([domain[0]!, domain[1]!], 272, 20).invert(146)).toBe(domain[0]! / 2 + domain[1]! / 2);
});

it('places each group in its own slot and encloses both sides of zero for a category', () => {
  const { outputs, locate, row, marks, rects, onEmit } = mount({
    groupField: 'site', groupKey: false,
    data: [{ ...data[0]!, group: 'X' }, { ...data[2]!, group: 'Y', category: 'A' }],
  });
  expect(outputs.map(r => [r.top, r.height])).toEqual([[188, 84], [20, 168]]);
  for (const [index, value] of outputs.entries()) {
    expect(row(String(index * 2))).toMatchObject({ found: true, box: { ...value, width: expect.closeTo(value.width, 8) } });
  }
  expect(locate.locate({ kind: 'mark', mark: { by: 'category', category: 'A' } })).toMatchObject({ found: true, box: { top: 20, height: 252 } });
  expect(marks()).toMatchObject([{ measure: -5, label: 'A · X' }, { measure: 10, label: 'A · Y' }]);
  fireEvent.pointerDown(rects[0]!);
  fireEvent.pointerUp(rects[0]!);
  fireEvent.click(rects[0]!);
  expect(onEmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rawValue: 'A' }));
});

it('clips at both ends of a fixed span, warns, and withholds clipped values from screen tools', () => {
  const { svg, rects, outputs, row, bars, marks, chart } = mount({ domain: { y: [-2, 2] } });
  expect(outputs.map(r => [r.top, r.height])).toEqual([[146, 126], [146, 0], [20, 126]]);
  expect(row('0')).toMatchObject({ found: true, box: outputs[0] });
  expect(svg.getAttribute('aria-label')).toContain('2 bars outside');
  expect(rects[0]!.getAttribute('aria-label')).toContain('-5 ms');
  expect(chart.details?.outsideAxis).toBe(true);
  expect(bars()).toBe('unsupported');
  expect(marks()).toEqual([]);
});

it.each([[1, 63], [4, 126]])('clips a highlighted part of %i at the same height as its total', (part, height) => {
  const { svg, rects } = mount({ domain: { y: [-2, 2] }, highlight: [{ category: 'C', count: part }] });
  expect(Number(svg.querySelector('.vzf-share-part')!.getAttribute('height'))).toBe(height);
  expect(rects[2]!.getAttribute('aria-label')).toContain(`${part} of 10 ms highlighted`);
});

it('omits invalid counts while keeping valid bars. It never applies a negative height', () => {
  const { svg, outputs, row, chart, bars } = mount({ measure: undefined });
  expect(outputs.map(r => r.height)).toEqual([0, 252]);
  expect(svg.getAttribute('aria-label')).toContain('1 negative row count omitted');
  expect(svg.querySelector('.vzf-undated-note')!.textContent).toContain('1 negative row count omitted');
  expect(row('0')).toMatchObject({ found: false });
  expect(chart).toMatchObject({ omitted: 1, marks: 2 });
  expect(bars()).toBe('unsupported');
  const empty = mount({ measure: undefined, data: [data[0]!, { category: 'Y', count: -2 }] });
  expect(empty.svg.querySelector('.vzf-empty-note')!.textContent).toContain('2 negative row counts omitted');
});
