import { createBrowserExecution } from 'vizfootprint/execution/browser';
import { lineCase } from '../measure.mjs';

const n = 100_000;
const test = lineCase(n, true);
const thread = '/dist/execution/browser/thread.js';
const open = () => new Worker(thread, { type: 'module' });

export async function memory(mode) {
  const used = () => performance.memory.usedJSHeapSize;
  const before = used();
  let sampledMax = before, samples = 1, typedInputBytes = 0;
  function sample() {
    const bytes = used();
    sampledMax = Math.max(sampledMax, bytes);
    samples++;
    return bytes;
  }
  const executor = mode === 'sync' ? undefined : createBrowserExecution({
    strategy: mode, openWorker: open,
    onRoute(route, work) {
      if (route !== mode || work.bytes !== 16 * n) throw Error('Unexpected dispatch');
      sample();
    },
  });
  const timer = setInterval(sample, 1);
  try {
    const pending = test.prepare(executor && { run(job, options) {
      typedInputBytes = job.input.xy.byteLength;
      if (typedInputBytes !== job.bytes) throw Error('Typed input mismatch');
      return executor.run(job, options);
    } });
    sample();
    const result = await pending;
    sample();
    const hit = test.query(result);
    const after = sample();
    test.check(result, hit);
    return { mode, n, typedInputBytes, pageHeapBytes: { before, sampledMax, after, increase: sampledMax - before },
      samples, verified: test.verified };
  } finally {
    clearInterval(timer);
    executor?.close();
  }
}

export async function duringCompute(action) {
  const checkpoint = Promise.withResolvers();
  let workers = 0, retired = false, replies = 0;
  const executor = createBrowserExecution({
    strategy: 'worker', maxConcurrent: 2,
    openWorker() {
      if (++workers > 1) return open();
      const worker = new Worker('/pause.mjs', { type: 'module' });
      worker.addEventListener('message', ({ data }) => {
        if (data.gate) checkpoint.resolve(data);
        else replies++;
      });
      const terminate = worker.terminate.bind(worker);
      worker.terminate = () => { retired = true; terminate(); };
      return worker;
    },
  });
  const run = (key, signal) => test.prepare({ run: job => executor.run(job, { key, signal }) });
  const check = plot => test.check(plot, test.query(plot));
  try {
    const controller = new AbortController();
    const first = run('view', controller.signal).then(plot => ({ plot }), error => ({ error: error.name }));
    const { reads, gate } = await Promise.race([checkpoint.promise, first.then(() => {
      throw Error('Worker finished before reaching the checkpoint');
    })]);
    const peer = run('other');
    let replacement;
    if (action === 'abort') controller.abort();
    else if (action === 'supersede') replacement = run('view');
    else {
      Atomics.store(gate, 0, 1);
      Atomics.notify(gate, 0);
    }
    const [original, sameInput, newer] = await Promise.all([first, peer, replacement]);
    const cancelled = action !== 'release';
    if (retired !== cancelled || replies !== Number(!cancelled)) throw Error('Worker retirement mismatch');
    if (cancelled && original.error !== 'AbortError') throw Error('Obsolete result available');
    if (!cancelled) check(original.plot);
    check(sameInput);
    if (action === 'supersede') check(newer);
    return { action, n, reads, workers, retired, replies, original: original.error ?? 'verified',
      independent: 'verified', replacement: newer && 'verified' };
  } finally {
    executor.close();
  }
}
