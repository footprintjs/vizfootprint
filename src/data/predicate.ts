/**
 * predicate — pure, engine-independent clause resolution. TWO renderers with
 * two jobs, and neither may drift toward the other:
 *   - `mosaicDescriptorSQL` (the last section) is the ENGINE's byte — the
 *     exact text the real Mosaic factories produce, oddities kept (a half-open
 *     pair as `BETWEEN 150 AND NULL`, a string bound as a double-quoted column
 *     reference). It is what a selection port mints and what
 *     `CommitRecord.predicateSQL` persists.
 *   - `resolvePredicateSQL` is the HONEST, executable SQL the data engines
 *     run, and deliberately diverges on exactly those two shapes (the comment
 *     on `resolveIntervalSQL`).
 * Both replicate Mosaic's literal formatting, verified empirically against
 * the installed package (`@uwdata/mosaic-core@0.28.1`, which re-exports
 * `@uwdata/mosaic-sql`'s literal/operator AST toString()):
 *
 *   node -e "const c=require('@uwdata/mosaic-core');
 *     console.log(String(c.clausePoint('category','Data',{source:{}}).predicate))"
 *   → ("category" IN ('Data'))
 *   node -e "...clausePoint('x', null, {source:{}})..."  → ("x" IS NULL)
 *   node -e "...clauseInterval('amount',[10,20],{source:{}})..." → ("amount" BETWEEN 10 AND 20)
 *
 * Source of the exact literal-formatting rules being replicated:
 *   `node_modules/@uwdata/mosaic-sql/dist/src/ast/literal.js` `literalToSQL`
 *   (number/NaN→NULL, string-quote-doubling, boolean TRUE/FALSE, null→NULL,
 *   Date→`DATE '…'`/`epoch_ms(…)`, RegExp→its `.source`, else string coercion).
 * Source of the point null-safety split being replicated (single-value case
 * only — L1/L2 only ever carry ONE value per point clause):
 *   `node_modules/@uwdata/mosaic-sql/dist/src/functions/operators.js:245-251`
 *   `isInDistinct` — filters null literals out of the IN-list; when that
 *   leaves zero nodes but the caller supplied one value, it falls back to
 *   `isNull(field)` instead of `field IN ()`.
 * Source of the point/interval "no predicate" (clause cleared) split:
 *   `node_modules/@uwdata/mosaic-core/dist/src/SelectionClause.js:14-24,70-82`
 *   `clausePoint`/`clauseInterval` — `value === undefined` (point) /
 *   `value == null` (interval) produce a `null` predicate node, not a SQL
 *   fragment; `CommitRecord.predicateSQL` then literally reads `String(null)`
 *   (`"null"`) at the L1 boundary (`src/log/log.ts`, `commit()`'s
 *   `String(clause.predicateSQL)`). This module mirrors
 *   that exact string so a `DataProvider`'s `sql` field stays byte-identical
 *   to what L1 already recorded for the same commit.
 *
 * This module is deliberately dependency-free (no `@uwdata/mosaic-sql`
 * import) — the memory engine (D24: "the always-on, zero-heavy-dep engine")
 * must not need it installed. The two full engines (wasm/server) may reuse
 * the real library later; this replica exists so engine choice never changes
 * the resolved SQL text (the D24 invariant), even before those engines ship.
 */

import type { CellClause, CellSide, IntervalClause, MatchClause, NeighbourhoodClause, PointClause, PredicateClause, Row } from './types.js';
// the ONE display spelling of a neighbourhood's joint field — quoted in this module's refusals, never parsed
import { neighbourhoodFieldLabel } from './types.js';
// the ONE owner of "an array side is an interval" — the same lift the wire translation exports
import { cellSideClause } from './clauseFromWire.js';
import { cellReader } from './rowRecord.js';
// the ONE reader of a range end — kept, left out, or absent
import { CELL_SIDE, endFault, endIssue, holdsExclusiveEnd, instantOfValue, readEnd, readStoredRange, textOrder, type ComparedEnd, type StoredRange } from './rangeEnd.js';
// the library's one reader of a date string, and the one pattern its SQL twin is written with
import { DATE_READ, gotWhat, isPlainDate, isPlainValue, timeOf } from './plainValue.js';
import { compareInstants, ISO_INSTANT_PATTERN, microsecondsOf, nanosecondsOf, type Instant } from '../derive/dates.js';

/** The JS string Mosaic itself produces for a cleared/inactive clause: `String(null)`. */
const CLEARED_SQL = 'null';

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
type LiteralWriter = (value: unknown) => string;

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

function resolvePointSQL(clause: PointClause, write: LiteralWriter): string {
  if (clause.value === undefined) return CLEARED_SQL; // clausePoint: value===undefined -> no predicate
  if (clause.value === null) return `(${quoteIdent(clause.field)} IS NULL)`; // isInDistinct null-safety fallback
  return `(${quoteIdent(clause.field)} IN (${write(clause.value)}))`;
}

