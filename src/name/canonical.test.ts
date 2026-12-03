/**
 * canonical.test.ts — the one canonical text, rule by rule, the complete list
 * of different values that share a text, every refusal with its sentence, the
 * depth and length bounds, caller code that throws, the quoting of caller
 * text, and two properties: equal to today's `stableJson` on what it
 * accepts with finite numbers, and equal to foottrace's RFC 8785
 * `canonicalizeJson` on JSON data (it is synchronous, so it is called here),
 * plus RFC 8785's own published examples.
 */
import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { CANONICAL_JSON_CEILINGS, canonicalizeJson } from 'foottrace/canonical-json';
import { stableJson } from '../source/stableJson.js';
import { canonicalText, MAX_DEPTH, MAX_TEXT_LENGTH } from './canonical.js';
import { quote } from './quote.js';
import { extendedValue, jsonValue, seeded } from './generate.coverage.helpers.js';

/** Set a key as an own, enumerable data property, `__proto__` included. */
const withKey = (record: object, key: string, value: unknown): object =>
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });

/** Arrays nested `depth` deep, built without recursion. */
const nested = (depth: number): unknown => {
  let value: unknown = 1;
  for (let i = 0; i < depth; i++) value = [value];
  return value;
};

describe('rule 1: JSON data is written as RFC 8785 writes it', () => {
  it('RFC 8785 §3.2.4, the whole example: whitespace gone, keys sorted, numbers and strings in their one spelling', () => {
    const input = JSON.parse(
      '{"numbers": [333333333.33333329, 1E30, 4.50, 2e-3, 0.000000000000000000000000001], "string": "\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/", "literals": [null, true, false]}',
    );
    expect(canonicalText(input)).toBe('{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}');
  });

  it('RFC 8785 §3.2.3, the sorting example: by UTF-16 code units, so U+1F600 (a surrogate pair, D83D) sorts before U+FB33', () => {
    const input = { '€': 'Euro Sign', '\r': 'Carriage Return', 'דּ': 'Hebrew Letter Dalet With Dagesh', '1': 'One', '😀': 'Emoji: Grinning Face', '\u0080': 'Control', 'ö': 'Latin Small Letter O With Diaeresis' };
    const keys = Object.keys(JSON.parse(canonicalText(input)) as object);
    expect(canonicalText(input).indexOf('😀')).toBeLessThan(canonicalText(input).indexOf('דּ'));
    expect(canonicalText(input)).toBe(
      `{"\\r":"Carriage Return","1":"One","\u0080":"Control","ö":"Latin Small Letter O With Diaeresis","€":"Euro Sign","😀":"Emoji: Grinning Face","דּ":"Hebrew Letter Dalet With Dagesh"}`,
    );
    expect(keys).toHaveLength(7);
  });

  it.each([
    // RFC 8785 Appendix B: an IEEE 754 bit pattern, and the text ECMAScript prints for it
    ['0000000000000000', '0'],
    ['8000000000000000', '0'],
    ['0000000000000001', '5e-324'],
    ['8000000000000001', '-5e-324'],
    ['7fefffffffffffff', '1.7976931348623157e+308'],
    ['ffefffffffffffff', '-1.7976931348623157e+308'],
    ['4340000000000000', '9007199254740992'],
    ['c340000000000000', '-9007199254740992'],
    ['4430000000000000', '295147905179352830000'],
    ['44b52d02c7e14af5', '9.999999999999997e+22'],
    ['44b52d02c7e14af6', '1e+23'],
    ['44b52d02c7e14af7', '1.0000000000000001e+23'],
    ['444b1ae4d6e2ef4e', '999999999999999700000'],
    ['444b1ae4d6e2ef4f', '999999999999999900000'],
    ['444b1ae4d6e2ef50', '1e+21'],
    ['3eb0c6f7a0b5ed8c', '9.999999999999997e-7'],
    ['3eb0c6f7a0b5ed8d', '0.000001'],
    ['41b3de4355555553', '333333333.3333332'],
    ['41b3de4355555554', '333333333.33333325'],
    ['41b3de4355555555', '333333333.3333333'],
    ['41b3de4355555556', '333333333.3333334'],
    ['41b3de4355555557', '333333333.33333343'],
    ['becbf647612f3696', '-0.0000033333333333333333'],
    ['43143ff3c1cb0959', '1424953923781206.2'],
  ])('the number with bits %s is %s', (bits, text) => {
    const view = new DataView(new ArrayBuffer(8));
    view.setBigUint64(0, BigInt(`0x${bits}`));
    expect(canonicalText(view.getFloat64(0))).toBe(text);
  });

  it('a lone surrogate is escaped as JSON.stringify escapes it, in a value and in a key', () => {
    expect(canonicalText('\ud800')).toBe('"\\ud800"');
    expect(canonicalText({ '\udfff': 1 })).toBe('{"\\udfff":1}');
    expect(canonicalText('\ud800')).not.toBe(canonicalText('�'));
  });
});

