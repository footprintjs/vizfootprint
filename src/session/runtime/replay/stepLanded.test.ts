/**
 * A STEP MAKES AGAIN WHAT IT MADE, AND NOTHING ELSE, also where the dashboard that opens the log declares other relations.
 *
 * `bringOver` names its columns after the relations of the dashboard. A replay used to work them out anew: with one more
 * relation declared, an agent's step made one more column, over a person's of that name, and nobody saw it.
 */
import { describe, expect, it } from 'vitest';
import { allCalculations, formulaAnalysis, type DataRow } from '../../../calculations/index.js';
import type { Actor, Cause } from '../../../cause/index.js';
import { buildDashboard, type AnalysisSlot, type BuiltinAnalysisDecl, type RelationEdge } from '../../../def/index.js';
import type { CommitRecord } from '../../../log/index.js';
import type { InteractionSession } from '../../index.js';
import type { AnalysisAct } from '../../namespaces.js';

const STOPS = [['a', 1], ['b', 2], ['c', 3]].map(([id, size]) => ({ id, size })) as unknown as DataRow[];
const LEGS = [['r1', 'a', 'b', 5], ['r2', 'b', 'c', 6], ['r3', 'a', 'c', 7]].map(([id, start, end, km]) => ({ id, start, end, km })) as unknown as DataRow[];
const points = (column: string): RelationEdge => ({ from: { table: 'legs', column }, to: { table: 'stops', column: 'id' } }) as RelationEdge;
const [START, END] = [points('start'), points('end')];

const by = (who: Actor): Cause => ({ requestedBy: who, computedBy: who });
const BRING = { builtin: 'bringOver', table: 'legs', from: 'stops', columns: ['size'] } as const;
const minutes = (n: number, name = 'end_size') => formulaAnalysis({ expression: `km * ${n}`, name, table: 'legs' });

function session(relations: readonly RelationEdge[], analyses: Readonly<Record<string, AnalysisSlot>> = {}): InteractionSession {
  return buildDashboard({ data: { stops: { rows: STOPS, key: 'id' }, legs: { rows: LEGS, key: 'id' } }, relations: [...relations], defaultTable: 'legs', actors: {}, analyses }, { analyses: allCalculations }).createSession();
}
async function opened(log: readonly CommitRecord[], relations: readonly RelationEdge[], analyses: Readonly<Record<string, AnalysisSlot>> = {}): Promise<InteractionSession> {
  const s = session(relations, { P: minutes(3), ...analyses });
  expect(await s.replay(JSON.stringify(log))).toMatchObject({ ok: true, landed: log.length });
  return s;
}
async function column(s: InteractionSession, name: string): Promise<unknown> {
  const rows = await s.viewQuery({ table: 'legs', columns: [name], limit: 9 });
  return rows.ok ? rows.rows.map((row) => row[name]) : 'nothing';
}
const agentTakes = async (s: InteractionSession, name: string): Promise<boolean> => (await s.declareAnalysis('other', { def: { builtin: 'formula', expression: 'km', name, table: 'legs' }, cause: by('agent') })).commit !== undefined;
const actsOf = (s: InteractionSession): readonly AnalysisAct[] => s.log.records.map(({ value }) => value as AnalysisAct);

/** As 14.0.0 wrote it: a commit of a record does not name its columns, and no commit says whose declaration it ran. */
const older = (s: InteractionSession): readonly CommitRecord[] => s.log.records.map((one) => {
  const { lands, declaredBy: _, ...act } = one.value as AnalysisAct;
  return { ...one, value: act.def === undefined ? { ...act, lands } : act };
});

const [FROM_START, FROM_END, PERSONS] = [[1, 2, 1], [2, 3, 3], [15, 18, 21]];

describe('the commit of a step that names its columns after the relations', () => {
  it('says which they are, and that of a record which names them itself does not', async () => {
    const s = session([START, END]);
    await s.declareAnalysis('B', { def: BRING, cause: by('user') });
    await s.declareAnalysis('F', { def: { builtin: 'formula', expression: 'km', name: 'far', table: 'legs' }, cause: by('user') });
    expect(actsOf(s).map(({ lands }) => lands)).toEqual([['start_size', 'end_size'], undefined]);
  });
});

/** A person's column `end_size`, and after it a step that brings `start_size` over: run by one actor, declared by another. */
async function besideAPersons(ran: Actor, declared: Actor = ran): Promise<InteractionSession> {
  const s = session([START], { P: minutes(3) });
  if (declared !== ran) await s.declareAnalysis('B', { def: BRING, cause: by(declared) });
  await s.declareAnalysis('P', { cause: by('user') });
  await s.declareAnalysis('B', { ...(declared === ran ? { def: BRING } : {}), cause: by(ran) });
  expect([await column(s, 'start_size'), await column(s, 'end_size')]).toEqual([FROM_START, PERSONS]);
  return s;
}
const WHO: readonly [Actor, Actor][] = [['agent', 'agent'], ['user', 'agent'], ['user', 'user'], ['agent', 'user']];

