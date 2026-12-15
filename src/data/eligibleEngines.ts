import {
  chooseEngine,
  DEFAULT_ENGINE_THRESHOLDS,
  type DatasetStats,
  type EngineThresholds,
} from './chooseEngine.js';
import { invalid } from './profile/validate.js';
import type { ResolvedEngine } from './types.js';

export const engines = ['memory', 'wasm', 'server'] as const;

export interface ExecutionBudget {
  readonly engine?: 'auto' | ResolvedEngine;
  readonly stats?: DatasetStats;
  readonly thresholds?: EngineThresholds;
}

/** Engine candidates before I/O. Missing capacity can promote a read, never demote it. */
export function eligibleEngines({
  engine = 'auto',
  stats = {},
  thresholds = DEFAULT_ENGINE_THRESHOLDS,
}: ExecutionBudget): readonly ResolvedEngine[] {
  if (engine !== 'auto') {
    if (!engines.includes(engine)) invalid('Unknown execution engine');
    return [engine];
  }
  const { rowCountEstimate, byteSizeEstimate } = stats;
  for (const n of [rowCountEstimate, byteSizeEstimate]) {
    if (n !== undefined && (!Number.isSafeInteger(n) || n < 0)) invalid('Expected a nonnegative size estimate');
  }
  const { maxMemoryRows, maxMemoryBytes, maxWasmRows, maxWasmBytes } = thresholds;
  for (const n of [maxMemoryRows, maxMemoryBytes, maxWasmRows, maxWasmBytes]) {
    if (n !== Infinity && (!Number.isSafeInteger(n) || n < 0)) invalid('Expected nonnegative engine thresholds');
  }
  if (maxMemoryRows > maxWasmRows || maxMemoryBytes > maxWasmBytes) invalid('Engine thresholds must be ordered');
  // A size estimate without a corresponding budget cannot establish that a data set is small.
  const boundedRows = rowCountEstimate !== undefined && maxMemoryRows !== Infinity;
  const boundedBytes = byteSizeEstimate !== undefined && maxMemoryBytes !== Infinity;
  if (!boundedRows && !boundedBytes) return ['server'];
  const first = chooseEngine(
    { rowCountEstimate, byteSizeEstimate },
    {
      thresholds: { maxMemoryRows, maxMemoryBytes, maxWasmRows, maxWasmBytes },
    },
  );
  return engines.slice(engines.indexOf(first));
}
