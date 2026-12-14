import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { DashboardContextProvider, createDashboardContext } from '../chartContext/index.js';
import { VizBar } from '../charts/VizBar.js';
import { createVizDashboardAssistant } from './index.js';

export const chart = { viewId: 'peers', field: 'region', title: 'Visitors', unit: 'people' };
export const cleanups: Array<() => void> = [];
export const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
export const ring = () => document.querySelector('.vzf-pointer-highlight:not([hidden])');
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  for (const dispose of cleanups.splice(0)) dispose();
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

export async function mount({ pointBeforeAnswer = false, pairedPoints = true, glide = false, zero = false, pages = false } = {}) {
  const dashboard = createDashboardContext();
  const scope: { value: string | null } = { value: 'authorized' };
  const controller = new AbortController();
  const signal = vi.fn(() => controller.signal);
  const onShown = vi.fn(), onEmit = vi.fn();
  const assistant = createVizDashboardAssistant(dashboard, {
    charts: [chart], revision: () => 'screen', scope: () => scope.value,
    pointBeforeAnswer, pairedPoints, pages, onePointPerMessage: true, onShown, glide, signal,
  });
  cleanups.push(assistant.dispose);
  const data = [{ category: 'A', count: 3 }, { category: 'B', count: zero ? 0 : 8 }];
  const view = render(<DashboardContextProvider context={dashboard}>
    <VizBar viewId={chart.viewId} field={chart.field} data={data} selected="A" screen={assistant.bar(chart.viewId)} onEmit={onEmit} />
  </DashboardContextProvider>);
  const svg = view.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 250 }) as DOMRect;
  document.elementFromPoint = () => svg;
  const turn = await assistant.prepareWithMeasurements();
  const read = turn.measurements;
  if (!read.ok || read.kind !== 'full') throw Error('Missing picture');
  const pair = { snapshot: read.snapshot, mark: read.marks[0]!.mark, secondMark: read.marks[1]!.mark };
  const point = (args: unknown = pair) => turn.call('point_at_mark', args);
  return { point, pair, turn, assistant, svg, scope, onShown, onEmit, signal, controller, data };
}
