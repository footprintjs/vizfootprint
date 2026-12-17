// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { VizFrame } from '../VizFrame.js';
import { VizLine } from '../VizLine.js';
import { WINDOW_SETTLE_MS, type ChartWindow } from '../window/index.js';
import { canZoomInstants, instantSpan } from '../window/instantWindow.js';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const points = (dates: string[]) => dates.map((date, value) => ({ date, value }));
const data = points(['00', '10', '20', '30', '40'].map(minutes => '2026-12-17T10:' + minutes + ':00Z'));
const labels = (root: Element) => [...root.querySelectorAll('[data-axis-orient="bottom"] .vzf-tick')].map(t => t.textContent);
const details = (root: Element) => [...root.querySelectorAll('.vzf-line-dot title')].map(t => t.textContent!.split(' · ')[0]);

it('fits actual UTC labels on a narrow line and retains the precise timestamp on every dot', () => {
  const { container, rerender } = render(<VizLine data={data} width={580} />);
  expect(labels(container)).toEqual(['10:00Z', '10:20Z', '10:40Z']);
  expect(details(container)).toEqual(data.map(p => p.date));
  rerender(<VizLine data={data} width={180} />);
  expect(labels(container)).toEqual(['10:00Z', '10:40Z']);
  rerender(<VizLine data={data} window={{ x: ['2026-12-17T10:15Z', '2026-12-17T10:25Z'] }} />);
  expect(labels(container)).toEqual(['10:20Z']);
  const window = { x: ['2026-12-17T10:10:00.000Z', '2026-12-17T10:30:00.000Z'] } as const;
  rerender(<VizLine data={data} width={180} onWindow={vi.fn()} window={window} />);
  const note = container.querySelector('.vzf-window-words')!;
  expect(note.textContent).toContain(window.x.join(' – '));
  expect(note.querySelectorAll('tspan[textLength]')).toHaveLength(2);
});

it('shows seconds or milliseconds and keeps source precision when the cell has no zone', () => {
  const seconds = points(['2026-12-17T10:00:01Z', '2026-12-17T10:00:02Z']);
  const { container, rerender } = render(<VizLine data={seconds} />);
  expect(labels(container)).toEqual(['10:00:01Z', '10:00:02Z']);
  const ticks = points(['2026-12-17T10:00:01.010123', '2026-12-17T10:00:01.220Z']);
  rerender(<VizLine data={ticks} />);
  expect(labels(container)).toEqual(['10:00:01.010Z', '10:00:01.220Z']);
  expect(details(container)).toEqual(['2026-12-17T10:00:01.010123 UTC', '2026-12-17T10:00:01.220Z']);
});

it('keeps repeated clock times distinct through the daylight-saving transition and labels a midnight crossing', () => {
  const repeated = points(['2026-11-01T01:15:00-05:00', '2026-11-01T01:15:00-06:00']);
  const { container, rerender } = render(<VizLine data={repeated} />);
  expect(labels(container)).toEqual(['06:15Z', '07:15Z']);
  expect(details(container)).toEqual(repeated.map(p => p.date));
  rerender(<VizLine data={points(['2026-12-17T23:55Z', '2026-12-18T00:05Z'])} />);
  expect(labels(container)).toEqual(['12-17 23:55Z', '12-18 00:05Z']);
});

it('gives a shared temporal guide distinct intraday labels', () => {
  const lo = Date.parse(data[0]!.date);
  const { container } = render(<VizFrame width={540} height={320}
    x={{ scale: 'temporal' }} domain={{ x: [lo, lo + 30 * 60_000] }}
    layers={[{ layerId: 'trend', kind: 'line', render: () => <svg /> }]} />);
  expect(labels(container)).toEqual(['10:00Z', '10:10Z', '10:20Z', '10:30Z']);
});

it('lands one ISO window in the session and replays the live picture without filtering', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const dashboard = buildDashboard({
    meta: { title: 'Timestamp zoom' }, defaultTable: 'samples',
    data: { samples: { rows: data.map(({ date, value }) => ({ date: new Date(date), value })) } },
    actors: { trend: { actor: 'user' } },
    encodings: [{ viewId: 'trend', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'date', y: 'value' } }],
  });
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  try {
    await store.refresh();
    const commits = store.getState().commits.length;
    const onWindow = vi.fn((w: ChartWindow) => store.navigate('trend', { ...w }));
    const { container, rerender } = render(<VizLine data={data} onWindow={onWindow} />);
    const key = (key: string) => fireEvent.keyDown(container.querySelector('.vzf-window-keys')!, { key });
    const positions = () => [...container.querySelectorAll('.vzf-line-dot')].map(dot => dot.getAttribute('cx'));
    const whole = positions();
    key('+');
    const zoom = positions();
    expect(zoom).not.toEqual(whole);
    expect(labels(container)).toEqual(['10:10Z', '10:20Z', '10:30Z']);
    expect(onWindow).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(WINDOW_SETTLE_MS); await onWindow.mock.results[0]!.value; });
    const expected = { x: ['2026-12-17T10:10:00.000Z', '2026-12-17T10:30:00.000Z'] };
    expect(onWindow).toHaveBeenCalledExactlyOnceWith(expected);
    expect(store.getState().commits).toHaveLength(commits + 1);
    expect(store.getState().selections).toHaveLength(0);
    const recorded = store.getState().views.find(view => view.viewId === 'trend')!.window;
    expect(recorded).toEqual(expected);
    rerender(<VizLine data={data} onWindow={onWindow} window={JSON.parse(JSON.stringify(recorded))} />);
    expect(positions()).toEqual(zoom);
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain(expected.x.join(' – '));
    await act(async () => { key('0'); await onWindow.mock.results[1]!.value; });
    expect(onWindow).toHaveBeenLastCalledWith({});
    expect(store.getState().views.find(view => view.viewId === 'trend')!.window).toBeUndefined();
  } finally {
    store.dispose();
    await dashboard.close();
  }
});

it('prevents collapsed millisecond bounds and skips domains outside the recordable year range', () => {
  expect(instantSpan([3.9, 4], [0, 4])).toEqual([3, 4]);
  expect(instantSpan([1.1, 1.4], [0, 4])).toEqual([1, 2]);
  expect(canZoomInstants([0.4, 4])).toBe(false);
  expect(canZoomInstants([0, 1])).toBe(false);
  expect(canZoomInstants([-1e15, 0])).toBe(false);
  expect(canZoomInstants([0, 1e15])).toBe(false);
});
