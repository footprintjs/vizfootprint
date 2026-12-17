import { inline, sliced } from './local.js';
import { bound, DEFAULT_TRANSFER_BYTES, routingPolicy, type RoutingOptions } from './policy.js';
import { checkDispatch, closeAll, queue, transferBytes, type QueueOptions } from './queue.js';
import type { ExecutionAdapter, Executor, Placement, RunOptions, Work, Workload } from './types.js';

export interface ExecutionOptions extends QueueOptions, RoutingOptions {
  readonly adapters?: Partial<Record<Placement, ExecutionAdapter>>;
  readonly onRoute?: (placement: Placement, workload: Workload) => void;
}

export function createExecution(host: ExecutionOptions = {}): Executor {
  const options = { ...host };
  const adapters = { inline, sliced: sliced(), ...options.adapters };
  const choose = routingPolicy(options);
  const jobs = queue(options);
  let closed = false;
  return {
    async run<I, O>(job: Work<I, O>, { key, signal }: RunOptions = {}) {
      if (closed) throw new Error('Executor closed');
      signal?.throwIfAborted();
      const kind = job.kind;
      const work: Workload = Object.freeze({
        kind,
        bytes: Math.max(bound(job.bytes), transferBytes(job.transfer)),
        size: bound(job.size),
        canSlice: !!job.steps,
        canOffload: !!adapters.worker && (adapters.worker.supports?.(kind) ?? true),
        pending: jobs.pending,
      });
      const placement = choose(work);
      const adapter = Object.hasOwn(adapters, placement) && adapters[placement];
      if (!adapter || (placement === 'worker' && !work.canOffload))
        throw new RangeError('Requested execution adapter unavailable');
      if (placement === 'worker' && work.bytes > (options.maxTransferBytes ?? DEFAULT_TRANSFER_BYTES)) {
        throw new RangeError('Job exceeds transfer budget');
      }
      return jobs.schedule(work.bytes, key, signal, (current) => {
        options.onRoute?.(placement, work);
        checkDispatch(current, job.transfer);
        return adapter.run(job, current);
      });
    },
    close() {
      if (closed) return;
      closed = true;
      jobs.close();
      closeAll(Object.values(adapters), (adapter) => adapter?.close?.());
    },
  };
}