/**
 * TWO documented divergences from the byte-parity contract in the file header:
 *
 * 1. DATE interval bounds (a documented ISO 8601 string or a `Date`) render
 *    as the MOMENT each one is, compared with the moment each cell is
 *    (`momentRangeSQL`, read by the column's own type and at its own
 *    precision; `./rangeEnd.ts` · `readStoredRange` says what a stored range
 *    reads as), while
 *    real Mosaic's `isBetween` (operators.js:219-221) maps extents through
 *    `asNode` (ast.js:16-17: `isString(value) ? column(value) :
 *    asLiteral(value)`) and so renders a string extent as a quoted COLUMN
 *    IDENTIFIER — a reference to a nonexistent column (Mosaic's interval
 *    extents are meant to be numbers/Dates; strings fall outside its input
 *    domain). Replicating that would fabricate non-executable SQL, so this
 *    seam stays honest instead (pinned in predicate.test.ts against the real
 *    factory's output). It used to render the string as a LITERAL and compare
 *    TEXT, which is chronological only for one uniform spelling; a stored
 *    range of strings that are not all moments still compares text
 *    (`textSQL`), as it was written.
 *
 * 2. HALF-OPEN bounds (one side `null`) have no Mosaic analog at all — a real
 *    `clauseInterval` only ever builds `BETWEEN`. This is this layer's own
 *    extension (see `IntervalBounds` in types.ts, mirroring the `'match'`
 *    clause precedent below): a `null` bound renders as a one-sided `>=`/`<=`
 *    comparison instead of `BETWEEN`, honest SQL for a shape Mosaic cannot
 *    express.
 */
function resolveIntervalSQL(clause: IntervalClause, write: LiteralWriter): string {
  if (clause.value === null) return CLEARED_SQL; // clauseInterval: value==null -> no predicate
  const field = quoteIdent(clause.field);
  // the stored range as it reads (`./rangeEnd.ts` · `readStoredRange`), the reading the memory engine asks too
  const read = readStoredRange(clause.value);
  if (read.reads === 'every') return '(TRUE)';
  if (read.reads === 'nothing' || read.reads === 'malformed') return '(FALSE)';
  if (read.reads === 'instant') return momentRangeSQL(field, read);
  if (read.reads === 'text') return comparedSQL(textSQL(field), read, write);
  // an end that leaves its value out: the comparisons Mosaic's own `and(gte|gt, lte|lt)` renders
  if (holdsExclusiveEnd(clause.value)) return comparedEndsSQL(field, clause.value, write);
  const [lo, hi] = clause.value;
  if (lo === null) return `(${field} <= ${write(hi)})`;
  if (hi === null) return `(${field} >= ${write(lo)})`;
  return `(${field} BETWEEN ${write(lo)} AND ${write(hi)})`;
}

/**
 * A RANGE OF MOMENTS, in SQL: each cell against each end, AT THE PRECISION THE
 * COLUMN HOLDS. An end is a whole number of microseconds (its spelling holds
 * six fraction digits at most), and so is every cell but one kind: a
 * `TIMESTAMP_NS` cell holds nanoseconds. Counted in microseconds it lost the
 * digits below one, toward 1970, and landed on the wrong side of an end it
 * was within a microsecond of (measured on DuckDB 1.5.1, ends at 1970-01-01:
 * `[end, end]` kept the cells 1 ns before, at and 1 ns after it;
 * `[null, { exclusive: end }]` left out the cell 1 ns before it). So that one
 * column type is compared in its own unit — `epoch_ns` against the end in
 * nanoseconds ({@link nanosecondsOf}) — and every other in microseconds
 * ({@link instantSQL}). No cell is kept or left out against its true moment.
 *
 * The column's type decides (`typeof`, one answer per column), so only the
 * arm of that type runs: the other one's cast is never asked of a cell it
 * could fail on (measured: `TRY_CAST` of a `TIMESTAMP` in year 9999 to
 * `TIMESTAMP_NS` throws when it runs, and inside the arm not taken it does
 * not run). An end past what 64 bits of nanoseconds hold (before 1677, after
 * 2262) is a wider integer literal, which the engine compares exactly.
 *
 * AN INFINITE CELL IS NO MOMENT, on this arm as on every other. DuckDB holds
 * `infinity` and `-infinity` in a `TIMESTAMP_NS` as the two ends of its 64
 * bits, and `epoch_ns` hands those numbers back (measured: 9223372036854775807
 * and -9223372036854775807), where `epoch_us` of an infinite `TIMESTAMP` is
 * NULL. Compared as numbers they stood inside every range open on their side.
 * So the cell is asked `isfinite` first and reads NULL when it is not: no
 * range keeps it, whatever the column's type.
 */
function momentRangeSQL(field: string, range: { readonly lo: ComparedEnd<Instant> | null; readonly hi: ComparedEnd<Instant> | null }): string {
  const cell = `TRY_CAST(${field} AS TIMESTAMP_NS)`;
  const nanoseconds = comparedSQL(`(CASE WHEN isfinite(${cell}) THEN epoch_ns(${cell}) END)`, range, nanosecondsOf);
  return `(CASE typeof(${field}) WHEN 'TIMESTAMP_NS' THEN ${nanoseconds} ELSE ${comparedSQL(instantSQL(field), range, microsecondsOf)} END)`;
}

/**
 * A CELL AS THE MOMENT IT IS, in SQL — the twin of `./rangeEnd.ts` ·
 * `instantOfValue`, which the memory engine asks per row: whole microseconds
 * since 1970-01-01 UTC, or NULL for a cell that is not a moment. Decided by
 * the COLUMN'S OWN TYPE (`typeof`, one answer per column), each arm a
 * `TRY_CAST` so the statement binds whatever the column holds:
 *
 * - a native moment is its own moment, never taken through text: `DATE`
 *   (the start of its day), `TIMESTAMP` at the precisions a microsecond holds
 *   whole (`_S`, `_MS`, µs) as that clock time in UTC, `TIMESTAMP WITH TIME
 *   ZONE` as the instant it holds, whatever the connection's zone. `infinity`
 *   and `-infinity` read NULL: `epoch_us` answers NULL for them (measured on
 *   each of these types). A `TIMESTAMP_NS` column is not read here: a
 *   microsecond does not hold it, so {@link momentRangeSQL} compares it in
 *   nanoseconds, and guards its infinite cells itself (`epoch_ns` does not).
 * - text is read by the documented spellings (`ISO_INSTANT_PATTERN`, the SAME
 *   pattern string, which DuckDB's RE2 and JavaScript read alike). The zone is
 *   applied here and not by the cast: DuckDB's TIMESTAMP cast drops an offset
 *   (measured: `'…T23:00:00-05:00'` casts to 23:00), so the offset is cut
 *   off, the clock time cast, and the offset subtracted. A date alone is the
 *   start of its day; a time with no zone is that clock time in UTC.
 *   `TRY_CAST` answers NULL for a day its month does not have, as the memory
 *   reader answers `null`.
 * - any other column (numbers, booleans, lists) holds no moment: NULL.
 */
