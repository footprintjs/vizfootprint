import { expect, it, vi } from 'vitest';
import { createExecution, inline, routingPolicy, sliced, type Work } from './index.js';

const job: Work<number, number> = { kind: 'total', input: 2, size: 50_000, bytes: 120, compute: (x) => x * 2 };
const withSteps = {
  ...job,
  *steps(x: number) {
    yield;
    return x * 2;
  },
};
const worker = { ...inline, close: vi.fn() };

it('uses the same answer through an injected adapter or a custom policy', async () => {
  const routes: string[] = [];
  const executor = createExecution({ adapters: { worker }, onRoute: (route) => routes.push(route) });
  expect(await executor.run(job)).toBe(4);
  expect(await executor.run({ ...job, size: 3 })).toBe(4);
  expect(await executor.run({ ...withSteps, size: 4 })).toBe(4);
  expect(routes).toEqual(['worker', 'inline', 'inline']);
  const local = createExecution({ onRoute: (route) => routes.push(route) });
  expect(await local.run(withSteps)).toBe(4);
  expect(routes.at(-1)).toBe('sliced');
  local.close();
  executor.close();
  executor.close();
  expect(worker.close).toHaveBeenCalledTimes(1);
  await expect(executor.run(job)).rejects.toThrow('closed');
  const policy = vi.fn(() => 'inline' as const);
  await createExecution({ strategy: policy, maxTransferBytes: 5, adapters: { worker } }).run(job);
  expect(policy).toHaveBeenCalledWith(expect.objectContaining({ canOffload: false }));
});

it('requires a capable adapter before dispatch and never switches after a failure', async () => {
  expect(await createExecution().run(job)).toBe(4);
  await expect(createExecution({ strategy: 'worker' }).run(job)).rejects.toThrow('unavailable');
  await expect(createExecution({ strategy: 'sliced' }).run(job)).rejects.toThrow('steps');
  await expect(
    createExecution({ strategy: 'worker', maxTransferBytes: 8, adapters: { worker } }).run(job),
  ).rejects.toThrow('transfer');
  const compute = vi.fn();
  const denied = {
    async run(): Promise<never> {
      throw new Error('denied');
    },
  };
  await expect(createExecution({ adapters: { worker: denied } }).run({ ...job, compute })).rejects.toThrow('denied');
  expect(compute).not.toHaveBeenCalled();
  const work = { ...job, pending: 1, canOffload: true, canSlice: true };
  expect(routingPolicy({ parallelism: 1 })(work)).toBe('sliced');
  expect(routingPolicy({ maxTransferBytes: 1 })(work)).toBe('sliced');
});

