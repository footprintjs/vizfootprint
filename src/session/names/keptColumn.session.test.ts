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
import type { AnalysisSlot } from '../../def/index.js';
import type { CommitRecord } from '../../log/index.js';
import type { AnalysisAct } from '../namespaces.js';
import type { InteractionSession } from '../index.js';
import { agentTakes, by, code, column, declares, notes, opened as openedWith, record, runs, session, times, type Act } from './acts.fixture.js';

const registers = (slot: AnalysisSlot): Act => (s) => s.registerAnalysis('K', slot);
/** A person's declaration whose act is refused, as the history moved while it ran. It stays registered. */
const declaresInVain = (def: AnalysisSlot): Act => async (s) => {
  const act = s.declareAnalysis('K', { def, cause: by('user') });
  await notes(s);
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
  { what: 'an agent declared it, and a person carried the step to another path', acts: [notes, declares('agent', record(2)), carriesTheLastStep], z: 2, whose: 'an agent’s' },
];

const underK = (K: Has): Readonly<Record<string, AnalysisSlot>> => (K === undefined ? {} : { K });
async function made({ defined, acts }: Row): Promise<InteractionSession> {
  const s = session(underK(defined));
  for (const act of acts) await act(s);
  return s;
}
const opened = (log: readonly CommitRecord[], has: Has): Promise<InteractionSession> => openedWith(log, underK(has));

describe('who may take the column', () => {
  for (const row of ROWS) {
    describe(`where ${row.what}: it is ${row.whose}`, () => {
      const agents = row.whose === 'an agent’s';
      it.each(['K', 'other'])('as it was made, under the id %s', async (id) => {
        const s = await made(row);
        expect(await column(s)).toEqual(times(row.z));
        expect(await agentTakes(s, id)).toBe(agents);
        expect(await column(s)).toEqual(times(agents ? 9 : row.z));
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
  it.each<[string, readonly Act[], Has]>([
    ['whose very record the definition has by now', [declares('agent', record(2)), persons], record(2)],
    ['whose very record the definition has by now, and a person had run it', [declares('agent', record(2)), runs('user'), persons], record(2)],
    ['that had only run once more what a person ran in between', [declares('agent', record(2)), runs('user'), runs('agent'), persons], undefined],
  ])('%s', async (_what, acts, has) => {
    const { log } = await made({ what: '', acts, z: 7, whose: 'a person’s or the host’s' });
    expect(await column(await opened(log.records, has))).toEqual(times(7));
  });
  it.each([['its record', record(2)], ['its code', code(4)]])('on a path that a person had brought the agent’s step to, and the log has that path alone: %s', async (_what, slot) => {
    const { log } = await made({ what: '', acts: [notes, declares('agent', slot), carriesTheLastStep, persons], z: 7, whose: 'a person’s or the host’s' });
    const agents = log.records.find(({ cause }) => cause.requestedBy === 'agent')!;
    expect(await column(await opened(log.records.filter((one) => one !== agents), undefined))).toEqual(times(7));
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
    ['a person’s next declaration, which did not land and which an agent then ran', [declares('user', record(2)), declaresInVain(record(3)), runs('agent')], false],
    ['a record that the host registered over a person’s, and that an agent then ran', [declares('user', record(2)), registers(record(3)), runs('agent')], false],
    // what such a log cannot show: it looks like the one above
    ['an agent’s run of a record that the host had registered', [registers(record(2)), runs('agent')], true],
  ])('%s', async (_what, acts, agents) => {
    const { log } = await made({ what: '', acts, z: 0, whose: 'an agent’s' });
    expect(await agentTakes(await opened(asOlder(log.records), undefined), 'other')).toBe(agents);
  });
  it('nor does one of 11.7.0 or before say which columns its code landed: what that code lands here is held', async () => {
    const { log } = await made({ what: '', acts: [declares('user', code(4))], z: 4, whose: 'a person’s or the host’s' });
    const older = asOlder(log.records).map((one) => ({ ...one, value: { ...(one.value as AnalysisAct), lands: undefined } }));
    const s = await opened(older, code(4));
    expect([await column(s), await agentTakes(s, 'other')]).toEqual([times(4), false]);
  });
  it('and what nobody can tell stays like that: an agent runs it as it is, declares nothing over it, and the commits say no more', async () => {
    const { log } = await made({ what: '', acts: [declares('user', record(2)), declaresInVain(record(3)), runs('agent')], z: 3, whose: 'a person’s or the host’s' });
    const s = await opened(asOlder(log.records), undefined);
    expect([s.hasAnalysis('K'), s.analysisDeclaredBy('K')]).toEqual([true, undefined]);
    expect(await agentTakes(s, 'K')).toBe(false);
    for (const who of ['agent', 'user'] as const) expect((await s.declareAnalysis('K', { cause: by(who) })).commit!.value).toEqual({ id: 'K', table: 'rides', def: { ...record(3), id: 'K' } });
    s.newPathAt(s.log.records[0]!.id, 'side');
    expect(await s.bringOver('s3', { as: 'user' })).toMatchObject({ ok: true, commit: { value: { def: record(3) } } });
    for (const one of [s, await opened(s.log.records, undefined)]) expect([await column(one), await agentTakes(one, 'other')]).toEqual([times(3), false]);
  });
});
