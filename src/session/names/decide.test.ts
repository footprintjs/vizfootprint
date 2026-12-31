/**
 * THE ONE DECIDING FUNCTION, over a world written by hand: the id, the rows an
 * act chose, names that read alike, held against reserved, the source law, and
 * the bookkeeping that holds a name from its commit on.
 */
import { describe, expect, it } from 'vitest';
import { choseRows, decideTaking, holdersOf, judgeSource, refusalFor, UNNAMED_ACTOR, type DeclarationInForce, type NameWorld, type Taking } from './decide.js';
import { NameLedger } from './ledger.js';
import { AGENT_DECLARATION_MAX_BYTES, declarationSizeRefusal, pairsRefusal } from './bounds.js';
import type { AnalysisDeclarer } from '../types.js';
import type { LandedName } from './rule.js';

const PERSON: AnalysisDeclarer = { by: 'act', actor: 'user', commitId: 's1' };
const AGENT: AnalysisDeclarer = { by: 'act', actor: 'agent', commitId: 's2' };
const formula = (name: string, table = 'cells') => ({ builtin: 'formula', expression: 'cases * 2', name, table }) as never;

/** A world: the declarations in force and the names landed, each `table → name → analysis`. Each analysis made one commit, of its id. */
function world(declarations: DeclarationInForce[], landed: Record<string, Record<string, string>> = {}): NameWorld {
  const names = new Map<string, LandedName[]>();
  for (const [table, held] of Object.entries(landed)) for (const [name, id] of Object.entries(held)) names.set(id, [...(names.get(id) ?? []), table === '*' ? { kind: 'table', name, table: name } : { kind: 'column', name, table }]);
  const ledger = new NameLedger();
  for (const [id, its] of names) ledger.landed(id, its);
  const declaredUnder = (id: string) => declarations.find((d) => d.id === id);
  return {
    declarations: () => declarations,
    declaredUnder,
    held: (kind, table) => new Map([...ledger.held(kind, table, names.keys())].map(([name, { commitIds }]) => [name, commitIds.map((analysisId) => ({ analysisId, declarer: declaredUnder(analysisId)?.declarer }))])),
  };
}
const taking = (over: Partial<Taking> = {}): Taking => ({ analysisId: 'x', actor: 'agent', declarer: 'this act', record: undefined, declares: true, rows: { input: false, table: undefined, defaultTable: 'cells', fixedByHostDoor: false }, actorStated: true, ...over });
const column = (name: string, table = 'cells'): LandedName => ({ kind: 'column', name, table });
const refusal = (decided: ReturnType<typeof decideTaking>): string | undefined => ('refusal' in decided ? decided.refusal : undefined);

describe('the id an agent declares', () => {
  const w = world([{ id: 'hosted', record: formula('h'), declarer: { by: 'definition' } }, { id: '__proto__', record: undefined, declarer: AGENT }]);
  it('is a name: 1 to 128 characters, nothing a reader cannot see', () => {
    expect(refusal(decideTaking(w, taking({ analysisId: '' }), []))).toBe('analysis "": the analysis id "" is empty');
    expect(refusal(decideTaking(w, taking({ analysisId: 'a​b' }), []))).toBe('analysis "a​b": the analysis id "a\\u200bb" holds the character U+200B, which a reader cannot see or which breaks a line — a name holds none');
    expect(refusal(decideTaking(w, taking({ analysisId: 'x'.repeat(129) }), []))).toContain('is 129 characters long — a name is at most 128');
    expect(refusal(decideTaking(w, taking({ analysisId: '🙂'.repeat(128) }), []))).toBeUndefined();
  });
  it('may not read like another id, and the refusal names it and who declared it', () => {
    expect(refusal(decideTaking(w, taking({ analysisId: 'Hosted' }), []))).toBe(
      'analysis "Hosted" would bring analysis "Hosted", which reads like analysis "hosted", which is declared, which the dashboard\'s definition declares — a reader cannot tell the two apart; choose a name that reads differently',
    );
    expect(refusal(decideTaking(w, taking({ analysisId: 'ＨＯＳＴＥＤ' }), []))).toContain('reads like analysis "hosted"');
    expect(refusal(decideTaking(w, taking({ analysisId: '__PROTO__' }), []))).toContain('reads like analysis "__proto__", which is declared, which an agent\'s act declared');
  });
  it('a person is never refused for an id', () => {
    expect(decideTaking(w, taking({ analysisId: 'Hosted', actor: 'user' }), [])).toEqual({ supersedes: [] });
    expect(decideTaking(w, taking({ analysisId: 'hosted', actor: 'user' }), [])).toEqual({ supersedes: [] });
  });
});

