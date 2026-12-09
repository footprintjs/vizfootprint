/**
 * A ROW IS KEYED BY ITS COLUMN NAMES, AND A COLUMN NAME IS ANY TEXT.
 *
 * A file may name a column `__proto__`, `constructor` or `toString`. On a plain
 * object those names are not keys: writing `row['__proto__'] = '5'` changes or
 * ignores the object's prototype and the cell is gone, and reading
 * `row['constructor']` on a row without that column answers `Object`, a value
 * nobody wrote. Either way a count over the column is wrong and nothing says so.
 *
 * So every row, and every map keyed by column names, that the library builds
 * has NO prototype, and every read of a cell is an OWN-property read. These
 * four functions are the one place that rule is written; the readers and
 * writers of rows call them instead of `{}`, `{ ...row }` or `row[name]`.
 *
 * WHAT IT CANNOT DO: give back a cell a host's own object already lost. A host
 * that set `row['__proto__'] = 5` on a plain object handed in a row with no
 * such column; the read doors then refuse the column by name, the way they
 * refuse any column a table does not have (`memoryProvider` · `evaluate`).
 */
import type { Row } from './types.js';

/** A new record with no prototype: every string, `__proto__` included, is an ordinary key. */
export function nameRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

/** A new row with no prototype, holding the given cells as its own keys, in order. */
export function rowFromEntries<T = unknown>(entries: Iterable<readonly [string, T]>): Record<string, T> {
  const row = nameRecord<T>();
  for (const [name, value] of entries) row[name] = value;
  return row;
}

/** A copy of a row's own enumerable cells, with no prototype. A cell the row inherits is not a cell. */
export function copyRow(row: Readonly<Row>): Row {
  const out = nameRecord<unknown>();
  for (const name of Object.keys(row)) out[name] = row[name];
  return out;
}

/** The cell under `name`: the row's OWN value, or `undefined` when the row has no such key. Never an inherited member. */
export function cellOf(row: Readonly<Row>, name: string): unknown {
  return Object.hasOwn(row, name) ? row[name] : undefined;
}
