/**
 * A KEYED COLUMN — values a host computed, landed as a real column, joined on
 * the table's declared key.
 *
 * The grammar beside this file computes a column FROM the row. Some columns
 * cannot be: a score, a rank or a cluster that a host computed over the whole
 * table, outside this library. Before this file the only way to land one was a
 * `case` with one branch per key, which compares every row with every branch —
 * time that grows with the square of the rows. Here the host hands the values
 * in as data, `(key → value)` pairs, and one walk over the table joins them on
 * its key: a `Map` of the pairs, one lookup per row, linear in rows plus pairs.
 *
 * ## What it says, and what it does not guess
 *
 * The join key is the table's DECLARED key (`data[table].key`), handed in
 * beside the record as context, for the reason `bringOver` follows declared
 * relations: a record that could name its own join column could name one
 * nobody declared. A table that declares no key is refused in a sentence.
 *
 * Keys match by value and kind, never by coercion: the key `1` is not the cell
 * `'1'`. A row whose key has no pair, or whose key cell is missing, gets a
 * missing cell, and the rows that did are COUNTED. A pair whose key no row
 * holds is counted and NAMED (the first {@link UNMATCHED_NAMED} of them, in the
 * record's order; the count is all of them) — never dropped silently. The
 * counts ride on the act's output ({@link KeyedJoin}); they are a fact about
 * the record AND the rows it met, so a replay over the same rows gives the same
 * counts.
 *
 * The column's type is read off the record's own values, which are part of the
 * declaration: every value one kind (finite numbers, strings or booleans),
 * refused otherwise. So unlike a derived column, a replayed keyed column keeps
 * its type: the values travel with the record.
 *
 * ```ts
 * keyedColumnAnalysis({ name: 'score', table: 'cells', key: 'id', values: [['a', 0.9], ['b', 0.4]] });
 * ```
 *
 * The first customer is `../def/builtinAnalyses.ts` (the `keyedColumn` record),
 * which hands the table's declared key in from the def.
 */

import type { FlowChart } from 'footprintjs';
import { flowChart } from '../analysis/engine/index.js';
import { defineAnalysis } from '../analysis/defineAnalysis.js';
import type { DataRow } from '../analysis/builtins.js';
import type { AnalysisModule, ColumnsOutput, InputBinding } from '../analysis/types.js';
import { cellReader } from '../data/rowRecord.js';
import { chartKeys, OUTPUT_TYPE } from './analysis.js';
import { columnsHave } from './judge.js';
import type { DeriveType } from './types.js';

/** A key a host may name a row by: text or a finite number, matched by value and kind. */
export type KeyedKey = string | number;

/** A value a host computed: a finite number, text or true/false. A key left out is a missing cell. */
export type KeyedValue = number | string | boolean;

/** One `(key → value)` pair. */
export type KeyedPair = readonly [key: KeyedKey, value: KeyedValue];

/** How many unmatched keys a join names; the count is always all of them. */
export const UNMATCHED_NAMED = 20;

/** How the host's values met the table's rows — counts and names only. */
export interface KeyedJoin {
  /** The column the values were joined on: the table's declared key. */
  readonly key: string;
  /** The rows the column was written over. */
  readonly rows: number;
  /** Rows that got a value. */
  readonly matched: number;
  /** Rows that hold no value: no pair names their key, or their key cell is missing. `matched + missing === rows`. */
  readonly missing: number;
  /** The pairs the record holds. */
  readonly values: number;
  /** Pairs whose key no row holds. */
  readonly unmatched: number;
  /** The first {@link UNMATCHED_NAMED} of those keys, in the record's order. */
  readonly unmatchedKeys: readonly KeyedKey[];
}

/** A keyed column's output: the columns channel, with the join's counts beside it. */
export interface KeyedColumnOutput extends ColumnsOutput {
  readonly join: KeyedJoin;
}