describe('the rows an act chose', () => {
  const rows = (table: string | undefined, input = false, fixedByHostDoor = false) => ({ input, table, defaultTable: 'cells', fixedByHostDoor });
  const AGGREGATE_OPEN = { builtin: 'aggregate', name: 't', ops: 1, groupBy: ['g'], measures: [] } as never;
  it.each([
    ['a formula naming none (it lands on data)', { builtin: 'formula', expression: 'a', name: 'd' } as never],
    ['an aggregate naming no table', AGGREGATE_OPEN],
    ['a correlation', { builtin: 'correlation', x: 'a', y: 'b' } as never],
    ['a module (no record)', undefined],
  ])('%s fixes no table: rows handed in, or any table but the default, are chosen; the default named aloud is not', (_label, record) => {
    expect(choseRows(taking({ record, rows: rows(undefined, true) }))).toBe(true);
    expect(choseRows(taking({ record, rows: rows('other') }))).toBe(true);
    expect(choseRows(taking({ record, rows: rows('data') }))).toBe(true);
    expect(choseRows(taking({ record, rows: rows('cells') }))).toBe(false);
    expect(choseRows(taking({ record, rows: rows(undefined) }))).toBe(false);
  });
  it.each([
    ['a formula naming its table', formula('d', 'other'), 'other'],
    ['a layout naming none', { builtin: 'layout', algo: 'stress' } as never, 'nodes'],
    ['a bringOver naming none', { builtin: 'bringOver', from: 'nodes', columns: ['id'] } as never, 'edges'],
  ])('%s fixes table %s: naming it is not a choice, a third table is', (_label, record, fixed) => {
    expect(choseRows(taking({ record, rows: rows(fixed) }))).toBe(false);
    expect(choseRows(taking({ record, rows: rows('third') }))).toBe(true);
    expect(choseRows(taking({ record, rows: rows(fixed, true) }))).toBe(true);
  });
  it('a table a library door vouched it fixed is not the act\'s choice; rows handed to the run still are', () => {
    expect(choseRows(taking({ rows: rows('third', false, true) }))).toBe(false);
    expect(choseRows(taking({ rows: rows(undefined, true, true) }))).toBe(true);
    expect(choseRows(taking({ rows: rows('third', true, true) }))).toBe(true);
    expect(refusal(decideTaking(world([]), taking({ analysisId: 'd', declarer: { by: 'definition' }, declares: false, rows: rows('third', true, true) }), [])))
      .toContain('an agent runs that analysis as declared, or not at all — it handed the run its own rows');
  });
  it('an agent may choose them only for an analysis an agent declared', () => {
    const w = world([]);
    const run = (declarer: AnalysisDeclarer | 'this act', actor: 'agent' | 'user' = 'agent') =>
      refusal(decideTaking(w, taking({ analysisId: 'd', actor, declarer, declares: declarer === 'this act', record: formula('d'), rows: { input: false, table: 'other', defaultTable: 'cells', fixedByHostDoor: false } }), []));
    expect(run({ by: 'definition' })).toBe(
      'analysis "d" was not declared by an agent\'s act (the dashboard\'s definition declares it): an agent runs that analysis as declared, or not at all — it named table "other", and it may name only the session\'s default table "cells"',
    );
    const fixing = (record: unknown) =>
      refusal(decideTaking(w, taking({ analysisId: 'd', declarer: { by: 'definition' }, declares: false, record: record as never, rows: { input: false, table: 'third', defaultTable: 'cells', fixedByHostDoor: false } }), []));
    expect(fixing(formula('d', 'other'))).toContain('it named table "third", and it may name only the session\'s default table "cells" or the table its record fixes, "other"');
    expect(fixing({ builtin: 'correlation', x: 'a', y: 'b' })).toContain('it named table "third", and it may name only the session\'s default table "cells", its record fixing no table');
    expect(run({ by: 'host' })).toContain('(the host registered it)');
    expect(run(PERSON)).toContain("(a user's act declared it (commit s1))");
    expect(run(AGENT)).toBeUndefined();
    expect(run('this act')).toBeUndefined();
    expect(run({ by: 'definition' }, 'user')).toBeUndefined();
    expect(refusal(decideTaking(w, taking({ analysisId: 'd', declarer: undefined, declares: false, rows: { input: true, table: undefined, defaultTable: 'cells', fixedByHostDoor: false } }), []))).toContain(
      '(this session does not know who declared it): an agent runs that analysis as declared, or not at all — it handed the run its own rows',
    );
  });
});

