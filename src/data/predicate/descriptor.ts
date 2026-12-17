import { isPlainDate } from '../plainValue.js';
import { literalToSQL, quoteIdent, CLEARED_SQL } from './literals.js';
import { holdsExclusiveEnd } from '../rangeEnd.js';
import { comparedEndsSQL } from './executable.js';
import { neighbourhoodFieldLabel } from '../types.js';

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
