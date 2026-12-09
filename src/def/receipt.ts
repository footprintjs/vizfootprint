/**
 * A RECEIPT — how a declaration's values were made, carried with it.
 *
 * A column a host computed (a score, a rank, a cluster) lands with its values,
 * and nothing in the values says which formula made them, with which
 * parameters, from which inputs. A receipt is that: a small free-form record
 * (`{ formula: 'zscore', parameters: { window: 7 }, inputs: { cases: 'sha256:…' } }`)
 * stored on the declaration, so it rides the commit and is served back
 * unchanged wherever the declaration is.
 *
 * The library does not interpret it: no key is read, nothing is dispatched on.
 * It judges only that it is DATA a log can carry (text, finite numbers,
 * true/false, null, lists and records, no cycle, no getter) and that it is
 * small: at most {@link RECEIPT_MAX_BYTES} bytes as JSON, nested at most
 * {@link RECEIPT_MAX_DEPTH} levels. Past either bound it is refused in words,
 * at the door, and nothing lands.
 */

/** A value a receipt may hold. */
export type ReceiptValue = string | number | boolean | null | readonly ReceiptValue[] | { readonly [name: string]: ReceiptValue };

/** A receipt: a record of named values, inert to the library. */
export type Receipt = { readonly [name: string]: ReceiptValue };

/** The most bytes a receipt may take as JSON text (UTF-8). Room for a formula, its parameters and several digests; not for the inputs themselves. */
export const RECEIPT_MAX_BYTES = 4096;

/** The deepest a receipt may nest, the receipt itself being level 1. */
export const RECEIPT_MAX_DEPTH = 16;

const encoder = new TextEncoder();

function kindOf(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'number') return `the number ${String(value)}`;
  if (typeof value === 'function') return 'a function';
  if (typeof value !== 'object') return `a ${typeof value}`;
  const name = (Object.getPrototypeOf(value) as { constructor?: { name?: unknown } } | null)?.constructor?.name;
  // `Object` here is an object whose prototype has one of its own (made with `Object.create({})`): not the plain record a receipt is
  if (name === 'Object') return 'an object whose prototype is not a plain record\'s';
  return typeof name === 'string' && name.length > 0 ? `a ${name}` : 'an object';
}

