/**
 * ONE PLAIN VALUE, AND HOW A SENTENCE NAMES WHAT IS NOT ONE — a leaf: it
 * imports nothing of this package. The row test and its SQL (`./predicate.ts`)
 * and the rule for a range's two ends (`./rangeEnd.ts`) both ask it, so
 * neither has to import the other for it.
 */

/** The date's time, read by the LANGUAGE's own method: it throws for anything that is not a real Date, and nothing the value carries can answer in its place. */
export const timeOf = (value: unknown): number => DATE_READ.getTime.call(value);

/** The language's own date readers, taken ONCE when this module loads: a method put on `Date.prototype` later is not what a date is read with. */
export const DATE_READ = {
  getTime: Date.prototype.getTime,
  getUTCFullYear: Date.prototype.getUTCFullYear,
  getUTCMonth: Date.prototype.getUTCMonth,
  getUTCDate: Date.prototype.getUTCDate,
};

/**
 * A REAL date, and nothing more: made by `Date` itself (it has the internal
 * time, so the built-in reader does not throw), straight off `Date.prototype`,
 * with nothing of its own on it.
 *
 * WHY so strict: `instanceof Date` is true of any object placed over
 * `Date.prototype`, and of a real date given its own `getUTCFullYear`. A date
 * is rendered from its parts, so an object that answers for those parts wrote
 * its own text into the SQL: `DATE '2020-01-01'::VARCHAR) OR (1=1) …`. A
 * subclass instance is refused for the same reason: its methods are its own.
 */
export function isPlainDate(value: unknown): value is Date {
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Date.prototype) return false;
  if (Reflect.ownKeys(value).length > 0) return false;
  try {
    timeOf(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * ONE PLAIN VALUE: what a selection may compare a column with. A string, a
 * number, a boolean, `null` or a real date ({@link isPlainDate}) — the values
 * `./predicate.ts` · `literalToSQL` writes as one quoted or numeric literal. An
 * array, a record, a function, a bigint or a symbol is not one.
 */
export function isPlainValue(value: unknown): boolean {
  return value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || isPlainDate(value);
}

/**
 * WHAT A VALUE THAT IS NOT ONE PLAIN VALUE IS, as the tail of a refusal says it
 * (`… — got a bigint`): `nothing`, `an array`, `a record`, `a function`, a date
 * that is not a plain one. One wording for every door that refuses a value.
 */
export function gotWhat(value: unknown): string {
  if (value instanceof Date || Object.prototype.toString.call(value) === '[object Date]') {
    return 'a date that is not a plain Date (one from another realm, a subclass, a wrapped one, or one with something of its own on it)';
  }
  return Array.isArray(value) ? 'an array' : value === undefined ? 'nothing' : `a ${typeof value === 'object' ? 'record' : typeof value}`;
}
