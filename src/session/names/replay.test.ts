/**
 * WHAT A REPLAYED LOG MAY SAY ABOUT NAMES — only an `adopts` or a `supersedes`
 * the log itself contradicts is refused.
 */
import { describe, expect, it } from 'vitest';
import { ReplayNames, type ReplayedAct } from './replay.js';
import type { NameDeclarer } from './rule.js';

const AGENT: NameDeclarer = { by: 'act', actor: 'agent', commitId: 's0' };

const formula = (name: string, value = 2) => ({ builtin: 'formula', expression: `cases * ${String(value)}`, name, table: 'cells', id: 'x' }) as never;
const act = (over: Partial<ReplayedAct> & Pick<ReplayedAct, 'commitId'>): ReplayedAct => ({ parent: null, analysisId: 'x', actor: 'user', record: undefined, columns: undefined, declaredBy: undefined, carried: false, declares: undefined, adopts: undefined, supersedes: undefined, ...over });

describe('adopts', () => {
  it('only a non-agent act, carrying the very record an agent declared', () => {
    const names = new ReplayNames([]);
    expect(names.step(act({ commitId: 's1', actor: 'agent', record: formula('c') }))).toBeUndefined();
    expect(names.step(act({ commitId: 's2', parent: 's1', record: formula('c'), adopts: true }))).toBeUndefined();
    // now the person's: adopting it again is adopting no agent's record
    expect(names.step(act({ commitId: 's3', parent: 's2', record: formula('c'), adopts: true }))).toContain('an act adopts only the very record an agent\'s act declared');
  });
  it.each([
    ['an agent adopts', { actor: 'agent', record: formula('c'), adopts: true }],
    ['no record', { adopts: true }],
    ['not `true`', { record: formula('c'), adopts: 'yes' }],
  ] as const)('refused: %s', (_case, over) => {
    const names = new ReplayNames([{ id: 'x', record: formula('c'), declarer: AGENT }]);
    expect(names.step(act({ commitId: 's1', ...over }))).toMatch(/^says it adopts analysis "x", but /);
  });
  it('an act that declares nothing adopts nothing: a commit that says both is refused', () => {
    const names = new ReplayNames([{ id: 'x', record: formula('c'), declarer: AGENT }]);
    expect(names.step(act({ commitId: 's1', record: formula('c'), declares: false, adopts: true }))).toBe('says it adopts analysis "x", and that it declares nothing');
  });
  it('an act that declares nothing leaves what is in force, and is all there is where nothing is', () => {
    const agents = { actor: 'agent', record: formula('c'), declares: false } as const;
    const adopts = (names: ReplayNames) => names.step(act({ commitId: 's2', parent: 's1', record: formula('c'), adopts: true }));
    const alone = new ReplayNames([]);
    expect(alone.step(act({ commitId: 's1', ...agents }))).toBeUndefined();
    expect(adopts(alone)).toBeUndefined();
    const beside = new ReplayNames([]);
    expect(beside.step(act({ commitId: 's0', record: formula('c', 3) }))).toBeUndefined(); // a person's, and it stays
    expect(beside.step(act({ commitId: 's1', parent: 's0', ...agents }))).toBeUndefined();
    expect(adopts(beside)).toContain('adopts only');
  });
  it.each([true, null, 'no', 0])('only `false` says that an act declares nothing: %s does not', (declares) => {
    const names = new ReplayNames([{ id: 'x', record: formula('c', 3), declarer: { by: 'definition' } }]);
    names.step(act({ commitId: 's1', actor: 'agent', record: formula('c'), declares }));
    expect(names.step(act({ commitId: 's2', parent: 's1', record: formula('c'), adopts: true }))).toBeUndefined();
  });
  it('a log of one path need not have the step of the agent whose record it was: nothing here says that it was no agent\'s', () => {
    const adopts = act({ commitId: 's2', parent: 's1', record: formula('c'), adopts: true });
    expect(new ReplayNames([]).step(adopts)).toBeUndefined();
    expect(new ReplayNames([{ id: 'x', record: formula('c'), declarer: { by: 'definition' } }]).step(adopts)).toBeUndefined();
    const agents = new ReplayNames([]);
    agents.step(act({ commitId: 's1', actor: 'agent', record: formula('c', 3) }));
    expect(agents.step(adopts)).toBeUndefined(); // the agent declared it anew on the other path
    const persons = new ReplayNames([]);
    persons.step(act({ commitId: 's1', record: formula('c', 3) }));
    expect(persons.step(adopts)).toContain('adopts only');
  });
});

