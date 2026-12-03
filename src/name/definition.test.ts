/**
 * definition.test.ts — rule 8 of the canonical text: a DEFINITION's reading
 * (`canonicalDefinitionText`, which only `../def/revision.ts` calls).
 *
 * | case | `canonicalText` (rules 1 to 7) | `canonicalDefinitionText` (rule 8) |
 * |---|---|---|
 * | plain data, every kind rules 1 to 7 write | its text | the same text (generated) |
 * | a function, named or anonymous, at the top, in an object, in an array | refused | `[function "<name>"]`, the name quoted as a string is |
 * | a function whose `name` is not a string, or whose `name` getter throws | refused | refused in a sentence that names the path |
 * | a function carrying a `toJSON` | what `toJSON` returns | the same: `toJSON` first, as JSON reads it |
 * | a `Uint8Array` (this realm, another realm, a Node `Buffer`, empty, a view into a larger buffer) | refused | `[bytes <lowercase hex>]` of the bytes the view holds |
 * | a `Uint8Array` over a detached buffer | refused | refused: its bytes are gone |
 * | another typed array, a `DataView`, an `ArrayBuffer` | refused, advice: `contentNameOfBytes` | refused, advice: wrap it in a `Uint8Array` |
 * | bytes whose hex would pass the ceiling | refused (as bytes) | refused before the hex is made |
 * | the string `"[function \"f\"]"`, `"[bytes 00]"`, an array `[false]` against a function and bytes | — | every pair differs (no token meets a string, an array or the other token) |
 * | two functions of one name, different bodies or other own properties | refused | one text (the stated limit, (g)) |
 * | a `Uint8Array` with extra own properties or a throwing `toJSON` getter, and one without | refused | one text: only the bytes are read ((h)) |
 * | a `Date` of any realm | its `toJSON` | the same; never asked as bytes |
 * | every other refusal (a `Map`, a cycle, a bigint, a throwing getter, depth, length) | its sentence, `canonicalText:` | the same sentence, `the definition's revision:` |
 */
import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { canonicalDefinitionText, canonicalText, MAX_TEXT_LENGTH } from './canonical.js';
import { isBinary } from './binary.js';
import { extendedValue, seeded } from './generate.coverage.helpers.js';

const WHO = "the definition's revision";

describe('rule 8: a definition reads plain data exactly as rules 1 to 7 do', () => {
  it('on 400 generated values (undefined under keys and in arrays, Dates, nesting) beside NaN, ±Infinity and -0, the two texts are one', () => {
    const next = seeded(8);
    for (let i = 0; i < 400; i++) {
      const value = [extendedValue(next, 4), Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0];
      expect(canonicalDefinitionText(value)).toBe(canonicalText(value));
    }
  });
});

describe('rule 8: a function is its name, and its body is never read', () => {
  function namedRun() {
    return 1;
  }
  it.each([
    ['a named function', namedRun, '[function "namedRun"]'],
    ['an arrow held under a key takes the key as its name', { run: () => 0 }, '{"run":[function "run"]}'],
    ['an anonymous function', [(() => () => 0)()], '[[function ""]]'],
    ['a class', [class Scale {}], '[[function "Scale"]]'],
    ['a name that needs escaping', Object.defineProperty(() => 0, 'name', { value: 'a"b\n' }), '[function "a\\"b\\n"]'],
  ])('%s', (_name, value, text) => {
    expect(canonicalDefinitionText(value)).toBe(text);
    // the plain rule still refuses every function
    expect(() => canonicalText(value)).toThrow('which has no canonical text');
  });

  it('two functions of one name share a text whatever their bodies (the stated limit), and two names differ', () => {
    const one = { run: function step() { return 1; } };
    const two = { run: function step() { return 2; } };
    const other = { run: function stride() { return 1; } };
    expect(canonicalDefinitionText(one)).toBe(canonicalDefinitionText(two));
    expect(canonicalDefinitionText(one)).not.toBe(canonicalDefinitionText(other));
  });

  it('a function that carries a toJSON is what toJSON returns, as JSON reads it', () => {
    expect(canonicalDefinitionText(Object.assign(function f() {}, { toJSON: () => 'f' }))).toBe('"f"');
  });

  it('a function whose name is not a string, or whose name cannot be read, is refused in a sentence naming the path', () => {
    const numbered = Object.defineProperty(() => 0, 'name', { value: 7 });
    expect(() => canonicalDefinitionText({ analyses: { a: numbered } })).toThrow(
      `${WHO}: the value at $.analyses.a is a function whose name is not a string, which has no canonical text; give it a name that is a string, or leave it out.`);
    const throwing = Object.defineProperty(() => 0, 'name', { get: () => { throw new Error('no name'); } });
    expect(() => canonicalDefinitionText([throwing])).toThrow(`${WHO}: the value at $[0] could not be read: reading its name threw "no name"; pass a copy made of plain data.`);
  });
});

