// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { act, cleanup, render } from '@testing-library/react';
import { createDashboardContext, bindChartContext, type MarkScreen, type ScreenMark } from '../binding/index.js';
import { layerAddress } from 'vizfootprint/def';
import { DashboardContextProvider } from '../chartContext/index.js';
import { Plot, Layer, Dot } from '../compose/index.js';
import { ChartAccess, createChartAccess } from './index.js';
import { overview, visibleRows } from './describe.js';
import { announceChange } from './updates.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function fixture() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 80, 30));
  const element = document.createElement('div');
  const item = document.createElement('button');
  document.body.appendChild(element);
  element.appendChild(item);
  const row: ScreenMark = { label: 'North', key: 'PRIVATE', measure: 4, outline: 'none', element: item };
  const frame = { element, marks: [row], omitted: 0 };
  const chart = { title: 'Trips', kind: 'custom', marks: 1, omitted: 0, channels: { value: { unit: 'rides', field: 'trips' } } } as const;
  const context = createDashboardContext();
  const stop = vi.fn();
  const screen = { attach: vi.fn<MarkScreen['attach']>(() => stop), changed: vi.fn() };
  const options = { viewId: 'daily', unit: 'rides', screen };
  const access = createChartAccess(context, options);
  const sink = bindChartContext(context, { viewId: 'daily', marks: () => access.screen });
  return { element, row, frame, chart, context, screen, stop, options, access, sink };
}

it('uses the same commits as Context Binding, retaining no IDs and no obsolete measurements', async () => {
  const { access, sink, frame, chart, screen, stop, context, options } = fixture();
  expect(() => createChartAccess(context, { ...options, viewId: '' })).toThrow(TypeError);
  expect(() => createChartAccess(context, { ...options, unit: ' ' })).toThrow(TypeError);
  expect(access.read()).toBeUndefined();
  sink.commit(chart, () => frame);
  expect(screen.attach).toHaveBeenCalledOnce();
  expect(screen.changed).toHaveBeenCalledOnce();
  const first = access.read();
  expect(JSON.stringify(first)).not.toContain('PRIVATE');
  expect(first?.rows?.[0]?.measure).toBe(4);
  expect(access.read()).toBe(first);
  const desc = context.read();
  const a = vi.fn(), b = vi.fn();
  const off = access.subscribe(a), off2 = access.subscribe(b);
  sink.commit(chart, () => frame);
  sink.commit(chart, () => ({ ...frame, marks: [{ ...frame.marks[0]!, measure: 0 }] }));
  await Promise.resolve();
  expect(a).toHaveBeenCalledOnce();
  expect(context.read()).toBe(desc);
  expect(access.read()?.rows?.[0]?.measure).toBe(0);
  off();
  sink.invalidate();
  await Promise.resolve();
  expect(access.read()).toBeUndefined();
  expect(b).toHaveBeenCalledTimes(2);
  off2();
  sink.dispose();
  expect(stop).toHaveBeenCalledOnce();
});

it('ignores a sibling change without remeasuring the chart', async () => {
  const { access, context, sink, chart, frame } = fixture();
  sink.commit(chart, () => frame);
  const notify = vi.fn();
  const stop = access.subscribe(notify);
  const sibling = bindChartContext(context, { viewId: 'sibling' });
  sibling.commit(chart);
  await Promise.resolve();
  await Promise.resolve();
  expect(notify).not.toHaveBeenCalled();
  sibling.dispose();
  stop();
  sink.dispose();
});

it('keeps the summary while withholding a restricted table, without touching the reader', () => {
  const { options, screen, chart } = fixture();
  const context = createDashboardContext({ includeValues: false });
  const access = createChartAccess(context, options);
  const sink = bindChartContext(context, { viewId: options.viewId });
  const read = vi.fn();
  const stop = access.screen.attach(read);
  access.screen.changed!();
  sink.commit({ ...chart, title: undefined, details: { value: 123 } });
  expect(access.read()?.title).toBe('daily');
  expect(access.read()?.rows).toBeUndefined();
  expect(JSON.stringify(access.read())).not.toContain('123');
  expect(read).not.toHaveBeenCalled();
  const view = render(<ChartAccess access={access}/>);
  expect(view.getByText('Measured values unavailable.')).toBeTruthy();
  expect(view.queryByText('View data table')).toBeNull();
  expect(screen.attach).toHaveBeenCalledTimes(1);
  expect(screen.changed).not.toHaveBeenCalled();
  stop();
});

