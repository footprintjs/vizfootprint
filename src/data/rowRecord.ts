/**
 * A ROW IS KEYED BY ITS COLUMN NAMES, AND A COLUMN NAME IS ANY TEXT.
 *
 * A file may name a column `__proto__`, `constructor` or `toString`. On a plain
 * object those names are already taken by `Object.prototype`: writing
 * `row['__proto__'] = '5'` changes or ignores the object's prototype and the
 * cell is gone, and reading `row['constructor']` on a row without that column
 * answers `Object`, a value nobody wrote. Either way a count over the column is
 * wrong and nothing says so.
 *
 * THE READING LAW. A cell is a property of the row. A name that
 * `Object.prototype` also carries is a cell only when the row OWNS it.
 *
 * So for an ordinary name a read is what it always was (`row[name]`, and
 * `name in row` for "has this column"): a column a host's class row carries as
 * a getter on its prototype is still read. Only the names `Object.prototype`
 * carries take the careful path, and that list is read from `Object.prototype`
 * itself, never written out by hand.
 *
 * THE WRITING LAW. A row stays a plain object, as a host hands it in and gets
 * it back; a cell is written with {@link setCell}, which makes it the row's own
 * data property under any name, `__proto__` included ({@link cellWriter} for a
 * loop, decided once per column). A record keyed by names that is not a row
 * (column types, columns, counts, declarations) is made with {@link nameRecord}:
 * it has no prototype, so a plain assignment of any name makes an own key.
 *
 * WHAT IT CANNOT DO: give back a cell a host's own object already lost. A host
 * that set `row['__proto__'] = 5` on a plain object handed in a row with no
 * such column; the read doors then refuse the column by name, the way they
 * refuse any column a table does not have (`memoryProvider` · `evaluate`).
 */
import type { Row } from './types.js';

/** Every name `Object.prototype` carries, read from it (own names along its chain), not listed by hand. */
const INHERITED_NAMES: ReadonlySet<string> = (() => {
  const names = new Set<string>();
  for (let at: object | null = Object.prototype; at !== null; at = Object.getPrototypeOf(at) as object | null) {
    for (const name of Object.getOwnPropertyNames(at)) names.add(name);
  }
  return names;
})();

/** Does `Object.prototype` carry `name`? Such a name is a cell only when the row owns it. */
export function isInheritedName(name: string): boolean {
  return INHERITED_NAMES.has(name);
}

/**
 * A new, empty record keyed by names, with no prototype: every string,
 * `__proto__` included, is an ordinary key, and JSON, `structuredClone` and a
 * definition's canonical text all take it as a plain record. For maps that are
 * not rows and are not filled per row (column types, columns, counts,
 * declarations): a row stays a plain object written with {@link setCell}.
 */
export function nameRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

/** Make `value` an own data property: the one write a name `Object.prototype` carries needs (`__proto__` alone would otherwise run its setter). */
function defineCell<T>(row: Record<string, T>, name: string, value: T): void {
  Object.defineProperty(row, name, { value, writable: true, enumerable: true, configurable: true });
}

/** Write `value` as the row's OWN cell `name`, whatever the name (`__proto__` included). */
export function setCell<T>(row: Record<string, T>, name: string, value: T): void {
  if (INHERITED_NAMES.has(name)) defineCell(row, name, value);
  else row[name] = value;
}

/** The writer of one column, decided once: what a loop filling many rows calls instead of {@link setCell}. */
export function cellWriter<T = unknown>(name: string): (row: Record<string, T>, value: T) => void {
  return INHERITED_NAMES.has(name) ? (row, value) => defineCell(row, name, value) : (row, value) => void (row[name] = value);
}

/** A new plain row holding the given cells as its own, in order. */
export function rowFromEntries<T = unknown>(entries: Iterable<readonly [string, T]>): Record<string, T> {
  const row: Record<string, T> = {};
  for (const [name, value] of entries) setCell(row, name, value);
  return row;
}

/** A plain copy of a row's own enumerable cells. A spread copies each as an own key, `__proto__` included. */
export function copyRow(row: Readonly<Row>): Row {
  return { ...row };
}

/** Plain copies of rows with these columns only, in this order. A row that has no such cell goes without it. */
export function withColumns(rows: readonly Readonly<Row>[], columns: readonly string[]): readonly Row[] {
  return rows.map((row) => rowFromEntries(columns.filter((name) => hasCell(row, name)).map((name) => [name, row[name]])));
}

/** The cell under `name`, by the reading law: `row[name]`, except that a name `Object.prototype` carries is read only when the row owns it. */
export function cellOf(row: Readonly<Row>, name: string): unknown {
  return INHERITED_NAMES.has(name) && !Object.hasOwn(row, name) ? undefined : row[name];
}

/** Does the row have the cell `name`? `name in row`, except that a name `Object.prototype` carries counts only when the row owns it. */
export function hasCell(row: Readonly<Row>, name: string): boolean {
  return INHERITED_NAMES.has(name) ? Object.hasOwn(row, name) : name in row;
}

/** The reader of one column, decided once: what a loop over many rows calls instead of {@link cellOf}. */
export function cellReader(name: string): (row: Readonly<Row>) => unknown {
  return INHERITED_NAMES.has(name) ? (row) => (Object.hasOwn(row, name) ? row[name] : undefined) : (row) => row[name];
}
