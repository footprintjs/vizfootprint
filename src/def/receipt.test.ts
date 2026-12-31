/**
 * A RECEIPT — judged as data, bounded at the door, never interpreted.
 *
 * The case table is the list of what a receipt may and may not hold, one
 * sentence each; the bound tests sit exactly at and one past each limit.
 */
import { describe, expect, it, vi } from 'vitest';
import { judgeReceipt, RECEIPT_MAX_BYTES, RECEIPT_MAX_DEPTH } from './receipt.js';
import { validateBuiltinAnalysis } from './builtinAnalyses.js';

const problemsOf = (receipt: unknown): string[] => {
  const problems: string[] = [];
  judgeReceipt(receipt, 'r', problems);
  return problems;
};

const HOLDS = 'which a receipt cannot hold — a receipt holds text, finite numbers, true/false, null, lists and records';

const CASES: ReadonlyArray<{ readonly name: string; readonly receipt: unknown; readonly problems: readonly string[] }> = [
  { name: 'a formula, its parameters and digests', receipt: { formula: 'zscore', parameters: { window: 7, robust: true, of: null }, inputs: ['sha256:ab', 'sha256:cd'] }, problems: [] },
  { name: 'an empty record', receipt: {}, problems: [] },
  { name: 'a record with no prototype', receipt: Object.assign(Object.create(null) as object, { formula: 'rank' }), problems: [] },
  { name: 'keys named like Object.prototype members, parsed from JSON', receipt: JSON.parse('{"__proto__":{"a":1},"constructor":"c","toString":2}') as unknown, problems: [] },
  { name: 'the same value twice is not a cycle', receipt: (() => { const shared = { a: 1 }; return { x: shared, y: shared }; })(), problems: [] },
  { name: 'a list', receipt: ['zscore'], problems: ['r must be a record of named values (formula, parameters, digests), and it is a list'] },
  { name: 'text', receipt: 'zscore', problems: ['r must be a record of named values (formula, parameters, digests), and it is a string'] },
  { name: 'null', receipt: null, problems: ['r must be a record of named values (formula, parameters, digests), and it is null'] },
  { name: 'an object with no prototype and no constructor', receipt: { inner: Object.create(Object.create(null) as object) as object }, problems: [`r.inner is an object, ${HOLDS}`] },
  { name: 'an instance of a class', receipt: new (class Recipe {})(), problems: ['r must be a record of named values (formula, parameters, digests), and it is a Recipe'] },
  { name: 'an object with a foreign prototype and no constructor name', receipt: Object.create({}) as object, problems: ['r must be a record of named values (formula, parameters, digests), and it is an object whose prototype is not a plain record\'s'] },
  { name: 'a Map', receipt: new Map(), problems: ['r must be a record of named values (formula, parameters, digests), and it is a Map'] },
  { name: 'a NaN inside', receipt: { parameters: { alpha: Number.NaN } }, problems: [`r.parameters.alpha is the number NaN, ${HOLDS}`] },
  { name: 'a function inside', receipt: { run: () => 1 }, problems: [`r.run is a function, ${HOLDS}`] },
  { name: 'undefined inside a list', receipt: { inputs: ['a', undefined] }, problems: [`r.inputs[1] is undefined, ${HOLDS}`] },
  { name: 'a Date inside', receipt: { at: new Date(0) }, problems: [`r.at is a Date, ${HOLDS}`] },
  { name: 'a big integer inside', receipt: { n: 1n }, problems: [`r.n is a bigint, ${HOLDS}`] },
  { name: 'a getter inside is never run', receipt: Object.defineProperty({}, 'digest', { get: () => { throw new Error('ran'); }, enumerable: true }), problems: ['r.digest is a getter, which a receipt cannot hold — a receipt is plain data'] },
  { name: 'a hole in a list', receipt: { inputs: [1, , 3] }, problems: ['r.inputs[1] is a hole, which a receipt cannot hold — a receipt is plain data'] },
  { name: 'a value that holds itself', receipt: (() => { const r: Record<string, unknown> = { a: {} }; (r['a'] as Record<string, unknown>)['back'] = r; return r; })(), problems: ['r.a.back holds itself — a receipt is a tree of values'] },
];

describe('judgeReceipt — what a receipt may hold', () => {
  it.each(CASES)('$name', ({ receipt, problems }) => {
    expect(problemsOf(receipt)).toEqual(problems);
  });
});

