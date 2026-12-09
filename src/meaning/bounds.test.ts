/**
 * The words rule: one paragraph, refusing the characters a NAME refuses.
 * `nameProblem` (`../name/visible.ts`) is the repository's owner of those
 * classes; this file pins, character by character, that the meaning table's
 * rule refuses exactly the characters it refuses, so the two cannot drift.
 */
import { describe, expect, it } from 'vitest';
import { nameProblem } from '../name/visible.js';
import { wordsProblem } from './bounds.js';

/** Every code point of the first two planes, plane 14 (tags, variation selectors) and the last one. */
function* codePoints(): Generator<number> {
  for (let c = 0; c <= 0x1ffff; c++) yield c;
  for (let c = 0xe0000; c <= 0xe0fff; c++) yield c;
  yield 0x10ffff;
}

const REFUSES_CHARACTER = /^holds the character /;

describe('the words rule', () => {
  it('refuses exactly the characters a name refuses as unseen or line-breaking', () => {
    const disagree: string[] = [];
    for (const c of codePoints()) {
      const text = `a${String.fromCodePoint(c)}b`;
      const ours = REFUSES_CHARACTER.test(wordsProblem(text, 300) ?? '');
      const names = REFUSES_CHARACTER.test(nameProblem(text) ?? '');
      if (ours !== names) disagree.push(c.toString(16));
    }
    expect(disagree).toEqual([]);
  });

  it.each<[string, string, number, string | undefined]>([
    ['plain words', 'Keeps only the films of that genre.', 300, undefined],
    ['a no-break space between words', 'Keeps 1990 films.', 300, undefined],
    ['two spaces in a row', 'Keeps  dramas.', 300, undefined],
    ['spaces around, counted after trimming', `  ${'x'.repeat(10)}  `, 10, undefined],
    ['one past the bound', 'x'.repeat(11), 10, 'is 11 characters long — at most 10'],
    ['a lone surrogate', 'Keeps \ud800 dramas.', 300, 'holds the character U+D800, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ['the blank braille pattern', 'Keeps ⠀ dramas.', 300, 'holds the character U+2800, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ['a variation selector', 'Keeps️ dramas.', 300, 'holds the character U+FE0F, which breaks a line or which a reader cannot see — it is one paragraph of plain words'],
    ['only spaces', '    ', 300, 'is blank'],
  ])('%s', (_what, text, max, expected) => {
    expect(wordsProblem(text, max)).toBe(expected);
  });
});
