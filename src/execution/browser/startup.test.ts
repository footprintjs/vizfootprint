import { afterEach, expect, it, vi } from 'vitest';
import { createBrowserExecution, workerAdapter, type ComputeWorker } from './index.js';
import { preparePointIndex } from '../points/index.js';

interface Request {
  id: number;
  kind: string;
  prepare?: true;
  input?: ArrayBuffer;
}

const requests: Request[] = [];
const stopped = vi.fn();
let count = 0;

class Port {
  onerror = vi.fn();
  onmessage = vi.fn();
  onmessageerror = vi.fn();
  terminate = stopped;
  constructor() {
    count++;
  }
  postMessage(request: Request, transfer: ArrayBuffer[]) {
    const { id, prepare } = request;
    requests.push(structuredClone(request, { transfer }));
    queueMicrotask(() => this.onmessage({ data: prepare ? { id, ready: true } : { id, result: 42 } }));
  }
}
function input() {
  const buffer = new ArrayBuffer(10);
  return {
    kind: 'points', size: 60_000, input: buffer, bytes: 10, transfer: [buffer],
    compute: vi.fn((b: ArrayBuffer) => b.byteLength),
  };
}
afterEach(() => {
  count = requests.length = 0;
  stopped.mockClear();
  vi.unstubAllGlobals();
});

it('prepares each kernel without input once per slot, and serves concurrent charts', async () => {
  vi.stubGlobal('Worker', Port);
  const executor = createBrowserExecution({ parallelism: 2 });
  const jobs = Array.from({ length: 12 }, input);
  const answers = await Promise.all(jobs.map((job, i) => executor.run(job, { key: 'plot' + i })));
  expect(answers).toEqual(jobs.map(() => 42));
  expect(jobs.every(job => job.input.byteLength === 0)).toBe(true);
  expect(await executor.run({ ...input(), kind: 'dense' })).toBe(42);
  expect(count).toBe(1);
  expect(requests.filter(r => r.prepare)).toEqual([
    { id: 1, kind: 'points', prepare: true },
    { id: 14, kind: 'dense', prepare: true },
  ]);
  executor.close();
  expect(stopped).toHaveBeenCalledOnce();
});

it('falls back on a blocked default module once for queued work and future point preparations', async () => {
  class Blocked extends Port {
    postMessage(request: Request) {
      requests.push(request);
      queueMicrotask(() => this.onerror());
    }
  }
  vi.stubGlobal('Worker', Blocked);
  const routes: string[] = [];
  const executor = createBrowserExecution({ parallelism: 2, onRoute: route => routes.push(route) });
  const marks = Array.from({ length: 60_000 }, (_, x) => ({ x, y: 1 }));
  const plots = () => preparePointIndex(marks, { executor });
  const [a, b] = await Promise.all([plots(), plots()]);
  const c = await plots();
  for (const index of [a, b, c]) expect(index.nearest({ x: 50_000, y: 1 })).toEqual([50_000]);
  expect(routes).toEqual(['worker', 'sliced', 'sliced', 'sliced']);
  expect(requests).toEqual([{ id: 1, kind: 'points', prepare: true }]);
  expect(stopped).toHaveBeenCalledOnce();
  expect(count).toBe(1);
  executor.close();
});

it.each(['constructor', 'timeout', 'unexpected', 'module'])('falls back before transfer on %s', async mode => {
  const openWorker = vi.fn(() => {
    if (mode === 'constructor') throw Error('blocked worker');
    const port = new Port();
    port.postMessage = ({ id, prepare }) => {
      expect(prepare).toBe(true);
      if (mode === 'unexpected') port.onmessage({ data: { id, result: 'unsupported' } });
      if (mode === 'module') port.onmessage({ data: { id, error: 'kernel unavailable' } });
    };
    return port as unknown as ComputeWorker;
  });
  const executor = createBrowserExecution({ openWorker, parallelism: 2, workerStartupTimeoutMs: 5 });
  const job = input();
  expect(await executor.run(job)).toBe(10);
  expect(job.input.byteLength).toBe(10);
  expect(job.compute).toHaveBeenCalledOnce();
  expect(await executor.run(input())).toBe(10);
  expect(openWorker).toHaveBeenCalledOnce();
  expect(stopped).toHaveBeenCalledTimes(mode === 'constructor' ? 0 : 1);
  executor.close();
});

