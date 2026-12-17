import type { Row } from '../../data/types.js';
import { cellOf, nameRecord } from '../../data/rowRecord.js';

// ─────────────────────────────────────────────────────────────────────────────
// The vocabulary — data before code.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One tie between the written table and the related one, as this file needs it:
 * which column over here names a row over there, and which key it names it BY.
 *
 * A relation says the same thing, but a `RelationEdge` is `../../def`'s type and
 * L3 never imports L4. The def layer translates one into the other — which is
 * also why this stays a general door: a caller with no dashboard at all can
 * write the join down by hand.
 */
export interface BringOverJoin {
  /** The column on the written table holding the other table's key. */
  readonly column: string;
  /** The related table's key column that value is looked up in. */
  readonly key: string;
}

/** How many rows a join could follow, and how many it could not — `../../data/fold.ts`'s own shape. */
export interface BringOverCounts {
  readonly total: number;
  readonly counted: number;
  readonly skipped: number;
}

/** What one fold produced: the columns, and what it had to skip to produce them. */
export interface BroughtColumns {
  /** Produced name → one cell per row of the written table, in row order; `null` where the endpoint was not found. */
  readonly values: Readonly<Record<string, readonly unknown[]>>;
  /** Join column → what the fold saw. Never absent for a declared join, even when every row missed. */
  readonly counts: Readonly<Record<string, BringOverCounts>>;
}

/** Everything one fold works over. Plain data — it is committed, and a commit is frozen. */
export interface BringOverWork {
  /** The declared joins, in declaration order. */
  readonly joins: readonly BringOverJoin[];
  /** The columns fetched from the related table, in order. */
  readonly columns: readonly string[];
  /** The written table's rows, narrowed to the join columns. */
  readonly rows: readonly Row[];
  /** The related table's rows, narrowed to the key columns and the fetched ones. */
  readonly related: readonly Row[];
}

/** Thrown when columns cannot honestly be brought over. The message is the sentence. */
export class BringOverError extends Error {
  constructor(problem: string) {
    super(problem);
    this.name = 'BringOverError';
  }
}

/** The one spelling of a brought column — `source` + `x` is `source_x`. Every reader of these names goes through here. */
export function broughtColumnName(join: string, column: string): string {
  return `${join}_${column}`;
}

/** Every name one plan produces, in join-then-column order — the order the chart writes them in and `materialized` reports them in. */
export function broughtColumnNames(joins: readonly BringOverJoin[], columns: readonly string[]): string[] {
  return joins.flatMap((join) => columns.map((column) => broughtColumnName(join.column, column)));
}

// ─────────────────────────────────────────────────────────────────────────────
// The fold — the whole computation, and the only place a cell is copied.
// ─────────────────────────────────────────────────────────────────────────────

/** A cell as a lookup key: absent and null name no row, and no other value is coerced into naming one. */
export function keyOf(cell: unknown): string | undefined {
  return cell === null || cell === undefined ? undefined : String(cell);
}

/**
 * The related table, once, as one index per DISTINCT key column: key → the
 * fetched cells in `columns` order.
 *
 * FIRST ROW WINS on a repeated key, the rule `adjacencyOf` already follows.
 * That rule is a tie-break and never a permission: a declared act cannot reach
 * here with a repeated key, because {@link refuseNotUnique} stops it at the
 * door with a sentence. This fold stays total for a caller who assembled the
 * work by hand.
 */
function indexOf(related: readonly Row[], joins: readonly BringOverJoin[], columns: readonly string[]): Map<string, Map<string, readonly unknown[]>> {
  const byKey = new Map<string, Map<string, readonly unknown[]>>();
  for (const join of joins) {
    if (byKey.has(join.key)) continue;
    const index = new Map<string, readonly unknown[]>();
    for (const row of related) {
      const key = keyOf(cellOf(row, join.key));
      if (key === undefined || index.has(key)) continue;
      index.set(
        key,
        columns.map((column) => cellOf(row, column) ?? null),
      );
    }
    byKey.set(join.key, index);
  }
  return byKey;
}

/**
 * Bring the fetched columns over, one column per join × fetched pair.
 *
 * Pure and total: it never throws, and a row it cannot follow gets `null` and a
 * tick on the skipped counter. The refusals live at the doors above, where a
 * sentence can still stop the act.
 */
export function bringOverColumns(work: BringOverWork): BroughtColumns {
  const { joins, columns, rows, related } = work;
  const indexes = indexOf(related, joins, columns);
  const values = nameRecord<unknown[]>();
  const counts = nameRecord<BringOverCounts>();
  for (const join of joins) {
    const index = indexes.get(join.key)!;
    const names = columns.map((column) => broughtColumnName(join.column, column));
    const lanes: unknown[][] = names.map((name) => {
      const lane: unknown[] = [];
      values[name] = lane;
      return lane;
    });
    let counted = 0;
    for (const row of rows) {
      const key = keyOf(cellOf(row, join.column));
      const found = key === undefined ? undefined : index.get(key);
      if (found === undefined) {
        for (const lane of lanes) lane.push(null);
        continue;
      }
      counted += 1;
      found.forEach((cell, i) => lanes[i]!.push(cell));
    }
    counts[join.column] = { total: rows.length, counted, skipped: rows.length - counted };
  }
  return { values, counts };
}
