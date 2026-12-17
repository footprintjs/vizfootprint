import type { DensePlot } from 'vizfootprint/dense';
import type { DenseDrawWorker } from './types.js';

type Client = ReturnType<typeof import('./client.js').open>;

/** Keep only the latest plot while loading. No browser globals at module evaluation. */
export function connect(node: HTMLCanvasElement, factory: (() => DenseDrawWorker) | undefined, fallback: () => void) {
  if (typeof OffscreenCanvas !== 'function' || (!factory && typeof Worker !== 'function')) {
    fallback();
    return;
  }
  let client: Client | undefined;
  let pending: { plot: DensePlot; ready: () => void } | undefined;
  let stop: (() => void) | undefined;
  let closed = false;
  function start() {
    if (client && pending) stop = client.draw(pending.plot, pending.ready);
  }
  function dispose() {
    closed = true;
    clearTimeout(timeout);
    client?.dispose();
  }
  function failed() {
    if (closed) return;
    dispose();
    fallback();
  }
  const timeout = setTimeout(failed, 5000);
  void import('./client.js').then(({ open }) => {
    if (closed) return;
    clearTimeout(timeout);
    client = open(node, factory, failed);
    start();
  }).catch(failed);

  return {
    dispose,
    draw(plot: DensePlot, ready: () => void) {
      // Same dimensions can hide a different window, version or scope.
      node.width = plot.width;
      pending = { plot, ready };
      start();
      return () => {
        pending = undefined;
        stop?.();
      };
    },
  };
}
