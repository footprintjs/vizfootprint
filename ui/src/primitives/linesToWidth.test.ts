import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../src/fdr/rng.js';
import { charactersOf, clipToWidth, columnsOf, columnsOfCharacter, linesToWidth } from './scales.js';

const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
const THUMB = '\u{1F44D}\u{1F3FD}';
/** Two lines of ten columns. */
const two = (text: string) => linesToWidth(text, 60, 6, 2);
const isMark = (c: string) => /^[\u2066-\u2069]$/.test(c);
const columns = (line: string) => charactersOf(line).filter((c) => !isMark(c)).reduce((sum, c) => sum + columnsOfCharacter(c), 0);

describe('a text on a few lines', () => {
  it('stays on one line while it fits, and breaks between words', () => {
    expect(two('rye bread')).toEqual({ lines: ['rye bread'], clipped: false });
    expect(two('rye breads')).toEqual({ lines: ['rye breads'], clipped: false });
    expect(two('sourdough rye bread')).toEqual({ lines: ['sourdough', 'rye bread'], clipped: false });
  });

  it('cuts what the last line cannot hold', () => {
    expect(two('sourdough bread with seeds')).toEqual({ lines: ['sourdough', 'bread wit…'], clipped: true });
    expect(linesToWidth('sourdough bread', 60, 6, 1)).toEqual({ lines: ['sourdough…'], clipped: true });
  });

  it('goes on in the next line with a word longer than one', () => {
    expect(two('sourdoughstarter')).toEqual({ lines: ['sourdoughs', 'tarter'], clipped: false });
    expect(two('a sourdoughstarterjar')).toEqual({ lines: ['a', 'sourdough…'], clipped: true });
    expect(linesToWidth('sourdoughstarter is fed', 60, 6, 3).lines).toEqual(['sourdoughs', 'tarter is', 'fed']);
  });

  it('has no line for a blank text, and reads any run of white space as one break', () => {
    expect(two('')).toEqual({ lines: [], clipped: false });
    expect(two(' \n\t ')).toEqual({ lines: [], clipped: false });
    expect(two('  rye\n\n bread ')).toEqual({ lines: ['rye bread'], clipped: false });
  });

  it('keeps the words a no-break space holds together', () => {
    expect(two('about 250\u00A0g').lines).toEqual(['about', '250\u00A0g']);
    expect(two('about 250\u202Fg').lines).toEqual(['about', '250\u202Fg']);
  });

  it('writes a piece it is told to keep whole on one line, or ends before it', () => {
    const keep = (text: string, most = 2) => linesToWidth(text, 60, 6, most, /<[^>]*>/g);
    expect(keep('loaf <rye mix>')).toEqual({ lines: ['loaf', '<rye\u00A0mix>'], clipped: false });
    expect(keep('loaves<rye>')).toEqual({ lines: ['loaves', '<rye>'], clipped: false });
    expect(keep('a loaf <rye and oats> to go')).toEqual({ lines: ['a loaf', '…'], clipped: true });
    expect(keep('<rye and oats> to go')).toEqual({ lines: ['…'], clipped: true });
    expect(keep('loaf <rye mix>', 1)).toEqual({ lines: ['loaf …'], clipped: true });
    expect(keep('sourdough loaf <rye>', 1)).toEqual({ lines: ['sourdough…'], clipped: true }); // the words before a piece are cut as any others
    expect(keep('\u2068<rye and oats>\u2069')).toEqual({ lines: ['\u2068\u2069…'], clipped: true });
  });

  it('always has room for one character and the ellipsis', () => {
    expect(linesToWidth('世界', 1, 6, 1)).toEqual({ lines: ['世…'], clipped: true });
    expect(linesToWidth('世界世', 1, 6, 2)).toEqual({ lines: ['世', '界…'], clipped: true });
  });
});

describe('the columns of a character', () => {
  it.each(['a', 'W', 'é', 'e\u0301', 'Ω', 'Ж', 'ש', 'م', 'ห้', 'ქ', '…', '→', '✓', '█'])('%s takes one', (c) => {
    expect(columnsOfCharacter(c)).toBe(1);
  });

  it.each(['世', 'カ', '한', 'Ａ', '①', 'क्षि', 'বাং', FAMILY, THUMB, '\u{1F1EB}\u{1F1F7}', '⚡', '❤\uFE0F', '1\uFE0F\u20E3'])('%s takes two', (c) => {
    expect(columnsOfCharacter(c)).toBe(2);
  });

  it('add up over a line, and a direction isolate takes none', () => {
    expect(columnsOf('')).toBe(0);
    expect(columnsOf(`\u2068世界\u2069 a${FAMILY}`)).toBe(8);
  });

  it('counts for a cut only when it is asked to', () => {
    expect(clipToWidth('世界倉庫', 40, 10)).toEqual({ text: '世界倉庫', clipped: false });
    expect(clipToWidth('世界倉庫', 40, 10, columnsOfCharacter)).toEqual({ text: '世…', clipped: true });
    expect(clipToWidth('世界', 40, 10, columnsOfCharacter)).toEqual({ text: '世界', clipped: false });
    expect(clipToWidth('世界', 10, 10, columnsOfCharacter)).toEqual({ text: '世…', clipped: true }); // never fewer than one character
    expect(clipToWidth('\u2068世界\u2069', 10, 10, columnsOfCharacter)).toEqual({ text: '\u2068世\u2069…', clipped: true }); // nor an isolate left open
  });
});

it('for every text and every room: no line is too long, no character is lost without an ellipsis', () => {
  const rng = makeRng(20261222);
  const whole = (below: number) => Math.floor(rng.next() * below);
  const PARTS = ['a', 'b', 'mill', 'flour', 'sourdoughstarter', ' ', ' ', '  ', '\n', '-', '世', '界', FAMILY, THUMB, 'e\u0301', 'مخبز', 'ש', '\u2068', '\u2067', '\u2069', '\u00A0', '1,234'];
  const words = (text: string) => text.split(/[^\S\u00A0\u202F]+/).filter((w) => w !== '').join(' ');
  /** What a reader sees, without the breaks: a break stands where a space stood, or inside a long word. */
  const ink = (text: string) => charactersOf(text.replace(/[^\S\u00A0\u202F]/g, '')).filter((c) => !isMark(c)).join('');
  let cuts = 0;
  for (let run = 0; run < 4000; run += 1) {
    const text = Array.from({ length: whole(14) }, () => PARTS[whole(PARTS.length)]!).join('');
    const max = 3 + whole(20);
    const most = 1 + whole(3);
    const { lines, clipped } = linesToWidth(text, max * 6 + whole(6), 6, most);
    const said = JSON.stringify({ text, max, most, lines });
    expect(lines.length, said).toBeLessThanOrEqual(most);
    expect(lines.length === 0, said).toBe(words(text) === '');
    for (const line of lines) expect(columns(line), said).toBeLessThanOrEqual(max);
    const drawn = lines.join('');
    if (clipped) {
      cuts += 1;
      expect(lines, said).toHaveLength(most); // nothing is cut while a line is free
      expect(drawn.endsWith('…'), said).toBe(true);
      expect(ink(text).startsWith(ink(drawn.slice(0, -1))), said).toBe(true);
      const last = lines.at(-1)!;
      expect(columns(last) + 2, said).toBeGreaterThanOrEqual(max); // and the last line is used to its end
    } else expect(ink(drawn), said).toBe(ink(text));
  }
  expect(cuts).toBeGreaterThan(500);
});