describe('held and reserved', () => {
  const decls: DeclarationInForce[] = [
    { id: 'p', record: formula('score'), declarer: PERSON },
    { id: 'g', record: formula('risk'), declarer: AGENT },
    { id: 'd', record: formula('dbl'), declarer: { by: 'definition' } },
  ];
  it('a name is held where it landed, and reserved only by a declaration no agent made', () => {
    const w = world(decls, { cells: { score: 'p', risk: 'g' } });
    expect(holdersOf(w, column('score'))).toEqual([
      { by: 'analysis', analysisId: 'p', declarer: PERSON, landed: true },
      { by: 'analysis', analysisId: 'p', declarer: PERSON, landed: false },
    ]);
    // an agent's declaration reserves nothing: only its landing holds
    expect(holdersOf(w, column('risk'))).toEqual([{ by: 'analysis', analysisId: 'g', declarer: AGENT, landed: true }]);
    expect(holdersOf(w, column('dbl'))).toEqual([{ by: 'analysis', analysisId: 'd', declarer: { by: 'definition' }, landed: false }]);
    // on another table, nothing
    expect(holdersOf(w, column('score', 'other'))).toEqual([]);
  });
  it('reserved blocks an agent; only held is superseded', () => {
    const w = world(decls, { cells: { risk: 'g' } });
    expect(refusal(decideTaking(w, taking(), [column('dbl')]))).toContain('which analysis "d" is declared to write');
    expect(decideTaking(w, taking({ actor: 'user' }), [column('dbl')])).toEqual({ supersedes: [] });
    expect(decideTaking(w, taking({ actor: 'user' }), [column('risk')])).toEqual({ supersedes: [{ ...column('risk'), heldBy: 'g' }] });
    expect(decideTaking(w, taking(), [column('risk')])).toEqual({ supersedes: [{ ...column('risk'), heldBy: 'g' }] });
    // the analysis that holds it re-lands it: nothing superseded
    expect(decideTaking(w, taking({ analysisId: 'g', declarer: AGENT, declares: false }), [column('risk')])).toEqual({ supersedes: [] });
  });
  it('a name that reads like a held or a reserved one is refused to an agent, naming it and its holder', () => {
    const w = world(decls, { cells: { score: 'p' } });
    expect(refusal(decideTaking(w, taking(), [column('Score')]))).toBe(
      'analysis "x" would bring column "Score" on table "cells", which reads like column "score" on table "cells", which analysis "p" holds, which a user\'s act declared (commit s1) — a reader cannot tell the two apart; choose a name that reads differently',
    );
    expect(refusal(decideTaking(w, taking(), [column('DBL')]))).toContain('which reads like column "dbl" on table "cells", which analysis "d" is declared to write');
    // its own record's names are judged before it runs, with nothing landed yet
    expect(refusal(decideTaking(w, taking({ record: formula('ＳＣＯＲＥ') }), []))).toContain('reads like column "score"');
    expect(refusal(decideTaking(w, taking({ record: formula('s​core') }), []))).toContain('holds the character U+200B');
    // on another table it is another name
    expect(decideTaking(w, taking(), [column('Score', 'other')])).toEqual({ supersedes: [] });
    // and a person is never refused for it
    expect(decideTaking(w, taking({ actor: 'user' }), [column('Score')])).toEqual({ supersedes: [] });
  });
});

