/** WHOSE DECLARATION A STEP RAN — the one word on its commit, and what it is read as. */
import { describe, expect, it } from 'vitest';
import { declaredByOn, declarerSaidBy, isDeclaredBy, wordFor } from './declarer.js';
import type { NameDeclarer } from './rule.js';

describe('the word for a declarer', () => {
  it.each<[NameDeclarer, string]>([
    [{ by: 'definition' }, 'definition'],
    [{ by: 'host' }, 'host'],
    [{ by: 'act', commitId: 's1', actor: 'agent' }, 'agent'],
    [{ by: 'unlanded', actor: 'user', ended: true }, 'user'],
  ])('%j: %s', (declarer, word) => {
    expect(wordFor(declarer)).toBe(word);
    expect(isDeclaredBy(word)).toBe(true);
  });
  it.each([undefined, null, 'source', '', 1, {}])('%j is none', (value) => expect(isDeclaredBy(value)).toBe(false));
  it('is read back as that declarer: an act by the commit that has its declaration', () => {
    expect((['definition', 'host', 'system'] as const).map((word) => declarerSaidBy('s7', word))).toEqual([{ by: 'definition' }, { by: 'host' }, { by: 'act', commitId: 's7', actor: 'system' }]);
  });
});

describe('a commit says it', () => {
  it.each([
    ['user', 'agent', false, true],
    ['definition', 'agent', false, true],
    ['host', 'agent', false, true],
    ['agent', 'user', false, true],
    ['agent', 'system', true, true],
    ['agent', 'agent', true, true],
    ['agent', 'agent', false, false],
    ['user', 'system', false, false],
    ['definition', 'user', true, false],
  ] as const)('of what the %s declared, run by the %s (code: %s): %s', (whose, actor, ranCode, says) => {
    expect(declaredByOn(whose, { actor, ranCode, carried: false })).toEqual(says ? { declaredBy: whose } : {});
    expect(declaredByOn(whose, { actor, ranCode, carried: true })).toEqual({ declaredBy: whose }); // brought over from another path
  });
  it('and nothing where nobody can tell', () => expect(declaredByOn(undefined, { actor: 'agent', ranCode: true, carried: true })).toEqual({}));
});
