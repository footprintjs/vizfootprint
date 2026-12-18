import { DuckDBBusyError } from '../duckdbBusyError.js';
import type { ColumnType, ColumnInfo, Row } from '../types.js';
import { quoteIdent } from '../predicate.js';
import { ROW_ORDER_COLUMN, FIND_POSITION_COLUMN, FIND_ORDINAL_COLUMN } from '../sqlWindow.js';
import { rowFromEntries, hasCell } from '../rowRecord.js';

/** DuckDB's type words, mapped onto the five this library speaks. Prefixes, because DuckDB decorates: `DECIMAL(18,3)`, `TIMESTAMP WITH TIME ZONE`. */
const TYPE_WORDS: readonly (readonly [ColumnType, readonly string[]])[] = [
  ['number', ['TINYINT', 'SMALLINT', 'INTEGER', 'BIGINT', 'HUGEINT', 'UTINYINT', 'USMALLINT', 'UINTEGER', 'UBIGINT', 'UHUGEINT', 'FLOAT', 'REAL', 'DOUBLE', 'DECIMAL', 'NUMERIC']],
  ['boolean', ['BOOLEAN', 'BOOL', 'LOGICAL']],
  ['date', ['DATE', 'TIMESTAMP', 'TIME', 'INTERVAL']],
  ['string', ['VARCHAR', 'CHAR', 'TEXT', 'STRING', 'UUID', 'ENUM', 'BPCHAR']],
];

/**
 * Which DuckDB date types this engine converts, and to WHICH string.
 *
 * WHY two shapes and not one: DuckDB answers a DATE and a TIMESTAMP with the
 * same JS number (epoch milliseconds — measured, not assumed), while the memory
 * engine holds what the def handed it: `'2026-04-05'` for a day, a full instant
 * for a timestamp. Reading both back as one shape would make one of the two
 * engines answer a value the other never held.
 *
 * WHY TIME and INTERVAL are absent: DuckDB sends a TIME as microseconds and an
 * INTERVAL as its own object, and this library has no value for either — no def
 * declares one, no fold reads one. An honest gap: the value is answered exactly
 * as DuckDB sent it, and this comment is the notice.
 */
const DATE_SHAPES: readonly (readonly [DateShape, readonly string[]])[] = [
  ['day', ['DATE']],
  ['instant', ['TIMESTAMP']],
];

/** A day (`'2026-04-05'`) or an instant (`'2026-04-05T10:20:30.000Z'`) — the two ISO strings a date column's value is read back as. */
export type DateShape = 'day' | 'instant';

// ── The small answers: an asked question either has a value or a sentence. ─

/** One backend question's outcome. WHY not a rejection outright: the same failure is filed under a different `operation` by each door. */
export type FailedRequest = { readonly ok: false; readonly detail: string; readonly reason?: 'backend-busy' };
export type Asked<T> = { readonly ok: true; readonly value: T } | FailedRequest;

export function failedRequest(error: unknown, detail: string): FailedRequest {
  return error instanceof DuckDBBusyError ? { ok: false, detail, reason: 'backend-busy' } : { ok: false, detail };
}

/** What a thrown thing SAYS. Quoted into a refusal, never parsed — the R12 firewall, one step down. */
export function causeOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** DuckDB's `DESCRIBE` answers one row per column: `column_name`, `column_type`, and more this engine does not read. */
export function describeSQL(table: string): string {
  return `DESCRIBE ${quoteIdent(table)}`;
}

function columnTypeOf(sqlType: string): ColumnType {
  const word = sqlType.toUpperCase();
  const found = TYPE_WORDS.find(([, prefixes]) => prefixes.some((prefix) => word.startsWith(prefix)));
  return found?.[0] ?? 'unknown';
}

/** Which of the two date shapes this DuckDB type word is, or `undefined` for a type whose value is answered as it came. */
function dateShapeOf(sqlType: string): DateShape | undefined {
  const word = sqlType.toUpperCase();
  return DATE_SHAPES.find(([, prefixes]) => prefixes.some((prefix) => word.startsWith(prefix)))?.[0];
}

/**
 * Everything one `DESCRIBE` says, kept per table: the columns a caller sees,
 * how each date column's value is read back, and whether THIS engine loaded the
 * table.
 *
 * WHY `__row` is dropped from `columns` and yet remembered in `hasRowOrder`:
 * `columns()` is what a chart's encoding plane reads, and a bookkeeping column
 * offered as an encodable one would let a sheet draw the load order as if it
 * were data — while the window builder needs to know it is THERE, because it is
 * the last key of every order it renders (`sqlWindow.ts`).
 */
export interface TableFacts {
  readonly columns: readonly ColumnInfo[];
  readonly dates: ReadonlyMap<string, DateShape>;
  readonly hasRowOrder: boolean;
}

export function tableFactsOf(described: readonly Record<string, unknown>[]): TableFacts {
  const named = described.map((row) => ({ name: String(row['column_name']), sqlType: String(row['column_type']) }));
  const own = named.filter((column) => column.name !== ROW_ORDER_COLUMN);
  return {
    columns: own.map(({ name, sqlType }): ColumnInfo => ({ name, type: columnTypeOf(sqlType) })),
    dates: new Map(own.flatMap(({ name, sqlType }) => {
      const shape = dateShapeOf(sqlType);
      return shape === undefined ? [] : [[name, shape] as const];
    })),
    hasRowOrder: named.some((column) => column.name === ROW_ORDER_COLUMN),
  };
}

