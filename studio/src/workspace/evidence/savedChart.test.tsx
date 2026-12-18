// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { captureChart, restoreChart, WorkspaceArticle, WorkspaceStory, type ChartRenderer, type SavedChart } from './index.js';

afterEach(cleanup);
const citation = { sheetId: 'spring', revision: 'r1', commitId: 'c1', sourceVersion: 'snapshot', chartId: 'rain' };
const input = { citation, renderer: 'dots@1', mark: 'May', data: { May: 0, June: 13 } };
const dots: ChartRenderer = (data, mark, pin) => {
  const value = (data as Record<string, number>)[mark];
  if (value === undefined) return;
  return { value, label: pin.chartId, measure: 'Rain', unit: 'mm', period: 'Spring', filters: 'North', phrase: mark,
    draw: active => <svg data-testid="plot"><circle data-lit={active} /></svg> };
};
const registry = new Map([['dots@1', dots]]);

it('round trips the chart and targets only its cited mark in both readers', async () => {
  const state = { ...input.data };
  const saved: SavedChart = JSON.parse(JSON.stringify(captureChart({ ...input, data: state })));
  state.May = 100;
  const abort = new AbortController();
  const held = restoreChart(saved, registry, abort.signal)!;
  expect(held.value).toBe(0);
  const props = { slides: [{ id: 'one', text: 'May was dry.', citations: [citation] }], resolve: () => held };
  const blog = render(<WorkspaceArticle {...props}/>);
  const point = () => screen.getByTestId('plot').querySelector('circle')!.getAttribute('data-lit');
  expect(point()).toBeNull();
  const link = screen.getByText('May');
  fireEvent.pointerEnter(link);
  expect(point()).toBe('May');
  fireEvent.pointerLeave(link);
  expect(point()).toBeNull();
  blog.unmount();
  render(<WorkspaceStory {...props} index={0} onIndexChange={vi.fn()} />);
  const button = await screen.findByText('May', {}, {timeout: 12000});
  act(() => button.focus());
  // A lazy slide can accept focus before its emphasis subscription mounts.
  // Observe that single focus through the first paint without refocusing.
  await waitFor(() => expect(point()).toBe('May'));
  expect(document.activeElement).toBe(button);
  act(() => abort.abort());
  expect(screen.queryByTestId('plot')).toBeNull();
  expect(held.render(true)).toBeNull();
  expect(restoreChart(saved, registry, abort.signal)).toBeUndefined();
  expect(state.May).toBe(100);
});

it('requires a known renderer, valid snapshot, unique mark and current grant', () => {
  const saved = captureChart(input);
  expect(restoreChart(saved, new Map())).toBeUndefined();
  for (const delta of [{mark:'July'}, {renderer:''}, {mark:' '}, {data:'{'}, {citation:{...citation,revision:''}}]) {
    expect(restoreChart({...saved, ...delta}, registry)).toBeUndefined();
  }
  const clock = new AbortController();
  const stop: ChartRenderer = (...args) => { clock.abort(); return dots(...args); };
  expect(restoreChart(saved, new Map([[input.renderer,stop]]), clock.signal)).toBeUndefined();
  expect(restoreChart(saved, new Map([[input.renderer,()=>{ throw Error(); }]]))).toBeUndefined();
  expect(restoreChart(saved, registry)!.render(false)).toBeTruthy();
});

it('refuses lossy data, missing identifiers and incomplete addresses at capture', () => {
  for (const data of [Infinity,undefined,()=>0,{x:NaN},Symbol(),42n]) {
    expect(()=>captureChart({...input,data})).toThrow();
  }
  for (const delta of [{renderer:' '},{mark:''},{citation:{...citation,chartId:''}}]){
    expect(()=>captureChart({...input,...delta})).toThrow();
  }
});

it('rejects reassigned citations, snapshots, renderers and marks before calling any renderer', () => {
  const saved = captureChart(input);
  const render = vi.fn(dots);
  const names = new Map([[input.renderer, render], ['dots@2', render]]);
  for (const field of Object.keys(citation)) {
    const wrong = { ...citation, [field]: 'wrong' };
    expect(restoreChart({ ...saved, citation: wrong }, names)).toBeUndefined();
  }
  const other = captureChart({ ...input, citation: { ...citation, revision: 'r2' } });
  const replacement = captureChart({ ...input, data: { May: 6 } });
  expect(restoreChart({ ...other, binding: saved.binding }, names)).toBeUndefined();
  expect(restoreChart({ ...saved, data: null as unknown as string }, names)).toBeUndefined();
  for (const delta of [{ data: replacement.data }, { mark: 'June' }, { renderer: 'dots@2' }]) {
    expect(restoreChart({ ...saved, ...delta }, names)).toBeUndefined();
  }
  // The mark lookup must still run against a correctly bound snapshot.
  expect(restoreChart(captureChart({ ...input, mark: 'July' }), registry)).toBeUndefined();
  const legacy: SavedChart = JSON.parse(JSON.stringify(saved, (k, v) => k === 'binding' ? undefined : v));
  expect(restoreChart(legacy, names)).toBeUndefined();
  expect(render).not.toHaveBeenCalled();
});

it.each([
  new Map([['May', 0]]), new Set([1]), new Date(0), new Uint8Array([1]), new Array(1), -0,
  Object.assign([], { extra: 1 }), { [Symbol()]: 1 }, Object.defineProperty({}, 'hidden', { value: 1 }),
  Object.assign(new Array(1), { missing: 1 }),
].map(value => ({ value })))('rejects lossy chart data at any depth, case %#', ({ value }) => {
  expect(() => captureChart({ ...input, data: { rows: [value] } })).toThrow();
});

it('never evaluates accessors or toJSON and refuses cycles without rejecting shared plain data', () => {
  const read = vi.fn(() => 1);
  const cycle: unknown[] = [];
  cycle.push(cycle);
  for (const data of [Object.defineProperty({}, 'x', { get: read, enumerable: true }), { toJSON: read }, cycle]) {
    expect(() => captureChart({ ...input, data })).toThrow();
  }
  expect(read).not.toHaveBeenCalled();
  const row = Object.assign(Object.create(null), { May: 0, June: null, name: 'North', ok: false });
  const data = Object.freeze([row, row]);
  const saved = captureChart({ ...input, data });
  expect(JSON.parse(saved.data)).toEqual(data);
});
