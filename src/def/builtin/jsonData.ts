/** The deepest that data on a record may nest. */
const MAX_DEPTH = 64;

/**
 * Is this data that a log carries and gives back as it was: text, finite numbers, true and false, `null`, lists and plain records?
 * No getter runs to find out. Something else, such as a date, comes back as another value, and a saved session would then run
 * another calculation.
 */
export function isJsonData(value: unknown, around: readonly object[] = []): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object') return typeof value === 'string' || typeof value === 'boolean';
  if (value === null) return true;
  if (around.includes(value) || around.length === MAX_DEPTH) return false;
  const inside = [...around, value];
  return cellsOf(value)?.every((cell) => isJsonData(cell, inside)) ?? false;
}

/** What a list or a plain record holds, or `undefined` for any other object, and for one with a cell that is computed, hidden, named by a symbol, or missing from a list. */
function cellsOf(value: object): readonly unknown[] | undefined {
  const list = Array.isArray(value);
  const names = Reflect.ownKeys(value).filter((name) => !list || name !== 'length');
  if (list ? names.length !== value.length : !isPlain(value)) return undefined;
  const cells = names.map((name) => (typeof name === 'symbol' ? undefined : Object.getOwnPropertyDescriptor(value, name)));
  return cells.every((cell) => cell?.enumerable === true && 'value' in cell) ? cells.map((cell) => cell!.value) : undefined;
}

function isPlain(value: object): boolean {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
