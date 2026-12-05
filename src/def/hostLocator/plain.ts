import { isPlainContainer } from '../../detach/index.js';
import { walkPlain, type Child, type Plain } from '../../detach/walkPlain.js';
import { canonicalText } from '../../name/index.js';

function isLocatorContainer(value: unknown, path: string): value is Plain {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return false;
  if (!isPlainContainer(value) || (Array.isArray(value) && Object.getPrototypeOf(value) !== Array.prototype)) {
    throw new TypeError(`the locator at ${path} must be plain data; use a string, number, boolean, null, plain object or array`);
  }
  return true;
}

/** Inspect all own descriptors before descending. Never call an accessor to get its value. */
function locatorChildren(value: Plain, path: string): Child<string>[] {
  const children: Child<string>[] = [];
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
    children.push([field.value, member]);
  }
  return children.reverse();
}

export function checkPlainHostLocator(locator: unknown, seal: boolean): void {
  walkPlain(locator, '$', { seal, visited: new WeakSet(), isContainer: isLocatorContainer, children: locatorChildren });
  // The ordinary canonical reader owns cycle, text-size and nesting limits.
  canonicalText(locator);
}
