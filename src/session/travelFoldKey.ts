/**
 * THE KEY OF ONE TRAVEL FOLD IN A REPLAY PASS — everything the fold is a
 * function of, as one string, so the pass (`session.ts` · `foldEveryLanding`)
 * asks the engine once for two landings that would ask the same question: a
 * repeated pick, an undo, a re-applied picture.
 *
 * The inputs are the ones `session.ts` · `nearValues` hands `ask`: the table,
 * the physical table and derived slots `ask` reads at the cursor, the clause,
 * how far a stamped source is folded and where it keeps counts, and the data
 * versions. Every value is written with its type (`1` and `'1'`, a Date and
 * its ISO text, `null` and `NaN` are different keys). Any other value (a
 * symbol, a Map, a RegExp, a function, a class instance) gets a key no other
 * landing shares: the pass folds that landing on its own rather than guess.
 */
import type { PredicateClause } from '../data/index.js';

/** What one fold reads, as `foldEveryLanding` sees it at a landing. */
export interface TravelFoldInputs {
  readonly table: string;
  readonly physical: string;
  /** The derived slots at the cursor: logical column name → physical slot. */
  readonly slots: readonly (readonly [string, string])[];
  readonly clause: PredicateClause;
  readonly grow: { readonly to: number; readonly marks: readonly number[] } | undefined;
  readonly versions: Readonly<Record<string, string | null>>;
}

class NoKey extends Error {}

/** One value with its type, keys sorted; throws {@link NoKey} on a value it cannot tell apart from another. */
function typed(v: unknown): unknown {
  if (typeof v === 'symbol') throw new NoKey(); // two symbols with one description are two values
  if (v === null || (typeof v !== 'object' && typeof v !== 'function')) return [typeof v, v === null ? 'null' : String(v)];
  if (v instanceof Date) return ['date', String(v.getTime())];
  if (Array.isArray(v)) return ['array', v.map(typed)];
  const proto: unknown = Object.getPrototypeOf(v);
  if (typeof v === 'function' || (proto !== Object.prototype && proto !== null)) throw new NoKey();
  const record = v as Record<string, unknown>;
  return ['object', Object.keys(record).sort().map((k) => [k, typed(record[k])])];
}

let unshared = 0;

/** The key; a fresh one, shared with nothing, when an input cannot be keyed safely (the landing is then folded on its own). */
export function travelFoldKey(inputs: TravelFoldInputs): string {
  try {
    const grow = inputs.grow === undefined ? null : [inputs.grow.to, [...new Set(inputs.grow.marks)].sort((a, b) => a - b)];
    return JSON.stringify([inputs.table, inputs.physical, inputs.slots, typed(inputs.clause), grow, typed(inputs.versions)]);
  } catch {
    return `unshared:${(unshared += 1)}`; // `typed` threw `NoKey`: JSON.stringify of its output (strings and numbers in arrays) never throws
  }
}
