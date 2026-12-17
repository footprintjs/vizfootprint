import { watchInk } from '../ink.js';
import type { Drawing } from '../paths.js';
import type { DensePlot } from 'vizfootprint/dense';
import type { DenseDrawWorker, PaintReply, PaintRequest } from './types.js';

function copyDrawing({ points, starts, kind, width, height }: DensePlot): Drawing {
  const xy = new Float64Array(points.length * 2);
  points.forEach(({ x, y }, i) => {
    xy[i * 2] = x;
    xy[i * 2 + 1] = y;
  });
  return { width, height, kind, xy, starts: Uint32Array.from(starts) };
}

function createWorker() {
  return new Worker(new URL('./dense-worker.js', import.meta.url), { type: 'module' });
}

/** One active draw and at most one waiting plot, even under a rapid stream of updates.
 * Draw IDs cover both geometry and color. Snapshot version alone cannot distinguish zooms. */
export function open(node: HTMLCanvasElement, factory: (() => DenseDrawWorker) | undefined, fail: () => void) {
  const ctx = node.getContext('2d');
  if (!ctx) throw new Error('Missing drawing context');
  const worker = (factory ?? createWorker)();
  let serial = 0;
  let latest: { id: number; plot: DensePlot; color: string; ready: () => void } | undefined;
  let sent: DensePlot | undefined;
  let active: number | undefined;
  let timeout: ReturnType<typeof setTimeout>;
  let closed = false;

  function dispose() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
  }
  function submit() {
    if (closed || !latest || active !== undefined) return;
    const { plot, id, color } = latest;
    try {
      const drawing = sent === plot ? undefined : copyDrawing(plot);
      const request: PaintRequest = { id, color, drawing };
      sent = plot;
      active = id;
      timeout = setTimeout(fail, 5000);
      worker.postMessage(request, drawing ? [drawing.xy.buffer, drawing.starts.buffer] : []);
    } catch {
      fail();
    }
  }
  worker.onerror = worker.onmessageerror = fail;
  worker.onmessage = ({ data }: MessageEvent<PaintReply>) => {
    const bitmap = data?.bitmap;
    try {
      if (closed || active === undefined || data?.id !== active) return;
      active = undefined;
      clearTimeout(timeout);
      if (latest?.id !== data.id) return submit();
      if (!bitmap || bitmap.width !== node.width || bitmap.height !== node.height) return fail();
      ctx.clearRect(0, 0, node.width, node.height);
      ctx.drawImage(bitmap, 0, 0);
      latest.ready();
    } catch {
      fail();
    } finally {
      bitmap?.close?.();
    }
  };

  return {
    dispose,
    draw(plot: DensePlot, ready: () => void) {
      const stop = watchInk(node, {
        paint(color) {
          latest = { id: ++serial, color, plot, ready };
          submit();
          return true;
        },
      }, fail);
      return () => {
        stop();
        latest = undefined;
      };
    },
  };
}
