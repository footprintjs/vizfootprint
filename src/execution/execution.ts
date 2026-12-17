import { inline, sliced } from './local.js';
import { DEFAULT_TRANSFER_BYTES, routingPolicy, type RoutingOptions } from './policy.js';
import { bound, closeAll, transferBytes } from './limits.js';
import { queue, type QueueOptions } from './queue.js';
import { WorkerStartupError } from './startup.js';
import type { ExecutionAdapter, Executor, Placement, RunOptions, Work, Workload } from './types.js';

export interface ExecutionOptions extends QueueOptions, RoutingOptions {
  /** Replace one or more placements. Injected adapters count towards maxConcurrent. */
  readonly adapters?: Partial<Record<Placement, ExecutionAdapter>>;
  /** Reports dispatch attempts, including a local route after an automatic startup failure. */
  readonly onRoute?: (placement: Placement, workload: Workload) => void;
}

export function createExecution(host: ExecutionOptions = {}): Executor {
  const options = { ...host };
  const adapters = { inline, sliced: sliced(), ...options.adapters };
  const choose = routingPolicy(options);
  const jobs = queue(options);
  const automatic = (options.strategy ?? 'auto') === 'auto';
  let workerAvailable = true;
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
        ...(job.cost && { cost: job.cost }),
        canSlice: !!job.steps,
        canOffload: workerAvailable && !!adapters.worker && (adapters.worker.supports?.(kind) ?? true),
        pending: jobs.pending,
      });
      const placement = choose(work);
      const adapter = Object.hasOwn(adapters, placement) && adapters[placement];
      if (!adapter || (placement === 'worker' && !work.canOffload))
        throw new RangeError('Requested execution adapter unavailable');
      if (placement === 'worker' && work.bytes > (options.maxTransferBytes ?? DEFAULT_TRANSFER_BYTES)) {
        throw new RangeError('Job exceeds transfer budget');
      }
      const immediate = placement === 'inline' && adapter === inline;
      return jobs.schedule(work.bytes, key, signal, immediate, async (current, check) => {
        function send(place: Placement, via: ExecutionAdapter, workload: Workload) {
          options.onRoute?.(place, workload);
          check(job.transfer);
          return via.run(job, current, check);
        }
        if (!automatic || placement !== 'worker') return send(placement, adapter, work);

        // A job may already be waiting when another slot discovers a blocked worker.
        if (workerAvailable) {
          try {
            return await send(placement, adapter, work);
          } catch (error) {
            if (!(error instanceof WorkerStartupError)) throw error;
            workerAvailable = false;
          }
        }
        check(job.transfer);
        const local = work.canSlice ? 'sliced' : 'inline';
        return send(local, adapters[local], Object.freeze({ ...work, canOffload: false }));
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