export interface KeyedColumnOptions {
  /** The column it writes. It may never take a source column's name — the session judges that. */
  readonly name: string;
  /** The `(key → value)` pairs, as data. Judged with {@link judgeKeyedValues}. */
  readonly values: readonly KeyedPair[];
  /** The table the column is written into; an act that reads another table is refused. Default `data` (a module built by hand). */
  readonly table?: string;
  /**
   * The table's DECLARED key column — the def's `data[table].key`, passed in
   * rather than named by the record. Absent means the table declares none, and
   * the act is refused in a sentence.
   */
  readonly key?: string;
  /** Default `keyed:<table>:<name>`. */
  readonly id?: string;
}

const KIND_WORDS: Readonly<Record<DeriveType, string>> = { number: 'a number', string: 'text', boolean: 'true or false', date: 'a date' };

/** What kind of value this is, in the words a refusal uses, or `undefined` when it is not a value a pair may hold. */
function valueKind(value: unknown): Exclude<DeriveType, 'date'> | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : undefined;
  if (typeof value === 'string') return 'string';
  if (typeof value === 'boolean') return 'boolean';
  return undefined;
}

function isKey(key: unknown): key is KeyedKey {
  return typeof key === 'string' || (typeof key === 'number' && Number.isFinite(key));
}

function quote(key: unknown): string {
  return typeof key === 'string' ? JSON.stringify(key) : String(key);
}

/**
 * Judge the pairs as data. Total over `unknown`: the ONE sentence for the first
 * problem, or `undefined` when they are pairs this act can join. Linear.
 */
export function judgeKeyedValues(values: unknown): string | undefined {
  if (!Array.isArray(values) || values.length === 0) return 'must be a non-empty list of [key, value] pairs';
  const seen = new Set<KeyedKey>();
  let kind: Exclude<DeriveType, 'date'> | undefined;
  for (let at = 0; at < values.length; at += 1) {
    const pair: unknown = values[at];
    if (!Array.isArray(pair) || pair.length !== 2) return `[${String(at)}] must be a [key, value] pair`;
    const [key, value] = pair as readonly unknown[];
    if (!isKey(key)) return `[${String(at)}] has a key that is neither text nor a finite number`;
    if (seen.has(key)) return `[${String(at)}] repeats the key ${quote(key)} — one key has one value`;
    seen.add(key);
    const here = valueKind(value);
    if (here === undefined) return `[${String(at)}] has a value that is not a finite number, text or true/false — leave a key out to leave its cell missing`;
    kind ??= here;
    if (here !== kind) return `[${String(at)}] holds ${KIND_WORDS[here]}, and the values before it hold ${KIND_WORDS[kind]} — one column holds one kind of value`;
  }
  return undefined;
}

/** The type the values land as — one kind, by {@link judgeKeyedValues}. */
function typeOf(values: readonly KeyedPair[]): DeriveType {
  return valueKind(values[0]![1])!;
}

/**
 * THE JOIN — the host's pairs onto the table's key cells, in one walk each.
 *
 * `keys` is the table's key column, one cell per row, in row order. The answer
 * is one cell per row (`null` where no pair names the row's key) and the
 * counts. A `Map` holds the pairs, so a key is matched by SameValueZero and a
 * key spelled like an `Object.prototype` member is a key like any other.
 */
export function joinByKey(keys: readonly unknown[], values: readonly KeyedPair[]): { readonly cells: readonly (KeyedValue | null)[]; readonly join: Omit<KeyedJoin, 'key'> } {
  const at = new Map<unknown, number>();
  values.forEach(([key], which) => at.set(key, which));
  const hit = new Uint8Array(values.length);
  const cells: (KeyedValue | null)[] = new Array<KeyedValue | null>(keys.length);
  let matched = 0;
  for (let row = 0; row < keys.length; row += 1) {
    const which = at.get(keys[row]);
    if (which === undefined) {
      cells[row] = null;
      continue;
    }
    cells[row] = values[which]![1];
    hit[which] = 1;
    matched += 1;
  }
  const unmatchedKeys: KeyedKey[] = [];
  let unmatched = 0;
  for (let which = 0; which < values.length; which += 1) {
    if (hit[which] === 1) continue;
    unmatched += 1;
    if (unmatchedKeys.length < UNMATCHED_NAMED) unmatchedKeys.push(values[which]![0]);
  }
  return { cells, join: { rows: keys.length, matched, missing: keys.length - matched, values: values.length, unmatched, unmatchedKeys } };
}