describe('the source law', () => {
  it('refuses every actor the table\'s own name, and an agent a name that reads like one', () => {
    expect(judgeSource('a', column('region'), 'region', ['region'], false)).toBe(
      'analysis "a" would write column "region" over the declared source column "region" of table "cells" — a computed column may not take a source column\'s name',
    );
    expect(judgeSource('a', column('Region'), undefined, ['region'], false)).toBeUndefined();
    expect(judgeSource('a', column('Region'), undefined, ['region'], true)).toBe(
      'analysis "a" would bring column "Region" on table "cells", which reads like the source column "region" of table "cells" — a reader cannot tell the two apart; choose a name that reads differently',
    );
    expect(judgeSource('a', { kind: 'table', name: 'Cells', table: 'Cells' }, undefined, ['cells'], true)).toContain('reads like the source table "cells"');
    expect(judgeSource('a', column('fresh'), undefined, ['region'], true)).toBeUndefined();
  });
});

describe('an id that something was declared under', () => {
  it('is no agent\'s to declare over where nobody can tell who declared it', () => {
    const w = world([{ id: 'k', record: undefined, declarer: undefined }]);
    expect(refusal(decideTaking(w, taking({ analysisId: 'k' }), []))).toBe('analysis "k" is declared, and this session does not know by whom, so an agent\'s act may not declare over it — choose another id');
    expect(decideTaking(w, taking({ analysisId: 'other' }), [])).toEqual({ supersedes: [] });
  });
});

describe('the columns of a table that an act cuts are that table\'s own from then on', () => {
  const cut = { builtin: 'aggregate', name: 't', groupBy: ['g'], measures: [{ as: 'm', op: 'count' }] } as never;
  const table: LandedName = { kind: 'table', name: 't', table: 't' };
  it.each(['g', 'm'])('so an agent\'s cut does not take column %s that a person computed on the table before', (name) => {
    const w = world([{ id: 'p', record: undefined, declarer: PERSON }, { id: 'x', record: cut, declarer: AGENT }], { t: { [name]: 'p' }, '*': { t: 'x' } });
    expect(refusal(decideTaking(w, taking({ record: cut }), [table]))).toBe(`analysis "x" would land column "${name}" on table "t", which analysis "p" holds, which a user's act declared (commit s1) — an analysis an agent declared may not take it; choose another name`);
    expect(refusal(decideTaking(w, taking({ record: cut }), []))).toContain('which analysis "p" holds'); // said before it runs
  });
  it('nor one that a declaration in force is to write there', () => {
    const w = world([{ id: 'p', record: formula('m', 't'), declarer: { by: 'definition' } }]);
    expect(refusal(decideTaking(w, taking({ record: cut }), [table]))).toContain('which analysis "p" is declared to write');
  });
  it('and an agent\'s column there goes with the table before: it is said of the table alone, whoever cuts it', () => {
    const w = world([{ id: 'q', record: undefined, declarer: AGENT }], { t: { m: 'q' }, '*': { t: 'q' } });
    for (const actor of ['agent', 'user'] as const) expect(decideTaking(w, taking({ record: cut, actor }), [table])).toEqual({ supersedes: [{ ...table, heldBy: 'q' }] });
  });
  it.each([['g', 'Ｇ'], ['m', 'M']])('nor does it bring column %s where a person has %s there, which reads like it. An agent\'s goes with the table', (name, other) => {
    const holds = (declarer: AnalysisDeclarer) => decideTaking(world([{ id: 'p', record: undefined, declarer }], { t: { [other]: 'p' } }), taking({ record: cut }), [table]);
    expect(refusal(holds(PERSON))).toContain(`would bring column "${name}" on table "t", which reads like column "${other}" on table "t", which analysis "p" holds, which a user's act declared`);
    expect(holds(AGENT)).toEqual({ supersedes: [] });
  });
});