/** One number DuckDB sent, as a JS number whether it arrived as a bigint or a double — `undefined` for anything that is not a number at all. */
export function numberOf(value: unknown): number | undefined {
  if (typeof value === 'bigint') return Number(value);
  return typeof value === 'number' ? value : undefined;
}

/** `SELECT COUNT(*) AS n` answers one row with one number. */
function countOf(rows: readonly Record<string, unknown>[]): number | undefined {
  return numberOf(rows[0]?.['n']);
}

/**
 * A count statement's number, or the sentence for the two ways it can fail to
 * be one — the backend refused, or it answered a row with no number in it.
 *
 * WHY one function: THREE doors ask for a count (the `count` mode, and the
 * second statement each `rows` answer needs), and three copies of a refusal are
 * three sentences a reader can meet for one fact.
 */
export function countFrom(asked: Asked<readonly Record<string, unknown>[]>, table: string): Asked<number> {
  if (!asked.ok) return asked;
  const count = countOf(asked.value);
  if (count !== undefined) return { ok: true, value: count };
  return { ok: false, detail: `counting "${table}" came back without a number — the backend answered ${describeAnswer(asked.value)}` };
}

/** The backend's own answer, quoted into a refusal. WHY not bare `JSON.stringify`: a bigint throws on it, and a refusal that throws hides the thing it was refusing. */
export function describeAnswer(rows: readonly Record<string, unknown>[]): string {
  return JSON.stringify(rows, (_key, value: unknown) => (typeof value === 'bigint' ? `${value.toString()}n` : value));
}

/**
 * A returned row as the caller's own: this engine's bookkeeping column removed,
 * each date column read as the ISO string the memory engine holds, every other
 * value borrowed as it came.
 *
 * WHY the dates are converted HERE and not left to the reader: `columns()`
 * calls the column a `date`, and the only value this library has for a date is
 * the string a def declares one with — a raw epoch number would be a `number`
 * where the schema promised a date, in the one place (`EvaluateResult.rows`)
 * that is supposed to mean the same thing in both engines.
 */
export function withoutRowOrder(row: Record<string, unknown>, dates: ReadonlyMap<string, DateShape>): Row {
  // every cell its own, and the reading law's test: a bare `name in` would find `constructor` on any plain object (./rowRecord.ts)
  const rest = rowFromEntries(Object.entries(row).filter(([name]) => name !== ROW_ORDER_COLUMN));
  for (const [name, shape] of dates) {
    if (hasCell(rest, name)) rest[name] = asISOText(rest[name], shape);
  }
  return rest;
}

/** One date value as its ISO text. A value DuckDB sent in a shape this engine did not measure (a string, a null, an object) is answered untouched. */
function asISOText(value: unknown, shape: DateShape): unknown {
  const millis = epochMillisOf(value);
  if (millis === undefined || !Number.isFinite(millis)) return value;
  const iso = new Date(millis).toISOString();
  return shape === 'day' ? iso.slice(0, 10) : iso;
}

/** The three wire shapes a date can arrive in: the number DuckDB sends, a bigint from a lossless conversion, and a `Date` a fake or another driver may hand over. */
function epochMillisOf(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  return value instanceof Date ? value.getTime() : undefined;
}

/**
 * A find's hit row as the caller's own: the three bookkeeping numbers the
 * statement added removed, and the rest read exactly as a window's row is.
 *
 * WHY it reuses `withoutRowOrder` rather than stripping three names itself: a
 * found row is a row, and a date in it must read the way the same date reads in
 * a window — one conversion, one place.
 */
export function foundRowOf(raw: Record<string, unknown>, dates: ReadonlyMap<string, DateShape>): Row {
  const { [FIND_POSITION_COLUMN]: _position, [FIND_ORDINAL_COLUMN]: _ordinal, ...rest } = raw;
  return withoutRowOrder(rest, dates);
}

/** Each row's source-order index, or `undefined` if any row failed to carry one — an answer that cannot be trusted is not answered. */
export function indicesOf(rows: readonly Record<string, unknown>[]): readonly number[] | undefined {
  const indices: number[] = [];
  for (const row of rows) {
    const index = numberOf(row[ROW_ORDER_COLUMN]);
    if (index === undefined) return undefined;
    indices.push(index);
  }
  return indices;
}

/**
 * A sample key as `deltaByKey` spells it: String() of the value, a date first
 * read back as the ISO text the memory engine holds — so the two engines'
 * sample lists are the same strings for the same rows.
 */
export function keyTextOf(value: unknown, shape: DateShape | undefined): string {
  return String(shape === undefined ? value : asISOText(value, shape));
}

/** The five numbers the counts statement answers (`sqlReland.ts`), in the order it names them. */
const RELAND_COUNT_NAMES = ['added', 'updated', 'removed', 'unkeyed', 'keyed'] as const;
type RelandCounts = Readonly<Record<(typeof RELAND_COUNT_NAMES)[number], number>>;

/** The counts statement's one row, each column read as a number — or the NAME of the first one that was not. */
export function relandCountsOf(rows: readonly Record<string, unknown>[]): RelandCounts | string {
  const row = rows[0] ?? {};
  const counts: Partial<Record<(typeof RELAND_COUNT_NAMES)[number], number>> = {};
  for (const name of RELAND_COUNT_NAMES) {
    const value = numberOf(row[name]);
    if (value === undefined) return name;
    counts[name] = value;
  }
  return counts as RelandCounts;
}
