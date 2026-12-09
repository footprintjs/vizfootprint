/**
 * A NAME a reader must tell apart: what it may hold, and how it reads.
 */
import { describe, expect, it } from 'vitest';
import { NAME_MAX_CHARACTERS, nameProblem, readsAs, visible } from './visible.js';

describe('nameProblem', () => {
  it.each(['a', 'hostScore', 'ünïcödé', '名前', '🙂'.repeat(NAME_MAX_CHARACTERS), 'with space', '__proto__', 'constructor', 'toString', 'valueOf'])('%j may stand', (name) => {
    expect(nameProblem(name)).toBeUndefined();
  });
  it.each([
    ['', 'is empty'],
    ['x'.repeat(129), 'is 129 characters long — a name is at most 128'],
    ['a\u0000', 'holds the character U+0000'],
    ['a\u007f', 'holds the character U+007F'],
    ['a​', 'holds the character U+200B'],
    ['a‮', 'holds the character U+202E'],
    ['a﻿', 'holds the character U+FEFF'],
    ['a\ud800', 'holds the character U+D800'],
    ['a ', 'holds the character U+2028'],
    ['a ', 'holds the character U+2029'],
    ['a\n', 'holds the character U+000A'],
  ])('%j is refused', (name, problem) => {
    expect(nameProblem(name)).toContain(problem);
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
  ])('%j reads like %j', (a, b) => {
    expect(readsAs(a)).toBe(readsAs(b));
  });
  it.each([
    ['score', 'scores'],
    ['a1', 'a2'],
  ])('%j does not read like %j', (a, b) => {
    expect(readsAs(a)).not.toBe(readsAs(b));
  });
});

it('visible is unchanged: at least one character a reader can see', () => {
  expect(visible('​')).toBe(false);
  expect(visible('a')).toBe(true);
});
