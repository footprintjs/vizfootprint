/**
 * contentName.test.ts — the library's one content name. This folder is ADDED:
 * no caller moves in this change, so every "today" below is what the library
 * still does, and every "after" is what `src/name/` gives a caller that asks.
 *
 * | case                                               | today (3.2.0, unchanged here)                         | after (`contentName`)                                        |
 * |----------------------------------------------------|-------------------------------------------------------|--------------------------------------------------------------|
 * | an answer, a def, a row, a body is named           | FNV-1a, 32 bits: `a-<len>-<8 hex>`, `r-<8 hex>`, …    | `<kind>-sha256:<64 hex>`; a chosen collision costs 2^128     |
 * | ten free characters chosen to match another name   | found in ~50 ms (the design note's three)             | the same inputs give different names (`./collisions.test.ts`) |
 * | one text named as two kinds                        | one 32-bit value for both                             | two names: the kind is hashed before the content             |
 * | a value                                            | `stableJson` text, hashed as UTF-16 units             | its canonical text, hashed as UTF-8 (`./canonical.test.ts`)  |
 * | a string handed to the value door                  | hashed as it is: `5` and `'5'` share a name           | quoted like any value: `contentName(k, '5')` ≠ `(k, 5)`      |
 * | a text or bytes that ARE the content               | UTF-16 units / bytes: one text and its bytes differ   | `contentNameOfText` (UTF-8) / `contentNameOfBytes`: one name |
 * | bytes or a typed array handed to the value door    | — (one door)                                          | refused with a sentence naming `contentNameOfBytes`          |
 * | a Uint8Array from a `vm` context or another frame  | `instanceof` fails: refused as "not a Uint8Array"     | named as bytes: known by what it is, never by `instanceof`   |
 * | a DataView, a Uint16Array, an ArrayBuffer as bytes | refused (a DataView), or read through (a Uint16Array) | refused with how to wrap it in a Uint8Array                  |
 * | a lone surrogate in a string                       | its code unit                                         | its own three bytes, never U+FFFD (`./utf8.test.ts`)         |
 * | NaN or ±Infinity in a value                        | `null`: NaN and null share a name                     | bare tokens `NaN`, `Infinity`, `-Infinity`                   |
 * | a bigint, symbol, function, Map, class, cycle      | thrown by JSON.stringify, `{}` or a function's name   | refused with a sentence naming the path                     |
 * | a body folded in chunks (any cut, inside a pair)   | the fold equals the whole                             | the fold equals the whole (property)                        |
 * | input after the name was asked                     | taken, and the next digest moves                      | refused with a sentence; `name()` again gives the same name  |
 * | a kind outside the list                            | — (no kinds)                                          | refused with a sentence listing the six kinds                |
 * | the public door                                    | `inlineVersion` on `vizfootprint/def`                 | + the three doors, the fold and `canonicalText` beside it    |
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import * as door from 'vizfootprint/def';
import { canonicalText } from './canonical.js';
import { contentName, contentNameFold, contentNameOfBytes, contentNameOfText } from './contentName.js';
import { CONTENT_KINDS, type ContentKind } from './kinds.js';
import * as folder from './index.js';
import { anyString, below, chunking, extendedValue, seeded, wellFormedString } from './generate.coverage.helpers.js';

const KINDS = Object.keys(CONTENT_KINDS) as ContentKind[];
const NAME = /^(a|r|data|resource|row|inline)-sha256:[0-9a-f]{64}$/;
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The name by its definition, with node:crypto: `vizfootprint:<kind>`, U+0000, the content's bytes. */
const reference = (kind: ContentKind, bytes: Uint8Array): string =>
  `${CONTENT_KINDS[kind]}-sha256:${createHash('sha256').update(`vizfootprint:${kind}\u0000`).update(bytes).digest('hex')}`;