/** A plain record: made by `{}` or JSON, or with no prototype at all. */
function isPlainRecord(value: object): boolean {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Where a value sits, as a path a person can read: `.parameters.window`, `.inputs[2]`. */
function pathOf(parent: string, name: string | number): string {
  return typeof name === 'number' ? `${parent}[${String(name)}]` : `${parent}.${name}`;
}

/** The sentence for a receipt past the count of values it may hold. */
const tooMany = (where: string): string =>
  `${where} holds more than ${String(RECEIPT_MAX_BYTES)} values, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`;

/** The sentence for a receipt past its bytes, when they are known exactly or known to be at least `bytes`. */
const tooLarge = (where: string, bytes: number, atLeast: boolean): string =>
  `${where} is ${atLeast ? 'more than ' : ''}${String(atLeast ? RECEIPT_MAX_BYTES : bytes)} bytes as JSON, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`;

/**
 * Judge a receipt. Pushes ONE sentence for the first problem, naming where it
 * is, and returns; never throws and never runs a getter.
 *
 * THE BOUND REFUSES BEFORE THE WORK. Every node's children are COUNTED before
 * any is read — an array by its `length`, a record's names one at a time with
 * an exit at the bound — and the walk refuses as soon as the running count of
 * values, or a lower bound of the bytes (every text and every name is at least
 * one byte per UTF-16 unit), would pass the bound. So a list whose `length` is
 * 2^32 − 1 with nothing in it, a record with a million names or a text of a
 * million characters costs a few reads, not a million. A record's names come
 * from ONE `Reflect.ownKeys` and are counted before any of them is read; a name
 * that is a symbol, or not enumerable, is refused (a log would drop it). Each child is read as
 * ONE own data descriptor, so a getter is refused and never called. A node on
 * its own path is a cycle and is refused, not walked; depth is bounded.
 *
 * A Proxy cannot be told from the object it wraps by any portable test, so its
 * traps may answer the bounded reads above; the walk ends by copying the
 * (now bounded) receipt with `structuredClone`, which refuses any Proxy without
 * running its traps, and the bytes are counted on that copy.
 */
export function judgeReceipt(receipt: unknown, where: string, problems: string[]): void {
  if (typeof receipt !== 'object' || receipt === null || Array.isArray(receipt) || !isPlainRecord(receipt)) {
    problems.push(`${where} must be a record of named values (formula, parameters, digests), and it is ${Array.isArray(receipt) ? 'a list' : kindOf(receipt)}`);
    return;
  }
  // depth-first, with the ancestors on the path, so a value that holds one of its own ancestors is a cycle and a value shared twice is not
  const stack: { readonly value: unknown; readonly path: string; readonly depth: number; readonly ancestors: readonly object[] }[] = [{ value: receipt, path: '', depth: 1, ancestors: [] }];
  let values = 1;
  let leastBytes = 2; // `{}`
  const counted = (more: number, bytes: number): boolean => {
    values += more;
    leastBytes += bytes;
    if (values > RECEIPT_MAX_BYTES) problems.push(tooMany(where));
    else if (leastBytes > RECEIPT_MAX_BYTES) problems.push(tooLarge(where, leastBytes, true));
    else return true;
    return false;
  };
  while (stack.length > 0) {
    const { value, path, depth, ancestors } = stack.pop()!;
    if (value === null || typeof value === 'boolean') continue;
    if (typeof value === 'string') {
      if (!counted(0, value.length)) return;
      continue;
    }
    if (typeof value === 'number') {
      if (Number.isFinite(value)) continue;
      problems.push(`${where}${path} is ${kindOf(value)}, which a receipt cannot hold — a receipt holds text, finite numbers, true/false, null, lists and records`);
      return;
    }
    if (typeof value !== 'object' || (!Array.isArray(value) && !isPlainRecord(value))) {
      problems.push(`${where}${path} is ${kindOf(value)}, which a receipt cannot hold — a receipt holds text, finite numbers, true/false, null, lists and records`);
      return;
    }
    if (ancestors.includes(value)) {
      problems.push(`${where}${path} holds itself — a receipt is a tree of values`);
      return;
    }
    if (depth > RECEIPT_MAX_DEPTH) {
      problems.push(`${where}${path} nests deeper than ${String(RECEIPT_MAX_DEPTH)} levels, the most a receipt may`);
      return;
    }
    const inside = [...ancestors, value];
    const names: (string | number)[] = [];
    if (Array.isArray(value)) {
      // the length is read once, as a data descriptor (never through a `get`), and counted before any element is
      const length = Object.getOwnPropertyDescriptor(value, 'length')?.value as number;
      if (!counted(length, length)) return;
      for (let at = 0; at < length; at += 1) names.push(at);
    } else {
      // the record's own names, COUNTED before any descriptor is read: one call, whatever the record is
      // (a Proxy's `ownKeys` answers it once, and no other trap runs for a record past the bound)
      const own = Reflect.ownKeys(value);
      if (!counted(own.length, 0)) return;
      for (const name of own) {
        if (typeof name === 'symbol') {
          problems.push(`${where}${path} has a value named by a symbol, which a receipt cannot hold — a receipt is plain data`);
          return;
        }
        if (!counted(0, name.length + 3)) return;
        names.push(name);
      }
    }
    for (let at = names.length - 1; at >= 0; at -= 1) {
      const name = names[at]!;
      const descriptor = Object.getOwnPropertyDescriptor(value, name);
      if (descriptor === undefined || !('value' in descriptor) || descriptor.enumerable !== true) {
        const what = descriptor === undefined ? 'a hole' : !('value' in descriptor) ? 'a getter' : 'hidden (not enumerable)';
        problems.push(`${where}${pathOf(path, name)} is ${what}, which a receipt cannot hold — a receipt is plain data`);
        return;
      }
      stack.push({ value: descriptor.value, path: pathOf(path, name), depth: depth + 1, ancestors: inside });
    }
  }
  // bounded now: copy it once, which refuses a Proxy without running its traps, and count the copy's bytes
  let copy: unknown;
  try {
    copy = structuredClone(receipt);
  } catch {
    problems.push(`${where} holds a value a record cannot copy (a Proxy, say), which a receipt cannot hold — a receipt is plain data`);
    return;
  }
  const bytes = encoder.encode(JSON.stringify(copy)).length;
  if (bytes > RECEIPT_MAX_BYTES) problems.push(tooLarge(where, bytes, false));
}
