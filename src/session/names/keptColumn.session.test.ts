/**
 * A PERSON'S COLUMN STAYS A PERSON'S: in the session where it was made, and in every
 * session that opens its log again.
 *
 * In each row the analysis `K` lands the column `z`. Then an agent wants `z`, under the id `K` and
 * under another one. It may have it only where an agent declared what landed it, whoever ran that.
 * The answer is the same after a replay, also where what stood under `K` came from outside of the
 * log and is not there any more.
 */
import { describe, expect, it } from 'vitest';
import type { Actor, Cause } from '../../cause/index.js';
import { allCalculations, formulaAnalysis, type DataRow } from '../../calculations/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../../def/index.js';
import type { CommitRecord } from '../../log/index.js';
import type { AnalysisAct } from '../namespaces.js';
import type { InteractionSession } from '../index.js';

const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });
const DEF: DashboardDef = {
  data: { rides: { rows: [1, 2, 3].map((m) => ({ id: `r${m}`, m })) as unknown as DataRow[], key: 'id' } },
  actors: { sheet: { actor: 'user' } },
  defaultTable: 'rides',
};
const withK = (K?: AnalysisSlot): DashboardDef => (K === undefined ? DEF : { ...DEF, analyses: { K } });
const record = (n: number) => ({ builtin: 'formula', expression: `m * ${n}`, name: 'z', table: 'rides' }) as const;
const code = (n: number) => formulaAnalysis({ expression: `m * ${n}`, name: 'z', table: 'rides' });

type Act = (s: InteractionSession) => unknown;
const declares = (who: Actor, def: AnalysisSlot): Act => (s) => s.declareAnalysis('K', { def, cause: by(who) });
const runs = (who: Actor): Act => (s) => s.declareAnalysis('K', { cause: by(who) });
const registers = (slot: AnalysisSlot): Act => (s) => s.registerAnalysis('K', slot);
/** A person's declaration whose act is refused, as the history moved while it ran. It stays registered. */
const declaresInVain = (def: AnalysisSlot): Act => async (s) => {
  const act = s.declareAnalysis('K', { def, cause: by('user') });
  await s.dispatch({ verb: 'annotate', target: '', note: 'meanwhile', cause: by('user') });
  expect((await act).gap).toMatchObject({ code: 'stale-offer' });
};
/** A person brings the last step over to a path that begins before it. */
const carriesTheLastStep: Act = async (s) => {
  const { id, parent } = s.log.records.at(-1)!;
  s.newPathAt(parent!, 'side');
  expect(await s.bringOver(id, { as: 'user' })).toMatchObject({ ok: true });
};

/** What a fresh session has under `K` by itself. */
type Has = AnalysisSlot | undefined;
interface Row {
  readonly what: string;
  /** What the definition has under `K` as the log is made. */
  readonly defined?: AnalysisSlot;
  readonly acts: readonly Act[];
  /** How many times `m` is `z` in the end, and whose it is. */
  readonly z: number;
  readonly whose: 'a person’s or the host’s' | 'an agent’s';
  /** What the sessions that open the log have under `K`: nothing, unless the row names more. */
  readonly opensWith?: readonly Has[];
}

