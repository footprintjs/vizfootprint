import { eligibleEngines, type ExecutionBudget } from './eligibleEngines.js';
import { profileAwait } from './profile/abort.js';
import { invalid } from './profile/validate.js';
import type { ResolvedEngine } from './types.js';

export interface ExecutionOptions<A> extends ExecutionBudget {
  readonly adapters: Partial<Readonly<Record<ResolvedEngine, A>>>;
  readonly signal?: AbortSignal;
}

/** Choose capacity once before touching the source. A missing engine may promote the read.
 * Denial, failure and cancellation are terminal. The host owns access and the underlying I/O. */
export async function executeBySize<A, T>(
  options: ExecutionOptions<A>,
  operation: (adapter: A, signal?: AbortSignal) => T | Promise<T>,
  label: string,
): Promise<{ readonly engine: ResolvedEngine; readonly result: T }> {
  const { adapters, signal } = options;
  signal?.throwIfAborted();
  for (const engine of eligibleEngines(options)) {
    const adapter = adapters[engine];
    if (adapter === undefined) continue;
    signal?.throwIfAborted();
    const result = await profileAwait(operation(adapter, signal), signal);
    signal?.throwIfAborted();
    return { engine, result };
  }
  return invalid('No eligible ' + label + ' adapter for this data size or requested engine');
}