describe('what bounds an agent\'s declaration', () => {
  it('the whole record, in bytes as JSON', () => {
    const pairs = (n: number) => ({ builtin: 'keyedColumn', name: 'k', table: 'cells', values: Array.from({ length: n }, (_, i) => [`k${String(i)}`, i]) }) as never;
    expect(declarationSizeRefusal('k', pairs(10))).toBeUndefined();
    expect(declarationSizeRefusal('k', pairs(300_000))).toMatch(/^analysis "k": an agent's declaration is at most 65536 bytes as JSON, and this one is \d+ — every run of it carries it again; declare less$/);
    expect(AGENT_DECLARATION_MAX_BYTES).toBe(65_536);
    // counted in UTF-8: a name of 4-byte characters counts 4 each
    const wide = { builtin: 'formula', expression: 'a', name: '😀'.repeat(16_400) } as never;
    expect(declarationSizeRefusal('w', wide)).toContain('and this one is 656');
    expect(declarationSizeRefusal('w', { builtin: 'formula', expression: 'a', name: 'é'.repeat(33_000) } as never)).toContain('and this one is 660');
  });
  it('a keyed column brings at most one pair per row', () => {
    const keyed = { builtin: 'keyedColumn', name: 'k', table: 'cells', values: [['a', 1], ['b', 2]] } as never;
    expect(pairsRefusal('k', keyed, 2)).toBeUndefined();
    expect(pairsRefusal('k', keyed, 1)).toBe('analysis "k": a keyed column has at most one value per row, and table "cells" has 1 row — this one brings 2 pairs');
    expect(pairsRefusal('k', keyed, 0)).toContain('has 0 rows');
    expect(pairsRefusal('k', formula('f'), 0)).toBeUndefined();
  });
});

describe('what the rule says, case by case', () => {
  it('a declaration a person\'s act brought is named as such when an agent chooses its rows: still running, or ended without landing', () => {
    const chose = (ended: boolean) =>
      refusal(decideTaking(world([]), taking({ analysisId: 'd', declarer: { by: 'unlanded', actor: 'user', ended }, declares: false, rows: { input: true, table: undefined, defaultTable: 'cells', fixedByHostDoor: false } }), []));
    expect(chose(false)).toContain("(a user's act is declaring it, its commit not landed yet): an agent runs that analysis as declared, or not at all");
    expect(chose(true)).toContain("(a user's act brought it, its commit did not land): an agent runs that analysis as declared, or not at all");
  });
  it('an agent\'s record may carry only the id it is declared under; a person\'s is not asked', () => {
    const foreign = { ...(formula('d') as object), id: 'hosted' } as never;
    expect(refusal(decideTaking(world([]), taking({ analysisId: 'mine', record: foreign }), []))).toBe(
      'analysis "mine": its record says it is analysis "hosted" — an agent\'s record may carry only the id it is declared under',
    );
    expect(refusal(decideTaking(world([]), taking({ analysisId: 'mine', record: { ...(formula('d') as object), id: 'mine' } as never }), []))).toBeUndefined();
    expect(decideTaking(world([]), taking({ analysisId: 'mine', actor: 'user', record: foreign }), [])).toEqual({ supersedes: [] });
  });
  it('a refusal of an agent\'s act says how to name the actor exactly when nobody stated one', () => {
    const w = world([{ id: 'hosted', record: formula('h'), declarer: { by: 'definition' } }]);
    const unstated = refusal(decideTaking(w, taking({ analysisId: 'hosted', actorStated: false }), []))!;
    expect(unstated).toBe(`analysis "hosted" is the dashboard's own: its definition declares it, and an agent's act may not declare over it — choose another id — ${UNNAMED_ACTOR}`);
    expect(refusal(decideTaking(w, taking({ analysisId: 'hosted' }), []))).not.toContain(UNNAMED_ACTOR);
    expect(refusalFor('no', true)).toBe('no');
    expect(refusalFor('no', false)).toBe(`no — ${UNNAMED_ACTOR}`);
  });
  it('a table name an agent introduces is a name too', () => {
    const record = { builtin: 'aggregate', name: 'by\u200bregion', ops: 1, groupBy: ['g'], measures: [] } as never;
    expect(refusal(decideTaking(world([]), taking({ record }), []))).toContain('the table name "by\\u200bregion" holds the character U+200B');
  });
  it('a name that reads like one only the taking analysis holds is its own', () => {
    const w = world([{ id: 'x', record: undefined, declarer: AGENT }], { cells: { score: 'x' } });
    expect(decideTaking(w, taking({ declarer: AGENT, declares: false }), [column('Score')])).toEqual({ supersedes: [] });
  });
});

it('a rollup an agent brings is judged by the names of its measures, before it runs', () => {
  const w = world([{ id: 'h', record: formula('faults'), declarer: { by: 'definition' } }]);
  const record = (as: string) => ({ builtin: 'rollup', table: 'cells', from: 'faults', measures: [{ as, expr: { op: 'count', args: [{ col: 'day' }] } }] }) as never;
  expect(refusal(decideTaking(w, taking({ record: record('Faults') }), []))).toContain('column "Faults" on table "cells", which reads like column "faults"');
  expect(refusal(decideTaking(w, taking({ record: record('days') }), []))).toBeUndefined();
});
