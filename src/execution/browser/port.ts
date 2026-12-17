import type { ExecutionAdapter, Work } from '../types.js';
import { checkDispatch, closeAll } from '../queue.js';

/** A dedicated worker, lazily opened per occupied slot and reused after a successful reply. */
export type ComputeWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;
export function workerAdapter(open: () => ComputeWorker): ExecutionAdapter {
  const idle: ComputeWorker[] = [];
  let sequence = 0;
  return {
    supports: (kind) => kind === 'dense' || kind === 'points',
    async run<I, O>(job: Work<I, O>, signal: AbortSignal) {
      signal.throwIfAborted();
      const worker = idle.pop() ?? open();
      const id = ++sequence;
      let reuse = false;
      let abort: () => void;
      try {
        const value = await new Promise<O>((resolve, reject) => {
          abort = () => reject(signal.reason);
          signal.addEventListener('abort', abort, { once: true });
          worker.onerror = worker.onmessageerror = () => reject(new Error('Compute worker failed'));
          worker.onmessage = ({ data }) => {
            if (data?.id !== id) return;
            if (data.error !== undefined) reject(new Error(data.error));
            else resolve(data.result);
          };
          const request = { id, kind: job.kind, input: job.input };
          const transfer = [...(job.transfer ?? [])];
          checkDispatch(signal, transfer);
          worker.postMessage(request, transfer);
        });
        signal.throwIfAborted();
        reuse = true;
        return value;
      } finally {
        signal.removeEventListener('abort', abort!);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (reuse) idle.push(worker);
        else worker.terminate();
      }
    },
    close() {
      closeAll(idle.splice(0), (worker) => worker.terminate());
    },
  };
}
