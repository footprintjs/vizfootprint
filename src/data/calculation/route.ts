import { executeBySize } from '../executeBySize.js';
import type { MeasureOptions, MeasureQuery, MeasureResult } from './types.js';
import { validateMeasureQuery, validateReading } from './validate.js';

/** Pick once, promoting only to a larger eligible engine. Never retry through a smaller one. */
export async function calculateMeasure(input: MeasureQuery, options: MeasureOptions): Promise<MeasureResult> {
  options.signal?.throwIfAborted();
  const query = validateMeasureQuery(input);
  const { engine, result } = await executeBySize(options, (adapter, signal) => adapter.calculate(query, signal), 'measure');
  options.signal?.throwIfAborted();
  return Object.freeze({ ...validateReading(result, query), engine });
}
