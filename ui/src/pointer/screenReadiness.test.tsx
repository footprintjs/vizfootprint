// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { VizBar } from '../charts/VizBar.js';
import { createVizDashboardAssistant } from './index.js';

const chart = { viewId: 'teams', field: 'region', title: 'Teams', unit: 'people' };
function open() {
  const data = { revision: 1, omittedCharts: 0, charts: [chart] };
  return createVizDashboardAssistant({ read: () => data, forTurn: () => data }, {
    charts: [chart], revision: () => 'r',
  });
}
afterEach(() => { document.body.replaceChildren(); });

it('signals unhanded, hydrated and detached charts, without polling or waking on an equivalent render', async () => {
  const app = open();
  const detailed = () => app.usable({ detailed: true })[0]!.state;
  expect(detailed()).toBe('unhanded');
  expect(app.usable()[0]!.state).toBe('unmounted');
  const log: string[] = [];
  const unsubscribe = app.subscribe(() => log.push(detailed()));
  const screen = app.bar('teams');
  const bar = () => <VizBar {...chart} screen={screen} data={[{ category: 'Blue', count: 5 }]} />;
  const div = document.body.appendChild(document.createElement('div'));
  div.innerHTML = renderToString(bar());
  expect(log).toEqual([]);
  await Promise.resolve();
  expect(log).toEqual(['unmounted']);
  const svg = div.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 240 }) as DOMRect;
  const onRecoverableError = vi.fn();
  let root: Root | undefined;
  try {
    await act(async () => { root = hydrateRoot(div, bar(), { onRecoverableError }); });
    expect(div.querySelector('svg')).toBe(svg);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(log).toEqual(['unmounted', 'drawn']);
    await act(async () => { root!.render(bar()); });
    expect(log).toHaveLength(2);
    expect((await app.prepareWithMeasurements()).measurements).toMatchObject({ ok: true, marks: [{ measure: 5 }] });
  } finally { await act(async () => { root?.unmount(); }); }
  expect(log).toEqual(['unmounted', 'drawn', 'unmounted']);
  unsubscribe();
  unsubscribe();
  app.dispose();
});

it('coalesces a commit, detects changes after layout and never delivers a queued event to a retired listener', async () => {
  const app = open();
  const first = vi.fn(), second = vi.fn();
  const stop = app.subscribe(first);
  const binding = app.marks('teams');
  stop();
  const off = app.subscribe(second);
  await Promise.resolve();
  expect(first).not.toHaveBeenCalled();
  expect(second).not.toHaveBeenCalled();
  const element = document.body.appendChild(document.createElement('div'));
  const detach = binding.attach(() => ({ element, marks: [], omitted: 0 }));
  binding.changed?.();
  binding.changed?.();
  await Promise.resolve();
  expect(second).toHaveBeenCalledTimes(1);
  expect(app.usable()[0]?.state).toBe('hidden');
  element.getBoundingClientRect = () => ({ width: 1, height: 2 }) as DOMRect;
  binding.changed?.();
  await Promise.resolve();
  expect(second).toHaveBeenCalledTimes(2);
  expect(app.usable()[0]?.state).toBe('empty');
  detach();
  app.dispose();
  await Promise.resolve();
  expect(second).toHaveBeenCalledTimes(2);
  expect(() => app.subscribe(first)).toThrow('Closed');
  off();
});

it('treats a replacement with the same readiness as fresh and skips a listener removed by a sibling', async () => {
  const app = open();
  app.bar('teams');
  const skipped = vi.fn();
  const stop = app.subscribe(() => cancel());
  const cancel = app.subscribe(skipped);
  const changes = vi.fn();
  app.subscribe(changes);
  app.rebind('teams');
  await Promise.resolve();
  expect(skipped).not.toHaveBeenCalled();
  expect(changes).toHaveBeenCalledOnce();
  stop();
  app.dispose();
});

it('can be disposed during the committed inspection without publishing its stale result', async () => {
  const app = open();
  const listener = vi.fn();
  const binding = app.bar('teams');
  app.subscribe(listener);
  binding.attach(() => { app.dispose(); return undefined; });
  await Promise.resolve();
  expect(listener).not.toHaveBeenCalled();
});
