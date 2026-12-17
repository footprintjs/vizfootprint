import type { PointClause, IntervalClause, MatchClause, CellSide, CellClause, NeighbourhoodClause, PredicateClause } from '../types.js';
import { type LiteralWriter, CLEARED_SQL, quoteIdent, literalToSQL, exactLiteralSQL } from './literals.js';
import { readStoredRange, holdsExclusiveEnd, type ComparedEnd, readEnd } from '../rangeEnd.js';
import { type Instant, nanosecondsOf, microsecondsOf, ISO_INSTANT_PATTERN } from '../../derive/dates.js';
import { cellSideClause } from '../clauseFromWire.js';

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
export function comparedEndsSQL(field: string, bounds: readonly unknown[], write: LiteralWriter): string {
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