function instantSQL(field: string): string {
  const text = `CAST(${field} AS VARCHAR)`;
  const offset = `(CASE WHEN regexp_full_match(${text}, '.*[+-][0-9]{2}:[0-9]{2}') THEN (CASE WHEN substr(${text}, -6, 1) = '-' THEN -1 ELSE 1 END) * (CAST(substr(${text}, -5, 2) AS BIGINT) * 60 + CAST(substr(${text}, -2, 2) AS BIGINT)) * 60000000 ELSE 0 END)`;
  const fromText = `(CASE WHEN regexp_full_match(${text}, '${ISO_INSTANT_PATTERN}') THEN epoch_us(TRY_CAST(regexp_replace(${text}, '(Z|[+-][0-9]{2}:[0-9]{2})$', '') AS TIMESTAMP)) - ${offset} END)`;
  return `(CASE typeof(${field}) WHEN 'VARCHAR' THEN ${fromText} WHEN 'TIMESTAMP WITH TIME ZONE' THEN epoch_us(TRY_CAST(${field} AS TIMESTAMPTZ)) WHEN 'DATE' THEN epoch_us(TRY_CAST(${field} AS TIMESTAMP)) WHEN 'TIMESTAMP' THEN epoch_us(TRY_CAST(${field} AS TIMESTAMP)) WHEN 'TIMESTAMP_S' THEN epoch_us(TRY_CAST(${field} AS TIMESTAMP)) WHEN 'TIMESTAMP_MS' THEN epoch_us(TRY_CAST(${field} AS TIMESTAMP)) END)`;
}

/**
 * A CELL AS TEXT, for a stored range of text (`./rangeEnd.ts` ·
 * `readStoredRange`, ranges recorded before the rule for two ends): a text
 * column's own text, NULL for any other column, as the memory engine keeps
 * only string cells. Both compare text the way every earlier version did;
 * DuckDB orders VARCHAR by bytes and JavaScript by UTF-16 units, which agree
 * below U+E000 and for every ASCII range.
 */
function textSQL(field: string): string {
  return `(CASE WHEN typeof(${field}) = 'VARCHAR' THEN CAST(${field} AS VARCHAR) END)`;
}

/** A stored range of moments or of text: the cell against each end — `BETWEEN` for two kept ends, one comparison per end otherwise. */
function comparedSQL<T>(at: string, range: { readonly lo: ComparedEnd<T> | null; readonly hi: ComparedEnd<T> | null }, write: (bound: T) => string): string {
  const { lo, hi } = range;
  if (lo !== null && hi !== null && !lo.exclusive && !hi.exclusive) return `(${at} BETWEEN ${write(lo.at)} AND ${write(hi.at)})`;
  const arms = [
    ...(lo === null ? [] : [`(${at} ${lo.exclusive ? '>' : '>='} ${write(lo.at)})`]),
    ...(hi === null ? [] : [`(${at} ${hi.exclusive ? '<' : '<='} ${write(hi.at)})`]),
  ];
  return arms.length === 1 ? arms[0]! : `(${arms.join(' AND ')})`;
}

/**
 * A range WITH an end that leaves its value out, as one comparison per present
 * end — kept `>=`/`<=`, left out `>`/`<` — joined the way mosaic-sql's own
 * `and` joins them (`(("v" >= 20) AND ("v" < 30))`, measured on
 * `@uwdata/mosaic-sql@0.28.1`), one alone unwrapped (`("v" > 150)`). A string
 * end is a LITERAL here, never a column. The log's descriptor and the honest
 * SQL render these pairs alike ({@link mosaicDescriptorSQL}), so only a pair
 * without a marker keeps the two documented divergences above.
 */
function comparedEndsSQL(field: string, bounds: readonly unknown[], write: LiteralWriter): string {
  const lo = readEnd(bounds[0]);
  const hi = readEnd(bounds[1]);
  const arms = [
    ...(lo === null ? [] : [`(${field} ${lo.exclusive ? '>' : '>='} ${write(lo.value)})`]),
    ...(hi === null ? [] : [`(${field} ${hi.exclusive ? '<' : '<='} ${write(hi.value)})`]),
  ];
  return arms.length === 1 ? arms[0]! : `(${arms.join(' AND ')})`;
}

/**
 * `'match'` is this layer's own trivial addition (see types.ts header) — an
 * empty `values` list is a real, always-false predicate (`FALSE`), not the
 * "cleared" state (that is `clause === null` at the `evaluate()` level).
 */
function resolveMatchSQL(clause: MatchClause, write: LiteralWriter): string {
  if (clause.values.length === 0) return clause.exclude === true ? '(TRUE)' : '(FALSE)';
  const op = clause.exclude === true ? 'NOT IN' : 'IN';
  return `(${quoteIdent(clause.field)} ${op} (${clause.values.map(write).join(', ')}))`;
}

