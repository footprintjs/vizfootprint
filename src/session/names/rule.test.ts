/**
 * WHO HOLDS A NAME — the rule for one name and one holder, every row of it.
 */
import { describe, expect, it } from 'vitest';
import { judgeName, whose, namesDeclaredBy, namesIntroducedBy, fixedTableOf, ownTableOf, takesAsAgent, type NameHolder, type NameTaker, type SessionName } from './rule.js';
import type { AnalysisDeclarer } from '../types.js';

const PERSON: AnalysisDeclarer = { by: 'act', actor: 'user', commitId: 's1' };
const SYSTEM: AnalysisDeclarer = { by: 'act', actor: 'system', commitId: 's1' };
const AGENT: AnalysisDeclarer = { by: 'act', actor: 'agent', commitId: 's1' };
const held = (analysisId: string, declarer: AnalysisDeclarer | undefined, landed = true): NameHolder => ({ by: 'analysis', analysisId, declarer, landed });
/** An act that brings its own declaration. */
const declaring = (analysisId: string, agent: boolean): NameTaker => ({ analysisId, actor: agent ? 'agent' : 'user', declarer: 'this act' });
const refusalOf = (name: SessionName, holder: NameHolder | undefined, taker: NameTaker): string | undefined => {
  const verdict = judgeName(name, holder, taker);
  return 'refusal' in verdict ? verdict.refusal : undefined;
};
const supersedes = (holder: NameHolder, taker: NameTaker): boolean => {
  const verdict = judgeName({ kind: 'column', name: 'x', table: 't' }, holder, taker);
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
    ["the definition's analysis reserves it, an agent acts", held('d', { by: 'definition' }, false), true, true],
    ["the definition's analysis reserves it, a person acts", held('d', { by: 'definition' }, false), false, false],
    ['its own analysis holds it, as an agent declared it, an agent acts', held('mine', AGENT), true, false],
    ["its own analysis holds it, from a person's declaration, an agent acts", held('mine', PERSON), true, true],
    ["its own analysis holds it, from an agent's declaration, a person acts", held('mine', AGENT), false, false],
    ["an agent's analysis holds it, an agent acts", held('g', AGENT), true, false],
    ['the table carries it, a person acts', { by: 'source', as: 'valueOf' }, false, true],
    ['the table carries it, an agent acts', { by: 'source', as: 'valueOf' }, true, true],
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
    expect(refusalOf(column, { by: 'source', as: 'valueOf' }, declaring('mine', false))).toBe(
      'analysis "mine" would write column "valueOf" over the declared source column "valueOf" of table "toString" — a computed column may not take a source column\'s name',
    );
  });
});

describe('supersession is only what happened', () => {
  it('a LANDED name an agent\'s analysis held is superseded by any other analysis, whoever its actor', () => {
    expect(supersedes(held('g', AGENT), declaring('p', false))).toBe(true);
    expect(supersedes(held('g', AGENT), declaring('p', true))).toBe(true);
  });
  it('never its own name, never a reserved one, never a name no agent declared, never an id', () => {
    expect(supersedes(held('g', AGENT), declaring('g', false))).toBe(false);
    expect(supersedes(held('g', AGENT, false), declaring('p', false))).toBe(false);
    expect(supersedes(held('q', PERSON), declaring('p', false))).toBe(false);
    expect(judgeName({ kind: 'analysis', name: 'g' }, held('g', AGENT), declaring('g', false))).toEqual({ supersedes: false });
  });
});

