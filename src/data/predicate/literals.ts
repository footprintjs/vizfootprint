import { isPlainDate, timeOf, DATE_READ, gotWhat, isPlainValue } from '../plainValue.js';
import { endIssue, endFault, CELL_SIDE } from '../rangeEnd.js';

/** The JS string Mosaic itself produces for a cleared/inactive clause: `String(null)`. */
export const CLEARED_SQL = 'null';

/**
 * THE ONE VERDICT "this value is NULL to the SQL engine": null, undefined, a
 * number that is not finite (NaN, ±Infinity), a Date that is not a date. It
 * is `literalToSQL`'s own `NULL` arm (below, and Mosaic's `literalToSQL` rule
 * for the same four), and it is what the landing writes as `\N` for a value
 * of the column's own type (`landing.ts` · `numberField` / `instantField`) —
 * so a row holding one of these IS a NULL row once it reaches the database.
 * `membershipOf` asks it for a list's entries and `matchesClause`'s match arm
 * for the row's own value, which is how the memory engine answers an IN-list
 * as the database does (three-valued logic, said at `matchesClause`).
 * EXPORTED so the ui contract tier's compiler asks the same verdict rather
 * than keeping a twin (`ui/src/contract/selection.ts`).
 */
export function isSQLNull(value: unknown): boolean {
  return value == null || (typeof value === 'number' && !Number.isFinite(value)) || (isPlainDate(value) && Number.isNaN(timeOf(value)));
}

/**
 * Replicates `literalToSQL` (`ast/literal.js`, cited in the file header)
 * exactly for the value types this package's clauses actually carry
 * (number/string/boolean/null/Date). Anything else throws — an HONEST
 * failure (never a silently wrong SQL fragment) rather than a fabricated
 * literal for a type this replica does not cover (RegExp / plain-object
 * literals are Mosaic-supported but never appear in a `PredicateClause`
 * here, since L1/L2 only ever carry JSON-serializable commit values).
 * The `NULL` arm is asked FIRST and asked of {@link isSQLNull}, so the
 * membership a list builds and the literal a list renders cannot part.
 */