it('refuses two owners, an invalidating reader, an error and a mismatched unit', () => {
  const { frame, access, sink, chart } = fixture();
  sink.commit(chart, () => frame);
  const detach = access.screen.attach(() => frame);
  expect(access.read()).toBeUndefined();
  detach();
  sink.commit(chart, () => { throw Error('offline'); });
  expect(access.read()).toBeUndefined();
  sink.commit(chart, () => { sink.invalidate(); return frame; });
  expect(access.read()).toBeUndefined();
  sink.commit({ ...chart, channels: { value: { unit: 'miles' } } }, () => frame);
  expect(access.read()?.rows).toBeUndefined();
});

it('copies only bounded validated display rows', () => {
  const { frame, row } = fixture();
  expect(visibleRows(undefined)).toBeUndefined();
  for (const marks of [[], 'unsupported' as const, Array(513).fill(row), [row,row], [{ ...row, element: document.body }]]) {
    expect(visibleRows({ ...frame, marks })).toBeUndefined();
  }
  expect(visibleRows({ ...frame, omitted: -1 })).toBeUndefined();
  frame.element.remove();
  expect(visibleRows(frame)).toBeUndefined();
});

it('reports incomplete views, unknown counts, icon proportions and selections separately from hover', () => {
  const { chart, context, options, frame, sink: unused } = fixture();
  unused.dispose();
  const access = createChartAccess(context, { ...options, screen: undefined });
  const sink = bindChartContext(context, { viewId: 'two' });
  sink.commit(chart);
  const own = bindChartContext(context, { viewId: options.viewId });
  own.commit({ ...chart, marks: 2 });
  const unbind = access.screen.attach(() => frame);
  expect(access.read()?.summary).toContain('measurable marks only');
  unbind();
  const array = { ...chart, viewId: 'a', selections: [], details: { glyph: 'array', total: 10 } };
  expect(overview(array)).not.toContain('of 10');
  expect(overview(array,frame.marks)).toContain('4 of 10 rides');
  expect(overview(array,[{ ...frame.marks[0]!, measure: 11 }])).not.toContain('of 10');
  const headline = overview({ ...array, details: { glyph: 'headline' }, channels: { value: { label: 'rides', unit: 'rides' }, x: { field: 'Day' } } });
  expect(headline).toBe('Headline. x Day. 1 mark.');
  expect(overview({ viewId: 'a', kind: 'line', partial: true, channels: { x: undefined }, omitted: 3, selections: [
    { field: 'Station', effect: 'self', source: 'bar', kind: 'point' },
  ] })).toContain('3 omitted. Partial description. Station selection');
});

it('reports count changes, repeated redraws, several changes and loss of data without stale values', () => {
  const { row } = fixture();
  const v = { title: 'Trips', summary: 'Summary', unit: 'rides' };
  const a = { ...v, rows: [row] };
  expect(announceChange(a,v)).toContain('unavailable');
  expect(announceChange(a, { ...a, title: 'North', rows: [{ ...row, measure: 0 }] })).toBe('North, 0 rides. No outline.');
  expect(announceChange(v,a)).toContain('table updated');
  expect(announceChange(a,{...a,unit:'kg'})).toContain('table updated');
  expect(announceChange(a,{...a,rows:[]})).toContain('table updated');
  expect(announceChange(a,a)).toContain('Summary');
  expect(announceChange(a,{ ...a, rows: [{ ...row, outline: 'selected' }] })).toContain('selected');
  expect(announceChange({ ...a, rows: [row,row] },{ ...a, rows: [{ ...row,label:'x' },{ ...row,label:'y' }] })).toContain('2 table rows changed');
});