/*
 * A cell side is lifted into the clause the existing arms already handle by
 * `cellSideClause` (imported above, `clauseFromWire.ts`): an array side is an
 * interval, anything else is a point — so the D30 cell reuses the exact
 * numeric/string interval discipline, half-open included, and the point
 * three-way split. A side is never `undefined` (per the type), so the point
 * arm's cleared-by-undefined branch is out of reach for a cell by
 * construction. It lives beside the wire translation because that is the same
 * rule: which of the two shapes a side IS.
 */

/** Render ONE cell side by delegating to the existing point/interval arms. */
function resolveCellSideSQL(field: string, side: CellSide, write: LiteralWriter): string {
  const clause = cellSideClause(field, side);
  return clause.kind === 'interval' ? resolveIntervalSQL(clause, write) : resolvePointSQL(clause, write);
}

/**
 * The compound cell descriptor (D30): the AND of both sides, wrapped once —
 * byte-identical to what the log's own descriptor produces for the same
 * commit (real Mosaic `and(px, py)` renders `(("price" BETWEEN 100 AND 150)
 * AND ("category" IN ('Formal')))` — verified against the installed package,
 * pinned in predicate.test.ts). Half-open/string-extent sides diverge from
 * the log's descriptor exactly as plain intervals already do (the TWO
 * documented divergences above) — this stays the one honest SQL.
 */
function resolveCellSQL(clause: CellClause, write: LiteralWriter): string {
  if (clause.value === null) return CLEARED_SQL; // whole cell cleared -> no predicate
  const [vx, vy] = clause.value;
  return `(${resolveCellSideSQL(clause.fields[0], vx, write)} AND ${resolveCellSideSQL(clause.fields[1], vy, write)})`;
}

/**
 * The NEIGHBOURHOOD (packet 5): the AND of two IN-lists over one id set — a
 * row is kept when BOTH endpoint columns name a node in the set, which is the
 * INDUCED ego subgraph the chart draws for the same gesture. "Either endpoint"
 * would also keep a neighbour's tie to a stranger outside the recorded set.
 *
 * The id list is rendered ONCE and read twice: the two arms test the same set,
 * so a second render would only be a second chance to disagree with the first.
 * An empty set is a real always-false predicate (`(FALSE)`) — the exact rule
 * an empty keep-list follows above, and never "everything".
 */
function resolveNeighbourhoodSQL(clause: NeighbourhoodClause, write: LiteralWriter): string {
  if (clause.ids.length === 0) return '(FALSE)';
  const ids = clause.ids.map(write).join(', ');
  const [source, target] = clause.fields;
  return `((${quoteIdent(source)} IN (${ids})) AND (${quoteIdent(target)} IN (${ids})))`;
}

/**
 * Resolve a clause to its predicate SQL text. `clause === null` means "no
 * filter" at the `evaluate()` level (distinct from a point/interval clause
 * whose OWN value clears it) and resolves to the same `"null"` descriptor
 * Mosaic's own cleared clauses produce, for one consistent "no predicate"
 * spelling across both routes.
 */
export function resolvePredicateSQL(clause: PredicateClause | readonly PredicateClause[] | null): string {
  return renderPredicateSQL(clause, literalToSQL);
}

/**
 * THE SAME PREDICATE AS A STATEMENT AN ENGINE RUNS: clause for clause the text
 * {@link resolvePredicateSQL} renders, with every number written so the engine
 * reads the number it was written from ({@link exactLiteralSQL}). The two differ
 * only where a bound has a fraction.
 *
 * ONE RENDERER, TWO WRITERS. Both go through `renderPredicateSQL`, so the shape
 * of the predicate (which clauses, which operators, how a list is joined, what
 * is cleared) cannot differ between what is reported and what is run. Only the
 * spelling of a number can.
 */
export function executablePredicateSQL(clause: PredicateClause | readonly PredicateClause[] | null): string {
  return renderPredicateSQL(clause, exactLiteralSQL);
}

function renderPredicateSQL(clause: PredicateClause | readonly PredicateClause[] | null, write: LiteralWriter): string {
  if (clause === null) return CLEARED_SQL;
  if (Array.isArray(clause)) {
    // a list is its AND, each side parenthesised; an empty list is no filter — the same descriptor every engine renders
    // a cleared clause in a list is no conjunct (it keeps every row), never `AND (null)`
    const parts = (clause as readonly PredicateClause[]).map((c) => renderPredicateSQL(c, write)).filter((p) => p !== CLEARED_SQL);
    return parts.length === 0 ? CLEARED_SQL : parts.length === 1 ? parts[0]! : parts.map((p) => `(${p})`).join(' AND ');
  }
  const one = clause as PredicateClause;
  switch (one.kind) {
    case 'point':
      return resolvePointSQL(one, write);
    case 'interval':
      return resolveIntervalSQL(one, write);
    case 'match':
      return resolveMatchSQL(one, write);
    case 'cell':
      return resolveCellSQL(one, write);
    case 'neighbourhood':
      return resolveNeighbourhoodSQL(one, write);
  }
}

/** True when a resolved SQL string denotes "no filter" (either route to CLEARED_SQL, or a literal FALSE guard is NOT this). */
export function isClearedSQL(sql: string): boolean {
  return sql === CLEARED_SQL;
}

// ── mosaicDescriptorSQL — the byte the ENGINE's own rules render ────────────
//
// `resolvePredicateSQL` above is the honest SQL and deliberately diverges from
// Mosaic on two shapes (the comment on `resolveIntervalSQL`). This section
// deliberately does NOT: it renders the SAME string real Mosaic renders for
// every kind × shape a `CauseClauseSpec` carries, measured on
// `@uwdata/mosaic-core@0.28.1` and pinned in predicate.test.ts against the real
// factories. WHY two renderers: `CommitRecord.predicateSQL` is the one
// persisted engine-derived byte, and a log written by the built-in selection
// port and by the Mosaic adapter must be byte-identical — so the built-in
// renders Mosaic's rules, oddities included: a half-open pair as
// `BETWEEN 150 AND NULL`, a string bound as a double-quoted COLUMN reference
// (`asNode`, ast.js:16-17: `isString(value) ? column(value) : asLiteral(value)`),
// a cleared clause as `String(null)`.