describe('judgeReceipt — the bounds', () => {
  /** A receipt of exactly `bytes` bytes as JSON: `{"d":"…"}` is 8 bytes around the text. */
  const ofBytes = (bytes: number) => ({ d: 'x'.repeat(bytes - 8) });

  it(`takes ${String(RECEIPT_MAX_BYTES)} bytes as JSON and refuses one more, saying how many`, () => {
    expect(new TextEncoder().encode(JSON.stringify(ofBytes(RECEIPT_MAX_BYTES))).length).toBe(RECEIPT_MAX_BYTES);
    expect(problemsOf(ofBytes(RECEIPT_MAX_BYTES))).toEqual([]);
    expect(problemsOf(ofBytes(RECEIPT_MAX_BYTES + 1))).toEqual([
      `r is ${String(RECEIPT_MAX_BYTES + 1)} bytes as JSON, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`,
    ]);
  });

  it('counts bytes, not characters', () => {
    // 'é' is two bytes in UTF-8: half as many characters reach the bound
    expect(problemsOf({ d: 'é'.repeat((RECEIPT_MAX_BYTES - 8) / 2) })).toEqual([]);
    expect(problemsOf({ d: 'é'.repeat((RECEIPT_MAX_BYTES - 8) / 2 + 1) })).toHaveLength(1);
  });

  it('stops walking past the bound, so a huge value costs no more than a legal one', () => {
    const huge = { list: Array.from({ length: 1_000_000 }, () => 0) };
    expect(problemsOf(huge)).toEqual([`r holds more than ${String(RECEIPT_MAX_BYTES)} values, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`]);
  });

  it('counts a name before it reads the value under it, so one long name is refused alone', () => {
    expect(problemsOf({ ['k'.repeat(RECEIPT_MAX_BYTES)]: 1 })).toEqual([
      `r is more than ${String(RECEIPT_MAX_BYTES)} bytes as JSON, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`,
    ]);
  });

  it(`nests ${String(RECEIPT_MAX_DEPTH)} levels and refuses the next`, () => {
    const nested = (levels: number): Record<string, unknown> => (levels === 1 ? { leaf: 1 } : { in: nested(levels - 1) });
    expect(problemsOf(nested(RECEIPT_MAX_DEPTH))).toEqual([]);
    expect(problemsOf(nested(RECEIPT_MAX_DEPTH + 1))).toEqual([`r${'.in'.repeat(RECEIPT_MAX_DEPTH)} nests deeper than ${String(RECEIPT_MAX_DEPTH)} levels, the most a receipt may`]);
  });
});

describe('a receipt on a record — at the def door', () => {
  const judge = (decl: unknown): string[] => {
    const problems: string[] = [];
    validateBuiltinAnalysis(decl, 'analyses["a"]', problems);
    return problems;
  };
  const DERIVE = { builtin: 'derive', name: 'rate', column: { ops: 1, kind: 'row', expr: { col: 'cases' } } };

  it('a derive and a keyed column may carry one; it is judged where it sits', () => {
    expect(judge({ ...DERIVE, receipt: { formula: 'cases' } })).toEqual([]);
    expect(judge({ builtin: 'keyedColumn', table: 'cells', name: 'score', values: [['a', 1]], receipt: { formula: 'zscore' } })).toEqual([]);
    expect(judge({ ...DERIVE, receipt: { at: Number.POSITIVE_INFINITY } })).toEqual([`analyses["a"].receipt.at is the number Infinity, ${HOLDS}`]);
    expect(judge({ ...DERIVE, receipt: 'zscore' })).toEqual(['analyses["a"].receipt, if present, must be a record of named values (formula, parameters, digests)']);
  });

  it('a keyed column with no pairs is refused in its own words', () => {
    expect(judge({ builtin: 'keyedColumn', table: 'cells', name: 'score', values: [] })).toEqual(['analyses["a"].values must be a non-empty list of [key, value] pairs (the "keyedColumn" analysis needs it)']);
  });

  it('no other builtin takes one — a receipt is not an option of an analysis that computes its own answer', () => {
    expect(judge({ builtin: 'groupBy', by: 'disease', measure: 'cases', receipt: {} })).toEqual([
      'analyses["a"].receipt is not an option of the "groupBy" analysis — it takes by, measure, and optionally name, id',
    ]);
  });
});

