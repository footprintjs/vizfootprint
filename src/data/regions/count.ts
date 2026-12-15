import { executeBySize } from '../executeBySize.js';
import { checked, snapshot } from './check.js';
import type { RegionOptions, RegionQuery, RegionResult } from './types.js';

/** Route before reading any rows. Never retry a denial or partial result through another engine. */
export async function countRegions(input: RegionQuery, options: RegionOptions): Promise<RegionResult> {
  options.signal?.throwIfAborted();
  const query = snapshot(input);
  const { engine, result } = await executeBySize(
    options,
    (adapter, signal) => adapter.count(query, signal),
    'region',
  );
  options.signal?.throwIfAborted();
  return Object.freeze({ ...checked(result, query), engine });
}