/**
 * A plain record whose string coercion is the language's own: `{}`-shaped,
 * nothing on it or above it that answers `toString`, `valueOf` or
 * `Symbol.toPrimitive` differently. Its coercion is the constant
 * `[object Object]` whatever it holds, so nothing inside it can reach the byte.
 */
function coercesAsPlainRecord(value: object): boolean {
  const v = value as { toString?: unknown; valueOf?: unknown; [Symbol.toPrimitive]?: unknown; [Symbol.toStringTag]?: unknown };
  return (
    Object.getPrototypeOf(value) === Object.prototype &&
    v.toString === Object.prototype.toString &&
    v.valueOf === Object.prototype.valueOf &&
    v[Symbol.toPrimitive] === undefined &&
    v[Symbol.toStringTag] === undefined
  );
}

/**
 * Mosaic's `literalToSQL` (ast/literal.js) for every value whose rendering is
 * INERT, and a refusal for every value whose rendering would be the value's
 * own text, unquoted.
 *
 * Mosaic's last arm is string coercion (`${value}`). For a plain record that
 * is the constant `[object Object]`, and it is kept: the log has always
 * carried record-valued point commits (an analysis declaration, a chart's act
 * on the `pValue` lane), and the byte Mosaic persisted for them is that
 * constant. A bigint coerces to its digits and is kept too.
 *
 * For anything else the coercion WRITES THE VALUE'S OWN CONTENT INTO THE SQL
 * WITH NO QUOTING: an array is its elements joined by commas (so
 * `["1) OR (1=1"]` is that text), a RegExp its source between quotes nothing
 * escaped, a function its source code, an object with its own `toString`
 * whatever that returns. This renderer used to reproduce all of them. Every
 * one is refused now, with the TypeError a selection port already answers as
 * `unsupported-shape` — and because both ports ask this judge BEFORE they mint
 * a clause, the real engine is never handed the value either.
 */
function mosaicLiteralSQL(value: unknown): string {
  if (typeof value === 'bigint') return `${value}`;
  if (value !== null && typeof value === 'object' && !isPlainDate(value)) {
    if (coercesAsPlainRecord(value)) return '[object Object]';
    throw new TypeError(
      `mosaicDescriptorSQL: a value must be one plain value (a string, number, boolean, null or date) or a plain record — got ${Object.prototype.toString.call(value)}, whose text would be written into the SQL unquoted`,
    );
  }
  if (typeof value === 'symbol' || typeof value === 'function') {
    throw new TypeError(`mosaicDescriptorSQL: a value must be one plain value — got a ${typeof value}`);
  }
  return literalToSQL(value);
}

/** Mosaic's `asNode` over one interval extent: a string is a column reference, anything else a literal. */
function mosaicBoundSQL(bound: unknown): string {
  return typeof bound === 'string' ? quoteIdent(bound) : mosaicLiteralSQL(bound);
}

/** `clausePoint`: `undefined` → no predicate; `null` → the `isInDistinct` IS NULL fallback; anything else → IN (literal). */
function mosaicPointSQL(field: string, value: unknown): string {
  if (value === undefined) return CLEARED_SQL;
  if (value === null) return `(${quoteIdent(field)} IS NULL)`;
  return `(${quoteIdent(field)} IN (${mosaicLiteralSQL(value)}))`;
}

/** `clauseInterval`: `value != null ? isBetween(field, value) : null` — always BETWEEN, both extents through `asNode`. */
function mosaicIntervalSQL(field: string, value: unknown): string {
  if (value == null) return CLEARED_SQL;
  if (!Array.isArray(value) || value.length !== 2) {
    throw new TypeError(
      `mosaicDescriptorSQL: an interval value must be a [lo, hi] pair — "${field}" got ${Object.prototype.toString.call(value)}`,
    );
  }
  // no `clauseInterval` renders an end that leaves its value out: the Mosaic adapter builds the real
  // `and(gte|gt, lte|lt)` over literals for it (`../mosaic/mosaicSelection.ts`), and this is that byte
  if (holdsExclusiveEnd(value)) return comparedEndsSQL(quoteIdent(field), value, mosaicLiteralSQL);
  return `(${quoteIdent(field)} BETWEEN ${mosaicBoundSQL(value[0])} AND ${mosaicBoundSQL(value[1])})`;
}

/**
 * A value INSIDE a compound (a cell side, a match entry) must render a
 * predicate: `undefined` there is a point's "cleared", not a value, and the
 * real builders refuse it rather than landing a half-empty AND/OR.
 */
function concrete(sql: string, field: string, where: string): string {
  if (sql === CLEARED_SQL) {
    throw new TypeError(
      `mosaicDescriptorSQL: a ${where} must be concrete — "${field}" got undefined; clear the WHOLE clause with value: null instead`,
    );
  }
  return sql;
}

/** One cell side through the real factory for its shape: an array side is `clauseInterval`, anything else `clausePoint`. */
function mosaicCellSideSQL(field: string, side: unknown): string {
  return concrete(Array.isArray(side) ? mosaicIntervalSQL(field, side) : mosaicPointSQL(field, side), field, 'cell side');
}