it('reflects the final value of a burst in one polite update, then retires it on revocation', async () => {
  vi.useFakeTimers();
  const { access, chart, sink, row, frame, options, context } = fixture();
  const view = render(<ChartAccess access={access} announce />);
  expect(view.getByText('Chart unavailable.')).toBeTruthy();
  const publish = (measure: number) => sink.commit(chart, () => ({ ...frame, marks: [{ ...row, measure }] }));
  await act(async () => publish(4));
  const button = view.getByText('View data table');
  button.click();
  button.focus();
  expect(view.getByRole('columnheader', { name: 'Value (rides)' })).toBeTruthy();
  expect(view.getByRole('status').textContent).toBe('');
  await act(async () => publish(5));
  await act(async () => publish(9));
  act(() => vi.advanceTimersByTime(499));
  expect(view.getByRole('status').textContent).toBe('');
  act(() => vi.advanceTimersByTime(1));
  expect(view.getByRole('status').textContent).toContain('North, 9 rides');
  expect(document.activeElement).toBe(button);
  const privateView = createChartAccess(context, options);
  view.rerender(<ChartAccess access={privateView} announce />);
  expect(view.getByRole('status').textContent).toBe('');
  expect(view.queryByRole('table')).toBeNull();
  view.rerender(<ChartAccess access={privateView} />);
  expect(view.queryByRole('status')).toBeNull();
  await act(async () => sink.dispose());
  expect(view.getByText('Chart unavailable.')).toBeTruthy();
});

it('reads a number out the way the chart writes it: a year keeps its plain digits, an amount is grouped', async () => {
  vi.useFakeTimers();
  const { access, chart, sink, row, frame } = fixture();
  const publish = (measure: number, plain?: boolean, mean?: boolean) => sink.commit(chart, () => ({ ...frame, marks: [{ ...row, measure, plain, mean }] }));
  const view = render(<ChartAccess access={access} announce />);
  const heard = async (measure: number, plain?: boolean, mean?: boolean) => {
    await act(async () => publish(measure, plain, mean));
    act(() => vi.advanceTimersByTime(500));
    return [view.container.querySelector('td')!.textContent, view.getByRole('status').textContent];
  };
  await heard(1);
  expect(await heard(3775)).toEqual(['3,775', 'Trips. North, 3,775 rides. No outline.']);
  expect(access.read()!.rows).toEqual([{ label: 'North', measure: 3775, outline: 'none' }]);
  expect(await heard(2008, true)).toEqual(['2008', 'Trips. North, 2008 rides. No outline.']);
  expect(access.read()!.rows).toEqual([{ label: 'North', measure: 2008, outline: 'none', plain: true }]);
  expect(await heard(2009, false)).toEqual(['2,009', 'Trips. North, 2,009 rides. No outline.']);
  // a mean is read out rounded, as the chart writes it, and kept whole for a reader that compares
  expect(await heard(11326 / 3, undefined, true)).toEqual(['3,775.33', 'Trips. North, 3,775.33 rides. No outline.']);
  expect(access.read()!.rows).toEqual([{ label: 'North', measure: 11326 / 3, outline: 'none', mean: true }]);
});

it('renders no server-side measurements and announces loss and recovery without reading a stale label', async () => {
  vi.useFakeTimers();
  const { access, sink, chart, frame } = fixture();
  sink.commit(chart, () => frame);
  expect(renderToString(<ChartAccess access={access} />)).not.toContain('North');
  const view = render(<ChartAccess access={access} announce />);
  await act(async () => sink.invalidate());
  expect(view.container.textContent).not.toContain('North');
  act(() => vi.advanceTimersByTime(500));
  expect(view.getByRole('status').textContent).toBe('Chart unavailable.');
  await act(async () => sink.commit(chart, () => frame));
  act(() => vi.advanceTimersByTime(500));
  expect(view.getByRole('status').textContent).toContain('Trips');
});

it('withholds an incompatible y unit before local and forwarded reads', () => {
  const { access, chart, screen, sink, frame } = fixture();
  const read = vi.fn(() => frame);
  const [forward] = screen.attach.mock.calls[0]!;
  sink.commit({ ...chart, kind: 'bar', channels: { y: { unit: 'kg' } } }, read);
  expect(access.read()?.rows).toBeUndefined();
  expect(forward()).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
  sink.commit({ ...chart, kind: 'bar', channels: { y: { unit: 'rides' } } }, read);
  expect(forward()).toBe(frame);
  sink.dispose();
  expect(forward()).toBeUndefined();
});

it('avoids new layout reads for unrelated parent renders, while explicit reads stay fresh', () => {
  const { access, chart, sink, frame } = fixture();
  const read = vi.fn(() => frame);
  sink.commit(chart, read);
  const view = render(<ChartAccess access={access}/>);
  const calls = read.mock.calls.length;
  view.rerender(<ChartAccess access={access} announce/>);
  expect(read).toHaveBeenCalledTimes(calls);
  frame.element.remove();
  expect(access.read()?.rows).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(calls + 1);
});

