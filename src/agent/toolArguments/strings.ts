/**
 * `admitIds(value, most)`: a list of row ids, read as data, at most `most` of
 * them, each handed back as text. `admit` hands a value under a listed name on
 * as it received it; a reader that needs the ids of a list asks here, so a
 * list is read the way an object is: each index once, off its own data
 * descriptor.
 *
 * Each entry is read by the library's one reading of a row id
 * (`../../data/rowId.ts` · `rowIdText`): text as written, a number no further
 * than 2^53 - 1 from zero as its shortest decimal (`1` → `'1'`), a bigint as
 * its decimal.
 *
 * No getter runs and no `get` trap runs: the length and every index are read
 * with `Object.getOwnPropertyDescriptor`, and a hole, an accessor or an entry
 * that names no row refuses the list whole. Nothing past `most` is read, so
 * `whole` is `false` for a longer list and says nothing of what was not read.
 */
import { rowIdText } from '../../data/rowId.js';

/** Why a value was not read as a list of row ids. */
export type StringsRefused =
  /** Not an array, or an array whose length is not a whole number an array can have. */
  | 'not-a-list'
  /** An index that holds no plain value (a hole, a getter), or a read that threw (a Proxy trap). */
  | 'not-data'
  /** An entry that names no row (`rowIdText`): not text, a bigint, or a number no further than 2^53 - 1 from zero. */
  | 'not-an-id';

export type AdmittedStrings =
  /** The entries read, in order. `whole` is `false` when the list is longer than was read. */
  | { readonly strings: readonly string[]; readonly whole: boolean }
  | { readonly refused: StringsRefused };

/** Read at most `most` entries of `value` as row ids. Never throws. */
export function admitIds(value: unknown, most: number): AdmittedStrings {
  try {
    // `Array.isArray` asks no trap of a Proxy: it reads what the Proxy is of
    if (!Array.isArray(value)) return { refused: 'not-a-list' };
    // an array's `length` is its own data property, also when a Proxy answers for it
    const length: unknown = Object.getOwnPropertyDescriptor(value, 'length')!.value;
    if (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0) return { refused: 'not-a-list' };
    const taken = Math.min(length, most);
    const strings: string[] = [];
    for (let at = 0; at < taken; at += 1) {
      const entry = Object.getOwnPropertyDescriptor(value, at);
      if (entry === undefined || !('value' in entry)) return { refused: 'not-data' };
      const text = rowIdText(entry.value);
      if (text === undefined) return { refused: 'not-an-id' };
      strings.push(text);
    }
    return { strings, whole: length <= most };
  } catch {
    // only reading the caller's value can throw here: a Proxy trap, or a revoked Proxy
    return { refused: 'not-data' };
  }
}
