import type { ExecutionAdapter, Work } from '../types.js';
import { closeAll, timerLimit } from '../limits.js';
import { WorkerStartupError } from '../startup.js';
import { supports } from './operations.js';

/** A dedicated worker, lazily opened per occupied slot and reused after a successful reply. */
export type ComputeWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;

interface Slot {
  worker: ComputeWorker;
  ready: Set<string>;
}

function acquire(open: () => ComputeWorker): Slot {
  try {
    return { worker: open(), ready: new Set() };
  } catch (cause) {
    throw new WorkerStartupError(String(cause), { cause });
  }
}

async function exchange<T>(
  worker: ComputeWorker, signal: AbortSignal,
  request: { id: number; kind: string; input?: unknown; prepare?: true },
  transfer: ArrayBuffer[], timeout?: number, beforeSend?: (transfer: readonly ArrayBuffer[]) => void,
) {
  signal.throwIfAborted();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort!: () => void;
  try {
    return await new Promise<T>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      if (timeout !== undefined)
        timer = setTimeout(() => reject(new Error('Compute worker startup timed out')), timeout);
      worker.onerror = worker.onmessageerror = () => reject(new Error('Compute worker failed'));
      worker.onmessage = ({ data }) => {
        if (data?.id !== request.id) return;
        if (data.error !== undefined) reject(new Error(data.error));
        else if (request.prepare && data.ready !== true) reject(new Error('Worker did not acknowledge readiness'));
        else resolve(data.result);
      };
      // An injected port may synchronously invoke host code when listeners are attached.
      beforeSend?.(transfer);
      signal.throwIfAborted();
      worker.postMessage(request, transfer);
    });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
  }
}

/** Custom ports use one message per job. Opt into readiness only with a matching worker script. */
export function workerAdapter(open: () => ComputeWorker, startupTimeoutMs?: number): ExecutionAdapter {
  if (startupTimeoutMs !== undefined) timerLimit(startupTimeoutMs);
  const idle: Slot[] = [];
  let sequence = 0;
  return {
    supports,
    async run<I, O>(job: Work<I, O>, signal: AbortSignal, beforeSend?: (transfer?: readonly ArrayBuffer[]) => void) {
      signal.throwIfAborted();
      const slot = idle.pop() ?? acquire(open);
      const { worker, ready } = slot;
      let reuse = false;
      try {
        const { kind } = job;
        if (startupTimeoutMs !== undefined && !ready.has(kind)) {
          beforeSend?.();
          try {
            await exchange(worker, signal, { id: ++sequence, kind, prepare: true }, [], startupTimeoutMs);
          } catch (cause) {
            signal.throwIfAborted();
            throw new WorkerStartupError(String(cause), { cause });
          }
          ready.add(kind);
        }
        const request = { id: ++sequence, kind, input: job.input };
        const transfer = [...(job.transfer ?? [])];
        const value = await exchange<O>(worker, signal, request, transfer, undefined, beforeSend);
        signal.throwIfAborted();
        reuse = true;
        return value;
      } finally {
        if (reuse) idle.push(slot);
        else worker.terminate();
      }
    },
    close() {
      closeAll(idle.splice(0), ({ worker }) => worker.terminate());
    },
  };
}