describe('the name', () => {
  it('is <prefix>-sha256:<64 lowercase hex>, with a one-letter prefix only for an answer and a revision', () => {
    expect(CONTENT_KINDS).toEqual({ answer: 'a', revision: 'r', data: 'data', resource: 'resource', row: 'row', inline: 'inline' });
    for (const kind of KINDS) expect(contentName(kind, 'x')).toMatch(NAME);
    expect(contentName('answer', 'x').startsWith('a-sha256:')).toBe(true);
    expect(contentNameOfText('revision', 'x').startsWith('r-sha256:')).toBe(true);
    expect(contentNameOfBytes('row', utf8('x')).startsWith('row-sha256:')).toBe(true);
  });

  it('is the SHA-256 of `vizfootprint:<kind>`, U+0000 and the content, by node:crypto, at all three doors', () => {
    const random = seeded(31);
    for (let i = 0; i < 300; i++) {
      const kind = KINDS[below(random, KINDS.length)]!;
      const text = wellFormedString(random, 80);
      expect(contentNameOfText(kind, text), JSON.stringify(text)).toBe(reference(kind, utf8(text)));
      const bytes = Uint8Array.from({ length: below(random, 200) }, () => below(random, 256));
      expect(contentNameOfBytes(kind, bytes)).toBe(reference(kind, bytes));
      // the value door: ALWAYS the canonical text, a string value included
      const value = extendedValue(random) ?? null;
      expect(contentName(kind, value)).toBe(reference(kind, utf8(canonicalText(value))));
    }
    expect(contentNameOfText('answer', '')).toBe(reference('answer', new Uint8Array(0)));
  });

  it('one content named as two kinds gives two names: the kind is hashed before the content', () => {
    for (const text of ['', 'abc', '{"a":1}']) {
      const names = KINDS.map((kind) => contentNameOfText(kind, text).split(':')[1]);
      expect(new Set(names).size).toBe(KINDS.length);
    }
  });

  it('NaN and null, -0 and 0: the first pair differs, the second is one value by the canonical rule', () => {
    expect(contentName('row', { v: Number.NaN })).not.toBe(contentName('row', { v: null }));
    expect(contentName('row', { v: -0 })).toBe(contentName('row', { v: 0 }));
  });
});

describe('the three laws', () => {
  it('law 1: contentName(k, v) === contentNameOfText(k, canonicalText(v)), on 1,000 generated values, strings included', () => {
    const random = seeded(39);
    for (let i = 0; i < 1000; i++) {
      const kind = KINDS[below(random, KINDS.length)]!;
      const value = i % 5 === 0 ? anyString(random, 30) : (extendedValue(random) ?? null);
      expect(contentName(kind, value), `case ${i}`).toBe(contentNameOfText(kind, canonicalText(value)));
    }
  });

  it('law 2: a text and the bytes of its UTF-8 have one name; a lone surrogate is its own three bytes, never U+FFFD', () => {
    const random = seeded(41);
    for (let i = 0; i < 500; i++) {
      const text = wellFormedString(random, 60);
      expect(contentNameOfText('data', text)).toBe(contentNameOfBytes('data', utf8(text)));
    }
    expect(contentNameOfText('data', 'abc')).toBe(contentNameOfBytes('data', Buffer.from('abc')));
    expect(contentNameOfText('data', '\ud800')).not.toBe(contentNameOfText('data', '\ufffd'));
    expect(contentNameOfText('data', '\ud800')).toBe(contentNameOfBytes('data', Uint8Array.of(0xed, 0xa0, 0x80)));
  });

  it('law 3: the value door never guesses content from the type: a string value is quoted, so it is not the text it spells', () => {
    expect(contentName('row', '5')).not.toBe(contentName('row', 5));
    expect(contentName('row', '{"a":1}')).not.toBe(contentName('row', { a: 1 }));
    expect(contentName('row', { a: 1 })).toBe(contentNameOfText('row', '{"a":1}'));
    expect(contentName('row', '5')).toBe(contentNameOfText('row', '"5"'));
    expect(contentName('row', 'abc')).not.toBe(contentNameOfText('row', 'abc'));
    expect(contentName('row', 'null')).not.toBe(contentName('row', null));
  });
});

