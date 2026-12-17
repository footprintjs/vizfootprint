import type { ExecutionPolicy, Placement, Workload } from './types.js';

/** Host-supplied budgets are admission limits on the job payload, not on the JS heap. */
export const DEFAULT_TRANSFER_BYTES = 32 * 1024 * 1024;
export interface RoutingOptions {
  readonly strategy?: Placement | 'auto' | ExecutionPolicy;
  readonly workerThreshold?: number;
  readonly maxTransferBytes?: number;
  readonly parallelism?: number;
}

export function bound(n: number, min = 0): number {
  if (!Number.isSafeInteger(n) || n < min) throw new RangeError('Expected a safe execution limit');
  return n;
}

/** Route before dispatch. Never replay an attempted remote operation locally. */
export function routingPolicy(options: RoutingOptions): ExecutionPolicy {
  const {
    strategy = 'auto',
    parallelism,
    workerThreshold = 50_000,
    maxTransferBytes = DEFAULT_TRANSFER_BYTES,
  } = options;
  bound(workerThreshold);
  bound(maxTransferBytes);
  if (parallelism !== undefined) bound(parallelism, 1);
  return (work: Workload) => {
    const canOffload = work.canOffload && work.bytes <= maxTransferBytes;
    if (typeof strategy === 'function') return strategy({ ...work, canOffload });
    if (strategy !== 'auto') return strategy;
    if (canOffload && parallelism !== 1 && work.size >= workerThreshold) return 'worker';
    return work.canSlice && work.size >= workerThreshold ? 'sliced' : 'inline';
  };
}