describe('rule 2: beyond JSON', () => {
  it('a key whose value is undefined is dropped', () => {
    expect(canonicalText({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(canonicalText({ b: undefined })).toBe('{}');
  });

  it('a hole or undefined in an array is null', () => {
    // eslint-disable-next-line no-sparse-arrays
    expect(canonicalText([1, , undefined, null])).toBe('[1,null,null,null]');
    expect(canonicalText(new Array(2))).toBe('[null,null]');
  });

  it('a value with toJSON is what toJSON returns, asked with its key, once', () => {
    expect(canonicalText(new Date('2026-01-02T03:04:05.006Z'))).toBe('"2026-01-02T03:04:05.006Z"');
    const keys: string[] = [];
    const spy = { toJSON: (key: string) => (keys.push(key), 'seen') };
    expect(canonicalText({ k: spy, list: [spy] })).toBe('{"k":"seen","list":["seen"]}');
    expect(keys).toEqual(['k', '0']);
    expect(canonicalText({ toJSON: () => ({ b: 2, a: 1 }) })).toBe('{"a":1,"b":2}');
    // what toJSON returns is not asked for its own toJSON: a Date returned is a Date, which has no text
    expect(() => canonicalText({ toJSON: () => new Date(0) })).toThrow('canonicalText: the value is an object of the kind "Date", which has no canonical text');
    // …and undefined from toJSON is undefined: dropped under a key, null in an array, refused as the whole value
    expect(canonicalText({ a: { toJSON: () => undefined }, b: [{ toJSON: () => undefined }] })).toBe('{"b":[null]}');
    expect(() => canonicalText({ toJSON: () => undefined })).toThrow('canonicalText: the value is undefined, which has no canonical text');
    // a function that carries a toJSON is what that returns, as JSON.stringify reads it
    expect(canonicalText(Object.assign(() => 0, { toJSON: () => 'f' }))).toBe('"f"');
    // a toJSON that is not a function is an ordinary key
    expect(canonicalText({ toJSON: 1 })).toBe('{"toJSON":1}');
  });

  it('NaN, Infinity and -Infinity are bare tokens, never null and never a string', () => {
    expect(canonicalText([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])).toBe('[NaN,Infinity,-Infinity]');
    expect(canonicalText(Number.NaN)).not.toBe(canonicalText(null));
    expect(canonicalText(Number.NaN)).not.toBe(canonicalText('NaN'));
    expect(canonicalText(Number.POSITIVE_INFINITY)).not.toBe(canonicalText('Infinity'));
    expect(canonicalText({ v: Number.NEGATIVE_INFINITY })).toBe('{"v":-Infinity}');
  });
});

describe('rule 4: keys a reader might think special are ordinary keys', () => {
  it('__proto__, constructor and toString', () => {
    const record = withKey(withKey(withKey({}, 'toString', 3), 'constructor', 2), '__proto__', 1);
    expect(canonicalText(record)).toBe('{"__proto__":1,"constructor":2,"toString":3}');
    expect(canonicalText(JSON.parse('{"__proto__":{"x":1}}'))).toBe('{"__proto__":{"x":1}}');
  });
});

describe('which different values share a text: the complete list, each case', () => {
  const cases: ReadonlyArray<readonly [string, unknown, unknown]> = [
    ['(a) key order', { a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 }],
    ['(b) -0 and 0', [-0], [0]],
    ['(c) a key holding undefined and no key', { a: 1, b: undefined }, { a: 1 }],
    // eslint-disable-next-line no-sparse-arrays
    ['(d) a hole, undefined and null in an array', [, undefined, null], [null, null, null]],
    ['(e) a Date and its ISO string', { at: new Date(0) }, { at: '1970-01-01T00:00:00.000Z' }],
    ['(f) a symbol key', { a: 1, [Symbol('s')]: 2 }, { a: 1 }],
    ['(f) a non-enumerable property', Object.defineProperty({ a: 1 }, 'hidden', { value: 2, enumerable: false }), { a: 1 }],
    ['(f) an array’s non-index property', Object.assign([1, 2], { extra: 3 }), [1, 2]],
    ['(f) a null prototype against Object.prototype', Object.assign(Object.create(null) as object, { a: 1 }), { a: 1 }],
    ['(f) an array subclass against an array', (() => { class List extends Array<number> {} return List.from([1, 2]); })(), [1, 2]],
    ['(f) a getter against the value it returns', { get a() { return 1; } }, { a: 1 }],
    ['(f) a proxy against the object its traps describe', new Proxy({}, { ownKeys: () => ['a'], getOwnPropertyDescriptor: () => ({ value: 1, enumerable: true, configurable: true }), get: () => 1 }), { a: 1 }],
    ['(f) one object reached twice against two equal copies', (() => { const x = { v: 1 }; return [x, x]; })(), [{ v: 1 }, { v: 1 }]],
  ];
  it.each(cases)('%s', (_name, left, right) => {
    expect(canonicalText(left)).toBe(canonicalText(right));
  });

  it('(f) what Object.prototype holds, even an enumerable property put there', () => {
    const before = canonicalText({ a: 1 });
    Object.defineProperty(Object.prototype, 'polluted', { value: 1, enumerable: true, writable: true, configurable: true });
    let during: string;
    try {
      during = canonicalText({ a: 1 });
    } finally {
      delete (Object.prototype as Record<string, unknown>)['polluted'];
    }
    expect(during).toBe(before);
  });

  it.each([
    ['null and NaN', null, Number.NaN],
    ['a number and its digits as a string', 1, '1'],
    ['an empty array and an empty object', [], {}],
    ['an empty object and null', {}, null],
    ['a lone surrogate and U+FFFD', '\ud800', '�'],
    ['a key holding null and no key', { a: null }, {}],
    ['true and "true"', true, 'true'],
    ['an array of one string and the string', ['a'], 'a'],
    ['two keys and the same keys nested', { a: { b: 1 } }, { 'a.b': 1 }],
  ])('…and these differ: %s', (_name, left, right) => {
    expect(canonicalText(left)).not.toBe(canonicalText(right));
  });
});

describe('rule 3: everything with no rule is refused, with a sentence naming where', () => {
  it.each([
    ['a bigint', { n: 1n }, 'canonicalText: the value at $.n is a bigint, which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out.'],
    ['a symbol', [Symbol('s')], 'canonicalText: the value at $[0] is a symbol, which has no canonical text;'],
    ['a function', { run: () => 0 }, 'canonicalText: the value at $.run is a function, which has no canonical text;'],
    ['a function as the whole value', function named() {}, 'canonicalText: the value is a function, which has no canonical text;'],
    ['a Map', { m: new Map() }, 'canonicalText: the value at $.m is an object of the kind "Map", which has no canonical text;'],
    ['a Set', { s: new Set([1]) }, 'the value at $.s is an object of the kind "Set"'],
    ['a RegExp', [/x/], 'the value at $[0] is an object of the kind "RegExp"'],
    ['a typed array', { t: new Uint16Array(2) }, 'the value at $.t is a Uint16Array (bytes), which has no canonical text; name bytes with contentNameOfBytes, or write them as a string first.'],
    ['a boxed number', { n: Object(1) as unknown }, 'the value at $.n is an object of the kind "Number"'],
    ['an object made from another object', { o: Object.create({ inherited: 1 }) as unknown }, "the value at $.o is an object whose prototype is not this realm's Object.prototype or null"],
    ['a class instance', { p: new (class Point { x = 1; })() }, "the value at $.p is an object whose prototype is not this realm's Object.prototype or null (a class instance, a proxy of anything but a plain object or an array, or a plain object made in another realm), which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out; bytes behind a proxy are not read as bytes, so pass the bytes themselves to contentNameOfBytes."],
    ['undefined as the whole value', undefined, 'canonicalText: the value is undefined, which has no canonical text; pass null, or a value; inside an object a key holding undefined is dropped, and inside an array undefined is null.'],
  ])('%s', (_name, value, sentence) => {
    expect(() => canonicalText(value)).toThrow(TypeError);
    expect(() => canonicalText(value)).toThrow(sentence);
  });

  it('a cycle, at the top and deeper, is named where it closes', () => {
    const top: Record<string, unknown> = { a: 1 };
    top['self'] = top;
    expect(() => canonicalText(top)).toThrow('canonicalText: the value at $.self is an object that contains itself (a cycle), which has no canonical text; pass a copy without the cycle.');
    const list: unknown[] = [];
    const deep = { rows: [{ list }] };
    list.push(deep);
    expect(() => canonicalText(deep)).toThrow('the value at $.rows[0].list[0] is an object that contains itself');
  });

  it('a shared object that is not a cycle is written each time it is reached', () => {
    const shared = { v: 1 };
    expect(canonicalText({ a: shared, b: [shared, { c: shared }] })).toBe('{"a":{"v":1},"b":[{"v":1},{"c":{"v":1}}]}');
  });

  it('a key the path cannot write bare is quoted, and caller text is bounded', () => {
    expect(() => canonicalText({ 'a b': [1n] })).toThrow('the value at $["a b"][0] is a bigint');
    const long = 'k'.repeat(500);
    expect(() => canonicalText({ [long]: 1n })).toThrow(`the value at $["${'k'.repeat(40)}"… (500 characters)] is a bigint`);
    expect(() => canonicalText({ m: new (class extends Map { get [Symbol.toStringTag](): string { return 'x'.repeat(300); } })() })).toThrow(`an object of the kind "${'x'.repeat(40)}"… (300 characters)`);
  });

  it('a plain object or bytes made in another realm: refused, each with a true sentence', () => {
    const foreign = vm.runInNewContext('({ a: 1 })') as unknown;
    expect(() => canonicalText({ o: foreign })).toThrow("canonicalText: the value at $.o is an object whose prototype is not this realm's Object.prototype or null (a class instance, a proxy of anything but a plain object or an array, or a plain object made in another realm), which has no canonical text;");
    expect(() => canonicalText([vm.runInNewContext('new Uint8Array(2)')])).toThrow('canonicalText: the value at $[0] is a Uint8Array (bytes), which has no canonical text; name bytes with contentNameOfBytes');
    expect(() => canonicalText({ b: new ArrayBuffer(1) })).toThrow('the value at $.b is an ArrayBuffer (bytes)');
  });

  it('an object whose own description throws is still described by what is true of it', () => {
    const odd = new (class { get [Symbol.toStringTag](): string { throw new Error('no tag'); } })();
    expect(() => canonicalText({ odd })).toThrow("canonicalText: the value at $.odd is an object whose prototype is not this realm's Object.prototype or null");
  });

  it('a long path keeps its first three and last four steps, and counts the rest', () => {
    let value: unknown = 1n;
    for (let i = 0; i < 20; i++) value = { [`k${String(i)}`]: value };
    expect(() => canonicalText(value)).toThrow('the value at $.k19.k18.k17…(13 more steps)….k3.k2.k1.k0 is a bigint');
  });
});

describe('rule 5: nesting', () => {
  it(`${MAX_DEPTH.toLocaleString('en-US')} levels are written; one more is refused with a sentence`, () => {
    expect(MAX_DEPTH).toBe(10_000);
    const text = canonicalText(nested(MAX_DEPTH));
    expect(text.length).toBe(2 * MAX_DEPTH + 1);
    expect(() => canonicalText(nested(MAX_DEPTH + 1))).toThrow(RangeError);
    expect(() => canonicalText(nested(MAX_DEPTH + 1))).toThrow('is nested deeper than 10,000 objects and arrays, which is past what a canonical text is written for; flatten it first.');
  });

  it('the walk keeps its own stack: a getter at the deepest level is called from the stack depth of one at the top', () => {
    // counted, not provoked: how many frames a stack holds differs by engine tier and by runner, a frame count does not
    const framesAt = (levels: number): number => {
      let frames = -1;
      let value: unknown = {
        get v(): number {
          const limit = Error.stackTraceLimit;
          Error.stackTraceLimit = Infinity;
          frames = (new Error().stack ?? '').split('\n').length;
          Error.stackTraceLimit = limit;
          return 1;
        },
      };
      for (let i = 1; i < levels; i++) value = [value];
      expect(canonicalText(value).length).toBe(2 * (levels - 1) + '{"v":1}'.length);
      return frames;
    };
    const top = framesAt(1);
    expect(top).toBeGreaterThan(1);
    // a recursive walk would reach the deepest getter thousands of frames further down
    expect(framesAt(MAX_DEPTH)).toBe(top);
  });
});

describe('rule 6: the length of the text', () => {
  const ceiling = MAX_TEXT_LENGTH.toLocaleString('en-US');

  it(`is at most ${MAX_TEXT_LENGTH.toLocaleString('en-US')} UTF-16 units, 2^26`, () => {
    expect(MAX_TEXT_LENGTH).toBe(2 ** 26);
  });

  it('an array too long to write is refused at once, before any item is read', () => {
    const started = performance.now();
    expect(() => canonicalText({ rows: new Array(2 ** 27) })).toThrow(RangeError);
    expect(() => canonicalText({ rows: new Array(2 ** 27) })).toThrow(
      `canonicalText: the value at $.rows is an array of 134,217,728 items, whose text would pass the ${ceiling} characters a canonical text is written for; name the data in smaller parts.`,
    );
    expect(performance.now() - started).toBeLessThan(250);
  });

  it('the bound is the shortest text the array could have: one character an item, a comma between, two brackets', () => {
    // a proxy reports the length and refuses every item, so the test reads where the walk stopped without writing millions
    const counted = (length: number): unknown =>
      new Proxy([], { get: (target, key) => (key === 'length' ? length : key === 'toJSON' ? undefined : (() => { throw new Error('item read'); })()) });
    const fits = (MAX_TEXT_LENGTH - 1) / 2 - 0.5;
    expect(() => canonicalText(counted(fits))).toThrow('canonicalText: the value at $[0] could not be read: reading it threw "item read"');
    expect(() => canonicalText(counted(fits + 1))).toThrow(`the value is an array of ${(fits + 1).toLocaleString('en-US')} items, whose text would pass`);
  });

  it('a string is measured before it is quoted, and a key too', () => {
    const exact = 'x'.repeat(MAX_TEXT_LENGTH - 2);
    expect(canonicalText(exact).length).toBe(MAX_TEXT_LENGTH);
    expect(() => canonicalText(`${exact}x`)).toThrow(`canonicalText: the value holds a string of ${(MAX_TEXT_LENGTH - 1).toLocaleString('en-US')} characters, which would pass the ${ceiling} characters`);
    expect(() => canonicalText({ a: { [exact]: 1 } })).toThrow(`canonicalText: the value at $.a holds a key of ${(MAX_TEXT_LENGTH - 2).toLocaleString('en-US')} characters, which would pass`);
  });

  it('a text that grows past it is refused where it passes, and at the end when only closing brackets pass it', () => {
    expect(() => canonicalText(['x'.repeat(MAX_TEXT_LENGTH - 10), 12345678901])).toThrow(`canonicalText: the value at $[1] is where the text passes the ${ceiling} characters a canonical text is written for;`);
    expect(() => canonicalText([[['x'.repeat(MAX_TEXT_LENGTH - 5)]]])).toThrow(`canonicalText: the value has a text that passes the ${ceiling} characters`);
    expect(canonicalText([['x'.repeat(MAX_TEXT_LENGTH - 6)]]).length).toBe(MAX_TEXT_LENGTH);
  });

  it('an array whose length is not a count is refused, never walked forever', () => {
    const reporting = (length: unknown): unknown => new Proxy([], { get: (target, key) => (key === 'length' ? length : undefined) });
    expect(() => canonicalText({ a: reporting(Number.NaN) })).toThrow('canonicalText: the value at $.a is an array whose length reads as NaN, which is not a count; pass a copy made of plain data.');
    expect(() => canonicalText(reporting(-1))).toThrow('is an array whose length reads as -1, which is not a count');
    expect(() => canonicalText(reporting(1.5))).toThrow('length reads as 1.5,');
    expect(() => canonicalText(reporting('3'))).toThrow('length reads as a string,');
  });
});

describe('rule 7: caller code that throws is refused with a sentence, never a raw error', () => {
  const words = (value: unknown): string => {
    try {
      canonicalText(value);
    } catch (error) {
      expect(error).toBeInstanceOf(TypeError);
      return (error as Error).message;
    }
    throw new Error('expected a refusal');
  };

  it('a getter that throws, at a key and at an index', () => {
    expect(words({ a: { get b(): number { throw new Error('nope'); } } })).toBe('canonicalText: the value at $.a.b could not be read: reading it threw "nope"; pass a copy made of plain data.');
    expect(words([0, Object.defineProperty([], 0, { get: () => { throw new RangeError('index'); }, enumerable: true })])).toBe('canonicalText: the value at $[1][0] could not be read: reading it threw "index"; pass a copy made of plain data.');
  });

  it('a toJSON that throws, and a toJSON that cannot be read', () => {
    expect(words({ d: { toJSON: () => { throw new Error('bad date'); } } })).toBe('canonicalText: the value at $.d could not be read: calling its toJSON method threw "bad date"; pass a copy made of plain data.');
    expect(words({ get toJSON(): unknown { throw new Error('hidden'); } })).toBe('canonicalText: the value could not be read: reading its toJSON method threw "hidden"; pass a copy made of plain data.');
  });

  it('a revoked proxy, and proxies whose traps throw', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    expect(words({ p: proxy })).toBe('canonicalText: the value at $.p could not be read: reading its toJSON method threw "Cannot perform \'get\' on a proxy that has been revoked"; pass a copy made of plain data.'.replace(/\\'/g, "'"));
    const trap = (name: string): unknown => new Proxy({}, { [name]: () => { throw new Error(name); }, get: (target, key) => (name === 'get' ? (() => { throw new Error('get'); })() : Reflect.get(target, key)) });
    expect(words({ q: trap('getPrototypeOf') })).toBe('canonicalText: the value at $.q could not be read: asking what kind of object it is threw "getPrototypeOf"; pass a copy made of plain data.');
    expect(words({ q: trap('ownKeys') })).toBe('canonicalText: the value at $.q could not be read: listing its keys threw "ownKeys"; pass a copy made of plain data.');
    const length = new Proxy([], { get: (target, key) => (key === 'length' ? (() => { throw new Error('length'); })() : undefined) });
    expect(words({ l: length })).toBe('canonicalText: the value at $.l could not be read: reading its length threw "length"; pass a copy made of plain data.');
  });

  it('what was thrown is quoted, bounded and escaped, whatever it is', () => {
    const throwing = (thrown: unknown): unknown => ({ get v(): never { throw thrown; } });
    expect(words(throwing('a plain string'))).toContain('reading it threw "a plain string";');
    expect(words(throwing(42))).toContain('reading it threw "42";');
    expect(words(throwing(null))).toContain('reading it threw "null";');
    expect(words(throwing(Symbol('s')))).toContain('reading it threw "Symbol(s)";');
    expect(words(throwing({ message: 5 }))).toContain('reading it threw "a thrown object with no message";');
    expect(words(throwing(() => 0))).toContain('reading it threw "a thrown function with no message";');
    expect(words(throwing({ get message(): never { throw new Error('again'); } }))).toContain('reading it threw "a thrown value whose message could not be read";');
    expect(words(throwing(new Error('m'.repeat(300))))).toContain(`reading it threw "${'m'.repeat(200)}"… (300 characters);`);
    expect(words(throwing(new Error('safe\u202eevil')))).toContain('reading it threw "safe\\u202eevil";');
  });

  it('caller code that throws undefined or null still gets the sentence with its path, never the bare value', () => {
    expect(words([{ toJSON(): never { throw undefined; } }])).toBe('canonicalText: the value at $[0] could not be read: calling its toJSON method threw "undefined"; pass a copy made of plain data.');
    expect(words({ a: { get b(): never { throw undefined; } } })).toBe('canonicalText: the value at $.a.b could not be read: reading it threw "undefined"; pass a copy made of plain data.');
    expect(words({ a: { get b(): never { throw null; } } })).toBe('canonicalText: the value at $.a.b could not be read: reading it threw "null"; pass a copy made of plain data.');
  });

  it('a refusal of its own is never wrapped, even raised under caller code', () => {
    expect(words({ n: 1n })).toBe('canonicalText: the value at $.n is a bigint, which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out.');
    // a toJSON that asks for a canonical text it cannot have: that throw is the caller's, so it is quoted
    expect(words({ t: { toJSON: () => canonicalText(1n) } })).toBe('canonicalText: the value at $.t could not be read: calling its toJSON method threw "canonicalText: the value is a bigint, which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out."; pass a copy made of plain data.');
  });
});

describe('caller text in a sentence', () => {
  it('is quoted by JSON.stringify and bounded at 40 units', () => {
    expect(quote('plain é 😀')).toBe('"plain é 😀"');
    expect(quote('a"b\nc')).toBe('"a\\"b\\nc"');
    expect(quote('\ud800')).toBe('"\\ud800"');
    expect(quote('k'.repeat(41))).toBe(`"${'k'.repeat(40)}"… (41 characters)`);
  });

  it('every format character and the line and paragraph separators are escaped, as controls are', () => {
    const hidden = ['\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069', '\u200e', '\u200f', '\u061c', '\u200b', '\ufeff', '\u00ad', '\u2028', '\u2029'];
    for (const char of hidden) {
      const code = char.charCodeAt(0).toString(16).padStart(4, '0');
      expect(quote(`a${char}b`), code).toBe(`"a\\u${code}b"`);
    }
    // a format character past U+FFFF is escaped as its two halves
    expect(quote('a\u{e0001}b')).toBe('"a\\udb40\\udc01b"');
    expect(quote(`${'k'.repeat(39)}\u202eevil`)).toBe(`"${'k'.repeat(39)}\\u202e"… (44 characters)`);
  });

  it('reaches every sentence that quotes caller text: a key in a path', () => {
    expect(() => canonicalText({ 'x\u202ey': 1n })).toThrow('the value at $["x\\u202ey"] is a bigint');
  });
});

describe('the properties', () => {
  it('equals today’s stableJson on 3,000 generated values it accepts with finite numbers (undefined keys, undefined in arrays, Dates, -0, special keys)', () => {
    const random = seeded(21);
    for (let i = 0; i < 3000; i++) {
      const value = extendedValue(random);
      if (value === undefined) continue; // stableJson writes it as null; this rule refuses it (listed)
      expect(canonicalText(value), `case ${i}`).toBe(stableJson(value));
    }
  });

  it('equals foottrace’s RFC 8785 canonicalizeJson on 3,000 generated JSON values', () => {
    const random = seeded(23);
    for (let i = 0; i < 3000; i++) {
      const value = jsonValue(random);
      expect(canonicalText(value), `case ${i}`).toBe(canonicalizeJson(value, CANONICAL_JSON_CEILINGS));
    }
  });

  it('…and on the RFC 8785 examples above', () => {
    const input = JSON.parse('{"numbers": [333333333.33333329, 1E30, 4.50, 2e-3, 1e-27], "literals": [null, true, false], "\\ud83d\\ude00": 1, "\\ufb33": 2}');
    expect(canonicalText(input)).toBe(canonicalizeJson(input, CANONICAL_JSON_CEILINGS));
  });
});