describe('the fold is the whole name, run to the end', () => {
  const whole = (kind: ContentKind, content: string | Uint8Array): string => (typeof content === 'string' ? contentNameOfText(kind, content) : contentNameOfBytes(kind, content));

  it('any chunking of a text, cuts inside surrogate pairs and lone halves included', () => {
    const random = seeded(33);
    for (let i = 0; i < 400; i++) {
      const text = anyString(random, 60);
      const fold = contentNameFold('resource');
      for (const [start, end] of chunking(random, text.length)) fold.text(text.slice(start, end));
      expect(fold.name(), JSON.stringify(text)).toBe(whole('resource', text));
    }
  });

  it('any chunking of bytes, cuts inside a multi-byte UTF-8 sequence included', () => {
    const random = seeded(35);
    for (let i = 0; i < 400; i++) {
      const bytes = utf8(wellFormedString(random, 60));
      const fold = contentNameFold('data');
      for (const [start, end] of chunking(random, bytes.length)) fold.bytes(bytes.subarray(start, end));
      expect(fold.name()).toBe(whole('data', bytes));
    }
  });

  it('text and bytes in one fold are their bytes in order; a high half before bytes is written alone', () => {
    const fold = contentNameFold('resource');
    fold.text('a\ud83d');
    fold.bytes(utf8('b'));
    fold.text('c');
    expect(fold.name()).toBe(contentNameOfBytes('resource', Uint8Array.of(0x61, 0xed, 0xa0, 0xbd, 0x62, 0x63)));
  });

  it('folds that run at once do not mix (they share one encoding buffer, emptied before every call returns)', () => {
    const random = seeded(37);
    const texts = [anyString(random, 40_000), anyString(random, 40_000), wellFormedString(random, 40_000)];
    const folds = texts.map(() => contentNameFold('resource'));
    const cuts = texts.map((text) => chunking(random, text.length));
    for (let round = 0; cuts.some((list) => round < list.length); round++) {
      cuts.forEach((list, i) => {
        const cut = list[round];
        if (cut !== undefined) folds[i]!.text(texts[i]!.slice(cut[0], cut[1]));
      });
    }
    expect(folds.map((fold) => fold.name())).toEqual(texts.map((text) => contentNameOfText('resource', text)));
  });

  it('after name() it takes nothing more, with a sentence, and name() again gives the same name', () => {
    const fold = contentNameFold('answer');
    fold.text('x');
    const name = fold.name();
    expect(fold.name()).toBe(name);
    expect(() => fold.text('y')).toThrow('contentNameFold: text() came after name(); this fold has already given its name, so start a new fold for more content.');
    expect(() => fold.bytes(utf8('y'))).toThrow('contentNameFold: bytes() came after name(); this fold has already given its name, so start a new fold for more content.');
    expect(fold.name()).toBe(name);
  });

  it('text() takes a string and bytes() a Uint8Array, and each says so', () => {
    const fold = contentNameFold('data') as unknown as { text: (piece: unknown) => void; bytes: (chunk: unknown) => void };
    expect(() => fold.text(utf8('x'))).toThrow('contentNameFold: text() takes a string, and was given a value of type object; pass bytes to bytes().');
    expect(() => fold.bytes('x')).toThrow('contentNameFold: bytes() takes the bytes of a Uint8Array, and was given a value of type string; pass text to text().');
    expect(() => fold.bytes(null)).toThrow('contentNameFold: bytes() takes the bytes of a Uint8Array, and was given null; pass text to text().');
    expect(() => fold.bytes(new ArrayBuffer(2))).toThrow('contentNameFold: bytes() takes the bytes of a Uint8Array, and was given an ArrayBuffer; wrap it in one first, as new Uint8Array(buffer), to name the bytes it holds.');
  });
});