/** The D30 cell: the real `and` of both sides — `((x) AND (y))`; `null` clears the whole cell. */
function mosaicCellSQL(fields: readonly [string, string], value: unknown): string {
  if (value === null) return CLEARED_SQL;
  if (!Array.isArray(value) || value.length !== 2) {
    throw new TypeError(
      `mosaicDescriptorSQL: a cell value must be a [x side, y side] pair — got ${Object.prototype.toString.call(value)}`,
    );
  }
  return `(${mosaicCellSideSQL(fields[0], value[0])} AND ${mosaicCellSideSQL(fields[1], value[1])})`;
}

/**
 * The SET-1 match: every entry through `clausePoint`, the arms through the
 * real `or` (`((a) OR (b))`), the polarity through the real `not`
 * (`(NOT …)`); an empty keep-list is `literal(false)` — `FALSE`, unwrapped.
 */
function mosaicMatchSQL(field: string, value: unknown): string {
  if (value === null) return CLEARED_SQL;
  const body = value as { values?: unknown; exclude?: unknown } | undefined;
  if (typeof body !== 'object' || !Array.isArray(body.values)) {
    throw new TypeError(
      `mosaicDescriptorSQL: a match value must be { values, exclude? } — "${field}" got ${Object.prototype.toString.call(value)}`,
    );
  }
  const arms = body.values.map((v: unknown) => concrete(mosaicPointSQL(field, v), field, 'match value'));
  const inList = arms.length === 0 ? 'FALSE' : arms.length === 1 ? arms[0]! : `(${arms.join(' OR ')})`;
  return body.exclude === true ? `(NOT ${inList})` : inList;
}

/**
 * The neighbourhood as the ENGINE renders it:
 * `and(isIn(column(source), ids.map(literal)), isIn(column(target), ids.map(literal)))`
 * — the call predicate.test.ts pins against the real factories. The real `and`
 * wraps the whole and parenthesises each arm, and the real `isIn` renders
 * `("field" IN (a, b))`, both measured on `@uwdata/mosaic-sql@0.28.1`.
 *
 * WHY every id rides through `literal()`: `isIn` maps its arguments through
 * Mosaic's `asNode`, which reads a bare STRING as a COLUMN reference — an
 * interval's extents keep that oddity (see {@link mosaicBoundSQL}), but a
 * walked id is a VALUE, so it is made a literal before the factory sees it.
 *
 * WHY `isIn` and not the point factory's `isInDistinct` (which the match arm
 * above reaches through `clausePoint`): a neighbourhood's ids are node keys a
 * walk MATERIALIZED, never a value a person typed, so the `IS NULL` fallback
 * is not wanted; a `null` that does reach the list renders as the literal
 * `NULL`, which keeps no row, rather than being quietly rewritten into an
 * `IS NULL` that would keep every row missing an endpoint.
 *
 * The empty-set `FALSE` is THIS layer's rule (the empty match keep-list
 * precedent), not a byte the two-arm chain renders — over an empty list that
 * chain renders `IN ()`.
 */
function mosaicNeighbourhoodSQL(fields: readonly [string, string], value: unknown): string {
  if (value === null) return CLEARED_SQL;
  const body = value as { ids?: unknown } | undefined;
  if (typeof body !== 'object' || !Array.isArray(body.ids)) {
    throw new TypeError(
      `mosaicDescriptorSQL: a neighbourhood value must carry the walked list — "${neighbourhoodFieldLabel(fields)}" got ids: ${Object.prototype.toString.call(body?.ids)} (seed, derivation and hops ride beside it and are not read here)`,
    );
  }
  if (body.ids.length === 0) return 'FALSE';
  const ids = (body.ids as readonly unknown[]).map(mosaicLiteralSQL).join(', ');
  return `((${quoteIdent(fields[0])} IN (${ids})) AND (${quoteIdent(fields[1])} IN (${ids})))`;
}

/**
 * The exact `String(clause.predicate)` real Mosaic renders for a clause of this
 * kind over this value — the byte `CommitRecord.predicateSQL` persists.
 *
 * Values are CLAUSE-tier: a point's `undefined` clears and its `null` is a
 * real IS NULL (the caller applies `pointValueFromWire` first, as every clause
 * builder does); an interval's/cell's/match's `null` clears. A cleared clause
 * renders `String(null)`, the same `"null"` `isClearedSQL` recognises.
 *
 * A shape the real factories would refuse or never see — an undefined cell
 * side or match entry, an interval or cell that is not a pair, a match body
 * without a list, a value string coercion refuses (a Symbol) — THROWS a
 * TypeError rather than fabricating a byte; a selection port catches it once
 * at its door and answers `unsupported-shape`. A plain object is NOT refused:
 * Mosaic coerces it to `[object Object]`, and so does this (see
 * `mosaicLiteralSQL`).
 */
export function mosaicDescriptorSQL(kind: 'cell' | 'neighbourhood', fields: readonly [string, string], value: unknown): string;
export function mosaicDescriptorSQL(kind: 'point' | 'interval' | 'match', field: string, value: unknown): string;
export function mosaicDescriptorSQL(
  kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood',
  field: string | readonly [string, string],
  value: unknown,
): string {
  // the overloads above pair each kind with its field shape; the casts below only restate that pairing
  switch (kind) {
    case 'point':
      return mosaicPointSQL(field as string, value);
    case 'interval':
      return mosaicIntervalSQL(field as string, value);
    case 'match':
      return mosaicMatchSQL(field as string, value);
    case 'cell':
      return mosaicCellSQL(field as readonly [string, string], value);
    case 'neighbourhood':
      return mosaicNeighbourhoodSQL(field as readonly [string, string], value);
  }
}

/**
 * One end's test, decided once: absent tests nothing; kept is "not past it"
 * (`!(v < lo)`, the form every end was tested by before the marker); left out
 * is "strictly inside it" (`v > lo`). `order` places a row's value against the
 * end's: subtraction for numbers, {@link compareInstants} for moments.
 */
