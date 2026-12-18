import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createExecution } from 'vizfootprint/execution';
import { createBrowserExecution } from 'vizfootprint/execution/browser';
import { prepareDensePlot, prepareDensePlotAsync } from 'vizfootprint/dense';
import { VizDense } from 'vizfootprint/ui/dense';

const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

// The driver sends a trusted pointerdown after the first step starts.
// Compare the event timestamp to its handler and track the timer independently.
export async function input(strategy) {
  const executor = createExecution({ strategy });
  const pointer = new Promise(resolve => addEventListener('pointerdown', event => resolve({
    trusted: event.isTrusted, eventMs: event.timeStamp - start, handledMs: performance.now() - start,
  }), { once: true }));
  function* steps() {
    console.log('job-start');
    for (let i = 0; i < 80; i++) {
      const until = performance.now() + 1;
      while (performance.now() < until) { /* simulate one synchronous millisecond */ }
      yield;
    }
    return 80;
  }
  const start = performance.now();
  const timer = new Promise(resolve => setTimeout(() => resolve(performance.now() - start), 0));
  try {
    const count = await executor.run({
      kind: 'input', input: 0, bytes: 0, size: 80, steps,
      compute() { const it = steps(); let result; do { result = it.next(); } while (!result.done); return result.value; },
    });
    const totalMs = performance.now() - start;
    const { trusted, eventMs, handledMs } = await pointer;
    if (!trusted || count !== 80 || eventMs < 0 || eventMs >= totalMs) throw Error('Input missed the active job');
    return { strategy, totalMs, eventMs, handledMs, delayMs: handledMs - eventMs, timerMs: await timer };
  } finally { executor.close(); }
}

export async function scatter(passes) {
  const n = 100_000;
  let seed = 192401;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  const rows = Array.from({ length: n }, (_, i) => ({ id: String(i), x: random(), y: random() }));
  rows[1] = { ...rows[0], id: '1' };
  const data = { version: 1, rows };
  const options = { width: 960, height: 540, kind: 'scatter' };
  const modes = ['direct', 'worker'];
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const samples = [];
  // Wrap the real worker to time the synchronous post, including transfer.
  // The round trip also includes worker compute and message scheduling.
  let postMs, sent, received, bytesIn, bytesOut;
  const execution = createBrowserExecution({
    strategy: 'worker',
    openWorker() {
      const worker = new Worker('/dist/execution/browser/thread.js', { type: 'module' });
      const send = worker.postMessage.bind(worker);
      worker.postMessage = (message, transfer) => {
        bytesIn = transfer.reduce((total, b) => total + b.byteLength, 0);
        sent = performance.now();
        send(message, transfer);
        postMs = performance.now() - sent;
        if (transfer.some(b => b.byteLength !== 0)) throw Error('Transfer did not detach the inputs');
      };
      worker.addEventListener('message', ({ data }) => {
        received = performance.now();
        bytesOut = Object.values(data.result).filter(ArrayBuffer.isView).reduce((total, v) => total + v.buffer.byteLength, 0);
      });
      return worker;
    },
  });
  try {
    for (let pass = 0; pass <= passes; pass++) {
      for (let step = 0; step < modes.length; step++) {
        const mode = modes[(step + pass) % modes.length];
        await frame();
        const start = performance.now();
        const plot = mode === 'direct' ? prepareDensePlot(data, options) : await prepareDensePlotAsync(data, options, { executor: execution });
        const prepared = performance.now();
        flushSync(() => root.render(createElement(VizDense, { plot, label: 'Cloud', renderer: 'canvas', onPick() {} })));
        const ready = performance.now();
        await frame();
        await frame();
        const presented = performance.now();
        if (!host.querySelector('[data-renderer=canvas] [role=slider]') || plot.summary.drawn !== n) throw Error('Incomplete scatter');
        const picks = [];
        for (let i = 0; i < 8; i++) {
          const t = performance.now();
          const ids = plot.nearest(plot.points[0], 0);
          picks.push(performance.now() - t);
          if (ids.length !== 2 || ids[0] !== '0' || ids[1] !== '1') throw Error('Coincident point missing');
        }
        if (pass) samples.push({
          pass, mode, n, prepareMs: prepared - start, renderMs: ready - prepared,
          readyMs: ready - start, presentMs: presented - start, firstMs: picks[0], repeatMs: picks.slice(1),
          ...(mode === 'worker' && {
            bytesIn, bytesOut, captureDispatchMs: sent - start, postMs, workerRoundTripMs: received - sent,
            restoreMs: prepared - received,
          }),
        });
      }
    }
  } finally {
    execution.close();
    root.unmount();
    host.remove();
  }
  return samples;
}