describe('opened by a dashboard with other relations', () => {
  it.each(WHO)('with one more, it makes no other column: run by the %s, declared by the %s', async (ran, declared) => {
    const s = await besideAPersons(ran, declared);
    for (const relations of [[START], [START, END]]) {
      const again = await opened(s.log.records, relations);
      expect([await column(again, 'start_size'), await column(again, 'end_size'), again.gaps()]).toEqual([FROM_START, PERSONS, []]);
      expect(await agentTakes(again, 'end_size')).toBe(false);
      expect(await agentTakes(again, 'start_size')).toBe(declared === 'agent');
    }
  });
  it('it takes a person’s where a person ran what an agent had declared, as its commit says', async () => {
    const s = session([START, END], { P: minutes(3) });
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    for (const id of ['P', 'B']) await s.declareAnalysis(id, { cause: by('user') });
    expect(await column(s, 'end_size')).toEqual(FROM_END);
    const again = await opened(s.log.records, [START, END]);
    expect([await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size'), await agentTakes(s, 'end_size')]).toEqual([FROM_END, [], true, true]);
  });
  it('with another one, a gap says why its column is not here, and it makes no other', async () => {
    const s = await besideAPersons('agent');
    const again = await opened(s.log.records, [END]);
    expect([await column(again, 'start_size'), await column(again, 'end_size')]).toEqual(['nothing', PERSONS]);
    expect(again.gaps()).toMatchObject([{ code: 'guard-failed', op: 'replay', detail: 'commit s2 ran analysis "B" and says that it computed column "start_size" on table "legs", but re-running it computes none of that name: the relations of this dashboard are not those of the one where it ran' }]);
  });
});

describe('a step of 14.0.0 or before, whose commit does not name them', () => {
  it('makes what its record gives here, and an agent’s takes no name from a person', async () => {
    const log = older(await besideAPersons('agent'));
    for (const [relations, start, end] of [[[START, END], FROM_START, FROM_END], [[END], 'nothing', FROM_END], [[START], FROM_START, PERSONS]] as const) {
      const again = await opened(log, relations);
      expect([await column(again, 'start_size'), await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size')]).toEqual([start, end, [], false]);
    }
  });
  it('nor does its next one', async () => {
    const again = await opened(older(await besideAPersons('agent')), [START, END]);
    expect((await again.declareAnalysis('B', { cause: by('agent') })).gap?.detail).toContain('would land column "end_size" on table "legs", which analysis "P" holds');
    const next = await opened([...older(again), { ...older(again)[1]!, id: 's3', parent: 's2' }], [START, END]);
    expect(await agentTakes(next, 'end_size')).toBe(false);
  });
  it('a person can take it, and the commit says from whom: the agent’s step that made the one that stood there', async () => {
    const agents = session([START]);
    for (const [id, def] of [['A', { builtin: 'formula', expression: 'km', name: 'end_size', table: 'legs' }], ['B', BRING]] as const) await agents.declareAnalysis(id, { def, cause: by('agent') });
    const [persons, two] = [await besideAPersons('agent'), await besideAPersons('agent')];
    // two steps of agents after the person's: the second one made what stood there
    two.registerAnalysis('A', { ...BRING, columns: ['size', 'id'] });
    expect((await two.declareAnalysis('A', { cause: by('agent') })).commit?.id).toBe('s3');
    for (const [log, heldBy] of [[older(persons), 'B'], [older(agents), 'B'], [older(two), 'A']] as const) {
      const again = await opened(log, [START, END]);
      const { commit } = await again.declareAnalysis('Q', { def: { builtin: 'formula', expression: 'km', name: 'end_size', table: 'legs' }, cause: by('user') });
      expect((commit!.value as AnalysisAct).supersedes).toEqual([{ kind: 'column', name: 'end_size', table: 'legs', heldBy }]);
    }
  });
  it('takes none beside the one that its commit says it took', async () => {
    const s = session([START], { P: minutes(3) });
    await s.declareAnalysis('A', { def: { builtin: 'formula', expression: 'km', name: 'start_size', table: 'legs' }, cause: by('agent') });
    await s.declareAnalysis('P', { cause: by('user') });
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    expect(actsOf(s)[2]).toMatchObject({ supersedes: [{ name: 'start_size', heldBy: 'A' }] });
    const again = await opened(older(s), [START, END]);
    expect([await agentTakes(again, 'end_size'), await agentTakes(again, 'start_size')]).toEqual([false, true]);
  });
  it('nor does a later one that says it took the name from an agent: a person held it too', async () => {
    const agents = session([START, END]);
    for (const [id, def] of [['B', BRING], ['A', { builtin: 'formula', expression: 'km', name: 'end_size', table: 'legs' }]] as const) await agents.declareAnalysis(id, { def, cause: by('agent') });
    const taking = { ...older(agents)[1]!, id: 's3', parent: 's2' };
    expect(taking.value).toMatchObject({ supersedes: [{ name: 'end_size', heldBy: 'B' }] });
    const again = await opened([...older(await besideAPersons('agent')), taking], [START, END]);
    expect([await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size')]).toEqual([[5, 6, 7], [], false]);
  });
  const cut = (...names: readonly string[]): BuiltinAnalysisDecl => ({ builtin: 'aggregate', table: 'legs', name: 'total', ops: 1, groupBy: ['start'], measures: names.map((as) => ({ as, expr: { op: 'sum', args: [{ col: 'km' }] } })) });
  it('a table that it says it took is not the column of that name, which a person held on it', async () => {
    const persons = formulaAnalysis({ expression: 'far * 2', name: 'total', table: 'total' });
    const s = session([START]);
    await s.declareAnalysis('C', { def: cut('far'), cause: by('agent') });
    await s.declareAnalysis('T', { def: persons, cause: by('user'), table: 'total' });
    s.registerAnalysis('D', cut('total'));
    await s.declareAnalysis('D', { cause: by('agent') });
    expect(actsOf(s)[2]).toMatchObject({ supersedes: [{ kind: 'table', name: 'total', heldBy: 'C' }] });
    const again = await opened(older(s), [START], { T: persons });
    expect((await again.declareAnalysis('other', { def: cut('total'), cause: by('agent') })).gap?.detail).toContain('would land column "total" on table "total", which analysis "T" holds');
  });
  it('nor is it the column of that name which the same analysis had cut with that table', async () => {
    const s = session([START]);
    for (const [id, who, ...names] of [['C', 'agent', 'total'], ['D', 'agent', 'total', 'b'], ['E', 'user', 'c']] as const) await s.declareAnalysis(id, { def: cut(...names), cause: by(who) });
    expect(actsOf(s)[1]!.supersedes).toEqual([{ kind: 'table', name: 'total', table: 'total', heldBy: 'C' }]);
    // the dashboard has come to define C, which is no agent's then
    const again = await opened(older(s), [START], { C: cut('total') });
    const { gap } = await again.declareAnalysis('other', { def: { builtin: 'formula', expression: 'c', name: 'total', table: 'total' }, cause: by('agent'), table: 'total' });
    expect(gap?.detail).toContain('column "total" on table "total", which analysis "C" holds');
  });
  it('makes what it makes here where the name is free, only declared, or an agent’s', async () => {
    const s = session([START]);
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    const declares = await opened(older(s), [START, END], { D: { builtin: 'formula', expression: 'km * 4', name: 'end_size', table: 'legs' } });
    expect([await column(declares, 'end_size'), declares.gaps(), await agentTakes(declares, 'end_size')]).toEqual([FROM_END, [], false]);
    const agents = session([START]);
    await agents.declareAnalysis('A', { def: { builtin: 'formula', expression: 'km', name: 'end_size', table: 'legs' }, cause: by('agent') });
    await agents.declareAnalysis('B', { def: BRING, cause: by('agent') });
    for (const log of [older(s), older(agents)]) {
      const again = await opened(log, [START, END]);
      expect([await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size')]).toEqual([FROM_END, [], true]);
    }
  });
  it('and where the name is a person’s on another path only', async () => {
    const s = session([START], { P: minutes(3) });
    await s.declareAnalysis('F', { def: { builtin: 'formula', expression: 'km', name: 'far', table: 'legs' }, cause: by('user') });
    s.newPathAt(s.log.records[0]!.id, 'side');
    await s.declareAnalysis('P', { cause: by('user') });
    s.switchPath('main', 'user');
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    const again = await opened(older(s), [START, END]);
    expect([await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size')]).toEqual([FROM_END, [], true]);
  });
  it('but not where it is a person’s on its own path, whatever path the step before it in the log is on', async () => {
    const s = session([START], { P: minutes(3) });
    const far = { builtin: 'formula', expression: 'km', name: 'far', table: 'legs' } as const;
    await s.declareAnalysis('F', { def: far, cause: by('user') });
    await s.declareAnalysis('P', { cause: by('user') });
    s.newPathAt(s.log.records[0]!.id, 'side');
    await s.declareAnalysis('G', { def: { ...far, name: 'farther' }, cause: by('user') });
    s.switchPath('main', 'user');
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    expect(s.log.records.map(({ parent }) => parent)).toEqual([null, 's1', 's1', 's2']);
    expect(await agentTakes(await opened(older(s), [START, END]), 'end_size')).toBe(false);
  });
  it.each(WHO.slice(1))('and where the %s ran what the %s had declared: no agent is given the name', async (ran, declared) => {
    const again = await opened(older(await besideAPersons(ran, declared)), [START, END]);
    expect([await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size')]).toEqual([FROM_END, [], false]);
    expect(again.gaps().map(({ detail }) => detail)).toEqual([expect.stringContaining('which analysis "B" holds')]);
  });
  it('takes no name from a person either where its record says the column itself', async () => {
    const s = session([START], { P: minutes(3) });
    await s.declareAnalysis('B', { def: { builtin: 'formula', expression: 'km', name: 'end_size', table: 'legs' }, cause: by('agent') });
    await s.declareAnalysis('P', { cause: by('user') });
    // a log from before the rule on names, in which an agent could take a person's column: it is read as it was saved
    const [agents, persons] = older(s) as [CommitRecord, CommitRecord];
    const again = await opened([{ ...persons, parent: null, value: { id: 'P', table: 'legs', lands: ['end_size'] } }, { ...agents, parent: persons.id }], [START, END]);
    expect([await column(again, 'end_size'), again.gaps(), await agentTakes(again, 'end_size')]).toEqual([[5, 6, 7], [], false]);
  });
});

/** Saved by 14.0.0 and opened in the dashboard it was saved in, a log makes again whatever it made. */
describe('a log of 14.0.0 or before, in its own dashboard', () => {
  const READER = { builtin: 'formula', expression: 'end_size * 2', name: 'twice', table: 'legs' } as const;
  const own = async (s: InteractionSession, host: Readonly<Record<string, AnalysisSlot>> = {}): Promise<InteractionSession> => {
    const again = session([START, END]);
    for (const [id, slot] of Object.entries(host)) again.registerAnalysis(id, slot as Parameters<InteractionSession['registerAnalysis']>[1]);
    expect(await again.replay(JSON.stringify(older(s)))).toEqual(expect.objectContaining({ ok: true, landed: s.log.records.length }));
    expect(again.gaps()).toEqual([]);
    return again;
  };

  it.each(['agent', 'user'] as const)('has the column that a person’s analysis took later, for the %s’s step that had read it', async (reader) => {
    const s = session([START, END]);
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    await s.declareAnalysis('R', { def: READER, cause: by(reader) });
    await s.declareAnalysis('P', { def: { builtin: 'formula', expression: 'km * 3', name: 'end_size', table: 'legs' }, cause: by('user') });
    const again = await own(s);
    expect([await column(again, 'twice'), await column(again, 'end_size')]).toEqual([[4, 6, 6], PERSONS]);
  });
  it('has the column that the step took from an agent’s code, which the host has to register for the log to open', async () => {
    const s = session([START, END]);
    await s.declareAnalysis('K', { def: minutes(3), cause: by('agent') });
    await s.declareAnalysis('B', { def: BRING, cause: by('agent') });
    await s.declareAnalysis('R', { def: READER, cause: by('user') });
    const again = await own(s, { K: minutes(3) });
    // the commit says that it took the name from K, which was an agent's there, though it counts as the host's here
    expect([await column(again, 'end_size'), await column(again, 'twice'), await agentTakes(again, 'end_size')]).toEqual([FROM_END, [4, 6, 6], true]);
  });
  it.each([['a person’s column', undefined], ['one, after a person’s own under that id', { builtin: 'formula', expression: 'km', name: 'far', table: 'legs' }]] as const)('has the column where an agent ran what the host had registered over %s, and no agent is given the name', async (_, before) => {
    const s = session([START, END]);
    if (before !== undefined) await s.declareAnalysis('B', { def: before, cause: by('user') });
    await s.declareAnalysis('P', { def: { builtin: 'formula', expression: 'km * 3', name: 'end_size', table: 'legs' }, cause: by('user') });
    s.registerAnalysis('B', BRING);
    await s.declareAnalysis('B', { cause: by('agent') });
    await s.declareAnalysis('R', { def: READER, cause: by('user') });
    const again = await own(s);
    expect([await column(again, 'end_size'), await column(again, 'twice'), await agentTakes(again, 'end_size')]).toEqual([FROM_END, [4, 6, 6], false]);
  });
});
