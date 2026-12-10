/**
 * `admitStrings`: a list of texts read as data, bounded. Every case is one
 * call; the hooks of a hostile list are counted, and none runs.
 */
import { describe, expect, it } from 'vitest';
import { admitIds, admitStrings } from './strings.js';

describe('a list of texts', () => {
  it.each([
    ['an empty list', [], 5, { strings: [], whole: true }],
    ['a list shorter than the bound', ['a', 'b'], 5, { strings: ['a', 'b'], whole: true }],
    ['a list as long as the bound', ['a', 'b', 'c'], 3, { strings: ['a', 'b', 'c'], whole: true }],
    ['a list longer than the bound: the first entries, and not whole', ['a', 'b', 'c', 'd'], 3, { strings: ['a', 'b', 'c'], whole: false }],
    ['a bound of nothing', ['a'], 0, { strings: [], whole: false }],
    ['the empty text is a text', ['', ''], 5, { strings: ['', ''], whole: true }],
  ] as [string, unknown, number, unknown][])('%s', (_name, value, most, expected) => {
    expect(admitStrings(value, most)).toEqual(expected);
  });

  it('the list handed back is a new one', () => {
    const sent = ['a', 'b'];
    const read = admitStrings(sent, 5);
    expect('strings' in read && read.strings).not.toBe(sent);
  });

  it.each([
    ['undefined', undefined], ['null', null], ['a text', 'ab'], ['a number', 2], ['an object with a length', { length: 1, 0: 'a' }],
    ['a set', new Set(['a'])], ['a typed array', new Uint8Array(2)],
  ] as [string, unknown][])('%s is not a list', (_name, value) => {
    expect(admitStrings(value, 5)).toEqual({ refused: 'not-a-list' });
  });

  it.each([
    ['a number', ['a', 1]], ['null', [null]], ['undefined', ['a', undefined]], ['an object', [{}]], ['a list', [['a']]], ['a boxed text', [new String('a')]],
  ] as [string, unknown[]][])('an entry that is %s refuses the list', (_name, value) => {
    expect(admitStrings(value, 5)).toEqual({ refused: 'not-a-string' });
  });

  it('a hole refuses the list, and so does a getter, which is not run', () => {
    // eslint-disable-next-line no-sparse-arrays
    expect(admitStrings(['a', , 'c'], 5)).toEqual({ refused: 'not-data' });
    let runs = 0;
    const list = ['a'];
    Object.defineProperty(list, 1, { get: () => { runs += 1; return 'b'; }, enumerable: true, configurable: true });
    expect(admitStrings(list, 5)).toEqual({ refused: 'not-data' });
    expect(runs).toBe(0);
  });

  it('nothing past the bound is read: a getter, a hole or a number there is never met', () => {
    let runs = 0;
    const list: unknown[] = ['a', 'b'];
    Object.defineProperty(list, 2, { get: () => { runs += 1; return 'c'; }, enumerable: true, configurable: true });
    list[4] = 7;
    expect(admitStrings(list, 2)).toEqual({ strings: ['a', 'b'], whole: false });
    expect(runs).toBe(0);
  });

  it('a Proxy over a list is read as its data: its `get` and `has` hooks run zero times', () => {
    let hooks = 0;
    const watched = new Proxy(['a', 'b', 'c'], {
      get: (list, key, receiver) => { hooks += 1; return Reflect.get(list, key, receiver) as unknown; },
      has: (list, key) => { hooks += 1; return Reflect.has(list, key); },
    });
    expect(admitStrings(watched, 2)).toEqual({ strings: ['a', 'b'], whole: false });
    expect(hooks).toBe(0);
  });

  it('a Proxy that lies about its length is refused where the length is no count, and read by its own word where it is', () => {
    const lengthOf = (value: unknown) => new Proxy(['a', 'b'], {
      getOwnPropertyDescriptor: (list, key) => (key === 'length' ? { value, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(list, key)),
    });
    for (const value of ['2', -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) expect(admitStrings(lengthOf(value), 5)).toEqual({ refused: 'not-a-list' });
    // a length past its data: the index it names holds nothing, so the list is refused
    expect(admitStrings(lengthOf(3), 5)).toEqual({ refused: 'not-data' });
    expect(admitStrings(lengthOf(1), 5)).toEqual({ strings: ['a'], whole: true });
  });

  it('never throws: a hook that throws and a revoked Proxy are refused', () => {
    const throwing = new Proxy(['a'], { getOwnPropertyDescriptor: () => { throw new Error('made up'); } });
    const revoked = Proxy.revocable<string[]>([], {});
    revoked.revoke();
    expect(admitStrings(throwing, 5)).toEqual({ refused: 'not-data' });
    expect(admitStrings(revoked.proxy, 5)).toEqual({ refused: 'not-data' });
  });
});

describe('a list of row ids', () => {
  it('text is read as written, a number as its shortest decimal and a bigint as its decimal (`rowIdText`), by the same bounded read', () => {
    expect(admitIds(['a', '01', 1, -0, 2.5, -7, 10n], 10)).toEqual({ strings: ['a', '01', '1', '0', '2.5', '-7', '10'], whole: true });
    expect(admitIds([1, 2, 3], 2)).toEqual({ strings: ['1', '2'], whole: false });
    expect(admitIds('1', 5)).toEqual({ refused: 'not-a-list' });
    // eslint-disable-next-line no-sparse-arrays
    expect(admitIds([1, , 3], 5)).toEqual({ refused: 'not-data' });
  });

  it.each([
    ['not a number', [Number.NaN]], ['an infinity', [1, -Infinity]], ['true', [true]], ['null', [null]], ['an object', [{ id: 1 }]], ['a number past 2^53 - 1', [1, 9007199254740992]], ['1e21', [1e21]],
  ] as [string, unknown[]][])('an entry that is %s names no row and refuses the list', (_name, value) => {
    expect(admitIds(value, 5)).toEqual({ refused: 'not-an-id' });
  });
});