describe('refusals', () => {
  const sentence = 'is not a kind of content name; the kinds are answer, revision, data, resource, row and inline.';

  it.each([
    ['a capitalised kind', 'Answer', `"Answer" ${sentence}`],
    ['a prefix in place of the kind', 'a', `"a" ${sentence}`],
    ['an inherited name', 'toString', `"toString" ${sentence}`],
    ['__proto__', '__proto__', `"__proto__" ${sentence}`],
    ['the empty string', '', `"" ${sentence}`],
    ['a number', 5, `a value of type number ${sentence}`],
    ['undefined', undefined, `a value of type undefined ${sentence}`],
    ['a long string, bounded', 'k'.repeat(300), `"${'k'.repeat(40)}"… (300 characters) ${sentence}`],
  ])('%s, by every door', (_name, kind, words) => {
    expect(() => contentName(kind as ContentKind, 'x')).toThrow(TypeError);
    expect(() => contentName(kind as ContentKind, 'x')).toThrow(`contentName: ${words}`);
    expect(() => contentNameOfText(kind as ContentKind, 'x')).toThrow(`contentNameOfText: ${words}`);
    expect(() => contentNameOfBytes(kind as ContentKind, utf8('x'))).toThrow(`contentNameOfBytes: ${words}`);
    expect(() => contentNameFold(kind as ContentKind)).toThrow(`contentNameFold: ${words}`);
  });

  it('a Proxy around a Uint8Array is not read as bytes, and its sentence says where bytes go', () => {
    const proxied = new Proxy(utf8('x'), {});
    expect(() => contentName('data', proxied)).toThrow(
      "canonicalText: the value is an object whose prototype is not this realm's Object.prototype or null (a class instance, a proxy of anything but a plain object or an array, or a plain object made in another realm), which has no canonical text; write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out; bytes behind a proxy are not read as bytes, so pass the bytes themselves to contentNameOfBytes.",
    );
    expect(() => contentNameOfBytes('data', proxied)).toThrow('contentNameOfBytes: names the bytes of a Uint8Array, and was given a value of type object;');
  });

  it('the kind is asked before the content', () => {
    expect(() => contentName('nope' as ContentKind, 1n)).toThrow(`contentName: "nope" ${sentence}`);
  });

  it.each([
    ['a Uint8Array', utf8('x'), 'a Uint8Array'],
    ['a Buffer', Buffer.from('x'), 'a Uint8Array'],
    ['another typed array', new Uint16Array(2), 'a Uint16Array'],
    ['a DataView', new DataView(new ArrayBuffer(2)), 'a DataView'],
    ['an ArrayBuffer', new ArrayBuffer(2), 'an ArrayBuffer'],
    ['a SharedArrayBuffer', new SharedArrayBuffer(2), 'a SharedArrayBuffer'],
    ['a Uint8Array of another realm', vm.runInNewContext('new Uint8Array([1])') as unknown, 'a Uint8Array'],
    ['a Float64Array of another realm', vm.runInNewContext('new Float64Array(1)') as unknown, 'a Float64Array'],
    ['a DataView of another realm', vm.runInNewContext('new DataView(new ArrayBuffer(1))') as unknown, 'a DataView'],
    ['an ArrayBuffer of another realm', vm.runInNewContext('new ArrayBuffer(1)') as unknown, 'an ArrayBuffer'],
    ['a SharedArrayBuffer of another realm', vm.runInNewContext('new SharedArrayBuffer(1)') as unknown, 'a SharedArrayBuffer'],
  ])('the value door refuses %s and names the bytes door, never writing it as an object of indexes', (_name, value, words) => {
    expect(() => contentName('data', value)).toThrow(`contentName: names a value by its canonical text, and was given ${words}, which is bytes; to name bytes as they are, use contentNameOfBytes with a Uint8Array.`);
  });

  it('the text door takes a string and the bytes door a Uint8Array, and each names the other doors', () => {
    expect(() => contentNameOfText('data', 5 as unknown as string)).toThrow('contentNameOfText: takes the text that is the content, and was given a value of type number; to name a value, use contentName; to name bytes, use contentNameOfBytes.');
    expect(() => contentNameOfText('data', utf8('x') as unknown as string)).toThrow('contentNameOfText: takes the text that is the content, and was given a Uint8Array;');
    expect(() => contentNameOfBytes('data', 'x' as unknown as Uint8Array)).toThrow('contentNameOfBytes: names the bytes of a Uint8Array, and was given a value of type string; to name a value, use contentName; to name a text, use contentNameOfText.');
    expect(() => contentNameOfBytes('data', null as unknown as Uint8Array)).toThrow('contentNameOfBytes: names the bytes of a Uint8Array, and was given null;');
  });


  it('a value with no canonical text is refused by canonicalText’s sentence', () => {
    expect(() => contentName('row', { at: 1n })).toThrow('canonicalText: the value at $.at is a bigint, which has no canonical text;');
    // caught by hand: vitest's toThrow(message) passes when the thrown value is undefined, so it cannot pin this
    let caught: unknown = 'nothing was thrown';
    try {
      contentName('row', [{ toJSON(): never { throw undefined; } }]);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(TypeError);
    expect((caught as Error).message).toBe('canonicalText: the value at $[0] could not be read: calling its toJSON method threw "undefined"; pass a copy made of plain data.');
    expect(() => contentName('row', undefined)).toThrow('canonicalText: the value is undefined');
  });
});

describe('bytes are known by what they are, never by this realm’s constructor', () => {
  const other = vm.createContext({});
  const there = <T>(source: string): T => vm.runInContext(source, other) as T;

  it('a Uint8Array made in a vm context is not an instanceof Uint8Array here, and is named as the same bytes', () => {
    const foreign = there<Uint8Array>('new Uint8Array([104, 105])');
    expect(foreign instanceof Uint8Array).toBe(false);
    expect(contentNameOfBytes('data', foreign)).toBe(reference('data', utf8('hi')));
    expect(contentNameOfBytes('data', foreign)).toBe(contentNameOfText('data', 'hi'));
    const fold = contentNameFold('data');
    fold.text('h');
    fold.bytes(there<Uint8Array>('new Uint8Array([105])'));
    expect(fold.name()).toBe(contentNameOfText('data', 'hi'));
  });

  it('a view of part of a foreign buffer names only its own bytes, and a Buffer is a Uint8Array', () => {
    const window = there<Uint8Array>('new Uint8Array(new Uint8Array([0, 104, 105, 0]).buffer, 1, 2)');
    expect(contentNameOfBytes('data', window)).toBe(contentNameOfText('data', 'hi'));
    expect(contentNameOfBytes('data', Buffer.from('hi'))).toBe(contentNameOfText('data', 'hi'));
    expect(contentNameOfBytes('data', Buffer.from('xhiy').subarray(1, 3))).toBe(contentNameOfText('data', 'hi'));
  });

  it('what the object says of itself is not asked: an own toStringTag, a length getter and a subarray override change nothing', () => {
    const wide = new Uint16Array([104, 105]);
    Object.defineProperty(wide, Symbol.toStringTag, { value: 'Uint8Array' });
    expect(() => contentNameOfBytes('data', wide as unknown as Uint8Array)).toThrow('contentNameOfBytes: names the bytes of a Uint8Array, and was given a Uint16Array;');
    expect(() => contentNameOfBytes('data', { [Symbol.toStringTag]: 'Uint8Array', length: 2 } as unknown as Uint8Array)).toThrow('and was given a value of type object;');
    const liar = Uint8Array.from([104, 105]);
    Object.defineProperty(liar, 'length', { get: () => 1 });
    Object.defineProperty(liar, 'subarray', { value: () => new Uint8Array(0) });
    expect(contentNameOfBytes('data', liar)).toBe(contentNameOfText('data', 'hi'));
  });

  const gone = 'a Uint8Array whose bytes are gone: its buffer was detached (transferred), or shrank past the view. Bytes that are gone are not empty content; name them before the buffer is transferred or resized.';

  it('a Uint8Array over a detached buffer is refused, from either realm, at the door and the fold: gone is not empty', () => {
    const here = new Uint8Array(new ArrayBuffer(4), 1);
    structuredClone(here.buffer, { transfer: [here.buffer] });
    const foreign = there<Uint8Array>('const b = new ArrayBuffer(4); const v = new Uint8Array(b, 1); b.transfer(); v');
    for (const view of [here, foreign]) {
      expect(() => contentNameOfBytes('data', view)).toThrow(TypeError);
      expect(() => contentNameOfBytes('data', view)).toThrow(`contentNameOfBytes: was given ${gone}`);
      expect(() => contentNameFold('data').bytes(view)).toThrow(`contentNameFold: bytes() was given ${gone}`);
    }
  });

  it('a view a resizable buffer shrank past is refused; a view that still fits, and a real empty one, are named', () => {
    // resizable buffers are ES2024; this repository's TypeScript lib is older, so the constructor is typed here
    const Resizable = ArrayBuffer as unknown as new (length: number, options: { maxByteLength: number }) => ArrayBuffer & { resize(length: number): void };
    const buffer = new Resizable(8, { maxByteLength: 16 });
    new Uint8Array(buffer).set([0, 0, 104, 105, 0, 0, 0, 0]);
    const fixed = new Uint8Array(buffer, 4, 2);
    const tracking = new Uint8Array(buffer, 2);
    buffer.resize(4);
    expect(() => contentNameOfBytes('data', fixed)).toThrow(`contentNameOfBytes: was given ${gone}`);
    expect(() => contentNameFold('data').bytes(fixed)).toThrow(`contentNameFold: bytes() was given ${gone}`);
    expect(contentNameOfBytes('data', tracking)).toBe(contentNameOfText('data', 'hi'));
    expect(contentNameOfBytes('data', new Uint8Array(0))).toBe(contentNameOfText('data', ''));
    expect(contentNameOfBytes('data', there<Uint8Array>('new Uint8Array(new ArrayBuffer(4), 4)'))).toBe(contentNameOfText('data', ''));
  });

  it.each([
    ['a Uint16Array', new Uint16Array(1), 'a Uint16Array; wrap its bytes in one first, as new Uint8Array(view.buffer, view.byteOffset, view.byteLength), to name them as they lie in memory.'],
    ['a DataView of another realm', there<unknown>('new DataView(new ArrayBuffer(1))'), 'a DataView; wrap its bytes in one first, as new Uint8Array(view.buffer, view.byteOffset, view.byteLength)'],
    ['a Uint8ClampedArray', new Uint8ClampedArray(1), 'a Uint8ClampedArray; wrap its bytes in one first'],
    ['an ArrayBuffer', new ArrayBuffer(1), 'an ArrayBuffer; wrap it in one first, as new Uint8Array(buffer), to name the bytes it holds.'],
    ['a SharedArrayBuffer of another realm', there<unknown>('new SharedArrayBuffer(1)'), 'a SharedArrayBuffer; wrap it in one first, as new Uint8Array(buffer)'],
  ])('the bytes door takes only a Uint8Array: %s is refused with how to wrap it, never read through', (_name, value, words) => {
    expect(() => contentNameOfBytes('data', value as Uint8Array)).toThrow(`contentNameOfBytes: names the bytes of a Uint8Array, and was given ${words}`);
    expect(() => contentNameFold('data').bytes(value as Uint8Array)).toThrow(`contentNameFold: bytes() takes the bytes of a Uint8Array, and was given ${words}`);
  });

  it('no refusal says it takes the very thing it was given', () => {
    const doors = [
      (value: unknown) => contentNameOfBytes('data', value as Uint8Array),
      (value: unknown) => contentNameFold('data').bytes(value as Uint8Array),
    ];
    const values = [there<unknown>('new Uint8Array(1)'), Buffer.from('x'), utf8('x')];
    for (const door of doors) for (const value of values) expect(() => door(value)).not.toThrow();
  });

  it('a revoked proxy is not bytes, and asking does not throw', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    expect(() => contentNameOfBytes('data', proxy as unknown as Uint8Array)).toThrow('contentNameOfBytes: names the bytes of a Uint8Array, and was given a value of type object;');
  });
});

describe('the doors', () => {
  it('vizfootprint/def carries the three doors, the fold and canonicalText beside inlineVersion: the folder’s own functions', () => {
    expect(door.contentName).toBe(contentName);
    expect(door.contentNameOfText).toBe(contentNameOfText);
    expect(door.contentNameOfBytes).toBe(contentNameOfBytes);
    expect(door.contentNameFold).toBe(contentNameFold);
    expect(door.canonicalText).toBe(canonicalText);
    expect(typeof door.inlineVersion).toBe('function');
  });

  it('the folder’s barrel names the hash and the kinds too, for the callers that move next', () => {
    expect(Object.keys(folder).sort()).toEqual(['CONTENT_KINDS', 'MAX_DEPTH', 'MAX_TEXT_LENGTH', 'asUint8Array', 'canonicalDefinitionText', 'canonicalText', 'contentName', 'contentNameFold', 'contentNameOfBytes', 'contentNameOfText', 'definitionUnreadable', 'sha256', 'sha256Fold']);
  });
});