/** The sentence for a table that declares no key. */
export function noKeyRefusal(table: string): string {
  return `values by key are joined on the table's declared key, and table "${table}" declares none — declare data.${table}.key`;
}

/** What the chart is handed: the table's key cells, in row order. */
interface KeyedInput {
  readonly keys: readonly unknown[];
}

function buildKeyedChart(name: string, values: readonly KeyedPair[], key: string): FlowChart {
  const { arg, held } = chartKeys(name);
  return flowChart<Record<string, unknown>>(
    'load the key column',
    (scope) => {
      const args = scope.$getArgs<Record<string, KeyedInput>>();
      scope.$setValue(held, args[arg]!);
    },
    'load',
  )
    .addFunction(
      'join the values on the key',
      (scope) => {
        const input = scope.$getValue(held) as KeyedInput;
        const { cells, join } = joinByKey(input.keys, values);
        scope.$setValue(name, cells);
        scope.$setValue(joinedKey(name), { key, ...join } satisfies KeyedJoin);
      },
      'join',
    )
    .build();
}

/** The scope key the counts ride under — derived from the column's name, so it can never be the column. */
function joinedKey(name: string): string {
  return `${name} joined`;
}

/**
 * A keyed column as an analysis: `produces: 'columns'`, run over the whole
 * table, landing ONE column at the act's own slot, with the join's counts on
 * its output.
 */
export function keyedColumnAnalysis(opts: KeyedColumnOptions): AnalysisModule<readonly DataRow[], KeyedColumnOutput> {
  const { name, values, key } = opts;
  const table = opts.table ?? 'data';
  // ONE judge for the pairs, here as well as at the record door: a module built by hand meets it too
  const problem = judgeKeyedValues(values);
  if (problem !== undefined) throw new Error(`keyed column "${name}": values ${problem}`);
  const type = OUTPUT_TYPE[typeOf(values)];
  const inputs: InputBinding[] = key === undefined ? [] : [{ column: key, role: 'identifier' }];
  return defineAnalysis<readonly DataRow[], KeyedColumnOutput>({
    id: opts.id ?? `keyed:${table}:${name}`,
    kind: 'transform',
    produces: 'columns',
    inputs,
    // the derive record's twin: a refusal about it is the derive taxonomy's, so an agent can tell a record it can repair from a source it cannot reach
    refusalTaxonomy: 'derive',
    judgeTable: (readTable, columns) => {
      // the key is the declared table's: an act that reads another table would join on a name that is not its key
      if (opts.table !== undefined && readTable !== opts.table) return [`values by key were declared for table "${opts.table}", and this act reads table "${readTable}" — they join only the table they were declared for`];
      if (key === undefined) return [noKeyRefusal(readTable)];
      if (!columns.some((column) => column.name === key)) return [`values by key are joined on "${key}", the key table "${readTable}" declares, and the table does not have it — ${columnsHave(columns)}`];
      return [];
    },
    build: () => {
      // WHY here as well as in the judge: a replay re-performs without judging, and a key it does not have joins nothing
      if (key === undefined) throw new Error(noKeyRefusal(table));
      return buildKeyedChart(name, values, key);
    },
    // ONE walk of the table, reading only the key — through the reading law, so a key named `constructor` is read only where a row owns it
    toRunInput: (rows) => {
      const read = cellReader(key!);
      return { [chartKeys(name).arg]: { keys: rows.map((row) => read(row)) } satisfies KeyedInput };
    },
    readOutput: ({ snapshot }) => ({
      ok: true,
      output: { as: 'columns', table, columns: { [name]: { type } }, join: snapshot.sharedState[joinedKey(name)] as KeyedJoin },
    }),
  });
}