function endTest<T>(end: ComparedEnd<T> | null, side: 'low' | 'high', order: (v: T, bound: T) => number): ((v: T) => boolean) | null {
  if (end === null) return null;
  const bound = end.at;
  if (side === 'low') return end.exclusive ? (v) => order(v, bound) > 0 : (v) => !(order(v, bound) < 0);
  return end.exclusive ? (v) => order(v, bound) < 0 : (v) => !(order(v, bound) > 0);
}

const numberOrder = (v: number, bound: number): number => v - bound;
const keepsNone = (): boolean => false;

/**
 * THE MEMBERSHIP OF ONE IN-LIST — the set the memory engine asks per row, in
 * place of the list. `set` holds the list's entries that are values to the SQL
 * engine, under the Set's own SameValueZero (which is DuckDB's equality on
 * every value a list can carry: `0` and `-0` are one member, a string and a
 * number are two); `holdsNull` says whether an entry the engine reads as NULL
 * rode in the list ({@link isSQLNull}), because `NOT IN (…, NULL)` is never
 * TRUE and the exclude arm has to know.
 */
export interface Membership {
  readonly set: ReadonlySet<unknown>;
  readonly holdsNull: boolean;
}

/**
 * The membership of ONE list, built once and kept for as long as the list's
 * own array is alive. `matchesClause` is asked per ROW, and the question does
 * not change between rows — a match with 10,000 values over 20,598 rows cost
 * 185 ms when every row scanned the list (`bench/via/README.md`), and a
 * neighbourhood asks the same membership twice per row (once per endpoint) —
 * so the set is built outside the per-row call, once per array. TWO arms, ONE
 * membership: the match arm and the neighbourhood arm both ask here.
 *
 * Keyed by the ARRAY and not the clause object: the two doors that build a
 * clause from one commit (`clauseFromWire`, and a session's own live clause)
 * hand back different clause objects over the SAME borrowed array, and both
 * should meet the set the first of them built.
 *
 * THE BORROW LAW this rests on: a `values` or `ids` array is minted once and
 * never mutated after — a walk's recorded answer, a travel's folded near
 * values (`../session/session.ts` · `nearValues`, `travelByIdentity`, both a
 * fresh array), the log's deep-frozen record. The session's live clause is
 * built over the RECORD's array, never the dispatcher's (`session.ts` ·
 * `doProbe`), so a caller that keeps mutating the array it passed changes
 * nothing. A hand-built clause must build a NEW array rather than push into a
 * live one: the set is read ONCE per array; a later push would be seen by
 * `resolvePredicateSQL` (which re-reads the array) and not by this filter,
 * and one clause would have two readings.
 *
 * WHY NULL entries are dropped from the set and remembered beside it: SQL's
 * `IN (NULL)` is never TRUE, so the renderers keep no row for one — a Set
 * carrying `null` would instead keep every row whose value is missing, which
 * is the very hazard `../session/neighbourhood.ts`'s walk refuses at the
 * producer; and the same is true of NaN and ±Infinity, which `literalToSQL`
 * renders as `NULL` too. EXPORTED for the ui contract tier's compiler, which
 * closes over the same set (`ui/src/contract/selection.ts`).
 */
const memberships = new WeakMap<readonly unknown[], Membership>();

export function membershipOf(list: readonly unknown[]): Membership {
  const known = memberships.get(list);
  if (known !== undefined) return known;
  const set = new Set<unknown>();
  let holdsNull = false;
  for (const entry of list) {
    if (isSQLNull(entry)) holdsNull = true;
    else set.add(entry);
  }
  const built: Membership = { set, holdsNull };
  memberships.set(list, built);
  return built;
}

/**
 * Evaluate a clause against one row IN-PROCESS (the memory engine's actual
 * filter — `resolvePredicateSQL` above is the honest SQL text, this is the
 * real work). Semantics mirror the resolved SQL exactly:
 *   - cleared (`clause === null`, or a point/interval clause whose own value
 *     clears it) matches every row;
 *   - point `IS NULL` matches `row[field] == null` (null OR undefined —
 *     SQL NULL has no undefined/missing distinction);
 *   - point `IN (v)` uses strict JS equality — documented simplification: no
 *     SQL-style implicit type coercion between e.g. `"5"` and `5`;
 *   - an interval's two ends are read as the record holds them (`./rangeEnd.ts`
 *     · `readStoredRange`): a NUMBER range keeps only number rows; a range of
 *     MOMENTS keeps a row whose value is a moment — a documented ISO date
 *     string or a real `Date` — compared as an instant, never as text, the
 *     same reading `momentRangeSQL` renders; a range of TEXT recorded before that
 *     rule keeps string rows compared as text (`textSQL`); `[null, null]`
 *     keeps every row, `(TRUE)`; any other shape keeps none, `(FALSE)`;
 *   - match `IN (...)` / `NOT IN (...)` is SQL's own three-valued answer over
 *     ONE set built per list ({@link membershipOf}, SameValueZero — DuckDB's
 *     equality on every value a list can carry, and no coercion either). The
 *     odd values — NaN, ±Infinity, null, undefined — are NULL to the engine in
 *     the list AND in the row ({@link isSQLNull}): `IN (…)` keeps a row only
 *     when its value is a member, so a NULL entry keeps no row and a NULL row
 *     is kept by no list; `NOT IN (…)` keeps a row only when its value is NOT
 *     NULL, is no member, and the list holds no NULL — `NULL NOT IN (1)` and
 *     `2 NOT IN (1, NULL)` are both NULL, never TRUE. Measured against a real
 *     DuckDB (engineInvariant.test.ts): the two engines answer alike on every
 *     one. An EMPTY list is the renderer's rule, untouched: `(FALSE)` keeps
 *     nothing, `(TRUE)` keeps everything, NULL rows included.
 *   - a NEIGHBOURHOOD keeps a row when BOTH endpoint columns hold one of the
 *     walked ids (the AND its SQL renders — the induced ego subgraph); an
 *     empty id set keeps nothing, and "no filter" is the absent clause, never
 *     an empty set. A nullish endpoint is kept by NO neighbourhood, even one
 *     whose recorded set carries a null: `IN (NULL)` is not `IS NULL`. Its
 *     `ids` array is read ONCE per array (the borrow law at `membershipOf`);
 *   - a HALF-OPEN interval (one bound `null`) only tests the side that is
 *     present — `[150, null]` matches every row `>= 150`, `[null, hi]` every
 *     row `<= hi` — never a fabricated opposite bound; an end that leaves
 *     its value out (`{ exclusive: v }`) tests `> v` / `< v` instead.
 */
