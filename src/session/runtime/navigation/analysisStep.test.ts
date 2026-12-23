/**
 * AN ANALYSIS STEP CARRIED TO ANOTHER PATH IS THE SAME STEP THERE.
 *
 * `bringOver` and `adoptPath` run the analysis again on the receiving path: the
 * record the step ran, over the table it read, as its commit says both
 * (`../analysis/carriedStep.ts`, `../../../branches/plans.ts`). It used to read the
 * session's default table, and then to run whatever was declared under its id by now:
 * the answer said the step was applied, and its numbers were another analysis's.
 *
 * It declares nothing. What is in force under the id stays in force and stays its
 * declarer's, on the walk and on a replay of it.
 */
import { describe, expect, it } from 'vitest';
import { formulaAnalysis, type DataRow } from '../../../analysis/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import type { AnalysisAct } from '../../namespaces.js';
import { openOrderedHistory, type DeclareAnalysisOptions, type InteractionSession, type OrderedHistory } from '../../index.js';

const DEF: DashboardDef = {
  data: {
    stops: { rows: [{ id: 'a', region: 'north', minutes: 120 }, { id: 'b', region: 'south', minutes: 30 }] as unknown as DataRow[], key: 'id' },
    legs: { rows: [{ id: 'a', region: 'west', minutes: 5 }, { id: 'y', region: 'west', minutes: 7 }] as unknown as DataRow[], key: 'id' },
  },
  actors: { sheet: { actor: 'user', label: 'The sheet' } },
  analyses: {
    cut: { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] },
    means: { builtin: 'groupBy', by: 'region', measure: 'minutes' },
    coded: formulaAnalysis({ expression: 'minutes * 2', name: 'm', table: 'legs' }),
  },
  defaultTable: 'stops',
};
/** The same rows in a table `data`, which is the table of a record that names none. */
const WITH_DATA: DashboardDef = { data: { data: DEF.data!['stops']!, legs: DEF.data!['legs']! }, actors: DEF.actors };
const MEANS = { builtin: 'groupBy', by: 'region', measure: 'minutes' } as const;
const DOUBLE = { builtin: 'formula', expression: 'minutes * 2', name: 'double' } as const;
const times = (n: number, table?: string) => ({ builtin: 'formula', expression: `minutes * ${n}`, name: 'm', ...(table === undefined ? {} : { table }) }) as const;

const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });

type Run = readonly [string, DeclareAnalysisOptions];

