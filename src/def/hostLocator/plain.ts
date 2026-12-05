import { isPlainContainer } from '../../detach/index.js';
import { canonicalText } from '../../name/index.js';

/** Only stored plain fields can be held fixed for later host opens. Inspect descriptors before naming the locator. */
export function checkPlainHostLocator(locator: unknown, seal: boolean): void {
  const stack = [{ value: locator, path: '$' }];
  const visited = new WeakSet<object>();
  while (stack.length) {
    const { value, path } = stack.pop()!;
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') continue;
    if (!isPlainContainer(value) || (Array.isArray(value) && Object.getPrototypeOf(value) !== Array.prototype)) {
      throw new TypeError(`the locator at ${path} must be plain data; use a string, number, boolean, null, plain object or array`);
    }
    if (visited.has(value)) continue;
    visited.add(value);
    if (seal) Object.freeze(value);
    const keys = Reflect.ownKeys(value);
    const array = Array.isArray(value);
    if (array && keys.length !== value.length + 1) throw new TypeError(`the locator at ${path} must be a dense array of plain data`);
    for (const key of keys) {
      if (array && key === 'length') continue;
      if (typeof key !== 'string' || (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) {
        throw new TypeError(`the locator at ${path} must have only named data fields or array elements`);
      }
      const member = path + '[' + JSON.stringify(key) + ']';
      const field = Object.getOwnPropertyDescriptor(value, key);
      if (!field?.enumerable || !('value' in field)) throw new TypeError(`the locator at ${member} must be an enumerable data field`);
      stack.push({ value: field.value, path: member });
    }
  }
  // The ordinary canonical reader owns cycle, text-size and nesting limits.
  canonicalText(locator);
}
