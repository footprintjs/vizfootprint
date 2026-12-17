import { createExecution, type ExecutionOptions } from '../execution.js';
import { workerAdapter, type ComputeWorker } from './port.js';
export { workerAdapter, type ComputeWorker } from './port.js';

type BrowserOptions = ExecutionOptions & {
  /** A dedicated worker factory. Custom ports retain the original one-message protocol by default. */
  readonly openWorker?: () => ComputeWorker;
  /** Auto worker readiness deadline in milliseconds. Default 3,000 for built-in workers.
   * Setting this explicitly opts a custom port into the data-free prepare/ready protocol. */
  readonly workerStartupTimeoutMs?: number;
};

/** Bundlers may inject their own module URL. Creating an executor starts no workers. */
export function createBrowserExecution(options: BrowserOptions = {}) {
  const open =
    options.openWorker ??
    (typeof Worker !== 'undefined'
      ? () => new Worker(new URL('./thread.js', import.meta.url), { type: 'module' })
      : undefined);
  const parallelism = options.parallelism ?? globalThis.navigator?.hardwareConcurrency;
  const automatic = (options.strategy ?? 'auto') === 'auto';
  const prepare = automatic && (!options.openWorker || options.workerStartupTimeoutMs !== undefined);
  const timeout = options.workerStartupTimeoutMs ?? 3_000;
  return createExecution({
    ...options,
    parallelism,
    adapters: { ...(open && { worker: workerAdapter(open, prepare ? timeout : undefined) }), ...options.adapters },
  });
}
