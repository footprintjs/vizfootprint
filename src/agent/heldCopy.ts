/**
 * WHAT A CALL WAS HANDED, HELD. `prepare` reads a call once; nothing the
 * caller does afterwards to its arguments, its context or the `act` it was
 * handed may change what lands. So the port keeps a copy of what it read, and
 * hands out another copy, frozen.
 *
 * The copy is of the containers a call's data is made of, and nothing else:
 *  - a plain object (its prototype `Object.prototype`, of any realm, or `null`)
 *    and an array are copied, with the same prototype, length and holes;
 *  - a `Date` becomes a new `Date` at the same time;
 *  - anything else (a primitive, a function, a symbol, a class instance, a
 *    `Map`) is passed on by reference, as the port always passed it on;
 *  - a container is copied from its own data: each own string key's value is
 *    read from its property descriptor (never through `get`, so a Proxy is
 *    copied as the data it holds, as argument admission reads it), and a
 *    non-enumerable key stays non-enumerable;
 *  - a container it cannot read as plain data (a getter, a symbol key, a trap
 *    that throws) is passed on by reference: it is read where it always was
 *    read, never here.
 *
 * Shared and cyclic values stay shared and cyclic: each container is copied
 * once. The walk keeps its own stack, so a deep value does not exhaust the
 * call stack. It never throws. `structuredClone` is not used: it throws on a
 * function or a symbol, which a session refuses in its own words.
 *
 * With `freeze`, every container and `Date` the copy made is frozen; what was
 * passed on by reference is the caller's own and is left as it is.
 */

type Container = Record<PropertyKey, unknown>;

/** The prototype a plain container keeps, or `false` when `value` is not one. */
function plainPrototype(value: object): object | null | false {
  if (Array.isArray(value)) return Array.prototype;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype === null) return null;
  // `Object.prototype` of this realm or another one: a prototype that has none itself
  return Object.getPrototypeOf(prototype) === null ? (prototype as object) : false;
}

/** One own data property of a container: its key, its value and whether it is enumerable. */
type Own = readonly [key: string, value: unknown, enumerable: boolean];

/** The own data of a plain container, when each own key is a string key holding plain data; else `undefined`. */
function ownData(value: object, array: boolean): Own[] | undefined {
  const own: Own[] = [];
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') return undefined;
    if (array && key === 'length') continue;
    const property = Object.getOwnPropertyDescriptor(value, key);
    // a key a Proxy lists and then does not describe is not its data
    if (property === undefined) continue;
    if (!('value' in property)) return undefined;
    own.push([key, property.value, property.enumerable === true]);
  }
  return own;
}

export function heldCopy<T>(value: T, freeze = false): T {
  const made = new Map<object, object>();
  const todo: [copy: Container, own: Own][] = [];

  /** The copy of one value: a new empty container (filled from `todo`), a new Date, or the value itself. */
  function shell(original: unknown): unknown {
    if (original === null || typeof original !== 'object') return original;
    const seen = made.get(original);
    if (seen !== undefined) return seen;
    try {
      if (original instanceof Date) {
        const date = new Date(original.getTime());
        made.set(original, date);
        return date;
      }
      const prototype = plainPrototype(original);
      if (prototype === false) return original;
      const array = Array.isArray(original);
      const own = ownData(original, array);
      if (own === undefined) return original;
      // an array's length is read as its own data too
      const copy = (array ? new Array(Object.getOwnPropertyDescriptor(original, 'length')!.value as number) : Object.create(prototype)) as Container;
      made.set(original, copy);
      // pushed last key first, so each container's keys are defined in their own order
      for (let at = own.length - 1; at >= 0; at -= 1) todo.push([copy, own[at]!]);
      return copy;
    } catch {
      // a trap that throws: the container is read where it always was, never here
      return original;
    }
  }

  const root = shell(value);
  for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
    const [copy, [key, child, enumerable]] = next;
    // defined, not assigned: a key named `__proto__` is data here, never a prototype
    Object.defineProperty(copy, key, { value: shell(child), writable: true, enumerable, configurable: true });
  }
  if (freeze) for (const copy of made.values()) Object.freeze(copy);
  return root as T;
}