describe('rule 8: a Uint8Array is its bytes, as lowercase hex', () => {
  it.each([
    ['this realm', new Uint8Array([0, 1, 15, 16, 171, 255]), '[bytes 00010f10abff]'],
    ['another realm', vm.runInNewContext('new Uint8Array([222, 173])') as unknown, '[bytes dead]'],
    ['a Node Buffer, read as bytes before its toJSON', Buffer.from([1, 2]), '[bytes 0102]'],
    ['empty', new Uint8Array(0), '[bytes ]'],
    ['a view into a larger buffer: only the bytes it holds', new Uint8Array(new Uint8Array([9, 8, 7, 6]).buffer, 1, 2), '[bytes 0807]'],
  ])('%s', (_name, value, text) => {
    expect(canonicalDefinitionText(value)).toBe(text);
    expect(canonicalDefinitionText({ resources: { r: { at: value } } })).toBe(`{"resources":{"r":{"at":${text}}}}`);
  });

  it('more than one piece of hex is joined in order (a body of 10,000 bytes)', () => {
    const bytes = Uint8Array.from({ length: 10_000 }, (_, i) => i % 256);
    const text = canonicalDefinitionText(bytes);
    expect(text).toBe(`[bytes ${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}]`);
  });

  it('a Uint8Array whose buffer was detached is refused: bytes that are gone are not empty content', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    structuredClone(bytes.buffer, { transfer: [bytes.buffer] });
    expect(() => canonicalDefinitionText({ at: bytes })).toThrow(
      `${WHO}: the value at $.at is a Uint8Array whose bytes are gone: its buffer was detached (transferred), or shrank past the view. ` +
        'Bytes that are gone are not empty content; build the dashboard before the buffer is transferred or resized.');
  });

  it.each([
    ['a Uint16Array', new Uint16Array(1), 'a Uint16Array (bytes)'],
    ['a DataView', new DataView(new ArrayBuffer(1)), 'a DataView (bytes)'],
    ['an ArrayBuffer', new ArrayBuffer(1), 'an ArrayBuffer (bytes)'],
  ])('any other bytes are refused with the way to wrap them: %s', (_name, value, what) => {
    expect(() => canonicalDefinitionText([value])).toThrow(
      `${WHO}: the value at $[0] is ${what}, which has no canonical text; a definition holds bytes only as a Uint8Array: wrap them in one first, ` +
        'as new Uint8Array(buffer), or new Uint8Array(view.buffer, view.byteOffset, view.byteLength).');
    // the plain rule says to name bytes at their own door
    expect(() => canonicalText([value])).toThrow('name bytes with contentNameOfBytes');
  });

  it('bytes whose hex would pass the ceiling are refused before the hex is made, with advice a definition can follow', () => {
    const huge = new Uint8Array(MAX_TEXT_LENGTH / 2);
    expect(() => canonicalDefinitionText({ at: huge })).toThrow(RangeError);
    expect(() => canonicalDefinitionText({ at: huge })).toThrow(
      `${WHO}: the value at $.at holds 33,554,432 bytes, whose text would pass the 67,108,864 characters a canonical text is written for; ` +
        'hold a large payload in a source the dashboard reads (a file or http source, built with buildDashboardAsync) rather than inline in the definition.');
    // one byte fewer than the ceiling allows, with the wrapping, is written
    const fits = new Uint8Array((MAX_TEXT_LENGTH - '{"at":[bytes ]}'.length) / 2 - 1);
    expect(canonicalDefinitionText({ at: fits })).toHaveLength('{"at":[bytes ]}'.length + 2 * fits.length);
  });
});

describe('rule 8: no token meets a string, an array, any other value or the other token', () => {
  const fn = function f() {};
  it.each([
    ['a function and the string that spells its token', fn, '[function "f"]'],
    ['a function and the string the old check wrote for it', fn, '[function f]'],
    ['a function and an array of false', fn, [false]],
    ['bytes and the string that spells their token', new Uint8Array([0]), '[bytes 00]'],
    ['bytes and an array of their values', new Uint8Array([0]), [0]],
    ['bytes and the object of indexes the old check wrote for them', new Uint8Array([0]), { 0: 0 }],
    ['a function named like bytes and bytes', Object.defineProperty(() => 0, 'name', { value: 'bytes' }), new Uint8Array(0)],
  ])('%s: two texts', (_name, left, right) => {
    expect(canonicalDefinitionText(left)).not.toBe(canonicalDefinitionText(right));
  });
});

