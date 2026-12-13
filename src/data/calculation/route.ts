import { chooseEngine, DEFAULT_ENGINE_THRESHOLDS } from '../chooseEngine.js';
import { profileAwait } from '../profile/abort.js';
import { invalid } from '../profile/validate.js';
import type { ResolvedEngine } from '../types.js';
import type { MeasureOptions, MeasureQuery, MeasureResult } from './types.js';
import { engines, validateMeasureQuery, validateReading } from './validate.js';

function eligible({ engine = 'auto', stats = {}, thresholds = DEFAULT_ENGINE_THRESHOLDS }: MeasureOptions): readonly ResolvedEngine[] {
  if (engine !== 'auto') {
    if (!engines.includes(engine)) invalid('Unknown measure engine');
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
  const first = chooseEngine({ rowCountEstimate, byteSizeEstimate }, {
    thresholds: { maxMemoryRows, maxMemoryBytes, maxWasmRows, maxWasmBytes },
  });
  return engines.slice(engines.indexOf(first));
}

/** Pick once, promoting only to a larger eligible engine. Never retry through a smaller one. */
export async function calculateMeasure(input: MeasureQuery, options: MeasureOptions): Promise<MeasureResult> {
  const { adapters, signal } = options;
  signal?.throwIfAborted();
  const query = validateMeasureQuery(input);
  for (const engine of eligible(options)) {
    const adapter = adapters[engine];
    if (!adapter) continue;
    signal?.throwIfAborted();
    const result = await profileAwait(adapter.calculate(query, signal), signal);
    signal?.throwIfAborted();
    return Object.freeze({ ...validateReading(result, query), engine });
  }
  return invalid('No eligible measure adapter for this data size or requested engine');
}