it('does not replay even a transport failure after the data dispatch', async () => {
  class LateFailure extends Port {
    postMessage(request: Request, transfer: ArrayBuffer[]) {
      if (request.prepare) return super.postMessage(request, transfer);
      requests.push(structuredClone(request, { transfer }));
      this.onmessageerror();
    }
  }
  vi.stubGlobal('Worker', LateFailure);
  const executor = createBrowserExecution({ parallelism: 2 });
  const job = input();
  await expect(executor.run(job)).rejects.toThrow('worker failed');
  expect(requests).toHaveLength(2);
  expect(job.input.byteLength).toBe(0);
  expect(job.compute).not.toHaveBeenCalled();
  expect(stopped).toHaveBeenCalledOnce();
  executor.close();
});

it('retains the one-message custom port protocol and explicit failures for forced routes', async () => {
  const openWorker = () => new Port() as unknown as ComputeWorker;
  const executor = createBrowserExecution({ parallelism: 2, openWorker });
  expect(await executor.run(input())).toBe(42);
  expect(requests).toHaveLength(1);
  expect(requests[0]!.prepare).toBeUndefined();
  executor.close();
  const blocked = createBrowserExecution({ strategy: 'worker', openWorker: () => { throw Error('blocked'); } });
  const job = input();
  await expect(blocked.run(job)).rejects.toThrow('blocked');
  expect(job.compute).not.toHaveBeenCalled();
  blocked.close();
});

it('checks actual transfer size again after startup and never dispatches a changed payload', async () => {
  vi.stubGlobal('Worker', Port);
  const executor = createBrowserExecution({ parallelism: 2 });
  const job = input();
  const answer = executor.run(job);
  job.transfer.push(new ArrayBuffer(8));
  await expect(answer).rejects.toThrow('admitted byte budget');
  expect(job.input.byteLength).toBe(10);
  expect(job.compute).not.toHaveBeenCalled();
  expect(requests).toHaveLength(1);
  expect(await executor.run(input())).toBe(42);
  executor.close();
});

it('checks for cancellation while attaching custom listeners before dispatch', async () => {
  const controller = new AbortController();
  const port = new Port();
  const post = vi.spyOn(port, 'postMessage');
  Object.defineProperty(port, 'onmessage', { set() { controller.abort(); } });
  const executor = createBrowserExecution({
    strategy: 'worker',
    openWorker: () => port as unknown as ComputeWorker,
  });
  await expect(executor.run(input(), { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  expect(post).not.toHaveBeenCalled();
  expect(stopped).toHaveBeenCalledOnce();
  executor.close();
});

it('rejects invalid startup timers and supports direct ports without a queue', async () => {
  const open = () => new Port() as unknown as ComputeWorker;
  expect(() => workerAdapter(open, 0)).toThrow('limit');
  const adapter = workerAdapter(open, 1000);
  expect(await adapter.run(input(), new AbortController().signal)).toBe(42);
  adapter.close!();
  expect(stopped).toHaveBeenCalledOnce();
});

it('distinguishes an expired job from a worker that failed to start', async () => {
  const routes: string[] = [];
  class Hung extends Port {
    postMessage(request: Request) { requests.push(request); }
  }
  vi.stubGlobal('Worker', Hung);
  const executor = createBrowserExecution({ parallelism: 2, timeoutMs: 10, onRoute: place => routes.push(place) });
  const job = input();
  await expect(executor.run(job)).rejects.toThrow('deadline');
  expect(routes).toEqual(['worker']);
  expect(job.compute).not.toHaveBeenCalled();
  expect(job.input.byteLength).toBe(10);
  await vi.waitFor(() => expect(stopped).toHaveBeenCalledOnce());
  executor.close();
});
