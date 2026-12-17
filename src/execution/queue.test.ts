import { afterEach, expect, it, vi } from 'vitest';
import { createExecution, inline, sliced, type Work } from './index.js';

const tiny: Work<number, number> = { kind: 'sum', size: 4, bytes: 16, input: 20, compute: x => x + 1 };
const large = { ...tiny, size: 50_000, bytes: 40_000_000, *steps(n: number) { yield; return n + 1; } };
const charts = Array.from({ length: 16 }, (_, i) => 'plot-' + i);

function paused() {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const pause = vi.fn(() => gate);
  return { release, pause, adapter: sliced(pause) };
}

afterEach(() => vi.unstubAllGlobals());

it('serves a dashboard of inline jobs with a blocked async slot and no wait budget', async () => {
  const { release, adapter } = paused();
  const executor = createExecution({ adapters: { sliced: adapter }, maxQueued: 0 });
  const blocked = executor.run(large);
  const values = await Promise.all(charts.map(key => executor.run(tiny, { key })));
  expect(values).toEqual(charts.map(() => 21));
  await expect(executor.run({ ...large, bytes: 1 })).rejects.toThrow('queue full');
  release();
  expect(await blocked).toBe(21);
  executor.close();
});

it('admits sixteen asynchronous charts by default and respects explicit queue capacity', async () => {
  const worker = { ...inline };
  const job = { ...large, bytes: 100_000 };
  const executor = createExecution({ adapters: { worker } });
  const pending = charts.map(key => executor.run(job, { key }));
  expect(await Promise.all(pending)).toEqual(charts.map(() => 21));
  executor.close();
  const bounded = createExecution({ adapters: { worker }, maxQueued: 8 });
  const batch = charts.map(key => bounded.run(job, { key }));
  const receipts = await Promise.allSettled(batch);
  expect(receipts.filter(row => row.status === 'fulfilled')).toHaveLength(9);
  bounded.close();
});

it('reserves the largest input once and serializes same-key replacements across free slots', async () => {
  const { pause, release, adapter } = paused();
  const executor = createExecution({ adapters: { sliced: adapter }, maxConcurrent: 2, maxPendingBytes: 50_000_000 });
  const plot = { key: 'plot' };
  const first = expect(executor.run(large, plot)).rejects.toMatchObject({ name: 'AbortError' });
  const second = expect(executor.run({ ...large, bytes: 50_000_000 }, plot)).rejects.toMatchObject({ name: 'AbortError' });
  await expect(executor.run(tiny)).rejects.toThrow('queue full');
  const latest = executor.run(large, plot);
  await Promise.all([first, second]);
  expect(await executor.run(tiny)).toBe(21);
  await expect(executor.run({ ...tiny, bytes: 10_000_001 })).rejects.toThrow('queue full');
  expect(pause).toHaveBeenCalledOnce();
  release();
  expect(await latest).toBe(21);
  expect(pause).toHaveBeenCalledTimes(2);
  expect(await executor.run({ ...large, bytes: 50_000_000 })).toBe(21);
  executor.close();
});

it('can replace a queued request and release every reservation when cancelled', async () => {
  const { release, adapter } = paused();
  const executor = createExecution({ adapters: { sliced: adapter }, maxQueued: 1 });
  const current = executor.run(large);
  const queued = { ...large, bytes: 200 };
  const prior = expect(executor.run(queued, { key: 'queued' })).rejects.toMatchObject({ name: 'AbortError' });
  const controller = new AbortController();
  const next = executor.run(queued, { key: 'queued', signal: controller.signal });
  await prior;
  controller.abort();
  await expect(next).rejects.toMatchObject({ name: 'AbortError' });
  const other = executor.run(queued, { key: 'other' });
  release();
  await expect(Promise.all([current, other])).resolves.toEqual([21, 21]);
  executor.close();
});

it('keeps custom inline adapters under the concurrency cap', async () => {
  const { adapter, release } = paused();
  const executor = createExecution({ adapters: { inline: adapter }, strategy: 'inline', maxQueued: 0 });
  const first = executor.run(large);
  await expect(executor.run(tiny)).rejects.toThrow('queue full');
  release();
  expect(await first).toBe(21);
  executor.close();
});

it('uses scheduler yield with channel and timer fallbacks when unavailable', async () => {
  const giveUp = vi.fn(async () => {});
  const executor = createExecution();
  vi.stubGlobal('scheduler', { yield: giveUp });
  expect(await executor.run(large)).toBe(21);
  expect(giveUp).toHaveBeenCalledOnce();
  vi.stubGlobal('scheduler', undefined);
  expect(await executor.run(large)).toBe(21);
  vi.stubGlobal('MessageChannel', undefined);
  expect(await executor.run(large)).toBe(21);
  executor.close();
});

it.each([
  { maxConcurrent: 1, maxQueued: 1, bytes: 5, reason: 'queued chart, byte limit' },
  { maxConcurrent: 2, maxQueued: 1, bytes: 5, reason: 'running chart, byte limit' },
  { maxConcurrent: 3, maxQueued: 0, bytes: 4, reason: 'running chart, no waiting places' },
])('keeps the accepted job when a replacement cannot fit ($reason)', async ({ maxConcurrent, maxQueued, bytes }) => {
  const { release, pause, adapter } = paused();
  const executor = createExecution({
    maxConcurrent, maxQueued, maxPendingBytes: 10, adapters: { sliced: adapter },
  });
  const other = executor.run({ ...large, input: 1, bytes: 6 }, { key: 'other' });
  const chart = executor.run({ ...large, input: 2, bytes: 4 }, { key: 'plot' });
  await expect(executor.run({ ...large, input: 3, bytes }, { key: 'plot' })).rejects.toThrow('queue full');
  release();
  expect(await Promise.all([other, chart])).toEqual([2, 3]);
  expect(pause).toHaveBeenCalledTimes(2);
  executor.close();
});

it('rechecks capacity when a synchronous abort listener admits another chart', async () => {
  let other: Promise<number> | undefined;
  const executor = createExecution({
    strategy: 'worker', maxConcurrent: 2, maxPendingBytes: 10,
    adapters: {
      worker: {
        async run(job, signal) {
          if (job.input === 1) signal.addEventListener('abort', () => {
            other = executor.run({ ...tiny, bytes: 6 }, { key: 'other' });
          });
          return job.compute(job.input);
        },
      },
    },
  });
  const current = executor.run({ ...tiny, input: 1, bytes: 4 }, { key: 'plot' });
  const replacement = executor.run({ ...tiny, input: 2, bytes: 5 }, { key: 'plot' });
  await expect(current).rejects.toMatchObject({ name: 'AbortError' });
  await expect(replacement).rejects.toThrow('queue full');
  expect(await other).toBe(21);
  executor.close();
});
