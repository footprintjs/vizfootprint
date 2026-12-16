// @vitest-environment jsdom
/** The same mounted chart with and without a reader. Its mark refs never change the picture. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import type { MarkFrame, MarkScreen } from '../contract/locate.js';
import { selectionForView } from '../contract/selection.js';
import { createScheduler, manual } from '../scheduler/index.js';
import { evenSlices } from './markLayers/slices.js';
import { VizBar } from './VizBar.js';
import { VizBoxPlot } from './VizBoxPlot.js';
import { VizFrame } from './VizFrame.js';
import { VizHeatmap } from './VizHeatmap.js';
import { VizHistogram } from './VizHistogram.js';
import { VizLine } from './VizLine.js';
import { VizMap, type GeoFeatureCollection } from './VizMap.js';
import { VizNetwork } from './VizNetwork.js';
import { VizScatter } from './VizScatter.js';
import { VizTable } from './VizTable.js';

afterEach(cleanup);

function receiver() {
  let read: () => MarkFrame | undefined;
  const detach = vi.fn();
  const changed = vi.fn();
  const attach = vi.fn<MarkScreen['attach']>(next => { read = next; return detach; });
  const marks = () => {
    const frame = read()!;
    if (typeof frame.marks === 'string') throw new Error(frame.marks);
    for (const mark of frame.marks) expect(frame.element.contains(mark.element)).toBe(true);
    return frame.marks;
  };
  return {
    screen: { attach, changed }, read: () => read(), detach, marks,
    facts: () => marks().map(({ label, measure, outline }) => [label, measure, outline]),
  };
}

function mount(chart: (screen?: MarkScreen) => JSX.Element) {
  const r = receiver();
  const view = render(chart());
  const before = view.container.innerHTML;
  view.rerender(chart(r.screen));
  expect(view.container.innerHTML).toBe(before);
  expect(r.screen.attach).toHaveBeenCalledTimes(1);
  expect(r.screen.changed).toHaveBeenCalled();
  return { ...r, ...view };
}

describe('marks on a committed chart', () => {
  it('owns each grouped bar even when one selection outlines every bar in a band', () => {
    const data = [
      { category: 'East', group: '2025', count: 8 }, { category: 'East', group: '2024', count: 12 },
      { category: 'West', group: '2024', count: 6 }, { category: 'West', group: '2025', count: 0 },
      { category: 'West', group: null, count: 42 },
    ];
    const props = { data, selected: 'East', groupField: 'year', field: 'region' };
    const r = mount(screen => <VizBar {...props} markScreen={screen} />);
    expect(r.facts()).toEqual([['East · 2024', 12, 'selected'], ['East · 2025', 8, 'selected'], ['West · 2024', 6, 'none']]);
    expect(r.read()!.omitted).toBe(2);
    const bars = r.container.querySelectorAll('rect.vzf-barrect');
    r.marks().forEach((m, i) => expect(m.element).toBe(bars[i]));
    const keys = r.marks().map(m => m.key);
    r.rerender(<VizBar {...props} markScreen={r.screen} highlight={[{ category: 'East', group: '2025', count: 5 }]} />);
    expect(r.facts()).toEqual([
      ['East · 2024 · 12, highlighted part not known', 12, 'selected'],
      ['East · 2025 · 5 of 8 highlighted', 8, 'selected'],
      ['West · 2024 · 6, highlighted part not known', 6, 'none'],
    ]);
    expect(r.marks().map(m => m.key)).toEqual(keys);
  });

  it('pairs a scoped bar measure with its declared dashboard title and unit', () => {
    const context = createDashboardContext();
    const data = [{ category: 'West', count: 6 }];
    const metric = { field: 'p95', label: 'P95 latency', unit: 'ms' };
    const view = (screen?: MarkScreen, measure?: { field: string }) => <DashboardContextProvider context={context}>
      <VizBar data={data} markScreen={screen} measure={measure} />
    </DashboardContextProvider>;
    const r = mount(screen => view(screen));
    expect(context.read().charts[0]!.channels.y!.label).toBe('count');
    const [count] = r.marks();
    r.rerender(view(r.screen, metric));
    expect(context.read().charts[0]!.channels.y).toMatchObject(metric);
    expect(r.marks()[0]!.key).not.toBe(count!.key);
    expect(r.facts()).toEqual([['West', 6, 'none']]);
    r.rerender(view(r.screen, { field: 'duration' }));
    expect(context.read().charts[0]!.channels.y!.label).toBe('duration');
    r.rerender(<DashboardContextProvider context={context}><VizBar data={[]} /></DashboardContextProvider>);
    expect(context.read().charts[0]!.channels.y!.domain).toBeUndefined();
  });

  it('uses the plain bar button for a positive height within the plot and reads its actual exclusion', () => {
    const data = [
      { category: 'A', count: '4.5' as unknown as number }, { category: 'B', count: -1 },
      { category: 'C', count: 0 }, { category: 'D', count: 20 }, { category: 'E', count: NaN },
    ];
    const selection = selectionForView([{ viewId: 'bar', kind: 'match', field: 'category', value: { values: ['A'], exclude: true } }], 'bar');
    const r = mount(screen => <VizBar data={data} selection={selection} domain={{ y: [0, 6] }} markScreen={screen} />);
    expect(r.facts()).toEqual([['A', 4.5, 'excluded']]);
    expect(r.read()!.omitted).toBe(4);
    expect(r.marks()[0]!.element).toBe(r.container.querySelector('rect.vzf-barrect.vzf-excluded'));
  });

  it('refuses ambiguous or unsupported bars before binding any rectangle', () => {
    const datum = { category: 'A', count: 2 };
    const r = mount(screen => <VizBar data={[{ ...datum, cells: [7, '7'] }]} markScreen={screen} />);
    expect(r.read()!.marks).toBe('ambiguous');
    r.rerender(<VizBar data={[datum, datum]} domain={{ categories: ['A'] }} markScreen={r.screen} />);
    expect(r.read()!.marks).toBe('ambiguous');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      r.rerender(<VizBar data={[datum]} domain={{ categories: ['A', 'A'] }} markScreen={r.screen} />);
      expect(r.read()!.marks).toBe('ambiguous');
    } finally {
      errors.mockRestore();
    }
    r.rerender(<VizBar data={[{ ...datum, count: true as unknown as number }]} markScreen={r.screen} />);
    expect(r.read()!.marks).toBe('unsupported');
    r.rerender(<VizBar data={[{ ...datum, category: 7 as unknown as string }]} markScreen={r.screen} />);
    expect(r.read()!.marks).toBe('unsupported');
    r.rerender(<VizBar data={[{ ...datum, cells: Array(513).fill('A') }]} markScreen={r.screen} />);
    expect(r.read()!.marks).toBe('context_too_large');
  });

  it('binds only measured region paths, preserves zero and refuses collapsed inputs', () => {
    const geo: GeoFeatureCollection = {
      type: 'FeatureCollection', features: ['North', 'South', 'West'].map((name, i) => ({
        type: 'Feature', properties: { name },
        geometry: { type: 'Polygon', coordinates: [[[i, 0], [i + 1, 0], [i + 1, 1], [i, 0]]] },
      })),
    };
    const data = [{ region: 'South', value: 0 }, { region: 'North', value: 12 }, { region: 'Missing', value: 4 }];
    const props = { geo, data, regionField: 'site', selected: 'North' };
    const r = mount(screen => <VizMap {...props} screen={screen} />);
    expect(r.facts()).toEqual([['North', 12, 'selected'], ['South', 0, 'none']]);
    expect(r.read()!.omitted).toBe(1);
    expect(r.marks()[0]!.element).toBe(r.container.querySelector('[data-region="North"]'));
    // A mark moved within the same chart retains its facts but changes its drawing order.
    const [north, south] = r.marks();
    south!.element.after(north!.element);
    expect(r.facts()[0]![0]).toBe('South');
    south!.element.before(north!.element);
    data[1]!.value = 86;
    expect(r.facts()[0]![1]).toBe(12);
    r.rerender(<VizMap {...props} screen={r.screen} data={[...data, data[0]!]} />);
    expect(r.read()!.marks).toBe('ambiguous');
    r.rerender(<VizMap {...props} screen={r.screen} />);
    expect(r.facts()[0]![1]).toBe(86);
  });

  it('uses supplied heat cells rather than the light background filling the sparse grid', () => {
    const data = [
      { x0: 1, x1: 2, y: 'Desk', count: 6 }, { x0: 0, x1: 1, y: 'Phone', count: 0 },
      { x0: 0, x1: 1, y: 'Desk', count: NaN },
    ];
    const r = mount(screen => <VizHeatmap data={data} screen={screen} />);
    expect(r.container.querySelectorAll('.vzf-heatcell')).toHaveLength(3);
    expect(r.facts()).toEqual([['1–2 × Desk', 6, 'none'], ['0–1 × Phone', 0, 'none']]);
    expect(r.read()!.omitted).toBe(1);
    expect(r.marks()[1]!.element.getAttribute('data-cell')).toBe('0|Phone');
    r.rerender(<VizHeatmap data={[...data, data[0]!]} screen={r.screen} />);
    expect(r.read()!.marks).toBe('ambiguous');
  });

  it('answers by histogram hit column in drawing order and refuses overlaid outlines', () => {
    const data = [{ x0: 1, x1: 2, count: 0 }, { x0: 0, x1: 1, count: 7 }, { x0: 2, x1: 3, count: -1 }];
    const selection = selectionForView([{ viewId: 'histogram', field: 'price', kind: 'interval', value: [0, 1] }], 'histogram');
    const r = mount(screen => <VizHistogram data={data} field="price" selection={selection} screen={screen} />);
    expect(r.facts()).toEqual([['1–2', 0, 'none'], ['0–1', 7, 'selected']]);
    expect(r.read()!.omitted).toBe(1);
    expect(r.marks()[0]!.element).toBe(r.container.querySelector('.vzf-hist-hit'));
    const grouped = ['a', 'b'].map(group => ({ ...data[0]!, group }));
    r.rerender(<VizHistogram data={grouped} groupField="kind" screen={r.screen} />);
    expect(r.read()!.marks).toBe('unsupported');
  });

  it('binds a box to its own hit column and count, never to an outlier or missing summary', () => {
    const a = { category: 'A', count: 10, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [6] };
    const data = [a, { ...a, category: 'B', count: NaN }, { ...a, category: 'C', q3: NaN }];
    const r = mount(screen => <VizBoxPlot data={data} selected="A" screen={screen} />);
    expect(r.facts()).toEqual([['A', 10, 'selected']]);
    expect(r.read()!.omitted).toBe(2);
    expect(r.marks()[0]!.element).toBe(r.container.querySelector('.vzf-box-hit'));
  });

  it('names the drawn node and reads the same link degree as the chart, excluding loop circles', () => {
    const nodes = [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', x: 2, y: 2 }, { id: 'bad', x: NaN, y: 1 }];
    const edges = [{ source: 'a', target: 'a', sx: 0, sy: 0, tx: 0, ty: 0 }];
    const selection = selectionForView([{ viewId: 'network', field: 'id', kind: 'match', value: { values: ['a'], exclude: true } }], 'network');
    const r = mount(screen => <VizNetwork nodes={nodes} edges={edges} keyField="id" screen={screen} showNodeLabels selection={selection} />);
    expect(r.facts()).toEqual([['A', 2, 'excluded'], ['b', 0, 'none']]);
    expect(r.read()!.omitted).toBe(1);
    expect(r.marks()[0]!.element).toBe(r.container.querySelector('[data-node="a"]'));
    r.rerender(<VizNetwork nodes={nodes} edges={edges} keyField="id" screen={r.screen} />);
    expect(r.facts()[0]).toEqual(['a', 2, 'none']);
    r.rerender(<VizNetwork nodes={[nodes[0]!, nodes[0]!]} edges={edges} keyField="id" screen={r.screen} />);
    expect(r.read()!.marks).toBe('ambiguous');
  });

  it('excludes histogram columns outside the x span or above the fixed ceiling, keeping the actual highlight', () => {
    const data = [
      { x0: 0, x1: 1, count: 3 }, { x0: 1, x1: 2, count: 4, highlightCount: 1 },
      { x0: 2, x1: 3, count: 10 }, { x0: 3, x1: 4, count: 2 },
    ];
    const r = mount(screen => <VizHistogram data={data} screen={screen} domain={{ x: [1, 3], y: [0, 5] }} />);
    expect(r.container.querySelectorAll('.vzf-hist-hit')).toHaveLength(4);
    expect(r.facts()).toEqual([['1–2 · 1 of 4 highlighted', 4, 'none']]);
    expect(r.read()!.omitted).toBe(3);
  });

  it('does not mistake an empty hit column for an in-range box', () => {
    const a = { category: 'A', count: 10, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [] };
    const data = [a, { ...a, category: 'B', q1: 10, median: 12, q3: 13, whiskerLo: 9, whiskerHi: 14 }];
    const r = mount(screen => <VizBoxPlot data={data} screen={screen} domain={{ y: [0, 4] }} />);
    expect(r.container.querySelectorAll('.vzf-box-hit')).toHaveLength(2);
    expect(r.facts()).toEqual([['A', 10, 'none']]);
    expect(r.read()!.omitted).toBe(1);
  });

  it('omits clipped heatmap buckets even if their SVG cells are present', () => {
    const data = [0, 1, 2].map(x0 => ({ x0, x1: x0 + 1, y: 'North', count: 3 }));
    const r = mount(screen => <VizHeatmap data={data} screen={screen} domain={{ x: [1, 2] }} />);
    expect(r.container.querySelectorAll('.vzf-heatcell')).toHaveLength(3);
    expect(r.facts()).toEqual([['1–2 × North', 3, 'none']]);
    expect(r.read()!.omitted).toBe(2);
  });

  it('omits node circles beyond a fixed network frame', () => {
    const nodes = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 4, y: 4 }];
    const r = mount(screen => <VizNetwork nodes={nodes} edges={[]} keyField="id" screen={screen} domain={{ x: [0, 1], y: [0, 1] }} />);
    expect(r.container.querySelectorAll('[data-node]')).toHaveLength(2);
    expect(r.facts()).toEqual([['a', 0, 'none']]);
    expect(r.read()!.omitted).toBe(1);
  });

  it('reports the actual dot means and their series, excluding hidden endpoints and clipped positions', () => {
    const data = [
      { at: 1, value: 2, series: 'West' }, { at: 1, value: 6, series: 'West' },
      { at: 2, value: 8, series: 'West' }, { at: 3, value: 10, series: 'West' },
      { at: 1, value: 7, series: 'East' }, { at: 2, value: NaN, series: 'East' },
    ];
    const r = mount(screen => <VizLine data={data} screen={screen} dots="ends" />);
    expect(r.facts()).toEqual([['1 · West', 4, 'none'], ['3 · West', 10, 'none'], ['1 · East', 7, 'none']]);
    expect(r.read()!.omitted).toBe(2);
    expect(r.marks().map(m => m.element)).toEqual([...r.container.querySelectorAll('.vzf-line-dot')]);
    r.rerender(<VizLine data={data} screen={r.screen} dots="none" />);
    expect(r.facts()).toEqual([]);
    expect(r.read()!.omitted).toBe(6);
    r.rerender(<VizLine data={data} screen={r.screen} window={{ x: [2, 3] }} />);
    expect(r.facts()).toEqual([['2 · West', 8, 'none'], ['3 · West', 10, 'none']]);
    const selection = selectionForView([{ viewId: 'line', field: 'date', kind: 'point', value: 'Sat' }], 'line');
    r.rerender(<VizLine data={[{ category: 'Sat', value: 3 }]} screen={r.screen} selection={selection} />);
    expect(r.facts()).toEqual([['Sat', 3, 'selected']]);
  });

  it('only returns a point after its draw slice commits, with no source id in the label', async () => {
    const data = [{ id: 'private-1', x: 1, y: 7, category: 'red', row: { city: 'Stockholm' } },
      { id: 'private-2', x: 3, y: 4, category: 'blue' }, { id: 'missing', x: 5, y: NaN }];
    const r = mount(screen => <VizScatter labelField="city" data={data} screen={screen} />);
    expect(r.facts()[0]).toEqual(['Stockholm · red · x 1 · y 7', 7, 'none']);
    expect(r.read()!.omitted).toBe(1);
    r.rerender(<VizScatter data={data} window={{ y: [3, 5] }} screen={r.screen} />);
    expect(r.facts()).toEqual([['blue · x 3 · y 4', 4, 'none']]);
    const frames = manual();
    const scheduler = createScheduler({ frames });
    const draw = { scheduler: () => scheduler, slices: evenSlices({ whole: 0, size: 1 }) };
    r.rerender(<VizScatter data={data} screen={r.screen} draw={draw} />);
    expect(r.marks()).toHaveLength(1);
    expect(r.read()!.omitted).toBe(2);
    await act(async () => { await Promise.resolve(); });
    await act(async () => { frames.runSlice(); });
    expect(r.marks()).toHaveLength(2);
    expect(r.screen.attach).toHaveBeenCalledTimes(1);
  });

  it('uses the chosen displayed columns in current sort order, omitting null and nonnumeric cells', () => {
    const data = [{ id: 'r1', name: 'South', count: 2 }, { id: 'r2', name: 5, count: 0 },
      { id: 'r3', name: null, count: 40 }, { id: 'r4', name: 'North', count: '45' }];
    const pair = { label: 'name', measure: 'count' };
    const props = { data, columns: ['count', 'name'], screenColumns: pair, selected: 'r2' };
    const r = mount(screen => <VizTable {...props} screen={screen} />);
    const frame = r.container.querySelector('.vzf-table-scroll')!;
    Object.defineProperties(frame, { clientWidth: { value: 180 }, clientHeight: { value: 90 } });
    const box = (left: number, top: number) => ({ left, top, width: 90, height: 30 }) as DOMRect;
    r.container.querySelector('th')!.getBoundingClientRect = () => box(0, 0);
    for (const td of r.container.querySelectorAll('td')) td.getBoundingClientRect = () =>
      box(td.cellIndex * 90 - frame.scrollLeft, (td.parentElement as HTMLTableRowElement).rowIndex * 30 - frame.scrollTop);
    expect(r.facts()).toEqual([['South', 2, 'none'], ['5', 0, 'selected']]);
    expect(r.marks().map(mark => mark.plain)).toEqual([true, true]); // a cell is written as the row holds it
    expect(r.read()!.omitted).toBe(2);
    expect(r.marks()[0]!.element).toBe(r.container.querySelector('tbody td'));
    const key = r.marks()[0]!.key;
    r.screen.changed.mockClear();
    frame.scrollTop = 30;
    fireEvent.scroll(frame);
    expect(r.screen.changed.mock.contexts).toEqual([r.screen]);
    expect(r.facts()).toEqual([['5', 0, 'selected']]);
    expect(frame.scrollTop).toBe(30);
    frame.scrollTop = 0;
    frame.scrollLeft = 90;
    fireEvent.scroll(frame);
    expect(r.screen.changed).toHaveBeenCalledTimes(2);
    expect(r.marks()).toHaveLength(0);
    frame.scrollLeft = 0;
    const nameCell = r.container.querySelectorAll('tbody td')[1]!;
    nameCell.checkVisibility = () => false;
    expect(r.facts()).toEqual([['5', 0, 'selected']]);
    nameCell.checkVisibility = () => true;
    r.rerender(<VizTable {...props} screen={r.screen} sort={{ field: 'count', dir: 'asc' }} />);
    expect(r.facts()[0]).toEqual(['5', 0, 'selected']);
    expect(r.marks()[1]!.key).toBe(key);
    r.rerender(<VizTable {...props} screen={r.screen} columns={['count']} />);
    expect(r.read()!.marks).toBe('unsupported');
    r.rerender(<VizTable data={data} screen={r.screen} columns={['name', 'count']} />);
    expect(r.read()!.marks).toBe('unsupported');

    r.screen.changed.mockClear();
    r.rerender(<VizTable {...props} screen={{ attach: r.screen.attach }} />);
    fireEvent.scroll(frame);
    r.rerender(<VizTable {...props} />);
    fireEvent.scroll(frame);
    expect(r.screen.changed).not.toHaveBeenCalled();
  });

  it('bounds the input before accumulating marks on dense charts and large maps', () => {
    const data = Array.from({ length: 513 }, (_, i) => ({ id: String(i), x: i, y: i }));
    const r = receiver();
    const { rerender } = render(<VizScatter data={data.slice(0, 512)} screen={r.screen} />);
    expect(r.marks()).toHaveLength(512);
    rerender(<VizScatter data={data} screen={r.screen} />);
    expect(r.read()!.marks).toBe('context_too_large');
    const geo: GeoFeatureCollection = {
      type: 'FeatureCollection', features: data.map(({id}) => ({
        type: 'Feature', properties: { name: id }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 1], [1, 0]]] },
      })),
    };
    rerender(<VizMap geo={geo} regionField="id" data={[]} screen={r.screen} />);
    expect(r.read()!.marks).toBe('context_too_large');
  });

  it('says that a line’s dot is a mean, which it writes rounded, and that no other chart works one out', () => {
    const bin = { x0: 0, x1: 1, count: 3 };
    const box = { category: 'A', count: 3, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [] };
    const means = (chart: (screen: MarkScreen) => JSX.Element) => {
      const r = receiver();
      const view = render(chart(r.screen));
      const said = r.marks().map(mark => [mark.measure, mark.mean]);
      view.unmount();
      return said;
    };
    const thirds = [{ at: 1, value: 3775 }, { at: 1, value: 3775 }, { at: 1, value: 3776 }];
    expect(means(screen => <VizLine data={thirds} screen={screen} />)).toEqual([[11326 / 3, true]]);
    expect({
      scatter: means(screen => <VizScatter data={[{ id: 'a', x: 1, y: 3 }]} screen={screen} />),
      bar: means(screen => <VizBar data={[{ category: 'A', count: 3 }]} markScreen={screen} />),
      histogram: means(screen => <VizHistogram data={[bin]} screen={screen} />),
      heatmap: means(screen => <VizHeatmap data={[{ ...bin, y: 'A' }]} screen={screen} />),
      boxplot: means(screen => <VizBoxPlot data={[box]} screen={screen} />),
    }).toEqual({
      scatter: [[3, undefined]], bar: [[3, undefined]], histogram: [[3, undefined]], heatmap: [[3, undefined]], boxplot: [[3, undefined]],
    });
  });

  it('says that a scatter writes its y with plain digits, a place on its axis, and that every other chart writes an amount', () => {
    const bin = { x0: 0, x1: 1, count: 2008 };
    const box = { category: 'A', count: 2008, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [] };
    const geo: GeoFeatureCollection = { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { name: 'North' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } },
    ] };
    const plain = (chart: (screen: MarkScreen) => JSX.Element) => {
      const r = receiver();
      const view = render(chart(r.screen));
      const said = r.marks().map(mark => mark.plain);
      view.unmount();
      return said;
    };
    expect({
      scatter: plain(screen => <VizScatter data={[{ id: 'a', x: 1, y: 2008 }]} screen={screen} />),
      bar: plain(screen => <VizBar data={[{ category: 'A', count: 2008 }]} markScreen={screen} />),
      line: plain(screen => <VizLine data={[{ at: 1, value: 2008 }]} screen={screen} />),
      histogram: plain(screen => <VizHistogram data={[bin]} screen={screen} />),
      heatmap: plain(screen => <VizHeatmap data={[{ ...bin, y: 'A' }]} screen={screen} />),
      boxplot: plain(screen => <VizBoxPlot data={[box]} screen={screen} />),
      map: plain(screen => <VizMap geo={geo} regionField="site" data={[{ region: 'North', value: 2008 }]} screen={screen} />),
      network: plain(screen => <VizNetwork nodes={[{ id: 'a', x: 0, y: 0 }]} edges={[]} keyField="id" screen={screen} />),
    }).toEqual({
      scatter: [true],
      bar: [undefined], line: [undefined], histogram: [undefined], heatmap: [undefined], boxplot: [undefined], map: [undefined], network: [undefined],
    });
  });

  it('keeps identical series addresses distinct in separate frame layers', () => {
    const a = receiver(), b = receiver();
    const layers = [a, b].map((r, i) => ({
      kind: 'line', layerId: 'layer-' + i,
      render: () => <VizLine data={[{ at: 1, value: 6 }]} screen={r.screen} />,
    }));
    render(<VizFrame layers={layers} />);
    expect(a.facts()).toEqual([['1', 6, 'none']]);
    expect(b.facts()).toEqual(a.facts());
    expect(a.marks()[0]!.key).not.toBe(b.marks()[0]!.key);
    expect(b.marks()[0]!.element.closest('[data-layer]')!.getAttribute('data-layer')).toBe('layer-1');
  });

  it('detaches on a port change or unmount and refuses to register a clone or a refused chart', () => {
    const a = receiver(), b = receiver();
    const data = [{ x0: 0, x1: 1, count: 10 }];
    const { rerender, unmount } = render(<VizHistogram data={data} screen={a.screen} width={10} />);
    expect(a.read()).toBeUndefined();
    rerender(<VizHistogram data={data} screen={a.screen} />);
    const node = a.marks()[0]!.element;
    node.before(node.cloneNode());
    expect(a.marks()).toHaveLength(1);
    rerender(<VizHistogram data={data} screen={b.screen} />);
    expect(a.read()).toBeUndefined();
    expect(a.detach).toHaveBeenCalledOnce();
    expect(b.marks()).toHaveLength(1);
    unmount();
    expect(b.read()).toBeUndefined();
    expect(b.detach).toHaveBeenCalledOnce();
  });
});
