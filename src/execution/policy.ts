import { bound } from './limits.js';
import type { ExecutionPolicy, Placement, Workload } from './types.js';

/** Host-supplied budgets are admission limits on the job payload, not on the JS heap. */
export const DEFAULT_TRANSFER_BYTES = 32 * 1024 * 1024;
export interface RoutingOptions {
  /** Automatic by default. Explicit placements never silently fall back. */
  readonly strategy?: Placement | 'auto' | ExecutionPolicy;
  /** Override the automatic item threshold for all jobs, including linear passes. */
  readonly workerThreshold?: number;
  /** Per-job worker input limit, default 32 MiB. Counts whole transferred buffers. */
  readonly maxTransferBytes?: number;
  /** A single logical processor disables automatic offload. */
  readonly parallelism?: number;
}

/** Route before dispatch. Never replay an attempted remote operation locally. */
export function routingPolicy(options: RoutingOptions): ExecutionPolicy {
  const {
    strategy = 'auto',
    parallelism,
    workerThreshold = 50_000,
    maxTransferBytes = DEFAULT_TRANSFER_BYTES,
  } = options;
  const linearThreshold = options.workerThreshold ?? 100_001;
  bound(workerThreshold);
  bound(maxTransferBytes);
  if (parallelism !== undefined) bound(parallelism, 1);
  return (work: Workload) => {
    const canOffload = work.canOffload && work.bytes <= maxTransferBytes;
    if (typeof strategy === 'function') return strategy({ ...work, canOffload });
    if (strategy !== 'auto') return strategy;
    const threshold = work.cost === 'linear' ? linearThreshold : workerThreshold;
    if (work.size < threshold) return 'inline';
    if (canOffload && parallelism !== 1) return 'worker';
    return work.canSlice ? 'sliced' : 'inline';
  };
}
