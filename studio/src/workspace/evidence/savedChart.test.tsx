// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  expect(point()).toBe('May');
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
