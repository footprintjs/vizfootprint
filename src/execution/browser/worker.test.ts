import { afterEach, expect, it, vi } from 'vitest';
import { createBrowserExecution, type ComputeWorker } from './index.js';

class Port {
  onmessage = vi.fn();
  onerror = vi.fn();
  onmessageerror = vi.fn();
  postMessage = vi.fn();
  terminate = vi.fn();
  reply(data: unknown) {
    this.onmessage({ data });
  }
}
const task = { kind: 'points', size: 100_000, bytes: 0, input: 0, compute: () => 42 };
afterEach(() => vi.unstubAllGlobals());

it('is lazy, sends data only, ignores old IDs and closes pooled workers once', async () => {
  const port = new Port();
  const open = vi.fn(() => port as unknown as ComputeWorker);
  const engine = createBrowserExecution({ openWorker: open, strategy: 'worker' });
  expect(open).not.toHaveBeenCalled();
  const a = engine.run(task);
  expect(port.postMessage).toHaveBeenCalledWith({ id: 1, kind: 'points', input: 0 }, []);
  port.reply({ id: 1, result: 3 });
  expect(await a).toBe(3);
  const transfer = [new ArrayBuffer(8)];
  const b = engine.run({ ...task, transfer });
  port.reply({ id: 1, result: 4 });
  port.reply({ id: 2, result: 5 });
  expect(await b).toBe(5);
  expect(open).toHaveBeenCalledOnce();
  engine.close();
  expect(port.terminate).toHaveBeenCalledOnce();
});

it('uses no browser objects on an inline host and respects injected parallelism', async () => {
  vi.stubGlobal('Worker', undefined);
  vi.stubGlobal('navigator', undefined);
  expect(await createBrowserExecution().run(task)).toBe(42);
  vi.stubGlobal('Worker', Port);
  const engine = createBrowserExecution({ parallelism: 2 });
  const controller = new AbortController();
  const cancelled = engine.run(task, { signal: controller.signal });
  controller.abort();
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
});

it.each(['transport', 'operation', 'close'])('retires a failed slot on %s', async (error) => {
  const port = new Port();
  const engine = createBrowserExecution({ openWorker: () => port as unknown as ComputeWorker, strategy: 'worker' });
  const answer = engine.run(task);
  if (error === 'close') engine.close();
  else if (error === 'operation') port.reply({ id: 1, error: 'failed task' });
  else port.onerror();
  await expect(answer).rejects.toBeDefined();
  expect(port.terminate).toHaveBeenCalledOnce();
});

it('dispatches only known operations and returns transferable buffers', async () => {
  const post = vi.fn();
  vi.stubGlobal('postMessage', post);
  vi.stubGlobal('onmessage', null);
  await import('./thread.js');
  const send = (kind: string, input?: unknown, prepare?: true) =>
    (globalThis.onmessage as (e: MessageEvent) => unknown)(
      new MessageEvent('message', { data: { kind, id: 8, input, prepare } }),
    );
  await send('points', new Float64Array([1, 2]));
  await send('dense', {
    xy: new Float64Array([1, 2]),
    options: { kind: 'line', width: 320, height: 90, sampling: 'm4', budget: 32 },
  });
  await send('unknown', 0);
  await send('dense', undefined, true);
  expect(post.mock.calls[3]![0]).toEqual({ id: 8, ready: true });
  expect(post.mock.calls[0]![0].result.ids).toEqual(Uint32Array.of(0));
  expect(post.mock.calls[1]![0].result.ordinals).toEqual(Uint32Array.of(0));
  expect(post.mock.calls[1]![1].transfer).toHaveLength(5);
  expect(post.mock.calls[2]![0].error).toContain('Unknown worker operation');
});

it('keeps unregistered jobs local and rejects a forced unsupported operation before transfer', async () => {
  const openWorker = vi.fn();
  const job = { ...task, kind: 'host' };
  expect(await createBrowserExecution({ openWorker }).run(job)).toBe(42);
  await expect(createBrowserExecution({ openWorker, strategy: 'worker' }).run(job)).rejects.toThrow('unavailable');
  expect(openWorker).not.toHaveBeenCalled();
});

it('charges the whole transfer buffer under the original policy and checks again after a host hook', async () => {
  const openWorker = vi.fn();
  const opts = { strategy: 'worker' as const, openWorker, maxTransferBytes: 16 };
  const engine = createBrowserExecution(opts);
  opts.maxTransferBytes = 2_048;
  const input = new Float64Array(new ArrayBuffer(2048), 0, 2);
  const payload = { ...task, input, bytes: input.byteLength, transfer: [input.buffer] };
  await expect(engine.run(payload)).rejects.toThrow('transfer budget');
  await expect(createBrowserExecution({ ...opts, maxPendingBytes: 16 }).run(payload)).rejects.toThrow('byte budget');
  const transfer = [new ArrayBuffer(8)];
  const changing = createBrowserExecution({
    ...opts,
    onRoute() {
      transfer.push(new ArrayBuffer(8));
    },
  });
  await expect(changing.run({ ...task, transfer })).rejects.toThrow('admitted byte budget');
  expect(openWorker).not.toHaveBeenCalled();
});

it.each(['abort', 'dispose', 'deadline'])('rechecks %s before dispatching to a newly opened worker', async (action) => {
  const controller = new AbortController();
  const port = new Port();
  let now = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
  try {
    const engine = createBrowserExecution({
      strategy: 'worker',
      timeoutMs: 10,
      openWorker() {
        if (action === 'abort') controller.abort(new Error('cancelled'));
        if (action === 'dispose') engine.close();
        if (action === 'deadline') now = 11;
        return port as unknown as ComputeWorker;
      },
    });
    await expect(engine.run(task, { signal: controller.signal })).rejects.toThrow(/cancelled|aborted|deadline/i);
    engine.close();
    expect(port.postMessage).not.toHaveBeenCalled();
    expect(port.terminate).toHaveBeenCalledOnce();
  } finally {
    clock.mockRestore();
  }
});