/** A session on `main`, beside a path `side` that made these runs and nothing else; their commits; and the session's history. */
const withSide = (...runs: readonly Run[]) => withSideOf(DEF, ...runs);
async function withSideOf(def: DashboardDef, ...runs: readonly Run[]): Promise<{ s: InteractionSession; steps: string[]; history: OrderedHistory }> {
  const history = openOrderedHistory(buildDashboard(def).createSession(), { stream: 'steps', generation: 'one', dataRevision: 'rows' });
  const s = history.session;
  const start = (await s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') })) as { commit: { id: string } };
  await s.dispatch({ verb: 'annotate', target: '', note: 'on main', cause: by('user') });
  expect(s.newPathAt(start.commit.id, 'side').ok).toBe(true);
  const steps: string[] = [];
  for (const [id, opts] of runs) steps.push((await s.declareAnalysis(id, opts)).commit!.id);
  expect(s.switchPath('main').ok).toBe(true);
  return { s, steps, history };
}
const rowsOf = async (s: InteractionSession, table: string, columns?: readonly string[]): Promise<unknown> => {
  const rows = await s.viewQuery({ table, ...(columns === undefined ? {} : { columns: [...columns] }), limit: 10 });
  return rows.ok ? rows.rows : rows.rejected;
};
const LEGS_CUT = [{ region: 'west', total: 12 }];

describe('an analysis step carried to another path', () => {
  it('reads the table the step read, brought over by itself', async () => {
    const { s, steps } = await withSide(['cut', { table: 'legs', cause: by('user') }]);
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, recipe: { apply: 'analysis', analysisId: 'cut', table: 'legs' }, commit: { value: { table: 'legs' } } });
    expect(await rowsOf(s, 'by_region')).toEqual(LEGS_CUT);
  });

  it('reads the table the step read, with the rest of its path: an assistant’s column lands beside the rows it was made of', async () => {
    const { s } = await withSide(['mine', { def: DOUBLE, table: 'legs', cause: by('agent') }], ['cut', { table: 'legs', cause: by('user') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    expect(await rowsOf(s, 'legs', ['id', 'double'])).toEqual([{ id: 'a', double: 10 }, { id: 'y', double: 14 }]);
    expect(await rowsOf(s, 'by_region')).toEqual(LEGS_CUT);
  });

  it('reads the default table where the step did, and an agent may carry that step too', async () => {
    const { s } = await withSide(['cut', { cause: by('user') }]);
    expect(await s.adoptPath('side', { as: 'agent' })).toMatchObject({ ok: true, applied: 1 });
    expect(await rowsOf(s, 'by_region')).toEqual([{ region: 'north', total: 120 }, { region: 'south', total: 30 }]);
  });

  it('is not carried by an agent over a table that only a person may choose: the step says why, and nothing lands', async () => {
    const { s } = await withSide(['cut', { table: 'legs', cause: by('user') }]);
    const before = s.log.records.length;
    const adopted = await s.adoptPath('side', { as: 'agent' });
    expect(adopted).toMatchObject({ ok: true, applied: 0, skipped: 1, steps: [{ applied: false, skippedReason: expect.stringContaining('an agent runs that analysis as declared, or not at all — it named table "legs"') as unknown as string }] });
    expect(s.log.records).toHaveLength(before);
  });

  it('is carried by an agent over the table it read where an agent declared the analysis', async () => {
    const { s } = await withSide(['mine', { def: DOUBLE, table: 'legs', cause: by('agent') }]);
    expect(await s.adoptPath('side', { as: 'agent' })).toMatchObject({ ok: true, applied: 1, skipped: 0 });
    expect(await rowsOf(s, 'legs', ['id', 'double'])).toEqual([{ id: 'a', double: 10 }, { id: 'y', double: 14 }]);
  });

  it('reads the default table where the step’s commit names none, as an old log may hold it', async () => {
    const { s, steps } = await withSide(['means', { cause: by('user') }]);
    const old = buildDashboard(DEF).createSession();
    expect(await old.replay(s.log.records.map((record) => (record.id === steps[0] ? { ...record, value: null } : record)))).toMatchObject({ ok: true });
    const brought = await old.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, commit: { value: { id: 'means', table: 'stops' } } });
    expect((brought as { recipe: unknown }).recipe).toEqual({ apply: 'analysis', analysisId: 'means' });
  });

  it('says of an old step whose record names no table what a run of it would say, and not that its id was declared again', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    // as 11.4.0 wrote it: the record of the commit, without the table that this version gives it
    const { def, ...act } = s.log.records.find((record) => record.id === steps[0])!.value as AnalysisAct;
    const { table: _, ...unnamed } = def as { table: string };
    const old = buildDashboard(DEF).createSession();
    expect(await old.replay(s.log.records.map((record) => (record.id === steps[0] ? { ...record, value: { ...act, def: unnamed } } : record)))).toMatchObject({ ok: true });
    expect(await old.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('names no table, so its columns are for "data"; this act read "stops": name that table in the record') as unknown as string } });
  });

  /** What is in force under `M`: who declared it, and the record that a plain run of it runs. Asked last, as the run is a step too. */
  async function inForce(s: InteractionSession): Promise<{ by: unknown; runs: unknown }> {
    const by_ = s.analysisDeclaredBy('M');
    return { by: by_, runs: ((await s.declareAnalysis('M', { cause: by('user') })).commit!.value as AnalysisAct).def };
  }
  /** The log of `s`, replayed whole into a fresh session of the same dashboard. */
  async function replayed(s: InteractionSession, def: DashboardDef = DEF): Promise<InteractionSession> {
    const again = buildDashboard(def).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true, filed: 0 });
    return again;
  }
  const OF_STOPS = [{ id: 'a', m: 240 }, { id: 'b', m: 60 }];
  const BY_ID = { builtin: 'aggregate', name: 'by_id', ops: 1, groupBy: ['id'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } as const;

  // its id was declared again since, by a person: for the same table or another one, as the same kind of analysis or not
  it.each<[string, DeclareAnalysisOptions, DeclareAnalysisOptions, readonly [string, readonly string[], unknown]]>([
    ['another formula over the same rows', { def: times(2, 'stops') }, { def: times(3, 'stops') }, ['stops', ['id', 'm'], OF_STOPS]],
    ['a column of another table', { def: times(2, 'legs'), table: 'legs' }, { def: times(3, 'stops') }, ['legs', ['id', 'm'], [{ id: 'a', m: 10 }, { id: 'y', m: 14 }]]],
    ['a column of one table, made from the rows of another', { def: times(2, 'stops'), table: 'legs' }, { def: times(3, 'stops') }, ['stops', ['id', 'm'], [{ id: 'a', m: 10 }, { id: 'b', m: null }]]],
    ['a statistic', { def: times(2, 'stops') }, { def: MEANS }, ['stops', ['id', 'm'], OF_STOPS]],
    ['a summary', { def: BY_ID }, { def: { ...BY_ID, measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'minutes' }] } }] } }, ['by_id', ['id', 'total'], [{ id: 'a', total: 120 }, { id: 'b', total: 30 }]]],
  ])('runs the record it ran where its id is now %s, and leaves that one in force', async (_, step, later, [table, columns, rows]) => {
    const { s, steps } = await withSide(['M', { ...step, cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { ...later, cause: by('user') });
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    const { id, value } = s.log.records.at(-1)!;
    expect(brought).toMatchObject({ ok: true, commit: { id } });
    // the commit is the step's own, and says that it declares nothing
    expect(value).toEqual({ ...(s.log.records.find((record) => record.id === steps[0])!.value as AnalysisAct), declares: false });
    for (const session of [await replayed(s), s]) {
      expect(await rowsOf(session, table, columns)).toEqual(rows);
      expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: mine.commit!.id, actor: 'user' }, runs: (mine.commit!.value as AnalysisAct).def });
    }
  });

  it('says nothing of the kind where it runs what is in force', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, commit: { value: { id: 'M', table: 'stops', def: { expression: 'minutes * 2' } } } });
    expect((brought as { commit: { value: object } }).commit.value).not.toHaveProperty('declares');
  });

  it('is a plain change to nobody: two paths with the same step are the same, whichever carried it', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    await s.declareAnalysis('M', { def: times(3, 'stops'), cause: by('user') });
    expect(await s.compare('main', 'side')).toMatchObject({ ok: true, changed: [{}], onlyA: [], onlyB: [] });
    await s.bringOver(steps[0]!, { as: 'user' });
    expect(await s.compare('main', 'side')).toMatchObject({ ok: true, changed: [], onlyA: [], onlyB: [] });
  });

  it('carries every step of a path with its own record, and a carried step can be carried on', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }], ['M', { def: times(3, 'stops'), cause: by('user') }]);
    const adopted = await s.adoptPath('side', { as: 'user' });
    expect(adopted).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    const [first, second] = adopted.ok ? adopted.steps.map((step) => step.landedAs!) : [];
    for (const session of [await replayed(s), s]) {
      session.seek(first!);
      expect(await rowsOf(session, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
      session.seek(second!);
      expect(await rowsOf(session, 'stops', ['id', 'm'])).toEqual([{ id: 'a', m: 360 }, { id: 'b', m: 90 }]);
      expect(session.analysisDeclaredBy('M')).toEqual({ by: 'act', commitId: steps[1], actor: 'user' });
    }
    expect(await s.bringOver(first!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { def: { expression: 'minutes * 2' }, declares: false }, cause: { replayedFrom: first } } });
  });

  it('carries a test as the test it was, and its result is counted here', async () => {
    const over = (y: string) => ({ builtin: 'correlation', x: 'minutes', y }) as const;
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, minutes: i, near: i + (i % 3), far: (i * 7) % 5 })) as unknown as DataRow[];
    const def: DashboardDef = { data: { stops: { rows, key: 'id' } }, defaultTable: 'stops', actors: DEF.actors };
    const { s, steps } = await withSideOf(def, ['M', { def: over('near'), cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: over('far'), cause: by('user') });
    const ran = s.log.records.find((record) => record.id === steps[0])!.value as { pValue: number };
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { field: 'pValue', value: { def: { y: 'near' }, declares: false, pValue: ran.pValue } } });
    expect(s.ledger()).toHaveLength(3);
    const again = await replayed(s, def);
    expect(again.ledger()).toEqual(s.ledger().map((row) => ({ ...row, timestamp: expect.any(Number) as unknown as number })));
    for (const session of [again, s]) expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: mine.commit!.id, actor: 'user' }, runs: (mine.commit!.value as AnalysisAct).def });
  });

  it('runs its own record also where the host registered code under its id since', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    s.registerAnalysis('M', formulaAnalysis({ expression: 'minutes * 100', name: 'm', table: 'stops' }));
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { declares: false } } });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    expect(s.analysisDeclaredBy('M')).toEqual({ by: 'host' });
  });

  const codeIsGone = (whose: string) =>
    `this step ran an analysis "coded" that its commit does not carry, as a commit cannot carry code, and the one in force now is a later one, ${whose}: run now, it would be that one — declare what the step ran on this path, under another id to keep both`;

  it('is refused where it ran code and an act declared its id since: a commit cannot carry code', async () => {
    const { s, steps, history } = await withSide(['coded', { table: 'legs', cause: by('user') }]);
    const mine = await s.declareAnalysis('coded', { def: times(3, 'legs'), table: 'legs', cause: by('user') });
    const acts = history.length;
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'bringOver', target: 'coded', detail: codeIsGone(`which a user's act declared (commit ${mine.commit!.id})`) } });
    // one act on the trail, the refusal; no step, and no row that changed
    expect(history.length).toBe(acts + 1);
    expect(history.at(acts)).toMatchObject({ kind: 'refused', op: 'bringOver', code: 'guard-failed', target: 'coded', by: 'user' });
    expect(s.log.records.at(-1)!.id).toBe(mine.commit!.id);
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 15 }, { id: 'y', m: 21 }]);
  });

  it('is refused in the same way where that act did not land: what it brought is in force all the same', async () => {
    const { s, steps } = await withSide(['coded', { table: 'legs', cause: by('user') }]);
    expect(await s.declareAnalysis('coded', { def: times(3, 'legs'), table: 'nowhere', cause: by('user') })).not.toHaveProperty('commit');
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: false, gap: { detail: codeIsGone("which a user's act brought, though its commit did not land") } });
  });

  it.each<[string, DeclareAnalysisOptions]>([
    ['the definition declares', { table: 'legs' }],
    ['an act brought', { def: formulaAnalysis({ expression: 'minutes * 2', name: 'm', table: 'legs' }), table: 'legs' }],
  ])('runs the code under its id again: code that %s', async (_, step) => {
    const { s, steps } = await withSide(['coded', { ...step, cause: by('user') }]);
    const brought = await s.bringOver(steps[0]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: true, commit: { value: { id: 'coded', table: 'legs' } } });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 10 }, { id: 'y', m: 14 }]);
  });

  it('is not carried by an agent where a person declared its id since: the rest of its path is adopted, and the reason says who can', async () => {
    const { s } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }], ['means', { cause: by('user') }]);
    const mine = await s.declareAnalysis('M', { def: times(3, 'stops'), cause: by('user') });
    const skippedReason = `this step ran another record of analysis "M" than the one in force, which a user's act declared (commit ${mine.commit!.id}): an agent runs that analysis as it is declared now, or not at all — a person may bring the step over, or its record may be declared under another id`;
    expect(await s.adoptPath('side', { as: 'agent' })).toMatchObject({ ok: true, applied: 1, skipped: 1, steps: [{ applied: false, skippedReason }, { applied: true }] });
    expect(await rowsOf(s, 'stops', ['id', 'm'])).toEqual([{ id: 'a', m: 360 }, { id: 'b', m: 90 }]);
  });

  it('is carried by an agent where an agent declared its id since, and the later record stays in force', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }]);
    const later = await s.declareAnalysis('M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') });
    expect(await s.bringOver(steps[0]!, { as: 'agent' })).toMatchObject({ ok: true, commit: { value: { declares: false } } });
    for (const session of [await replayed(s), s]) {
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 10 }, { id: 'y', m: 14 }]);
      expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: later.commit!.id, actor: 'agent' }, runs: (later.commit!.value as AnalysisAct).def });
    }
  });

  it.each<Actor>(['user', 'agent'])('declares its id after all where its own record came into force while the act of the %s ran, and a replay says the same', async (actor) => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('agent') }], ['M', { def: times(3, 'stops'), cause: by('agent') }]);
    const carrying = s.bringOver(steps[0]!, { as: actor });
    // a person brings the step's very record again: refused, and in force all the same
    expect(await s.declareAnalysis('M', { def: times(2, 'stops'), table: 'nowhere', cause: by('user') })).not.toHaveProperty('commit');
    const brought = await carrying;
    expect(brought).toMatchObject({ ok: true, commit: { value: { def: { expression: 'minutes * 2' } } } });
    const { commit } = brought as { commit: { id: string; value: AnalysisAct } };
    expect(commit.value).not.toHaveProperty('declares');
    for (const session of [await replayed(s), s]) expect(await inForce(session)).toEqual({ by: { by: 'act', commitId: commit.id, actor }, runs: commit.value.def });
  });

  it('is rebuilt by a replay that holds only the path it was carried to', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'stops'), cause: by('user') }]);
    s.registerAnalysis('M', formulaAnalysis({ expression: 'minutes * 100', name: 'm', table: 'stops' }));
    await s.bringOver(steps[0]!, { as: 'user' });
    const again = buildDashboard(DEF).createSession();
    expect(await again.replay(s.log.records.filter((record) => record.id !== steps[0]))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await rowsOf(again, 'stops', ['id', 'm'])).toEqual(OF_STOPS);
    // its commit declares nothing, and no other commit of this log does
    expect(again.analysisDeclaredBy('M')).toBeUndefined();
  });

  it('is carried with the record it ran, also where that makes a column for one table from the rows of another', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), cause: by('user') }]);
    expect(await s.bringOver(steps[0]!, { as: 'user' })).toMatchObject({ ok: true, commit: { value: { table: 'stops', landsOn: 'legs' } } });
    expect(await rowsOf(s, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 240 }, { id: 'y', m: null }]);
  });

  it('leaves an assistant its own analysis: what it corrected on a path that a person adopts, it may correct again', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }], ['M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') }]);
    expect(await s.adoptPath('side', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    const again = buildDashboard(DEF).createSession();
    expect(await again.replay(s.log.records)).toMatchObject({ ok: true });
    for (const session of [s, again]) {
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 15 }, { id: 'y', m: 21 }]);
      expect(session.analysisDeclaredBy('M')).toEqual({ by: 'act', commitId: steps[1], actor: 'agent' });
      expect((await session.declareAnalysis('M', { def: times(4, 'legs'), table: 'legs', cause: by('agent') })).materialized).toEqual(['m']);
      expect(await rowsOf(session, 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 20 }, { id: 'y', m: 28 }]);
    }
  });

  it('leaves a log that opens again after what comes next: a person takes the assistant’s column, and then its record', async () => {
    const { s, steps } = await withSide(['M', { def: times(2, 'legs'), table: 'legs', cause: by('agent') }], ['M', { def: times(3, 'legs'), table: 'legs', cause: by('agent') }]);
    await s.bringOver(steps[0]!, { as: 'user' });
    // the carry left M the assistant's, so both acts say whose it was, and a replay checks what they say
    const taken = await s.declareAnalysis('other', { def: times(5, 'legs'), table: 'legs', cause: by('user') });
    expect(taken.commit!.value).toMatchObject({ supersedes: [{ kind: 'column', name: 'm', table: 'legs', heldBy: 'M' }] });
    expect((await s.declareAnalysis('M', { def: times(3, 'legs'), table: 'legs', cause: by('user') })).commit!.value).toMatchObject({ adopts: true });
    expect(await rowsOf(await replayed(s), 'legs', ['id', 'm'])).toEqual([{ id: 'a', m: 15 }, { id: 'y', m: 21 }]);
  });

  it('is not carried where its table is not: a table cut on the other path is not on this one', async () => {
    const { s, steps } = await withSide(['cut', { cause: by('user') }], ['mine', { def: { ...DOUBLE, expression: 'total * 2' }, table: 'by_region', cause: by('user') }]);
    const brought = await s.bringOver(steps[1]!, { as: 'user' });
    expect(brought).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('"by_region"') as unknown as string } });
  });
});
