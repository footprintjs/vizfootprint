// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VizHistogram } from '../charts/VizHistogram.js';
import type { ScreenMark } from '../contract/locate.js';
import { screenLeaders } from './screenLeaders.js';
import { createScreenPort } from './screenTools.js';

const chart = { viewId: 'groups', field: 'size', title: 'Group size', unit: 'groups', binned: true };
const stop: Array<() => void> = [];
type Bin = ScreenMark['numericBin'];

function setup(charts = [chart]) {
  let highest = new Map<string, string>();
  const onShown = vi.fn();
  const port = createScreenPort({ charts, pages: true, revision: () => 'allowed', onShown },
    (_, __, picture) => { highest = picture.highestBins; });
  stop.push(port.dispose);
  async function read(args = {}) {
    const result = await port.call('chart_context', args);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/highestBins|numericBin|private/);
    return result as { snapshot: string; marks: { mark: string; label: string }[] };
  }
  return { port, read, high: () => highest, onShown };
}

function visible(element: Element) {
  element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 80);
  return element;
}

afterEach(() => {
  cleanup();
  stop.splice(0).forEach(dispose => dispose());
  document.body.replaceChildren();
  Reflect.deleteProperty(document, 'elementFromPoint');
});

it('points at the highest occupied numeric interval in the mounted histogram and preserves count leaders', async () => {
  const { port, read, high, onShown } = setup();
  const data = [
    { x0: 9, x1: 12, count: 3 }, { x0: 12, x1: 15, count: 0 },
    { x0: 3, x1: 6, count: 37 }, { x0: 6, x1: 9, count: 13 },
  ];
  const { container } = render(<VizHistogram data={data} screen={port.marks(chart.viewId)} />);
  const hits = container.querySelectorAll('.vzf-hist-hit');
  container.querySelectorAll('svg, .vzf-hist-hit').forEach(visible);
  document.elementFromPoint = () => hits[0]!;
  const picture = await read();
  expect(screenLeaders(picture, 'c1')).toMatchObject({ measure: 37, leaders: [{ label: '3–6' }] });
  const mark = high().get('c1');
  expect(mark).toBe(picture.marks.find(m => m.label === '9–12')!.mark);
  expect(await port.call('point_at_mark', { snapshot: picture.snapshot, mark })).toMatchObject({ display: 'shown' });
  expect(onShown).toHaveBeenCalledWith(expect.objectContaining({ label: '9–12', measure: 3 }));
});

it('keeps dates and clipped bins out of the numeric answer', async () => {
  const { port, read, high } = setup();
  const screen = port.marks(chart.viewId);
  const dates = [{ x0: '2025-01-01', x1: '2025-02-01', count: 5 }];
  const { container, rerender } = render(<VizHistogram data={dates} screen={screen} />);
  container.querySelectorAll('svg, .vzf-hist-hit').forEach(visible);
  expect((await read()).marks).toHaveLength(1);
  expect(high().size).toBe(0);
  const mixed = [{ x0: 0, x1: '2025-02-01', count: 1 }];
  rerender(<VizHistogram data={mixed} screen={screen} />);
  container.querySelectorAll('svg, .vzf-hist-hit').forEach(visible);
  expect((await read()).marks).toHaveLength(1);
  expect(high().size).toBe(0);
  const clipped = [{ x0: 0, x1: 1, count: 3 }, { x0: 1, x1: 2, count: 5 }];
  rerender(<VizHistogram data={clipped} domain={{ x: [0, 1] }} screen={screen} />);
  container.querySelectorAll('svg, .vzf-hist-hit').forEach(visible);
  expect((await read()).marks).toHaveLength(1);
  expect(high().size).toBe(0);
});

function mounted(mark: Bin, binned = true) {
  const options = setup([{ ...chart, binned }]);
  const root = visible(document.body.appendChild(document.createElement('div')));
  const rows: ScreenMark[] = [mark, [5, 6] as const].map((numericBin, i) => ({
    label: i ? '100–200' : '1–2', measure: 3, outline: 'none', key: 'private' + i, numericBin,
    element: visible(root.appendChild(document.createElement('div'))),
  }));
  options.port.marks(chart.viewId).attach(() => ({ element: root, marks: rows, omitted: 0 }));
  return { ...options, rows };
}

it('requires exact nonoverlapping edges on every bin, including empty bins', async () => {
  const { rows, read, high } = mounted([9, 10]);
  const first = rows[0]!;
  expect((await read()).marks[0]!.mark).toBe(high().get('c1'));
  for (const invalid of [undefined, null, [], [3], [1, 2, 3], [3, 3], [2, 1], [NaN, 4], [1, Infinity], ['2', 4], [4, 6]]) {
    rows[0] = { ...first, numericBin: invalid as Bin, measure: 0 };
    await read();
    expect(high().size).toBe(0);
  }
  rows[0] = { ...first, measure: -1 };
  await read();
  expect(high().size).toBe(0);
  rows[0] = { ...first, measure: 0 };
  rows[1] = { ...rows[1]!, measure: 0 };
  await read();
  expect(high().size).toBe(0);
});

it('uses the correct chart and mark tokens across views and leaves private edges off the wire', async () => {
  const charts = [chart, { ...chart, viewId: 'sizes' }];
  const { port, read, high } = setup(charts);
  for (const { viewId } of charts) {
    const root = visible(document.body.appendChild(document.createElement('div')));
    const marks: ScreenMark[] = [23.1234, 8.2345].map((x, i) => ({
      key: 'private' + i, numericBin: [x, x + 1], measure: 3, label: i ? 'B' : 'A', outline: 'none',
      element: visible(root.appendChild(document.createElement('div'))),
    }));
    if (viewId === 'sizes') marks.reverse();
    port.marks(viewId).attach(() => ({ element: root, marks, omitted: 0 }));
  }
  const picture = await read();
  expect([...high()]).toEqual([['c1', picture.marks[0]!.mark], ['c2', picture.marks[3]!.mark]]);
  expect(JSON.stringify(picture)).not.toMatch(/23\.1234|8\.2345/);
});

it.each([false, true])('never reads a numericBin getter, binned %s', async binned => {
  const { rows, read, high } = mounted([9, 10], binned);
  await read();
  expect(high().size).toBe(binned ? 1 : 0);
  const get = vi.fn(() => [9, 10]);
  Object.defineProperty(rows[0], 'numericBin', { get });
  await read();
  expect(get).not.toHaveBeenCalled();
  expect(high().size).toBe(0);
});

it.each([false, true])('retires the old point on an edge-only change, paged %s', async paged => {
  const edges: [number, number] = [9, 10];
  const { port, read, high, onShown } = mounted(edges);
  const { snapshot, marks } = await read(paged ? { chart: 'c1', offset: 1, limit: 1 } : {});
  expect(high().size).toBe(paged ? 0 : 1);
  edges[1] = 11;
  expect(await port.call('point_at_mark', { snapshot, mark: marks[0]!.mark })).toMatchObject({ reason: 'refresh_context' });
  expect(onShown).not.toHaveBeenCalled();
});