describe('supersedes', () => {
  const held = { kind: 'column', name: 'c', table: 'cells', heldBy: 'g' };
  it('names an analysis the log shows holding the name there, as an agent\'s', () => {
    const names = new ReplayNames([]);
    expect(names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', record: formula('c') }))).toBeUndefined();
    names.pass('s2', 's1');
    expect(names.step(act({ commitId: 's3', parent: 's2', analysisId: 'p', record: formula('c'), supersedes: [held] }))).toBeUndefined();
    // p names it now, but no commit says that its values were written: g may hold it still
    expect(names.step(act({ commitId: 's4', parent: 's3', analysisId: 'p', record: formula('c'), supersedes: [held] }))).toBeUndefined();
    // …and p is no agent's, so nobody takes it from p as one
    expect(names.step(act({ commitId: 's5', parent: 's4', analysisId: 'q', record: formula('c'), supersedes: [{ ...held, heldBy: 'p' }] }))).toBe(
      'says it displaced column "c" on table "cells" from analysis "p", which the log does not show holding it there, as an agent\'s, at that point',
    );
  });
  it('a holder no agent declared, a holder on another branch, a name it never landed: refused', () => {
    const names = new ReplayNames([]);
    names.step(act({ commitId: 's1', analysisId: 'g', actor: 'user', record: formula('c') }));
    expect(names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', record: formula('c'), supersedes: [held] }))).toContain('does not show holding it');
    names.step(act({ commitId: 's3', analysisId: 'g', actor: 'agent', record: formula('d') }));
    expect(names.step(act({ commitId: 's4', parent: 's3', analysisId: 'p', record: formula('c'), supersedes: [held] }))).toContain('does not show holding it');
    expect(names.step(act({ commitId: 's5', parent: null, analysisId: 'p', record: formula('c'), supersedes: [held] }))).toContain('does not show holding it');
    expect(names.step(act({ commitId: 's6', parent: 'nowhere', analysisId: 'p', supersedes: [{ ...held, kind: 'table' }] }))).toContain('table "c"');
  });
  it('a clustering that names its column says where it lands', () => {
    const names = new ReplayNames([]);
    names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', record: { builtin: 'clustering', column: 'cases', k: 2, table: 'cells', outColumn: 'grp' } as never }));
    expect(names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', supersedes: [{ ...held, name: 'grp' }] }))).toBeUndefined();
    expect(names.step(act({ commitId: 's3', parent: 's1', analysisId: 'p', supersedes: [{ ...held, name: 'other' }] }))).toContain('does not show holding it');
  });
  it('a rollup lands its measures\' names', () => {
    const names = new ReplayNames([]);
    names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', record: { builtin: 'rollup', table: 'cells', from: 'faults', measures: [{ as: 'faults', expr: { op: 'count', args: [{ col: 'day' }] } }] } as never }));
    expect(names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', supersedes: [{ ...held, name: 'faults' }] }))).toBeUndefined();
    expect(names.step(act({ commitId: 's3', parent: 's1', analysisId: 'p', supersedes: [{ ...held, name: 'at_faults' }] }))).toContain('does not show holding it');
  });
  it('a cut lands its table, with the groups and the measures as its columns', () => {
    const names = new ReplayNames([]);
    names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', record: { builtin: 'aggregate', table: 'cells', name: 't', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'count', args: [{ col: 'day' }] } }] } as never }));
    const took = (name: object) => names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', supersedes: [{ kind: 'column', table: 't', heldBy: 'g', ...name }] }));
    for (const name of [{ kind: 'table', name: 't' }, { name: 'region' }, { name: 'total' }]) expect(took(name)).toBeUndefined();
    for (const name of [{ name: 'other' }, { name: 'total', table: 'cells' }]) expect(took(name)).toContain('does not show holding it');
  });
  it('a holder that ran code is taken at the log\'s word: no commit says who brought code, so nothing here contradicts it', () => {
    for (const actor of ['agent', 'user'] as const) {
      const names = new ReplayNames([]);
      names.step(act({ commitId: 's1', analysisId: 'g', actor }));
      names.pass('s2', 's1');
      expect(names.step(act({ commitId: 's3', parent: 's2', analysisId: 'p', record: formula('c'), supersedes: [held] }))).toBeUndefined();
      // off that branch g never ran, and nobody but g ran: these the log does contradict
      expect(names.step(act({ commitId: 's5', parent: null, analysisId: 'p', record: formula('c'), supersedes: [held] }))).toContain('does not show holding it');
      expect(names.step(act({ commitId: 's6', parent: 's2', analysisId: 'p', record: formula('c'), supersedes: [{ ...held, heldBy: 'q' }] }))).toContain('does not show holding it');
    }
  });
  it('code names its columns on its commit: another column, one on another table and a table are refused', () => {
    const c = { kind: 'column', name: 'c', table: 'cells' } as const;
    const table = { kind: 'table', name: 'c', table: 'c' } as const;
    const taking = (columns: ReplayedAct['columns'], over: object) => {
      const names = new ReplayNames([]);
      names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', columns }));
      return names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', supersedes: [{ ...held, ...over }] }));
    };
    expect(taking([c], {})).toBeUndefined();
    for (const lie of [{ name: 'd' }, { table: 'other' }, table]) expect(taking([c], lie)).toContain('does not show holding it');
    // one that names none computed no column: it may have cut a table. An older commit does not say
    expect([taking([], {}), taking([], table)]).toEqual([expect.stringContaining('does not show holding it'), undefined]);
    expect([taking(undefined, {}), taking(undefined, table)]).toEqual([undefined, undefined]);
  });
  it('and so does a record that follows relations: what it names is what it may have landed', () => {
    const record = { builtin: 'bringOver', table: 'cells', from: 'places', columns: ['c'] } as never;
    const taking = (columns: ReplayedAct['columns'], name: string) => {
      const names = new ReplayNames([]);
      names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', record, columns }));
      return names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', supersedes: [{ ...held, name }] }));
    };
    const named = [{ kind: 'column', name: 'here_c', table: 'cells' }] as const;
    expect([taking(named, 'here_c'), taking(named, 'there_c'), taking(undefined, 'there_c')]).toEqual([undefined, expect.stringContaining('does not show holding it'), undefined]);
  });
  it('a holder that ran a record no agent declared stays refused, also where the session itself has code under its id', () => {
    const names = new ReplayNames([{ id: 'g', record: undefined, declarer: { by: 'definition' } }]);
    names.step(act({ commitId: 's1', analysisId: 'g', record: formula('c') }));
    expect(names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', record: formula('c'), supersedes: [held] }))).toContain('does not show holding it');
  });
  it('a holder whose record does not say its names may have landed it', () => {
    const names = new ReplayNames([]);
    names.step(act({ commitId: 's1', analysisId: 'g', actor: 'agent', record: { builtin: 'clustering', column: 'cases', k: 2, table: 'cells' } as never }));
    expect(names.step(act({ commitId: 's2', parent: 's1', analysisId: 'p', supersedes: [{ ...held, name: 'cluster' }] }))).toBeUndefined();
  });
  it.each([
    ['not a list', 'c'],
    ['an entry that is not a name', [{ kind: 'row', name: 'c', table: 't', heldBy: 'g' }]],
    ['an entry with no holder', [{ kind: 'column', name: 'c', table: 't' }]],
    ['null', [null]],
  ] as const)('refused: %s', (_case, supersedes) => {
    expect(new ReplayNames([]).step(act({ commitId: 's1', supersedes }))).toMatch(/^carries a "supersedes"/);
  });
});