it('keeps all thirteen measured rows when a long domain shortens only the description', () => {
  const { access, chart, sink, frame, row } = fixture();
  const marks = Array.from({ length: 13 }, (_, i) => {
    const element = document.createElement('span');
    frame.element.append(element);
    return { ...row, element, key: 'private-' + i, label: 'Desk ' + i, measure: i };
  });
  sink.commit({ ...chart, kind: 'bar', marks: marks.length, channels: {
    x: { domain: marks.map(m => m.label) }, y: { unit: 'rides' },
  } }, () => ({ ...frame, marks }));
  expect(access.read()?.summary).toContain('Partial description');
  expect(access.read()?.rows).toHaveLength(13);
});

it('checks a custom reference or colour channel and leaves count units to the host', () => {
  const { chart, sink, access, frame } = fixture();
  for (const kind of ['heatmap', 'map'] as const) {
    sink.commit({ ...chart, kind, channels: { color: { unit: 'degrees' } } }, () => frame);
    expect(access.read()?.rows).toBeUndefined();
  }
  sink.commit({ ...chart, channels: { x: { field: 'reference', unit: 'mi' } } }, () => frame);
  expect(access.read()?.rows).toBeUndefined();
  for (const kind of ['network', 'boxplot'] as const) {
    const channels = kind === 'network' ? {} : { y: { unit: 'mi' } };
    sink.commit({ ...chart, kind, channels }, () => frame);
    expect(access.read()?.rows).toHaveLength(1);
  }
});

it('reads the quantitative x unit of a horizontal Plot for both consumers', () => {
  const { context, options, screen } = fixture();
  const viewId = layerAddress('station', 'north');
  const access = createChartAccess(context, { ...options, viewId });
  const show = (unit: string) => <DashboardContextProvider context={context}>
    <Plot id="station" keyField="id" title="Station" width={300} height={160}
      data={[{ id: 'private', name: 'North', count: 4 }]} screen={() => access.screen}>
      <Layer id="north" category="name" value="count" unit={unit}><Dot target/></Layer>
    </Plot>
  </DashboardContextProvider>;
  const app = render(show('kg'));
  const forwarded = () => screen.attach.mock.calls.at(-1)![0]();
  expect(access.read()?.rows).toBeUndefined();
  expect(forwarded()).toBeUndefined();
  app.rerender(show('rides'));
  expect(access.read()?.rows).toEqual([{ label: 'North', measure: 4, outline: 'none' }]);
  expect(forwarded()?.marks).toMatchObject([{ measure: 4 }]);
});

it('reports omitted measurements even when the chart omits its own count', () => {
  const { chart, access, sink, frame, screen } = fixture();
  const read = () => ({ ...frame, omitted: 3 });
  sink.commit({ ...chart, omitted: undefined }, read);
  expect(screen.attach.mock.calls[0]![0]()?.omitted).toBe(3);
  expect(access.read()?.summary).toContain('3 omitted from measurements');
  sink.commit({ ...chart, omitted: 2 }, read);
  expect(access.read()?.summary).toContain('2 omitted.');
  expect(access.read()?.rows).toBeUndefined();
  expect(screen.attach.mock.calls[0]![0]()).toBeUndefined();
  sink.commit({ ...chart, omitted: 3 }, read);
  expect(access.read()?.summary?.match(/3 omitted/g)).toHaveLength(1);
});

it('keeps a focused disclosure through an unfinished draw and drops every old cell', async () => {
  const { access, sink, chart, frame } = fixture();
  sink.commit(chart, () => frame);
  const view = render(<ChartAccess access={access}/>);
  const toggle = view.getByText('View data table');
  await act(async () => { toggle.focus(); toggle.click(); });
  expect(view.getByRole('table')).toBeTruthy();
  await act(async () => sink.invalidate());
  expect(document.activeElement).toBe(toggle);
  expect(toggle.textContent).toContain('unavailable');
  expect(view.container.textContent).not.toMatch(/North|Trips/);
  expect(view.queryByRole('table')).toBeNull();
  await act(async () => sink.commit(chart, () => frame));
  expect(document.activeElement).toBe(toggle);
  expect(view.getByRole('table')).toBeTruthy();
  await act(async () => sink.dispose());
  await act(async () => toggle.blur());
  expect(toggle.isConnected).toBe(false);
});