// every cell is read by the reading law (./rowRecord.ts): a name `Object.prototype` carries is a cell only when the row owns it
export function matchesClause(row: Row, clause: PredicateClause | null): boolean {
  return clauseMatcher(clause)(row);
}

const keepsEvery = (): boolean => true;

/**
 * {@link matchesClause} decided once: the clause's test as a function of the
 * row, each column's reader chosen up front (`./rowRecord.ts` · `cellReader`),
 * so a walk over many rows does not decide the clause or the reading law again
 * per row. The ONE implementation of the arms; `matchesClause` is this, asked
 * for one row.
 */
export function clauseMatcher(clause: PredicateClause | null): (row: Row) => boolean {
  if (clause === null) return keepsEvery;
  switch (clause.kind) {
    case 'point': {
      const { value } = clause;
      if (value === undefined) return keepsEvery; // cleared
      const read = cellReader(clause.field);
      if (value === null) return (row) => read(row) == null;
      return (row) => read(row) === value;
    }
    case 'interval': {
      const bounds = clause.value;
      if (bounds === null) return keepsEvery; // cleared
      // the stored range as it reads (`./rangeEnd.ts` · `readStoredRange`), the reading the SQL asks too
      const stored: StoredRange = readStoredRange(bounds);
      if (stored.reads === 'every') return keepsEvery;
      if (stored.reads === 'nothing' || stored.reads === 'malformed') return keepsNone;
      const read = cellReader(clause.field);
      if (stored.reads === 'instant') {
        // a moment against moments: the cell read by the same reader as the ends, a cell that is not one kept by no range
        const above = endTest<Instant>(stored.lo, 'low', compareInstants) ?? keepsEvery;
        const below = endTest<Instant>(stored.hi, 'high', compareInstants) ?? keepsEvery;
        return (row) => {
          const at = instantOfValue(read(row));
          return at !== null && above(at) && below(at);
        };
      }
      if (stored.reads === 'text') {
        // a range recorded before the rule for two ends: text against text, a cell that is not a string kept by no range
        const above = endTest(stored.lo, 'low', textOrder) ?? keepsEvery;
        const below = endTest(stored.hi, 'high', textOrder) ?? keepsEvery;
        return (row) => {
          const v = read(row);
          return typeof v === 'string' && above(v) && below(v);
        };
      }
      const above = endTest(stored.lo, 'low', numberOrder) ?? keepsEvery;
      const below = endTest(stored.hi, 'high', numberOrder) ?? keepsEvery;
      return (row) => {
        const v = read(row);
        if (typeof v !== 'number' || Number.isNaN(v)) return false; // no cross-type coercion
        return above(v) && below(v);
      };
    }
    case 'match': {
      // an EMPTY list is the renderer's own rule (`resolveMatchSQL`): keep matches nothing
      // (real FALSE, not "cleared"), exclude excludes nothing — every row kept, NULL rows too
      if (clause.values.length === 0) return clause.exclude === true ? keepsEvery : () => false;
      const { set, holdsNull } = membershipOf(clause.values);
      const read = cellReader(clause.field);
      // IN: the set holds no NULL entry, so a NULL row is a member of no list — `NULL IN (…)` is never TRUE
      if (clause.exclude !== true) return (row) => set.has(read(row));
      // NOT IN: three-valued — a NULL in the list or in the row makes the whole test NULL, never TRUE
      if (holdsNull) return () => false;
      return (row) => {
        const v = read(row);
        return !isSQLNull(v) && !set.has(v);
      };
    }
    case 'cell': {
      if (clause.value === null) return keepsEvery; // whole cell cleared -> matches everything
      const [vx, vy] = clause.value;
      // Both sides must hold (the AND) — each side DELEGATES via
      // `cellSideClause` to the existing arms, so the semantics stay
      // single-sourced (an array side is an interval with the full
      // half-open/no-coercion discipline; anything else is a point with
      // strict equality / IS NULL).
      const x = clauseMatcher(cellSideClause(clause.fields[0], vx));
      const y = clauseMatcher(cellSideClause(clause.fields[1], vy));
      return (row) => x(row) && y(row);
    }
    case 'neighbourhood': {
      // BOTH endpoints in the set — the AND the SQL renders, over the prebuilt set (which
      // carries no NULL id, so a missing endpoint is kept by no walk, exactly as `IN (NULL)`
      // keeps no row). The SAME membership the match arm asks: one law for the two IN-lists.
      const { set } = membershipOf(clause.ids);
      const from = cellReader(clause.fields[0]);
      const to = cellReader(clause.fields[1]);
      return (row) => set.has(from(row)) && set.has(to(row));
    }
  }
}
