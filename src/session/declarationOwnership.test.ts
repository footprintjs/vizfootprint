/**
 * WHO HOLDS A NAME — the rule alone, every row of it.
 */
import { describe, expect, it } from 'vitest';
import { inFlightRefusal, judgeName, landingRefusal, namesDeclaredBy, type NameChooser, type NameHolder, type NameTaker, type SessionName } from './declarationOwnership.js';
import type { AnalysisDeclarer } from './types.js';

const PERSON: AnalysisDeclarer = { by: 'act', actor: 'user', commitId: 's1' };
const SYSTEM: AnalysisDeclarer = { by: 'act', actor: 'system', commitId: 's1' };
const AGENT: AnalysisDeclarer = { by: 'act', actor: 'agent', commitId: 's1' };
const held = (analysisId: string, declarer: AnalysisDeclarer | undefined, landed = true): NameHolder => ({ by: 'analysis', analysisId, declarer, landed });
/** An act that brings its own declaration: every name it lands is its actor's choice. */
const declaring = (analysisId: string, agent: boolean): NameTaker => ({ analysisId, actor: agent ? 'agent' : 'user', declarer: 'this act' });
const refusalOf = (name: SessionName, holder: NameHolder | undefined, taker: NameTaker, chosenBy: NameChooser = 'act'): string | undefined => {
  const verdict = judgeName(name, holder, taker, chosenBy);
  return 'refusal' in verdict ? verdict.refusal : undefined;
};
const supersedes = (holder: NameHolder, taker: NameTaker, chosenBy: NameChooser = 'act'): boolean => {
  const verdict = judgeName({ kind: 'column', name: 'x', table: 't' }, holder, taker, chosenBy);
  return 'supersedes' in verdict && verdict.supersedes;
};

describe('judgeName — an analysis id', () => {
  it.each([
    ['nobody declared it', undefined, true, false],
    ['the definition declares it, a person acts', held('constructor', { by: 'definition' }), false, false],
    ['the definition declares it, an agent acts', held('constructor', { by: 'definition' }), true, true],
    ['the host registered it, an agent acts', held('constructor', { by: 'host' }), true, true],
    ["a person's act declared it, an agent acts", held('constructor', PERSON), true, true],
    ["the system's act declared it, an agent acts", held('constructor', SYSTEM), true, true],
    ['an unknown declarer, an agent acts', held('constructor', undefined), true, true],
    ["an agent's act declared it, an agent acts", held('constructor', AGENT), true, false],
    ["an agent's act declared it, a person acts", held('constructor', AGENT), false, false],
  ] as const)('%s', (_case, holder, agent, refused) => {
    expect(refusalOf({ kind: 'analysis', name: 'constructor' }, holder, declaring('constructor', agent)) !== undefined).toBe(refused);
  });

  it('says who declared it, in the words the id has always had', () => {
    const say = (declarer: AnalysisDeclarer | undefined) => refusalOf({ kind: 'analysis', name: '__proto__' }, held('__proto__', declarer), declaring('__proto__', true));
    expect(say({ by: 'definition' })).toBe('analysis "__proto__" is the dashboard\'s own: its definition declares it, and an agent\'s act may not declare over it — choose another id');
    expect(say({ by: 'host' })).toBe('analysis "__proto__" is the host\'s own: the host registered it on this session, and an agent\'s act may not declare over it — choose another id');
    expect(say(PERSON)).toBe('analysis "__proto__" was declared by a user\'s act (commit s1), and an agent\'s act may not replace it — choose another id');
    expect(say(undefined)).toBe('analysis "__proto__" is declared, and this session does not know by whom, so an agent\'s act may not declare over it — choose another id');
  });
});

describe('judgeName — a column or a table', () => {
  const column = { kind: 'column', name: 'valueOf', table: 'toString' } as const;
  it.each([
    ['nothing holds it', undefined, true, false],
    ["a person's analysis landed it, a person acts", held('p', PERSON), false, false],
    ["a person's analysis landed it, an agent acts", held('p', PERSON), true, true],
    ["the definition's analysis is declared to write it, an agent acts", held('d', { by: 'definition' }, false), true, true],
    ['the same analysis holds it, an agent re-lands it', held('mine', PERSON), true, false],
    ["an agent's analysis holds it, an agent acts", held('g', AGENT), true, false],
    ['the table carries it, a person acts', { by: 'source', as: 'valueOf' }, false, true],
  ] as const)('%s', (_case, holder, agent, refused) => {
    expect(refusalOf(column, holder, declaring('mine', agent)) !== undefined).toBe(refused);
  });

  it('names the name, the analysis that holds it and its declarer', () => {
    expect(refusalOf(column, held('p', PERSON), declaring('mine', true))).toBe(
      'analysis "mine" would land column "valueOf" on table "toString", which analysis "p" holds, which a user\'s act declared (commit s1) — an analysis an agent declared may not take it; choose another name',
    );
    expect(refusalOf({ kind: 'table', name: 'constructor', table: 'constructor' }, held('d', { by: 'definition' }, false), declaring('mine', true))).toBe(
      'analysis "mine" would land table "constructor", which analysis "d" is declared to write, which the dashboard\'s definition declares — an analysis an agent declared may not take it; choose another name',
    );
    expect(refusalOf(column, held('h', { by: 'host' }), declaring('mine', true))).toContain('which the host registered');
    expect(refusalOf(column, held('h', undefined), declaring('mine', true))).toContain('whose declarer this session does not know');
  });

  it('the table itself refuses every actor, in the source law\'s words', () => {
    expect(refusalOf({ kind: 'table', name: '__proto__', table: '__proto__' }, { by: 'source', as: '__proto__' }, declaring('mine', false))).toBe(
      'analysis "mine" would land the derived table "__proto__" over the declared table "__proto__" — a computed table may not take a declared table\'s name',
    );
  });
});

