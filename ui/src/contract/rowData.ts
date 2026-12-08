/**
 * WHAT A MARK DERIVES FROM ITS ROWS, KEPT WHILE THE ROWS ARE THE SAME ARRAY.
 * A renderer is called on every update, a hover included, and a mark's data
 * (one datum a row) used to be derived again each time. A chart that keeps
 * its marks while its data is the same (`../charts/markLayers`) can only keep
 * them when it is handed the SAME data, so the derivation is kept here, by
 * the rows array and by what was read from it.
 *
 * The contract already hands rows as `readonly`: a host that has new rows
 * hands a new array. A host that edits the array it handed and pushes it
 * again is drawn from the first reading.
 */
import type { RenderRow } from './types.js';

/** The readings kept for one rows array: two layers over one table read it two ways, and a re-encode adds a third. */
const READINGS = 4;

const kept = new WeakMap<object, Map<string, unknown>>();

/**
 * `derive()` for these rows under this reading, derived once. `reading` names
 * everything the derivation reads besides the rows (the bound fields, the
 * scale): two calls with the same rows array and the same reading answer the
 * same value. Past `READINGS` readings of one array the oldest is let go.
 */
export function perRows<T>(rows: readonly RenderRow[], reading: string, derive: () => T): T {
  let readings = kept.get(rows);
  if (readings === undefined) kept.set(rows, (readings = new Map()));
  if (readings.has(reading)) return readings.get(reading) as T;
  const value = derive();
  if (readings.size >= READINGS) readings.delete(readings.keys().next().value!);
  readings.set(reading, value);
  return value;
}