export function literalToSQL(value: unknown): string {
  if (isSQLNull(value)) return 'NULL';
  switch (typeof value) {
    case 'number':
      return `${value}`;
    case 'string':
      return `'${value.replaceAll(`'`, `''`)}'`;
    case 'boolean':
      return value ? 'TRUE' : 'FALSE';
    default:
      if (isPlainDate(value)) {
        // read through the language's own methods, on a value that carries none of its own
        const ts = timeOf(value);
        const y = DATE_READ.getUTCFullYear.call(value);
        const m = DATE_READ.getUTCMonth.call(value);
        const d = DATE_READ.getUTCDate.call(value);
        return ts === Date.UTC(y, m, d) ? `DATE '${y}-${m + 1}-${d}'` : `epoch_ms(${ts})`;
      }
      throw new TypeError(
        `literalToSQL: unsupported literal type "${Object.prototype.toString.call(value)}" — ` +
          'only number/string/boolean/null/Date are honestly replicated (see predicate.ts header)',
      );
  }
}

/** How one clause value is written into SQL text: {@link literalToSQL} for a descriptor, {@link exactLiteralSQL} for a statement an engine runs. */
export type LiteralWriter = (value: unknown) => string;

/**
 * A LITERAL A SQL ENGINE READS AS THE NUMBER IT WAS WRITTEN FROM. The same as
 * {@link literalToSQL} for everything but a number with a fraction, which is
 * written in exponent form (`1.0733333333333333e+2`).
 *
 * WHY. DuckDB reads plain decimal text as a fixed-point DECIMAL
 * (`typeof(107.33333333333333)` is `DECIMAL(17,14)`), and its conversion of
 * that DECIMAL to the DOUBLE the column holds is not exact. Measured on 5,000
 * doubles: `"v" BETWEEN lit(v) AND lit(v)` found the row holding `v` itself for
 * 4,860 of them. So a filter whose bound IS a value in the data could leave
 * that row out, and the SQL engine disagreed with the memory engine, which
 * compares doubles exactly. Text with an exponent is read as a DOUBLE and
 * round-trips: 5,000 of 5,000, for `BETWEEN`, `>=`, `<=`, `IN` and `=`.
 *
 * A WHOLE NUMBER STAYS PLAIN. DuckDB reads it as an integer type and compares
 * it exactly: a whole-number literal alone puts no cast on an integer column.
 *
 * THE LIMIT. A number with a fraction compared with an integer column makes
 * DuckDB cast the COLUMN to DOUBLE for that comparison (a `BETWEEN 0.5 AND 3`,
 * or an `IN` list that holds one fraction). Up to 2^53 that changes nothing.
 * Past it, two neighbouring BIGINTs become the same double. This library's own
 * landings never hold such a value as a number (a JS number is a double
 * already); a host's own BIGINT table can.
 *
 * `CAST(x AS DOUBLE)` and `x::DOUBLE` do NOT help: the text is read as a
 * DECIMAL first and converted the same inexact way (measured: 4,860 and 4,896).
 *
 * THIS IS NEVER THE RECORDED TEXT. The descriptor a result reports and the
 * byte the log keeps are {@link literalToSQL}'s, which is Mosaic's own plain
 * decimal rule; only the statement handed to an engine is written this way.
 */
export function exactLiteralSQL(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value) && !Number.isInteger(value) ? value.toExponential() : literalToSQL(value);
}

const isPairOf = (value: unknown, each: (v: unknown) => boolean): boolean => Array.isArray(value) && value.length === 2 && value.every(each);

/**
 * THE DOOR RULE for a selection's value, by kind: a sentence naming the first
 * value that is not plain, or `null` when every value the clause compares a
 * column with is one (for a walk: the node it starts from, the node a path runs
 * to, and every id it reached). A session asks it BEFORE the act is judged, so the
 * caller gets a typed refusal that says what to send instead; the renderer's
 * own refusal ({@link mosaicDescriptorSQL}) stays behind it for every other
 * caller of a selection port.
 *
 * Only the VALUES are judged. A body of the wrong outer shape (a match with no
 * list, a cell that is not a pair) is left to the judge that already names it.
 * A cleared selection (`null`) has no value to judge.
 */
export function notOnePlainValue(kind: 'point' | 'interval' | 'match' | 'cell' | 'neighbourhood', value: unknown): string | null {
  if (value === null) return null;
  /** The first entry of a list that fails `ok`, named; `null` when none does or there is no list. */
  const firstNot = (list: unknown, ok: (v: unknown) => boolean): string | null => {
    if (!Array.isArray(list)) return null;
    const at = list.findIndex((v) => !ok(v));
    return at < 0 ? null : gotWhat(list[at]);
  };
  switch (kind) {
    case 'point':
      return isPlainValue(value)
        ? null
        : `a point selects ONE plain value (a string, number, boolean or date) — got ${gotWhat(value)}; send several values as \`values\`, and a range as a filter`;
    case 'interval': {
      if (!Array.isArray(value)) return null;
      const at = value.findIndex((end) => endIssue(end) !== null);
      return at < 0 ? null : `${['the low end', 'the high end'][at] ?? `end ${at + 1}`} of the range: ${endFault(value[at])}`;
    }
    case 'match': {
      const got = firstNot((value as { values?: unknown } | undefined)?.values, isPlainValue);
      return got === null ? null : `each of the values is one plain value — got ${got}`;
    }
    case 'cell': {
      const got = firstNot(value, (side) => isPlainValue(side) || isPairOf(side, (end) => endIssue(end) === null));
      return got === null ? null : `${CELL_SIDE} — got ${got}`;
    }
    case 'neighbourhood': {
      // the question (the node it starts from, the node a path runs to) and the answer (the walked ids):
      // each is a node's id, and a node's id is one plain value. A key the body does not carry is not judged.
      const body = (typeof value === 'object' ? value : {}) as { seed?: unknown; to?: unknown; ids?: unknown };
      if (body.seed !== undefined && !isPlainValue(body.seed)) return `a walk starts from ONE plain value naming a node — got ${gotWhat(body.seed)}`;
      if (body.to !== undefined && !isPlainValue(body.to)) return `a path runs to ONE plain value naming a node — got ${gotWhat(body.to)}`;
      const got = firstNot(body.ids, isPlainValue);
      return got === null ? null : `a node's id is one plain value, and the walk reached one that is not — got ${got}; a column holding lists or records cannot be an endpoint`;
    }
  }
}

/**
 * Double-quoted identifier, escaping an embedded `"` by doubling it (standard
 * SQL quoting). EXPORTED because `sqlWindow` quotes the same names around the
 * same fragment — one quoting rule for the whole statement, never two.
 */
export function quoteIdent(field: string): string {
  return `"${field.replaceAll('"', '""')}"`;
}
