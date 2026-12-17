export type { Work, Executor, ExecutionAdapter, RunOptions, Workload, ExecutionPolicy, Placement } from './types.js';
export { createExecution, type ExecutionOptions } from './execution.js';
export { inline, sliced } from './local.js';
export { routingPolicy, type RoutingOptions } from './policy.js';