it('applies admission controls before touching the source', async () => {
  expect(() => createExecution({ maxConcurrent: 0 })).toThrow('limit');
  const executor = createExecution({ maxPendingBytes: 100 });
  await expect(executor.run(job)).rejects.toThrow('byte budget');
  await expect(executor.run({ ...job, bytes: NaN })).rejects.toThrow('limit');
  await expect(executor.run(job, { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
});

it('does not publish late completions and holds the slot until the adapter settles', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const current = createExecution({ adapters: { sliced: sliced(() => gate) }, maxQueued: 1 });
  const first = current.run(withSteps, { key: 'plot' });
  const cancelled = expect(first).rejects.toMatchObject({ name: 'AbortError' });
  const next = current.run(withSteps, { key: 'plot' });
  await cancelled;
  await expect(current.run(withSteps)).rejects.toThrow('queue full');
  release();
  expect(await next).toBe(4);
});

it('drops queued work on abort and on dispose without executing it', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const current = createExecution({ adapters: { sliced: sliced(() => gate) } });
  const controller = new AbortController();
  const first = current.run(withSteps);
  const second = current.run(withSteps, { signal: controller.signal });
  controller.abort(new Error('expired'));
  await expect(second).rejects.toThrow('expired');
  const third = current.run(withSteps);
  current.close();
  await expect(first).rejects.toMatchObject({ name: 'AbortError' });
  await expect(third).rejects.toMatchObject({ name: 'AbortError' });
  release();
});

it('enforces a deadline and releases generator resources', async () => {
  const done = vi.fn();
  const deadline = createExecution({
    timeoutMs: 5,
    adapters: { sliced: sliced(() => new Promise((r) => setTimeout(r, 15))) },
  });
  await expect(
    deadline.run({
      ...job,
      *steps() {
        try {
          yield;
          return 0;
        } finally {
          done();
        }
      },
    }),
  ).rejects.toThrow('deadline');
  await vi.waitFor(() => expect(done).toHaveBeenCalledOnce());
});

it('checks elapsed time after synchronous work, even before the timeout callback can run', async () => {
  let now = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
  try {
    const executor = createExecution({ timeoutMs: 100 });
    const slow = executor.run({
      ...job,
      compute() {
        now = 120;
        return 42;
      },
    });
    await expect(slow).rejects.toThrow('deadline');
    expect(await executor.run(job)).toBe(4);
  } finally {
    clock.mockRestore();
  }
});

it('checks the deadline after routing and rejects a timer the runtime would truncate', async () => {
  expect(() => createExecution({ timeoutMs: 2 ** 31 })).toThrow('timer limit');
  let now = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
  try {
    const executor = createExecution({
      timeoutMs: 5,
      onRoute() {
        now += 6;
      },
    });
    const compute = vi.fn(job.compute);
    await expect(executor.run({ ...job, compute })).rejects.toThrow('deadline');
    expect(compute).not.toHaveBeenCalled();
  } finally {
    clock.mockRestore();
  }
});

it.each(['close', 'abort', 'supersede'])(
  'checks for %s during synchronous cancellation of the prior job',
  async (action) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const controller = new AbortController();
    const key = 'same';
    const delivered: number[] = [];
    let nested: Promise<number> | undefined;
    const executor = createExecution({
      strategy: 'worker',
      maxConcurrent: 2,
      adapters: {
        worker: {
          async run(work, signal) {
            delivered.push(work.input as number);
            if (delivered.length === 1) {
              signal.addEventListener('abort', () => {
                if (action === 'close') executor.close();
                if (action === 'abort') controller.abort(new Error('cancelled replacement'));
                if (action === 'supersede') nested = executor.run({ ...job, input: 4 }, { key });
              });
              await gate;
            }
            return work.compute(work.input);
          },
        },
      },
    });
    const prior = expect(executor.run(job, { key })).rejects.toMatchObject({ name: 'AbortError' });
    const result = executor.run({ ...job, input: 3 }, { key, signal: controller.signal });
    release();
    await expect(result).rejects.toThrow(/closed|cancelled replacement|Superseded/);
    await prior;
    if (nested) expect(await nested).toBe(8);
    expect(delivered).toEqual(action === 'supersede' ? [2, 4] : [2]);
    executor.close();
  },
);

it('checks disposal after host policy evaluation, and attempts each release even if a hook throws', async () => {
  const workerClose = vi.fn();
  const broken = {
    ...inline,
    close: vi.fn(() => {
      throw new Error('broken adapter');
    }),
  };
  const engine = createExecution({
    adapters: { inline: broken, sliced: broken, worker: { ...inline, close: workerClose } },
  });
  expect(() => engine.close()).toThrow('broken adapter');
  engine.close();
  expect(broken.close).toHaveBeenCalledOnce();
  expect(workerClose).toHaveBeenCalledOnce();
  const choose = vi.fn(() => {
    other.close();
    return 'inline' as const;
  });
  const other = createExecution({ strategy: choose });
  await expect(other.run(job)).rejects.toThrow('closed');
  await expect(other.run(job)).rejects.toThrow('closed');
  expect(choose).toHaveBeenCalledOnce();
});
