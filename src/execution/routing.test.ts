import { expect, it } from 'vitest';
import { prepareDensePlotAsync } from '../dense/async.js';
import { createExecution, inline, routingPolicy } from './index.js';

it('recognizes x order during capture and places equal-length lines differently', async () => {
  const events: string[] = [];
  const executor = createExecution({ adapters: { worker: { ...inline } }, onRoute: route => events.push(route) });
  const rows = Array.from({ length: 50_000 }, (_, x) => ({ x, y: x % 17, id: String(x) }));
  const options = { kind: 'line', width: 500, height: 200, sampling: 'm4' } as const;
  const a = await prepareDensePlotAsync({ rows, version: 1 }, options, { executor });
  const b = await prepareDensePlotAsync({ rows: rows.reverse(), version: 2 }, options, { executor });
  expect(a.points).toEqual(b.points);
  expect(events).toEqual(['inline', 'worker']);
  executor.close();
});

it('keeps explicit item thresholds and offloads or slices even a linear job beyond its automatic cutoff', () => {
  const work = { kind: 'dense', pending: 0, cost: 'linear', canSlice: true, canOffload: true,
    bytes: 1_600_000, size: 100_000 } as const;
  expect(routingPolicy({})(work)).toBe('inline');
  expect(routingPolicy({})({ ...work, size: 100_001 })).toBe('worker');
  expect(routingPolicy({ parallelism: 1 })({ ...work, size: 100_001 })).toBe('sliced');
  expect(routingPolicy({ workerThreshold: 50_000 })(work)).toBe('worker');
});