const ROWS: readonly Row[] = [
  { what: 'a person declared it, and an agent ran it', acts: [declares('user', record(2)), runs('agent')], z: 2, whose: 'a person’s or the host’s', opensWith: [undefined, record(2), record(5), code(5)] },
  { what: 'a person’s next declaration did not land, and an agent ran that one', acts: [declares('user', record(2)), declaresInVain(record(3)), runs('agent')], z: 3, whose: 'a person’s or the host’s' },
  { what: 'a person’s first declaration did not land, and an agent ran it', acts: [declaresInVain(record(3)), runs('agent')], z: 3, whose: 'a person’s or the host’s' },
  { what: 'a person ran their own code after an agent’s record', acts: [declares('agent', record(2)), declares('user', code(4))], z: 4, whose: 'a person’s or the host’s', opensWith: [undefined, code(4)] },
  { what: 'a person ran the host’s code after an agent’s record', acts: [declares('agent', record(2)), registers(code(4)), runs('user')], z: 4, whose: 'a person’s or the host’s', opensWith: [undefined, code(4)] },
  { what: 'a person brought an agent’s record again, after the agent’s code', acts: [declares('agent', record(2)), declares('agent', code(4)), declares('user', record(2))], z: 2, whose: 'a person’s or the host’s', opensWith: [undefined, code(4)] },
  { what: 'a person took an agent’s record as their own, and the agent ran it', acts: [declares('agent', record(2)), declares('user', record(2)), runs('agent')], z: 2, whose: 'a person’s or the host’s' },
  { what: 'an agent ran the definition’s record', defined: record(2), acts: [runs('agent')], z: 2, whose: 'a person’s or the host’s', opensWith: [undefined, record(2), record(5), code(5)] },
  { what: 'an agent ran the definition’s code', defined: code(4), acts: [runs('agent')], z: 4, whose: 'a person’s or the host’s', opensWith: [undefined, code(4)] },
  { what: 'an agent ran the host’s record', acts: [registers(record(2)), runs('agent')], z: 2, whose: 'a person’s or the host’s', opensWith: [undefined, record(2)] },
  { what: 'an agent ran the host’s code', acts: [registers(code(4)), runs('agent')], z: 4, whose: 'a person’s or the host’s', opensWith: [undefined, code(4)] },
  { what: 'an agent declared it, and a person ran it', acts: [declares('agent', record(2)), runs('user')], z: 2, whose: 'an agent’s' },
  { what: 'an agent brought code', acts: [declares('agent', code(4))], z: 4, whose: 'an agent’s' },
  { what: 'an agent brought code, and a person ran it', acts: [declares('agent', code(4)), runs('user')], z: 4, whose: 'an agent’s' },
  { what: 'an agent declared it, and a person carried the step to another path', acts: [(s) => s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') }), declares('agent', record(2)), carriesTheLastStep], z: 2, whose: 'an agent’s' },
];

const zOf = async (s: InteractionSession): Promise<unknown> => {
  const rows = await s.viewQuery({ table: 'rides', columns: ['z'], limit: 9 });
  return rows.ok ? rows.rows.map((row) => row['z']) : 'nothing';
};
const times = (n: number) => [n, 2 * n, 3 * n];

async function made({ defined, acts }: Row): Promise<InteractionSession> {
  const s = buildDashboard(withK(defined), { analyses: allCalculations }).createSession();
  for (const act of acts) await act(s);
  return s;
}
async function opened(log: readonly CommitRecord[], has: Has): Promise<InteractionSession> {
  const s = buildDashboard(withK(has), { analyses: allCalculations }).createSession();
  expect(await s.replay(JSON.stringify(log))).toMatchObject({ ok: true, landed: log.length });
  return s;
}
/** Does an agent get `z` under that id? */
async function agentTakes(s: InteractionSession, id: string): Promise<boolean> {
  const { commit, gap } = await s.declareAnalysis(id, { def: record(9), cause: by('agent') });
  expect(commit === undefined).toBe(gap?.code === 'guard-failed');
  return commit !== undefined;
}

describe('who may take the column', () => {
  for (const row of ROWS) {
    describe(`where ${row.what}: it is ${row.whose}`, () => {
      const agents = row.whose === 'an agent’s';
      it.each(['K', 'other'])('as it was made, under the id %s', async (id) => {
        const s = await made(row);
        expect(await zOf(s)).toEqual(times(row.z));
        expect(await agentTakes(s, id)).toBe(agents);
        expect(await zOf(s)).toEqual(times(agents ? 9 : row.z));
      });
      it.each((row.opensWith ?? [undefined]).map((has) => [has === undefined ? 'nothing' : 'expression' in has ? has.expression : 'code', has] as const))('opened again, with %s under K', async (_has, has) => {
        const log = (await made(row)).log.records;
        for (const id of ['K', 'other']) {
          const s = await opened(log, has);
          expect(await agentTakes(s, id)).toBe(agents && (id !== 'K' || has === undefined));
          // and the log that this session writes says the same again
          const next = await opened(s.log.records, has);
          expect((await next.declareAnalysis('third', { def: record(9), cause: by('agent') })).commit === undefined).toBe(!agents);
        }
      });
    });
  }
});

describe('a log opens where a person took the column from an agent', () => {
  const persons: Act = async (s) => {
    const { commit } = await s.declareAnalysis('other', { def: record(7), cause: by('user') });
    expect(commit!.value).toMatchObject({ supersedes: [{ kind: 'column', name: 'z', table: 'rides', heldBy: 'K' }] });
  };
  const start: Act = (s) => s.dispatch({ verb: 'annotate', target: '', note: 'start', cause: by('user') });
  it.each<[string, readonly Act[], Has]>([
    ['whose very record the definition has by now', [declares('agent', record(2)), persons], record(2)],
    ['whose very record the definition has by now, and a person had run it', [declares('agent', record(2)), runs('user'), persons], record(2)],
    ['that had only run once more what a person ran in between', [declares('agent', record(2)), runs('user'), runs('agent'), persons], undefined],
  ])('%s', async (_what, acts, has) => {
    const { log } = await made({ what: '', acts, z: 7, whose: 'a person’s or the host’s' });
    expect(await zOf(await opened(log.records, has))).toEqual(times(7));
  });
  it.each([['its record', record(2)], ['its code', code(4)]])('on a path that a person had brought the agent’s step to, and the log has that path alone: %s', async (_what, slot) => {
    const { log } = await made({ what: '', acts: [start, declares('agent', slot), carriesTheLastStep, persons], z: 7, whose: 'a person’s or the host’s' });
    const agents = log.records.find(({ cause }) => cause.requestedBy === 'agent')!;
    expect(await zOf(await opened(log.records.filter((one) => one !== agents), undefined))).toEqual(times(7));
  });
});

describe('a log of 14.0.0 or before does not say whose it is', () => {
  const asOlder = (log: readonly CommitRecord[]) => log.map((one) => {
    const { declaredBy: _, ...value } = one.value as AnalysisAct;
    return { ...one, value } as CommitRecord;
  });
  it.each<[string, readonly Act[], boolean]>([
    ['an agent’s run of a person’s record', [declares('user', record(2)), runs('agent')], false],
    ['a person’s code after an agent’s record', [declares('agent', record(2)), declares('user', code(4))], false],
    ['a person’s record again after an agent’s code', [declares('agent', record(2)), declares('agent', code(4)), declares('user', record(2))], false],
    ['code that an agent ran, and may not have brought', [declares('agent', code(4))], false],
    ['an agent’s record', [declares('agent', record(2))], true],
    // what such a log cannot show: it looks like the one above
    ['an agent’s run of a record that the host had registered', [registers(record(2)), runs('agent')], true],
  ])('%s', async (_what, acts, agents) => {
    const { log } = await made({ what: '', acts, z: 0, whose: 'an agent’s' });
    expect(await agentTakes(await opened(asOlder(log.records), undefined), 'other')).toBe(agents);
  });
});