describe('judgeReceipt — the bound refuses before the work', () => {
  const TOO_MANY = `r holds more than ${String(RECEIPT_MAX_BYTES)} values, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`;
  const TOO_LARGE = `r is more than ${String(RECEIPT_MAX_BYTES)} bytes as JSON, past the ${String(RECEIPT_MAX_BYTES)} bytes a receipt may take — keep digests of large inputs, not the inputs`;

  /** A proxy over `target` that counts every trap it answers, and lets each one through. */
  function counting<T extends object>(target: T): { readonly proxy: T; readonly calls: () => number } {
    let calls = 0;
    const handler: ProxyHandler<T> = {};
    for (const trap of ['get', 'getOwnPropertyDescriptor', 'ownKeys', 'getPrototypeOf', 'has'] as const) {
      (handler as Record<string, unknown>)[trap] = (...args: unknown[]) => {
        calls += 1;
        return (Reflect[trap] as (...a: unknown[]) => unknown)(...args);
      };
    }
    return { proxy: new Proxy(target, handler), calls: () => calls };
  }

  it('a list whose length is 2^32 − 1 with nothing in it is refused by its length, before any element is read', () => {
    const empty: unknown[] = [];
    empty.length = 2 ** 32 - 1;
    const { proxy, calls } = counting(empty);
    expect(problemsOf({ list: proxy })).toEqual([TOO_MANY]);
    expect(calls()).toBeLessThanOrEqual(2);
  });

  it('a record with far more names than the bound is refused on the count of its names, before any is read', () => {
    const wide: Record<string, number> = {};
    for (let at = 0; at < 200_000; at += 1) wide[`k${String(at)}`] = at;
    const { proxy, calls } = counting(wide);
    expect(problemsOf({ wide: proxy })).toEqual([TOO_MANY]);
    // the prototype check and the one list of names: no descriptor, no value
    expect(calls()).toBeLessThanOrEqual(2);
  });

  it('a text of a million characters is refused on its length, without being copied or encoded', () => {
    const copy = vi.spyOn(globalThis, 'structuredClone');
    const encode = vi.spyOn(TextEncoder.prototype, 'encode');
    try {
      expect(problemsOf({ text: 'x'.repeat(1_000_000) })).toEqual([TOO_LARGE]);
      expect([copy.mock.calls.length, encode.mock.calls.length]).toEqual([0, 0]);
      // a small one is copied and encoded once, so the two counters do count
      expect(problemsOf({ text: 'x' })).toEqual([]);
      expect([copy.mock.calls.length, encode.mock.calls.length]).toEqual([1, 1]);
    } finally {
      copy.mockRestore();
      encode.mockRestore();
    }
  });

  it('a chain ten thousand deep is refused at the depth bound, before anything below it is read', () => {
    let below: Record<string, unknown> = { leaf: 1 };
    for (let at = 0; at < 10_000; at += 1) below = { in: below };
    const { proxy, calls } = counting(below);
    let chain: Record<string, unknown> = proxy;
    for (let at = 0; at < RECEIPT_MAX_DEPTH; at += 1) chain = { in: chain };
    expect(problemsOf(chain)).toEqual([`r${'.in'.repeat(RECEIPT_MAX_DEPTH)} nests deeper than ${String(RECEIPT_MAX_DEPTH)} levels, the most a receipt may`]);
    // its prototype, to know it for a record; no name, no value
    expect(calls()).toBe(1);
  });

  it('a cycle is refused, not walked', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(problemsOf({ loop })).toEqual(['r.loop.self holds itself — a receipt is a tree of values']);
  });

  it('a getter is never run — not one that throws, not one that counts', () => {
    let ran = 0;
    const counted = Object.defineProperty({}, 'n', { get: () => (ran += 1), enumerable: true });
    const throwing = Object.defineProperty({}, 'n', { get: () => { throw new Error('ran'); }, enumerable: true });
    expect(problemsOf({ counted })).toEqual(['r.counted.n is a getter, which a receipt cannot hold — a receipt is plain data']);
    expect(problemsOf({ throwing })).toEqual(['r.throwing.n is a getter, which a receipt cannot hold — a receipt is plain data']);
    expect(ran).toBe(0);
  });

  it('a name a log would drop is refused: a symbol, or a name that is not enumerable', () => {
    expect(problemsOf({ inner: { [Symbol('s')]: 1 } })).toEqual(['r.inner has a value named by a symbol, which a receipt cannot hold — a receipt is plain data']);
    expect(problemsOf({ inner: Object.defineProperty({}, 'quiet', { value: 1, enumerable: false }) })).toEqual(['r.inner.quiet is hidden (not enumerable), which a receipt cannot hold — a receipt is plain data']);
  });

  it('a Proxy is refused in words, its traps answering only a bounded few reads', () => {
    const { proxy, calls } = counting({ formula: 'zscore', parameters: { window: 7 } });
    expect(problemsOf({ made: proxy })).toEqual(['r holds a value a record cannot copy (a Proxy, say), which a receipt cannot hold — a receipt is plain data']);
    // the prototype, the names, one descriptor per name; never a `get`
    expect(calls()).toBeLessThanOrEqual(4);
  });

  it('a receipt just under each bound is taken, and comes back unchanged', () => {
    const many = { list: Array.from({ length: RECEIPT_MAX_BYTES / 2 - 8 }, () => 0) }; // `0,` per value: just under the bytes
    const deep = ((levels: number): Record<string, unknown> => {
      let node: Record<string, unknown> = { leaf: 1 };
      for (let at = 1; at < levels; at += 1) node = { in: node };
      return node;
    })(RECEIPT_MAX_DEPTH);
    const wide = Object.fromEntries(Array.from({ length: 300 }, (_, at) => [`k${String(at)}`, at]));
    for (const receipt of [many, deep, wide, { text: 'x'.repeat(RECEIPT_MAX_BYTES - 11) }]) {
      expect(problemsOf(receipt)).toEqual([]);
      expect(structuredClone(receipt)).toEqual(receipt);
    }
  });
});
