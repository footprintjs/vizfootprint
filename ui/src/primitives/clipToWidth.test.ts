import { afterEach, describe, expect, it, vi } from 'vitest';
import { columnTitle } from 'vizfootprint/def';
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

/**
 * Direction isolates (U+2066 to U+2069) draw as nothing and take no room, and a cut never leaves an
 * isolate open: an opener without its pop would swallow the ellipsis and whatever is drawn after the
 * words. Checked at EVERY room, 1 to past the whole title, against an independent oracle that reads the
 * answer by UAX #9's matching rule (BD9) and counts only what a reader sees.
 */
describe('clipToWidth and direction isolates', () => {
  const FSI = String.fromCharCode(0x2068);
  const RLI = String.fromCharCode(0x2067);
  const PDI = String.fromCharCode(0x2069);
  const isMark = (c: string): boolean => c === FSI || c === RLI || c === PDI || c === String.fromCharCode(0x2066);
  const seen = (text: string): string => [...text].filter((c) => !isMark(c)).join('');
  /** BD9: true when every isolate opener in `text` is matched by a later pop. */
  const allClosed = (text: string): boolean => {
    const chars = [...text];
    return chars.every((c, at) => {
      if (!isMark(c) || c === PDI) return true;
      let depth = 0;
      for (const d of chars.slice(at + 1)) {
        if (d === PDI) {
          if (depth === 0) return true;
          depth -= 1;
        } else if (isMark(d)) depth += 1;
      }
      return false;
    });
  };
  const TITLE = columnTitle({ field: 'w', label: 'الوزن الصافي', unit: 'كغ' });

  it('the title under test is an isolated right-to-left label and unit', () => {
    expect(TITLE).toBe(`${FSI}الوزن الصافي${PDI} (${FSI}كغ${PDI})`);
  });

  it('at every room, a cut counts only what a reader sees and closes every isolate it opened', () => {
    const visible = seen(TITLE);
    for (let room = 1; room <= visible.length + 2; room += 1) {
      const cut = clipToWidth(TITLE, room * 10, 10);
      if (visible.length <= room) {
        expect(cut, `room ${String(room)}`).toEqual({ text: TITLE, clipped: false });
        continue;
      }
      expect(cut.clipped, `room ${String(room)}`).toBe(true);
      expect(cut.text.endsWith('…'), `room ${String(room)}`).toBe(true);
      const head = seen(cut.text).slice(0, -1);
      expect(head.length, `room ${String(room)}`).toBe(Math.max(1, room - 1));
      expect(visible.startsWith(head), `room ${String(room)}`).toBe(true);
      expect(allClosed(cut.text), `room ${String(room)}: ${JSON.stringify(cut.text)}`).toBe(true);
      // the ellipsis is outside every isolate: nothing opened before it is still open at it
      expect(allClosed(cut.text.slice(0, -1)), `room ${String(room)}`).toBe(true);
    }
  });

  it('isolates take no room: a title that fits without them fits with them', () => {
    expect(clipToWidth(`${FSI}abc${PDI}`, 30, 10)).toEqual({ text: `${FSI}abc${PDI}`, clipped: false });
  });

  it('a cut inside a nested isolate closes both; a stray pop is kept and closes nothing of the head', () => {
    expect(clipToWidth(`${FSI}ab${RLI}cdef${PDI}${PDI}`, 40, 10)).toEqual({ text: `${FSI}ab${RLI}c${PDI}${PDI}…`, clipped: true });
    expect(clipToWidth(`${PDI}abcdef`, 30, 10)).toEqual({ text: `${PDI}ab…`, clipped: true });
  });
});
