/**
 * utf8.test.ts — text to bytes: a well-formed string gives exactly what
 * `TextEncoder` gives, a lone surrogate gives its own three bytes (never
 * U+FFFD), and any chunking of a text gives the bytes of the whole, a
 * surrogate pair split between two pieces included.
 */
import { describe, expect, it } from 'vitest';
import { utf8Fold } from './utf8.js';
import { anyString, chunking, seeded, wellFormedString } from './generate.coverage.helpers.js';

/** Encode pieces with the fold, gathering what reaches the sink. */
function encode(pieces: readonly string[]): number[] {
  const out: number[] = [];
  const fold = utf8Fold((chunk) => out.push(...chunk));
  for (const piece of pieces) fold.text(piece);
  fold.end();
  return out;
}

/** The reference for any string: UTF-8 for each code point, and a lone surrogate's code unit in the three-byte pattern. */
function reference(text: string): number[] {
  const out: number[] = [];
  for (const char of text) {
    const point = char.codePointAt(0)!;
    if (point >= 0xd800 && point <= 0xdfff) out.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
    else out.push(...new TextEncoder().encode(char));
  }
  return out;
}

const encoder = new TextEncoder();

describe('a well-formed string gives exactly its UTF-8', () => {
  it.each([
    ['the empty string', ''],
    ['the last one-byte unit and the first two-byte one', '\u007f\u0080'],
    ['the last two-byte unit and the first three-byte one', '߿ࠀ'],
    ['the units around the surrogates', '퟿￿'],
    ['the first and last astral code points', '𐀀􏿿'],
    ['a mixed sentence', 'Café €5 😀 "q"\n'],
  ])('%s', (_name, text) => {
    expect(encode([text])).toEqual([...encoder.encode(text)]);
  });

  it('on 500 generated strings', () => {
    const random = seeded(3);
    for (let i = 0; i < 500; i++) {
      const text = wellFormedString(random, 60);
      expect(encode([text]), JSON.stringify(text)).toEqual([...encoder.encode(text)]);
    }
  });

  it('across the chunk the bytes are gathered in: 16,384 bytes, with a four-byte code point on every side of the edge', () => {
    for (let pad = 16376; pad <= 16388; pad++) {
      const text = `${'a'.repeat(pad)}😀€é${'b'.repeat(40)}`;
      expect(encode([text]), `pad ${pad}`).toEqual([...encoder.encode(text)]);
    }
  });
});

describe('a lone surrogate is its own three bytes, so no two strings share bytes', () => {
  it.each([
    ['a lone high half', '\ud800', [0xed, 0xa0, 0x80]],
    ['a lone low half', '\udfff', [0xed, 0xbf, 0xbf]],
    ['a high half before a non-surrogate', '\udbffa', [0xed, 0xaf, 0xbf, 0x61]],
    ['two high halves', '\ud800\ud800', [0xed, 0xa0, 0x80, 0xed, 0xa0, 0x80]],
    ['a low half before a high one (the wrong order is no pair)', '\udc00\ud800', [0xed, 0xb0, 0x80, 0xed, 0xa0, 0x80]],
  ])('%s', (_name, text, bytes) => {
    expect(encode([text])).toEqual(bytes);
  });

  it('…where TextEncoder would give U+FFFD for each and make them one', () => {
    expect([...encoder.encode('\ud800')]).toEqual([...encoder.encode('�')]);
    expect(encode(['\ud800'])).not.toEqual(encode(['�']));
  });

  it('on 500 generated strings, lone halves among them', () => {
    const random = seeded(5);
    for (let i = 0; i < 500; i++) {
      const text = anyString(random, 40);
      expect(encode([text]), JSON.stringify(text)).toEqual(reference(text));
    }
  });
});

describe('any chunking gives the bytes of the whole', () => {
  it('a surrogate pair split between two pieces is joined; a high half left at the end is written alone', () => {
    expect(encode(['\ud83d', '\ude00'])).toEqual([...encoder.encode('😀')]);
    expect(encode(['\ud83d', '', '\ude00'])).toEqual([...encoder.encode('😀')]);
    expect(encode(['a\ud83d', 'b'])).toEqual(reference('a\ud83db'));
    expect(encode(['a\ud83d'])).toEqual(reference('a\ud83d'));
    expect(encode(['\ud83d', '\ud83d', '\ude00'])).toEqual(reference('\ud83d😀'));
  });

  it('on 500 generated strings, each cut at random points (inside pairs too)', () => {
    const random = seeded(9);
    for (let i = 0; i < 500; i++) {
      const text = anyString(random, 50);
      const pieces = chunking(random, text.length).map(([start, end]) => text.slice(start, end));
      expect(encode(pieces), JSON.stringify(pieces)).toEqual(reference(text));
    }
  });

  it('end() with nothing waiting writes nothing', () => {
    const out: number[] = [];
    const fold = utf8Fold((chunk) => out.push(...chunk));
    fold.end();
    fold.text('');
    fold.end();
    expect(out).toEqual([]);
  });
});
