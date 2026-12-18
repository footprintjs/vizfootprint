import { afterEach, expect, it, vi } from 'vitest';
import { createBrowserExecution } from './browser/index.js';
import { sliced } from './index.js';

afterEach(() => vi.restoreAllMocks());

it('closes a standalone iterator on cancellation even without a queue', async () => {
  const controller = new AbortController();
  const close = vi.fn();
  const adapter = sliced(async () => controller.abort());
  await expect(adapter.run({
    kind: 'direct', size: 1, input: 0, bytes: 0, compute: n => n,
    *steps(n) {
      try { yield; return n; }
      finally { close(); }
    },
  }, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(close).toHaveBeenCalledOnce();
});

it.each(['forced', 'automatic', 'startup fallback'])(
  'checks the queue clock between steps without a timer turn (%s)', async route => {
    let now = 0, closed = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const routes: string[] = [];
    const executor = createBrowserExecution({
      strategy: route === 'forced' ? 'sliced' : 'auto',
      parallelism: route === 'startup fallback' ? 2 : 1,
      openWorker() { throw new Error('worker unavailable'); },
      adapters: { sliced: sliced(() => Promise.resolve()) },
      onRoute: place => routes.push(place),
      timeoutMs: 20, maxQueued: 0, maxPendingBytes: 1,
    });
    const run = (input: number) => executor.run({
      kind: 'points', size: 50_000, bytes: 1, input,
      compute() { throw new Error('unexpected inline compute'); },
      *steps(count) {
        try {
          for (let i = 0; i < count; i++) {
            now++;
            yield;
          }
          return count;
        } finally { closed++; }
      },
    }, { key: 'plot' });
    try {
      await expect(run(40)).rejects.toThrow('deadline');
      expect(now).toBe(20);
      expect(closed).toBe(1);
      await expect(run(5)).resolves.toBe(5);
      expect(now).toBe(25);
      expect(closed).toBe(2);
      expect(routes).toEqual(route === 'startup fallback' ? ['worker', 'sliced', 'sliced'] : ['sliced', 'sliced']);
    } finally {
      executor.close();
    }
  },
);
