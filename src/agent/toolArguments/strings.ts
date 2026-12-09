/**
 * `admitStrings(value, most)`: a list of texts, read as data, at most `most` of
 * them. `admit` hands a value under a listed name on as it received it; a
 * reader that needs the texts of a list asks here, so a list is read the way
 * an object is: each index once, off its own data descriptor.
 *
 * No getter runs and no `get` trap runs: the length and every index are read
 * with `Object.getOwnPropertyDescriptor`, and a hole, an accessor or an entry
 * that is not a string refuses the list whole. Nothing past `most` is read, so
 * `whole` is `false` for a longer list and says nothing of what was not read.
 */

/** Why a value was not read as a list of texts. */
export type StringsRefused =
  /** Not an array, or an array whose length is not a whole number an array can have. */
  | 'not-a-list'
  /** An index that holds no plain value (a hole, a getter), or a read that threw (a Proxy trap). */
  | 'not-data'
  /** An entry that is not a string. */
  | 'not-a-string';

export type AdmittedStrings =
  /** The entries read, in order. `whole` is `false` when the list is longer than was read. */
  | { readonly strings: readonly string[]; readonly whole: boolean }
  | { readonly refused: StringsRefused };

/** Read at most `most` entries of `value` as texts. Never throws. */
export function admitStrings(value: unknown, most: number): AdmittedStrings {
  try {
    // `Array.isArray` asks no trap of a Proxy: it reads what the Proxy is of
    if (!Array.isArray(value)) return { refused: 'not-a-list' };
    // an array's `length` is its own data property, also when a Proxy answers for it
    const length: unknown = Object.getOwnPropertyDescriptor(value, 'length')!.value;
    if (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0) return { refused: 'not-a-list' };
    const read = Math.min(length, most);
    const strings: string[] = [];
    for (let at = 0; at < read; at += 1) {
      const entry = Object.getOwnPropertyDescriptor(value, at);
      if (entry === undefined || !('value' in entry)) return { refused: 'not-data' };
      if (typeof entry.value !== 'string') return { refused: 'not-a-string' };
      strings.push(entry.value);
    }
    return { strings, whole: length <= most };
  } catch {
    // only reading the caller's value can throw here: a Proxy trap, or a revoked Proxy
    return { refused: 'not-data' };
  }
}