describe('whose authority a taking carries', () => {
  const column = { kind: 'column', name: 'toString', table: 'cells' } as const;
  const run = (actor: 'agent' | 'user' | 'system', declarer: AnalysisDeclarer | 'this act' | undefined): NameTaker => ({ analysisId: 'd', actor, declarer });
  it.each([
    ["an agent runs the definition's analysis as declared", run('agent', { by: 'definition' }), false],
    ["an agent runs an agent's analysis", run('agent', AGENT), true],
    ['an agent brings its own declaration', run('agent', 'this act'), true],
    ["a person runs an agent's analysis", run('user', AGENT), false],
    ['a person brings a declaration', run('user', 'this act'), false],
    ["the system runs the host's analysis", run('system', { by: 'host' }), false],
  ] as const)('%s', (_case, taker, asAgent) => {
    expect(takesAsAgent(taker)).toBe(asAgent);
    expect(refusalOf(column, held('p', PERSON), taker) !== undefined).toBe(asAgent);
  });
});

describe('what a record says about its names and its table', () => {
  it.each([
    [{ builtin: 'formula', expression: 'a + 1', name: 'valueOf' }, [{ kind: 'column', name: 'valueOf', table: 'data' }]],
    [{ builtin: 'derive', name: 'toString', table: 'cells', column: { expr: { col: 'a' } } }, [{ kind: 'column', name: 'toString', table: 'cells' }]],
    [{ builtin: 'keyedColumn', name: '__proto__', table: 'cells', values: [] }, [{ kind: 'column', name: '__proto__', table: 'cells' }]],
    [{ builtin: 'clustering', column: 'a', k: 2, outColumn: 'constructor' }, [{ kind: 'column', name: 'constructor', table: 'data' }]],
    [{ builtin: 'clustering', column: 'a', k: 2 }, []],
    [{ builtin: 'layout', algo: 'stress', xColumn: 'px' }, [{ kind: 'column', name: 'px', table: 'nodes' }]],
    [{ builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [] }, [{ kind: 'table', name: 'by_region', table: 'by_region' }]],
    [{ builtin: 'rollup', table: 'places', from: 'faults', measures: [{ as: 'faults' }, { as: '__proto__' }] }, [{ kind: 'column', name: 'faults', table: 'places' }, { kind: 'column', name: '__proto__', table: 'places' }]],
    [{ builtin: 'groupBy', by: 'region', measure: 'cases' }, []],
    // a kind this version does not know, in a record read as JSON
    [{ builtin: 'later', name: 'x' }, []],
  ] as const)('namesDeclaredBy %j', (record, names) => {
    expect(namesDeclaredBy(record as never)).toEqual(names);
  });

  it('an aggregate introduces its measures as the columns of its table', () => {
    expect(namesIntroducedBy({ builtin: 'aggregate', name: 't', ops: 1, groupBy: ['g'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'x' }] } }] } as never)).toEqual([
      { kind: 'table', name: 't', table: 't' },
      { kind: 'column', name: 'total', table: 't' },
    ]);
  });

  it.each([
    [{ builtin: 'formula', expression: 'a', name: 'f' }, 'data'],
    [{ builtin: 'bringOver', column: 'x', from: 'nodes' }, 'edges'],
    [{ builtin: 'layout', algo: 'stress' }, 'nodes'],
    [{ builtin: 'aggregate', name: 't', ops: 1, groupBy: ['g'], measures: [] }, 'data'],
    [{ builtin: 'aggregate', name: 't', ops: 1, groupBy: ['g'], measures: [], table: 'cells' }, 'cells'],
    [{ builtin: 'correlation', x: 'a', y: 'b' }, 'data'],
  ] as const)('%j lands its declared names on %s, and fixes that table only when it names one or its builtin has one', (record, own) => {
    expect(ownTableOf(record as never)).toBe(own);
    expect(fixedTableOf(record as never)).toBe(own === 'data' ? undefined : own);
  });
});

describe('who declared it, in a sentence', () => {
  it('names an act whose declaration is in force while its commit has not landed, and one whose commit did not land', () => {
    expect(whose({ by: 'unlanded', actor: 'user', ended: false })).toBe("which a user's act is declaring (its commit has not landed yet)");
    expect(whose({ by: 'unlanded', actor: 'system', ended: true })).toBe("which a system's act brought, though its commit did not land");
  });
});
