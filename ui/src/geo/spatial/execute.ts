import { executeBySize, type ExecutionOptions, type ResolvedEngine } from 'vizfootprint/data';
import { compileSpatialFilter } from './compile.js';
import { spatialKeyLimit } from './keys.js';
import type { SpatialRequest } from './types.js';

/** The adapter binds its own source, revision and authorization. A result may be an opaque query handle. */
export interface SpatialAdapter<T> {
  filter(request: SpatialRequest, signal?: AbortSignal): T | Promise<T>;
}

/** Query one eligible source. A chart or session change requires a separate host decision. */
export async function executeSpatialFilter<T>(
  input: SpatialRequest, options: ExecutionOptions<SpatialAdapter<T>>,
): Promise<{ readonly engine: ResolvedEngine; readonly result: T }> {
  options.signal?.throwIfAborted();
  const compiled = compileSpatialFilter(input);
  if (!compiled.ok) throw new RangeError(compiled.reason);
  const { adapters, ...budget } = options;
  const rows = budget.stats?.rowCountEstimate;
  // Bytes do not bound the number of keys. Hide an ineligible memory receiver
  // without opening any adapter or changing the host's stricter thresholds.
  const small = rows !== undefined && Number.isSafeInteger(rows) && rows >= 0 && rows <= spatialKeyLimit;
  const eligible = small ? adapters : {
    get wasm() { return adapters.wasm; },
    get server() { return adapters.server; },
  };
  return executeBySize<SpatialAdapter<T>, T>({ ...budget, adapters: eligible },
    (adapter, signal) => adapter.filter(compiled.request, signal), 'spatial');
}
