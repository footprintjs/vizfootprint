/**
 * WHAT IS BYTES — known by what it is, never by this realm's constructor.
 *
 * A `Uint8Array` made in a `vm` context or another frame is not an
 * `instanceof Uint8Array` here, and a plain object can call itself anything
 * with `Symbol.toStringTag`. So the checks below ask the engine itself: the
 * built-in getters of `%TypedArray%.prototype` (its `Symbol.toStringTag` gives
 * a typed array's own kind, from any realm, and `undefined` for anything else)
 * and the `byteLength` getters of `ArrayBuffer.prototype` and
 * `SharedArrayBuffer.prototype` (they refuse anything that is not one). None of
 * them runs a getter, a proxy trap or a `toStringTag` of the value: a revoked
 * proxy is simply not bytes.
 */

/** The built-in getter `key` on `proto`, to be called with a value as `this`. */
const getterOf = (proto: object, key: PropertyKey): ((this: unknown) => unknown) =>
  Object.getOwnPropertyDescriptor(proto, key)!.get! as (this: unknown) => unknown;

const TYPED_ARRAY = Object.getPrototypeOf(Uint8Array.prototype) as object;
const typedArrayKind = getterOf(TYPED_ARRAY, Symbol.toStringTag);
const typedArrayBuffer = getterOf(TYPED_ARRAY, 'buffer');
const typedArrayOffset = getterOf(TYPED_ARRAY, 'byteOffset');
const typedArrayLength = getterOf(TYPED_ARRAY, 'byteLength');
/** The built-in `values`: it refuses a view whose bytes are gone (a detached buffer, or a resizable one that shrank past the view), and runs no code of the value's. */
const typedArrayValues = (TYPED_ARRAY as { values: (this: unknown) => unknown }).values;

/** The raw buffers, by name, with the getter that refuses anything else. `SharedArrayBuffer` is absent from a page that is not cross-origin isolated. */
const BUFFERS = [
  ['ArrayBuffer', getterOf(ArrayBuffer.prototype, 'byteLength')],
  typeof SharedArrayBuffer === 'function' && ['SharedArrayBuffer', getterOf(SharedArrayBuffer.prototype, 'byteLength')],
].filter((entry): entry is [string, (this: unknown) => unknown] => entry !== false);

/** Does the built-in getter accept this value as `this`? */
const accepts = (getter: (this: unknown) => unknown, value: unknown): boolean => {
  try {
    getter.call(value);
    return true;
  } catch {
    return false;
  }
};

/**
 * The kind of a byte-like value, from any realm: a typed array's own kind
 * (`Uint8Array`, `Float64Array`…; a Node `Buffer` is a `Uint8Array`),
 * `DataView`, `ArrayBuffer` or `SharedArrayBuffer`. `undefined` for anything
 * else.
 */
export function binaryKind(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  if (ArrayBuffer.isView(value)) return (typedArrayKind.call(value) as string | undefined) ?? 'DataView';
  return BUFFERS.find(([, byteLength]) => accepts(byteLength, value))?.[0];
}

const dateTime = Date.prototype.getTime;

/** Is this a `Date` of any realm? The built-in `getTime` refuses anything else, without a throw for a Date and running no code of the value's. */
const isDate = (value: object): boolean => accepts(dateTime, value);

/**
 * Is this value bytes of any kind ({@link binaryKind} is not `undefined`)?
 * Asked where most values are `Date`s (a definition's values that carry a
 * `toJSON`): a view and a `Date` are known without a throw, and only another
 * object pays for the raw-buffer getters, which throw for it. A throw for each
 * value made a definition's reading of 100,000 dated rows five times the plain one.
 */
export function isBinary(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (ArrayBuffer.isView(value)) return true;
  return !isDate(value) && binaryKind(value) !== undefined;
}

/**
 * A `Uint8Array` of any realm as a view made in this one, over the same bytes
 * (no copy), so nothing the caller's object overrides is asked again.
 * `undefined` when the value is not a `Uint8Array`; `'gone'` when it is one
 * whose bytes are gone: its buffer was detached (transferred), or a resizable
 * buffer shrank past it. Bytes that are gone are not empty content.
 */
export function asUint8Array(value: unknown): Uint8Array | 'gone' | undefined {
  if (!ArrayBuffer.isView(value) || typedArrayKind.call(value) !== 'Uint8Array') return undefined;
  try {
    typedArrayValues.call(value);
  } catch {
    return 'gone';
  }
  return new Uint8Array(typedArrayBuffer.call(value) as ArrayBuffer, typedArrayOffset.call(value) as number, typedArrayLength.call(value) as number);
}

/** `a Uint8Array`, `an ArrayBuffer`: the article goes by sound (a `U` here sounds as "you"). */
export const withArticle = (kind: string): string => `${/^[AEIO]/.test(kind) ? 'an' : 'a'} ${kind}`;

/** Internal observation of one byte token the definition walk has written. */
export type ObserveNamedBytes = (path: readonly (string | number)[], bytes: Uint8Array) => void;
