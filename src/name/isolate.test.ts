/**
 * `isolate` — words set among other words keep their own direction.
 *
 * GENERATED: every string of up to four characters over an alphabet that holds
 * a plain letter, a Hebrew and an Arabic letter, a bracket, the right-to-left
 * override U+202E, the pop U+202C, the right-to-left isolate U+2067 and its pop
 * U+2069 (8 + 64 + 512 + 4,096 strings). Each answer is checked against an
 * INDEPENDENT ORACLE that reads the answer the way UAX #9 does (rule BD9: an
 * isolate initiator is matched by the first PDI after it at the same isolate
 * depth), not by repeating the function's steps:
 *
 * | words | answer |
 * |---|---|
 * | no right-to-left letter and no direction control | the words, byte for byte |
 * | otherwise | FSI … PDI, the opening FSI matched by the LAST character |
 * | in both | every isolate opened inside is matched inside; every embedding or override opened inside lies within the wrapper; the characters that are not isolate controls are the words' own, in order |
 */
import { describe, expect, it } from 'vitest';
import { isolate } from './isolate.js';

const FSI = '⁨';
const PDI = '⁩';
const ISOLATE_CONTROLS = /[⁦-⁩]/gu;
const OPENS_ISOLATE = (c: string): boolean => c === '⁦' || c === '⁧' || c === '⁨';
const OPENS_EMBEDDING = (c: string): boolean => c >= '‪' && c <= '‮' && c !== '‬';

/** BD9: the index of the PDI that matches the isolate initiator at `at`, or -1 when none does. */
function matchOf(chars: readonly string[], at: number): number {
  let depth = 0;
  for (let i = at + 1; i < chars.length; i += 1) {
    if (OPENS_ISOLATE(chars[i]!)) depth += 1;
    else if (chars[i] === PDI) {
      if (depth === 0) return i;
      depth -= 1;
    }
  }
  return -1;
}

const ALPHABET = ['a', 'א', 'ب', '(', '‮', '‬', '⁧', PDI];
const TURNING = new Set(['א', 'ب', '‮', '‬', '⁧', PDI]);

function* words(length: number): Generator<string> {
  if (length === 0) {
    yield '';
    return;
  }
  for (const head of words(length - 1)) for (const c of ALPHABET) yield head + c;
}
const ALL = [1, 2, 3, 4].flatMap((n) => [...words(n)]);

describe('isolate — generated against the bidi matching rule (BD9)', () => {
  it('covers every string of one to four characters', () => {
    expect(ALL).toHaveLength(8 + 64 + 512 + 4096);
  });

  it('plain words come back byte for byte', () => {
    const plain = ALL.filter((w) => ![...w].some((c) => TURNING.has(c)));
    expect(plain).toHaveLength(2 + 4 + 8 + 16);
    for (const w of plain) expect(isolate(w)).toBe(w);
  });

  it('words that can turn text are wrapped, and the wrapper holds everything they open', () => {
    let checked = 0;
    for (const w of ALL) {
      if (![...w].some((c) => TURNING.has(c))) continue;
      const out = [...isolate(w)];
      expect(out[0], JSON.stringify(w)).toBe(FSI);
      // the wrapper's FSI is closed by the last character and by no earlier one
      expect(matchOf(out, 0), JSON.stringify(w)).toBe(out.length - 1);
      // every isolate opened inside is closed inside, so none can swallow the text after the words
      out.forEach((c, i) => {
        if (OPENS_ISOLATE(c)) expect(matchOf(out, i), JSON.stringify(w)).toBeGreaterThan(i);
      });
      // an embedding or an override opened inside lies within the wrapper, which ends it (X6a)
      out.forEach((c, i) => {
        if (OPENS_EMBEDDING(c)) expect(i > 0 && i < out.length - 1, JSON.stringify(w)).toBe(true);
      });
      // nothing a reader could see was added, dropped or moved
      expect(isolate(w).replace(ISOLATE_CONTROLS, '')).toBe(w.replace(ISOLATE_CONTROLS, ''));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(4000);
  });
});

describe('isolate — the cases named', () => {
  it.each([
    ['plain', 'Mass', 'Mass'],
    ['a Hebrew word', 'משקל', `${FSI}משקל${PDI}`],
    ['an Arabic word', 'الوزن', `${FSI}الوزن${PDI}`],
    ['an unpaired override', 'Mass‮', `${FSI}Mass‮${PDI}`],
    ['an isolate left open', 'Mass⁧x', `${FSI}Mass⁧x${PDI}${PDI}`],
    ['a pop that closes nothing of its own', 'Mass⁩‮', `${FSI}Mass‮${PDI}`],
    ['a paired isolate inside', 'a⁧ב⁩c', `${FSI}a⁧ב⁩c${PDI}`],
    ['a right-to-left mark', 'x‏', `${FSI}x‏${PDI}`],
    ['an Arabic letter outside the main block (presentation form)', 'ﻻ', `${FSI}ﻻ${PDI}`],
    ['a supplementary right-to-left letter (Adlam)', '\u{1E900}', `${FSI}\u{1E900}${PDI}`],
    ['the last Arabic presentation form (U+FEFC)', '\uFEFC', `${FSI}\uFEFC${PDI}`],
    ['a byte order mark (U+FEFF), as a CSV header may begin: not a turn', '\uFEFFregion', '\uFEFFregion'],
  ])('%s', (_name, words, isolated) => {
    expect(isolate(words)).toBe(isolated);
  });
});
