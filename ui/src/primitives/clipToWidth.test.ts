import { afterEach, describe, expect, it, vi } from 'vitest';
import { charactersOf, clipToWidth } from './scales.js';

// A family emoji: three people joined by zero-width joiners, one character a reader sees.
const FAMILY = '\u{1F468}‍\u{1F469}‍\u{1F467}';
// A thumbs-up with a skin-tone modifier: two code points, one character.
const THUMB = '\u{1F44D}\u{1F3FD}';
// "e" followed by a combining acute accent: two code points, one character.
const E_ACUTE = 'é';

describe('clipToWidth never cuts inside a character', () => {
  it.each([
    ['an emoji with joiners', `${FAMILY}${FAMILY}${FAMILY}abc`, 3, `${FAMILY}${FAMILY}…`],
    ['an emoji with a modifier', `${THUMB}${THUMB}${THUMB}`, 2, `${THUMB}…`],
    ['a combining mark', `caf${E_ACUTE}${E_ACUTE}${E_ACUTE}`, 5, `caf${E_ACUTE}…`],
  ])('%s keeps every character whole', (_name, text, max, expected) => {
    const cut = clipToWidth(text, max * 10, 10);
    expect(cut).toEqual({ text: expected, clipped: true });
  });

  it('counts characters, not UTF-16 units: a text of three emoji fits a room of three', () => {
    const text = `${FAMILY}${THUMB}${E_ACUTE}`;
    expect(text.length).toBeGreaterThan(3);
    expect(clipToWidth(text, 30, 10)).toEqual({ text, clipped: false });
  });

  it('a plain text is cut as before', () => {
    expect(clipToWidth('abcdef', 40, 10)).toEqual({ text: 'abc…', clipped: true });
    expect(clipToWidth('abc', 40, 10)).toEqual({ text: 'abc', clipped: false });
    expect(clipToWidth('abcdef', 5, 10)).toEqual({ text: 'a…', clipped: true });
  });
});

describe('charactersOf', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('segments grapheme clusters where the platform can', () => {
    expect(charactersOf(`a${FAMILY}${E_ACUTE}${THUMB}`)).toEqual(['a', FAMILY, E_ACUTE, THUMB]);
  });

  it('falls back to code points without Intl.Segmenter: never half a surrogate pair', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    const parts = charactersOf(`a${THUMB}${E_ACUTE}`);
    expect(parts).toEqual(['a', '\u{1F44D}', '\u{1F3FD}', 'e', '́']);
    expect(parts.every((part) => !/^[\uD800-\uDFFF]$/.test(part))).toBe(true);
    expect(clipToWidth(`${THUMB}${THUMB}`, 20, 10)).toEqual({ text: '\u{1F44D}…', clipped: true });
  });
});
