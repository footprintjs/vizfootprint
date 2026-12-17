import { createExecution, type ExecutionOptions } from '../execution.js';
import { workerAdapter, type ComputeWorker } from './port.js';
export { workerAdapter, type ComputeWorker } from './port.js';

/** Bundlers may inject their own module URL. Creating an executor starts no workers. */
export function createBrowserExecution(options: ExecutionOptions & { readonly openWorker?: () => ComputeWorker } = {}) {
  const open =
    options.openWorker ??
    (typeof Worker !== 'undefined'
      ? () => new Worker(new URL('./thread.js', import.meta.url), { type: 'module' })
      : undefined);
  const parallelism = options.parallelism ?? globalThis.navigator?.hardwareConcurrency;
  return createExecution({
    ...options,
    parallelism,
    adapters: { ...(open && { worker: workerAdapter(open) }), ...options.adapters },
  });
}