it('a taking that is not an agent\'s supersedes only an agent\'s name, and never its own or an id', () => {
  expect(supersedes(held('g', AGENT), declaring('p', false))).toBe(true);
  expect(supersedes(held('g', AGENT), declaring('g', false))).toBe(false);
  expect(supersedes(held('g', AGENT), declaring('p', true))).toBe(false);
  expect(supersedes(held('q', PERSON), declaring('p', false))).toBe(false);
  expect(judgeName({ kind: 'analysis', name: 'g' }, held('g', AGENT), declaring('g', false), 'act')).toEqual({ supersedes: false });
});

describe('who chose the name decides whose authority the taking carries', () => {
  const column = { kind: 'column', name: 'toString', table: 'cells' } as const;
  const run = (actor: 'agent' | 'user' | 'system', declarer: AnalysisDeclarer | undefined): NameTaker => ({ analysisId: 'd', actor, declarer });
  it.each([
    ["an agent runs the definition's analysis as declared, over a person's name", run('agent', { by: 'definition' }), 'declaration', false],
    ["an agent runs the definition's analysis on a table it chose, over a person's name", run('agent', { by: 'definition' }), 'act', true],
    ["a person runs an agent's analysis as declared, over a person's name", run('user', AGENT), 'declaration', true],
    ["a person runs an agent's analysis on a table the person chose, over a person's name", run('user', AGENT), 'act', false],
    ['the system runs the host\'s analysis on a table it chose', run('system', { by: 'host' }), 'act', false],
    ['an agent adopts nothing: its own new declaration is its own choice', { analysisId: 'd', actor: 'agent', declarer: 'this act' } as NameTaker, 'declaration', true],
  ] as const)('%s', (_case, taker, chosenBy, refused) => {
    expect(refusalOf(column, held('p', PERSON), taker, chosenBy) !== undefined).toBe(refused);
  });

  it('says so when the act chose where an agent\'s taking lands', () => {
    expect(refusalOf(column, held('p', PERSON), run('agent', { by: 'definition' }), 'act')).toBe(
      'analysis "d" would land column "toString" on table "cells", which analysis "p" holds, which a user\'s act declared (commit s1) — an agent\'s act chose where it lands, and may not take it; choose another name',
    );
  });
});

describe('namesDeclaredBy — what a record says its act will land', () => {
  it.each([
    [{ builtin: 'formula', expression: 'a + 1', name: 'valueOf' }, [{ kind: 'column', name: 'valueOf' }]],
    [{ builtin: 'derive', name: 'toString', table: 'cells', column: { expr: { col: 'a' } } }, [{ kind: 'column', name: 'toString', table: 'cells' }]],
    [{ builtin: 'keyedColumn', name: '__proto__', table: 'cells', values: [] }, [{ kind: 'column', name: '__proto__', table: 'cells' }]],
    [{ builtin: 'clustering', column: 'a', k: 2, outColumn: 'constructor' }, [{ kind: 'column', name: 'constructor' }]],
    [{ builtin: 'clustering', column: 'a', k: 2 }, []],
    [{ builtin: 'layout', algo: 'stress', xColumn: 'px' }, [{ kind: 'column', name: 'px' }]],
    [{ builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [] }, [{ kind: 'table', name: 'by_region' }]],
    [{ builtin: 'groupBy', by: 'region', measure: 'cases' }, []],
  ] as const)('%j', (record, names) => {
    expect(namesDeclaredBy(record as never)).toEqual(names);
  });
});

it('an act still running is named', () => {
  expect(inFlightRefusal('__proto__')).toBe('analysis "__proto__": another declaration of that name is still being judged — nothing was done; try again once it settles');
  expect(landingRefusal('b', { kind: 'column', name: 'toString', table: 'cells' }, 'a')).toBe(
    'analysis "b" would land column "toString" on table "cells", which analysis "a" is landing in an act still running — nothing was done; try again once it settles',
  );
});