describe('rule 8: every other refusal is the plain rule\'s sentence, under the definition\'s name', () => {
  const cycle: Record<string, unknown> = {};
  cycle['self'] = cycle;
  it.each([
    ['a Map', { meta: new Map() }, `${WHO}: the value at $.meta is an object of the kind "Map", which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out.`],
    ['a class instance', { p: new (class Point {})() }, `${WHO}: the value at $.p is an object whose prototype is not this realm's Object.prototype or null (a class instance, a proxy of anything but a plain object or an array, or a plain object made in another realm), which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out; bytes behind a proxy are not read as bytes, so hold the bytes themselves.`],
    ['a bigint', [1n], `${WHO}: the value at $[0] is a bigint`],
    ['a cycle', cycle, `${WHO}: the value at $.self is an object that contains itself (a cycle)`],
    ['undefined as the whole value', undefined, `${WHO}: the value is undefined, which has no canonical text`],
  ])('%s', (_name, value, sentence) => {
    expect(() => canonicalDefinitionText(value)).toThrow(sentence);
  });

  it('a getter that throws, an array whose length is not a count, nesting past the limit and a text past the ceiling', () => {
    expect(() => canonicalDefinitionText({ get title() { throw new Error('boom'); } })).toThrow(`${WHO}: the value at $.title could not be read: reading it threw "boom"`);
    expect(() => canonicalDefinitionText(new Proxy([], { get: (t, k) => (k === 'length' ? -1 : Reflect.get(t, k)) }))).toThrow(`${WHO}: the value is an array whose length reads as -1`);
    let deep: unknown = 1;
    for (let i = 0; i < 10_001; i++) deep = [deep];
    expect(() => canonicalDefinitionText(deep)).toThrow(`${WHO}: the value at $[0][0][0]`);
    expect(() => canonicalDefinitionText({ rows: new Array(2 ** 27) })).toThrow(`${WHO}: the value at $.rows is an array of 134,217,728 items, whose text would pass`);
    expect(() => canonicalDefinitionText({ title: 'x'.repeat(MAX_TEXT_LENGTH) })).toThrow(`${WHO}: the value at $.title holds a string of 67,108,864 characters, which would pass`);
    expect(() => canonicalDefinitionText({ run: Object.defineProperty(() => 0, 'name', { value: 'x'.repeat(MAX_TEXT_LENGTH) }) })).toThrow(
      `${WHO}: the value at $.run holds a function name of 67,108,864 characters, which would pass`);
  });
});

describe('rule 8: a raw buffer is refused as bytes even when it carries a toJSON, and only then is that check asked', () => {
  it('an ArrayBuffer whose toJSON is callable is refused with the way to wrap it, never read through its toJSON', () => {
    const raw = Object.assign(new ArrayBuffer(2), { toJSON: () => 'never read' });
    expect(() => canonicalDefinitionText({ at: raw })).toThrow(`${WHO}: the value at $.at is an ArrayBuffer (bytes), which has no canonical text`);
    // the plain rule reads it through its toJSON, as it always did
    expect(canonicalText({ at: raw })).toBe('{"at":"never read"}');
  });
});

describe('rule 8 reads bytes before any toJSON, and a Date is never mistaken for bytes', () => {
  it('a Uint8Array whose toJSON getter throws is still its bytes: its toJSON is never read', () => {
    const bytes = new Uint8Array([7]);
    Object.defineProperty(bytes, 'toJSON', { get: () => { throw new Error('never read'); } });
    expect(canonicalDefinitionText({ at: bytes })).toBe('{"at":[bytes 07]}');
  });

  it('isBinary: views and raw buffers of any realm are bytes; a Date of any realm, a proxy, a plain value and null are not', () => {
    for (const bytes of [new Uint8Array(1), new DataView(new ArrayBuffer(1)), new ArrayBuffer(1), vm.runInNewContext('new ArrayBuffer(1)') as unknown]) {
      expect(isBinary(bytes)).toBe(true);
    }
    for (const other of [new Date(0), vm.runInNewContext('new Date(0)') as unknown, new Proxy(new ArrayBuffer(1), {}), {}, [], null, 5, 'x', () => 0]) {
      expect(isBinary(other)).toBe(false);
    }
  });

  it('a Date (this realm or another) in a definition is its toJSON, as in the plain rule', () => {
    const other = vm.runInNewContext('new Date(0)') as unknown;
    expect(canonicalDefinitionText([new Date(0), other])).toBe(canonicalText([new Date(0), other]));
    expect(canonicalDefinitionText([other])).toBe('["1970-01-01T00:00:00.000Z"]');
  });
});

describe('the list is complete under rule 8: (g) and (h) merge exactly what they name', () => {
  it('(g) a function\'s own properties are never read; (h) a Uint8Array\'s own non-index properties are not read', () => {
    const one = Object.assign(function own() {}, { config: { a: 1 } });
    const two = Object.assign(function own() {}, { config: { a: 2 } });
    expect(canonicalDefinitionText(one)).toBe(canonicalDefinitionText(two));
    expect(canonicalDefinitionText(Object.assign(new Uint8Array([1, 2]), { extra: 1 }))).toBe(canonicalDefinitionText(new Uint8Array([1, 2])));
  });
});

describe('a raw buffer whose toJSON getter throws is still refused as bytes', () => {
  it('the bytes sentence, not "could not be read"', () => {
    const raw = Object.defineProperty(new ArrayBuffer(1), 'toJSON', { get: () => { throw new Error('getter'); } });
    expect(() => canonicalDefinitionText([raw])).toThrow(`${WHO}: the value at $[0] is an ArrayBuffer (bytes), which has no canonical text; a definition holds bytes only as a Uint8Array`);
    // any other value whose toJSON getter throws is refused as caller code that threw (rule 7)
    expect(() => canonicalDefinitionText([Object.defineProperty({}, 'toJSON', { get: () => { throw new Error('getter'); } })])).toThrow(
      `${WHO}: the value at $[0] could not be read: reading its toJSON method threw "getter"`);
  });
});
