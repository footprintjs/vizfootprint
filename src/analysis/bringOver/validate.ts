import { type BringOverJoin, keyOf, BringOverError } from './columns.js';
import type { ColumnInfo, Row } from '../../data/types.js';
import { cellOf } from '../../data/rowRecord.js';

// ─────────────────────────────────────────────────────────────────────────────
// The doors — every refusal, in the house voice.
// ─────────────────────────────────────────────────────────────────────────────

/** A list of names as a reader would say it. Empty is said as such, never as an empty gap in a sentence. */
function listOf(names: readonly string[]): string {
  return names.length === 0 ? 'none' : names.join(', ');
}

/** The act was asked to run over another table than the one it writes. Every act that joins its own table to a second one says it in these words. */
export const wrongTableProblem = (id: string, written: string, readTable: string): string =>
  `analysis "${id}" writes onto table "${written}", but this act reads table "${readTable}" — declare it on "${written}"`;

/** No relation points from `from` at `to`, so there is nothing to join them by. `does` is what the act would have done. */
export const noRelationProblem = (id: string, does: string, from: string, to: string): string =>
  `analysis "${id}" ${does}, but no declared relation points from "${from}" at "${to}" — declare the relation first`;

/** The relation names a column its table does not hold. */
export const noJoinColumnProblem = (id: string, column: string, table: string, held: readonly string[]): string =>
  `analysis "${id}" follows column "${column}", which table "${table}" does not have — the columns are ${listOf(held)}`;

/**
 * Judge a bringOver act against the table it is about to write, before a row
 * moves — the `judgeTable` hook `formulaAnalysis` established. Three things can
 * be wrong, and all three are visible from the declaration and this table's own
 * columns:
 *
 *  · the act was declared on a DIFFERENT table than the one it writes;
 *  · no declared relation points from here at the related table (the joins are
 *    empty, which is the def layer saying it found none);
 *  · a join column is not one this table holds.
 *
 * TWO THINGS ARE DELIBERATELY NOT JUDGED HERE. A produced name landing on a
 * DECLARED source column is the session's own law and the session's own
 * sentence (`writeColumns`, "a computed column may not take a source column's
 * name") — and it is the only judge that can tell a declared column from one an
 * earlier act derived, which is what lets this analysis be re-run over its own
 * output. And the related table's columns are not visible to any hook this
 * library has, so "that table has no `x`" is judged at run time, below.
 */
export function bringOverProblems(
  id: string,
  written: string,
  from: string,
  joins: readonly BringOverJoin[],
  columns: readonly string[],
  readTable: string,
  tableColumns: readonly ColumnInfo[],
): string[] {
  const problems: string[] = [];
  if (readTable !== written) {
    problems.push(wrongTableProblem(id, written, readTable));
    // WHY stop: every sentence below quotes THIS table's columns, and quoting
    // the wrong table's columns at someone would send them to fix the wrong thing.
    return problems;
  }
  const held = new Set(tableColumns.map((c) => c.name));
  if (joins.length === 0) {
    problems.push(noRelationProblem(id, `brings ${listOf(columns)} over from "${from}"`, written, from));
    return problems;
  }
  for (const join of joins) {
    if (!held.has(join.column)) {
      problems.push(noJoinColumnProblem(id, join.column, written, [...held]));
    }
  }
  return problems;
}

/**
 * The first key value that names more than one row of the related table, and
 * how many it names. Insertion order, so the sentence quotes the same value on
 * every run over the same rows.
 */
function repeatedIn(related: readonly Row[], key: string): { readonly value: string; readonly rows: number } | null {
  const seen = new Map<string, number>();
  for (const row of related) {
    const at = keyOf(cellOf(row, key));
    if (at === undefined) continue;
    seen.set(at, (seen.get(at) ?? 0) + 1);
  }
  for (const [value, rows] of seen) if (rows > 1) return { value, rows };
  return null;
}

/**
 * THE NOT-UNIQUE REFUSAL: the key this follows names two rows over there.
 *
 * A lookup across a relation is only an answer if the key is an IDENTITY. When
 * it names two rows, every value carried back is whichever one the engine
 * happened to return first — a number that is right by accident on one backend
 * and wrong on the next, with nothing on screen to say so. Weave warned about
 * it; here it is refused, in a sentence quoting the value that names two rows.
 *
 * It is refused HERE and not at declaration because the related table's rows
 * are what say it, and nothing between the def and this point can see them —
 * the same reason {@link refuseMissingColumns} lives beside it. It is still
 * before the chart runs and therefore before the commit, so the act does not
 * happen.
 *
 * WHY an UNKEYED row is not refused with it: a related row whose key is absent
 * names no identity and so can be found by none. It is honestly unreachable
 * rather than ambiguous, and the counters already report every row of the
 * written table that reached nothing.
 */
export function refuseNotUnique(id: string, from: string, joins: readonly BringOverJoin[], related: readonly Row[]): void {
  for (const key of new Set(joins.map((join) => join.key))) {
    const repeated = repeatedIn(related, key);
    if (repeated === null) continue;
    throw new BringOverError(
      `analysis "${id}" brings columns over from "${from}" by its key "${key}", which is not unique — "${repeated.value}" names ${String(repeated.rows)} rows there; ` +
        `a key that names two rows names neither, so bring the columns over from a table that holds one row per "${key}"`,
    );
  }
}

/**
 * The run-time refusal: the related table has rows, and not one of them carries
 * a column this was told to fetch.
 *
 * WHY a throw and not a gap: nothing between the door and here can see the
 * related table's columns, and the two honest alternatives are worse. Landing a
 * column of nulls would say "every endpoint missed" about a column that was
 * never there — the silent lie the counters exist to prevent. It is raised
 * before the chart runs and therefore before the commit, so the act does not
 * happen (law 1), exactly like the layout's own cap.
 *
 * An EMPTY related table is not this: it is honest emptiness, and the counters
 * report it as every row skipped.
 */
export function refuseMissingColumns(id: string, from: string, columns: readonly string[], related: readonly Row[]): void {
  if (related.length === 0) return;
  const absent = columns.filter((column) => !related.some((row) => Object.hasOwn(row, column)));
  if (absent.length === 0) return;
  throw new BringOverError(`analysis "${id}" brings ${listOf(absent)} over from "${from}", which has no such column — compute it there first`);
}
