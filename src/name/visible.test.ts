/**
 * A NAME a reader must tell apart: what it may hold, and how it reads.
 */
import { describe, expect, it } from 'vitest';
import { NAME_MAX_CHARACTERS, nameProblem, readsAs, visible } from './visible.js';

describe('nameProblem', () => {
  it.each([
    'a', 'hostScore', 'ünïcödé', '名前', '🙂'.repeat(NAME_MAX_CHARACTERS), 'with space', 'unit price', 'a b c',
    '__proto__', 'constructor', 'toString', 'valueOf',
    'hostScore\u0301', 'e\u0301', 'क्षेत्र', 'नमस्ते', // combining marks stand: many scripts need them
  ])('%j may stand', (name) => {
    expect(nameProblem(name)).toBeUndefined();
  });
  it.each([
    ['', 'is empty'],
    ['x'.repeat(129), 'is 129 characters long — a name is at most 128'],
    ['a\u0000', 'holds the character U+0000, which a reader cannot see or which breaks a line — a name holds none'],
    ['a\u007f', 'holds the character U+007F'],
    ['a\u0085', 'holds the character U+0085'],
    ['a\u200b', 'holds the character U+200B'],
    ['a\u202e', 'holds the character U+202E'],
    ['a\ufeff', 'holds the character U+FEFF'],
    ['a\ud800', 'holds the character U+D800'],
    ['a\u2028b', 'holds the character U+2028'],
    ['a\u2029b', 'holds the character U+2029'],
    ['a\nb', 'holds the character U+000A'],
    ['a\tb', 'holds the character U+0009'],
    ['a\u034fb', 'holds the character U+034F'], // a combining grapheme joiner: Default_Ignorable_Code_Point
    ['a\u3164', 'holds the character U+3164'], // a Hangul filler: Default_Ignorable_Code_Point
    ['a\ufe0f', 'holds the character U+FE0F'], // a variation selector
    ['a\u2800', 'holds the character U+2800'], // the blank braille pattern
    ['unit\u00a0price', 'holds the white space U+00A0 — the one space a name holds is U+0020'],
    ['unit\u3000price', 'holds the white space U+3000'],
    ['unit\u2009price', 'holds the white space U+2009'],
    [' price', 'begins or ends with a space — a reader cannot see where it begins or ends'],
    ['price ', 'begins or ends with a space'],
    [' ', 'begins or ends with a space'],
    ['unit  price', 'holds two spaces in a row — a reader cannot count them'],
    ['\u0301', 'has no character a reader can see'],
    ['\u0301\u0302', 'has no character a reader can see'],
  ])('%j is refused', (name, problem) => {
    expect(nameProblem(name)).toContain(problem);
  });

  // the five names a review brought against the analysis that holds `hostScore`
  it.each([
    ['hostScore ', 'refused: it ends with a space', 'begins or ends with a space', true],
    ['host Score', 'stands as a name, and reads like hostScore', undefined, true],
    ['hostScore\u2800', 'refused: the blank braille pattern draws as nothing', 'holds the character U+2800', true],
    ['h\u043estScore', 'stands, and reads differently: a Cyrillic о is not caught (a known limit)', undefined, false],
    ['hostScore\u0301', 'stands, and reads differently: an accent is part of the spelling', undefined, false],
  ])('%j %s', (name, _why, problem, readsLikeIt) => {
    if (problem === undefined) expect(nameProblem(name)).toBeUndefined();
    else expect(nameProblem(name)).toContain(problem);
    expect(readsAs(name) === readsAs('hostScore')).toBe(readsLikeIt);
  });
});

describe('readsAs', () => {
  it.each([
    ['Hosted', 'hosted'],
    ['ＨＯＳＴＥＤ', 'hosted'],
    ['hosted​', 'hosted'],
    ['ho­sted', 'hosted'],
    ['STRASSE', 'straße'],
    ['ﬁle', 'file'],
    ['ΣΊΣΥΦΟΣ', 'σίσυφος'],
    ['host Score', 'hostScore'],
    ['unit\u00a0price', 'unitprice'],
  ])('%j reads like %j', (a, b) => {
    expect(readsAs(a)).toBe(readsAs(b));
  });
  it.each([
    ['score', 'scores'],
    ['a1', 'a2'],
    ['hostScoré', 'hostScore'],
    ['h\u043estScore', 'hostScore'],
  ])('%j does not read like %j', (a, b) => {
    expect(readsAs(a)).not.toBe(readsAs(b));
  });
});

it('visible is unchanged: at least one character a reader can see', () => {
  expect(visible('​')).toBe(false);
  expect(visible('a')).toBe(true);
});
