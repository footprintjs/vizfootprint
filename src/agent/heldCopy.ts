/**
 * WHAT A CALL WAS HANDED, HELD. `prepare` reads a call once; nothing the
 * caller does afterwards to its arguments, its context or the `act` it was
 * handed may change what lands. So the port keeps a copy of what it read, and
 * hands out another copy, frozen.
 *
 * The copy never shares a container with the caller:
 *  - every plain object (its prototype `Object.prototype`, of any realm, or
 *    `null`) and every array reachable from the value is a NEW one, with the
 *    same prototype, keys in the same order, and an array's holes kept;
 *  - a `Date` becomes a new `Date` at the same time;
 *  - what cannot be copied (a primitive, a function, a symbol, a class
 *    instance, a `Map`, a container whose keys cannot be read because a trap
 *    throws) is held as it is, so the session judges it at the land exactly as
 *    it always did.
 *
 * Each property is read once, here, from its descriptor: a Proxy is copied as
 * the data it holds, as argument admission reads it, and a non-enumerable or
 * symbol key is copied as it is. An array is read in one pass over its
 * indices, as long as its `length` says (read as every reader reads it; a
 * length no array can have holds the array as it is); its own non-index
 * properties are not held (JSON has no place for them). An ACCESSOR (an object property or an array index with a getter) stays
 * an accessor, so a reader that refuses a getter (argument admission, the
 * budgeted overview, the approval port) still refuses it without running it.
 * Its getter runs at most once: the first time the copy is read there, and
 * what it answered (a copy of it) or threw is answered on every later read.
 *
 * Shared and cyclic values stay shared and cyclic: each container is copied
 * once. The walk keeps its own stack, so a deep value does not exhaust the
 * call stack. It never throws. `structuredClone` is not used: it throws on a
 * function or a symbol, which a session refuses in its own words.
 *
 * With `freeze`, every container and `Date` the copy made is frozen; what was
 * held as it is is the caller's own and is left as it is.
 */

/** The longest array a host can make. */
const LONGEST = 2 ** 32 - 1;

/** A container made and still to fill, with its own properties as read: by key, or for an array by index. */
type Fill =
  | readonly [copy: unknown[], original: object, properties: readonly (PropertyDescriptor | undefined)[]]
  | readonly [copy: object, original: object, properties: readonly (readonly [PropertyKey, PropertyDescriptor])[]];

/** The prototype a plain object keeps, or `false` when `value` is not one. */
function plainPrototype(value: object): object | null | false {
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype === null) return null;
  // `Object.prototype` of this realm or another one: a prototype that has none itself
  return Object.getPrototypeOf(prototype) === null ? (prototype as object) : false;
}

/** An accessor whose getter runs at most once, at its first read; what it answered (held) or threw is kept. */
function heldAccessor(original: object, getter: (() => unknown) | undefined, enumerable: boolean, freeze: boolean): PropertyDescriptor {
  let read: { readonly value: unknown } | { readonly threw: unknown } | undefined;
  return {
    get: () => {
      if (read === undefined) {
        try {
          read = { value: heldCopy(getter?.call(original), freeze) };
        } catch (error) {
          read = { threw: error };
        }
      }
      if ('threw' in read) throw read.threw;
      return read.value;
    },
    enumerable,
    configurable: true,
  };
}

export function heldCopy<T>(value: T, freeze = false): T {
  const made = new Map<object, object>();
  const todo: Fill[] = [];

  /** The copy of one value: a new container (filled from `todo`), a new Date, or the value itself. */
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
      // every property is read here, before the copy is made: a trap that throws holds the container as it is
      if (Array.isArray(original)) {
        // its length is read as every reader reads it; one no array can have (a Proxy's) is held as it is, for them to judge
        const length: unknown = (original as unknown[]).length;
        if (typeof length !== 'number' || !Number.isInteger(length) || length < 0 || length > LONGEST) return original;
        const properties = new Array<PropertyDescriptor | undefined>(length);
        for (let at = 0; at < length; at += 1) properties[at] = Reflect.getOwnPropertyDescriptor(original, at);
        const copy = new Array<unknown>(length);
        made.set(original, copy);
        todo.push([copy, original, properties]);
        return copy;
      }
      const prototype = plainPrototype(original);
      if (prototype === false) return original;
      const properties: (readonly [PropertyKey, PropertyDescriptor])[] = [];
      for (const key of Reflect.ownKeys(original)) {
        const property = Reflect.getOwnPropertyDescriptor(original, key);
        // a key a Proxy lists and then does not describe is not its data
        if (property !== undefined) properties.push([key, property]);
      }
      const copy = Object.create(prototype) as object;
      made.set(original, copy);
      todo.push([copy, original, properties]);
      return copy;
    } catch {
      // a trap that throws: the container cannot be read here, so it is held as it is
      return original;
    }
  }

  /** Define one property on a copy: a value (a primitive kept, anything else copied) or a held accessor. */
  function define(copy: object, key: PropertyKey, property: PropertyDescriptor, owner: object): void {
    const enumerable = property.enumerable === true;
    if ('value' in property) {
      const child: unknown = property.value;
      // defined, never assigned: a key named `__proto__` is data here, never a prototype
      Object.defineProperty(copy, key, { value: child !== null && typeof child === 'object' ? shell(child) : child, writable: true, enumerable, configurable: true });
    } else {
      Object.defineProperty(copy, key, heldAccessor(owner, property.get, enumerable, freeze));
    }
  }

  const root = shell(value);
  for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
    if (Array.isArray(next[0])) {
      // an array in one pass over its indices; a plain element is set, anything else defined as read
      const [copy, original, properties] = next as Extract<Fill, readonly [unknown[], object, unknown]>;
      for (let at = 0; at < properties.length; at += 1) {
        const property = properties[at];
        if (property === undefined) continue; // a hole stays a hole
        if ('value' in property && property.enumerable === true && property.writable === true) {
          const child: unknown = property.value;
          copy[at] = child !== null && typeof child === 'object' ? shell(child) : child;
        } else {
          define(copy, at, property, original);
        }
      }
    } else {
      const [copy, original, properties] = next as Extract<Fill, readonly [object, object, readonly (readonly [PropertyKey, PropertyDescriptor])[]]>;
      for (const [key, property] of properties) define(copy, key, property, original);
    }
  }
  if (freeze) for (const copy of made.values()) Object.freeze(copy);
  return root as T;
}
