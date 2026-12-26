/**
 * A RECORD HELD AGAINST SESSIONS THAT NOBODY WROTE BY HAND: random dashboards with random steps of every kind on several paths
 * (`./sessions.coverage.helpers.ts`), and the checks of `./checks.coverage.helpers.ts`, `./named.coverage.helpers.ts` and
 * `./said.coverage.helpers.ts`. The oracle is never the record's own rule: it is the library's fold of the log, the open session, the
 * engines that were asked, `why`, and the answer of a calculation that is made a second time.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_ANALYSES } from '../def/builtin/names.js';
import type { BuiltinAnalysisDecl } from '../def/index.js';
import { agreesWithWhy, holdsWhatIsShown, isEnough, isTheSameSaved, usesWhatWasAsked, type Found } from './checks.coverage.helpers.js';
import { sessionRecord, type SessionRecord } from './index.js';
import { usesWhatItNames } from './named.coverage.helpers.js';
import { saysWhatIsSo } from './said.coverage.helpers.js';
import { asOlder, randomSession, type RandomOptions, type RandomSession } from './sessions.coverage.helpers.js';

const STEPS = 30;
/** What a check found in sessions `from` to `to`, each complaint with its seed, and which kinds of calculation those sessions had. */
async function across(from: number, to: number, check: (one: RandomSession) => Found | Promise<Found>, options: RandomOptions = {}): Promise<Found & { readonly kinds: readonly string[] }> {
  const wrong: string[] = [];
  const kinds = new Set<string>();
  let looked = 0;
  for (let seed = from; seed < to; seed += 1) {
    const one = await randomSession(seed, STEPS, options);
    const found = await check(one);
    looked += found.looked;
    wrong.push(...found.wrong.map((complaint) => `seed ${seed}: ${complaint}`));
    for (const { value } of one.session.log.records) kinds.add((value as { readonly def?: BuiltinAnalysisDecl } | null)?.def?.builtin ?? '');
  }
  return { looked, wrong, kinds: [...kinds].filter((kind) => kind !== '').sort() };
}
const ALL_TWELVE = [...BUILTIN_ANALYSES].sort();

describe.each([
  ['its rows', 'rows'],
  ['the name of every column', 'columns'],
  ['the names of some columns', 'some'],
] as const)('a random session, where the definition holds of a table %s', (_, told) => {
  it('is in the record as the log folds and as the session shows it, after every step of every path', async () => {
    const { looked, wrong, kinds } = await across(0, 80, holdsWhatIsShown, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(1000);
  });

  it('has calculations and walks that used exactly the picks that the engines were asked with, over the columns and tables that they were asked for', async () => {
    const { looked, wrong, kinds } = await across(100, 220, usesWhatWasAsked, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(100);
  });

  it('has calculations that used the picks that `why` names', async () => {
    const { looked, wrong, kinds } = await across(300, 380, agreesWithWhy, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(400);
  });

  it('has picks, axes, links, charts, words and notes that used what they name, and nothing else', async () => {
    const { looked, wrong } = await across(1000, 1080, usesWhatItNames, { told });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(100);
  });

  it('has the same record before it is saved, from the saved text, and after it was opened', async () => {
    const { looked, wrong, kinds } = await across(400, 440, isTheSameSaved, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(500);
  });

  it('gives the same answers from the steps on the way back alone', async () => {
    const { looked, wrong, kinds } = await across(500, 540, isEnough, { told });
    expect(wrong).toEqual([]);
    expect(kinds).toEqual(ALL_TWELVE);
    expect(looked).toBeGreaterThan(100);
  });

  it('has only sentences that are so, and one wherever something has to be said', async () => {
    const { looked, wrong } = await across(800, 880, saysWhatIsSo, { told });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(200);
  });
});

describe('a session that was opened and goes on', () => {
  it.each([5, 12, 20])('is in the record as it is shown, but for what it says itself that it lost: opened after %i steps', async (openedAt) => {
    for (const check of [holdsWhatIsShown, usesWhatWasAsked, agreesWithWhy, usesWhatItNames, saysWhatIsSo]) {
      const { looked, wrong } = await across(600, 650, check, { openedAt });
      expect(wrong).toEqual([]);
      expect(looked).toBeGreaterThan(30);
    }
  });
});

describe('a session that was opened from a log with picks and clears that no session counts, and goes on', () => {
  it.each([
    ['is in the record as it is shown', holdsWhatIsShown, 1000],
    ['has calculations that used the picks that the engines were asked with', usesWhatWasAsked, 60],
    ['has calculations that used the picks that `why` names', agreesWithWhy, 300],
    ['has other steps that used what they name', usesWhatItNames, 60],
    ['has the same record from the saved text and after it was opened', isTheSameSaved, 1000],
    ['has only sentences that are so', saysWhatIsSo, 300],
  ] as const)('%s', async (_, check, atLeast) => {
    const { looked, wrong } = await across(900, 960, check, { openedAt: 15, uncounted: true });
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(atLeast);
  });
});

describe('a session as a version before 11.8.0 saved it', () => {
  it.each([
    ['is in the record as it is shown, but for the columns that older code made', holdsWhatIsShown, 1000],
    ['has calculations that used the picks that the engines were asked with, and a sentence where a column may be a later one', usesWhatWasAsked, 60],
    ['has calculations that used the picks that `why` names', agreesWithWhy, 400],
    ['has other steps that used what they name, or a sentence where older code may have made it', usesWhatItNames, 100],
    ['has the same record from the saved text and after it was opened', isTheSameSaved, 1000],
    ['gives the same answers from the steps on the way back alone, where nothing on it is marked', isEnough, 100],
    ['has only sentences that are so', saysWhatIsSo, 300],
  ] as const)('%s', async (_, check, atLeast) => {
    const { looked, wrong } = await across(700, 780, async (one) => check(await asOlder(one)));
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(atLeast);
  });
});

describe('a record that is wrong on purpose', () => {
  /** The same record, with one thing changed in every step, or in what every step used. */
  const changed = ({ step = (one) => one, used = (keys) => keys }: { readonly step?: (one: Bundle) => Bundle; readonly used?: (keys: readonly string[]) => readonly string[] }): typeof sessionRecord => (saved, options) => {
    const made = sessionRecord(saved, options);
    return { ...made, record: { ...made.record, commitLog: made.record.commitLog.map(step) }, reads: new Map([...made.reads].map(([id, keys]) => [id, used(keys)])) };
  };
  type Bundle = SessionRecord['record']['commitLog'][number];
  const without = (verb: string, prefix: string) => (step: Bundle): Bundle => ({ ...step, trace: step.trace.filter((row) => !(row.verb === verb && row.path.startsWith(prefix))) });
  const isPick = (key: string): boolean => key.startsWith('selection:');

  it.each([
    ['a clear is not in it', without('delete', 'selection:')],
    ['a computed column is not in it', without('set', 'column:')],
    ['a computed table is not in it', without('set', 'table:')],
    ['an axis is not in it', without('set', 'encoding:')],
  ] as const)('%s', async (_, step) => {
    const { wrong } = await across(0, 20, (one) => holdsWhatIsShown(one, changed({ step })));
    expect(wrong.length).toBeGreaterThan(5);
  });

  it.each([
    ['a pick is missing from what a calculation used', (keys: readonly string[]) => keys.filter((key) => !isPick(key))],
    ['a computed column is missing from what it used', (keys: readonly string[]) => keys.filter((key) => !key.startsWith('column:'))],
    ['it used a pick more', (keys: readonly string[]) => [...keys, 'selection:sheet', 'selection:map']],
  ] as const)('%s', async (_, used) => {
    const { wrong } = await across(100, 260, (one) => usesWhatWasAsked(one, changed({ used })));
    expect(wrong.length).toBeGreaterThan(5);
  });

  it.each([
    ['a computed column is missing from what a pick, an axis or words used', (keys: readonly string[]) => keys.filter((key) => !key.startsWith('column:')), 'it names column:'],
    ['words and notes lead to no calculation', (keys: readonly string[]) => keys.filter((key) => !key.startsWith('analysis:')), 'it names analysis:'],
    ['everything used an axis', (keys: readonly string[]) => [...keys, 'encoding:sheet:x'], 'it names nothing of the kind'],
  ] as const)('%s', async (_, used, complaint) => {
    const { wrong } = await across(1000, 1080, (one) => usesWhatItNames(one, changed({ used })));
    expect(wrong.filter((one) => one.includes(complaint)).length).toBeGreaterThan(5);
  });

  /** The same record, with something else said of each step. */
  const saying = (change: (sentence: string) => string | undefined, more: (id: string) => readonly string[] = () => []): typeof sessionRecord => (saved, options) => {
    const made = sessionRecord(saved, options);
    const said = [...made.reads.keys()].map((id) => [id, [...(made.unknown.get(id) ?? []).flatMap((sentence) => change(sentence) ?? []), ...more(id)]] as const);
    return { ...made, unknown: new Map(said.filter(([, sentences]) => sentences.length > 0)) };
  };

  it.each([
    ['it says nothing of what words name', saying((sentence) => (sentence.startsWith('It ') ? undefined : sentence)), 'no sentence says'],
    ['it says nothing of code', saying((sentence) => (sentence.startsWith('This step ran') ? undefined : sentence)), 'no sentence says code of nodes'],
    ['it says that a pick may count for any code', saying((sentence) => sentence.replace('or whether it read another table', 'whether it read another table, or whether a pick narrowed its rows')), 'it is not so'],
    ['it names a column that no step made', saying((sentence) => sentence.replace('made these columns there: ', 'made these columns there: "nobody", ')), 'it is not so'],
    ['it takes a step that changed nothing for one that was changed again', saying((sentence) => sentence.replace('That step changed nothing that this record holds', 'Later steps have set or cleared all that this record holds of it')), 'it is not so'],
    ['it says something that nobody asked about', saying((sentence) => sentence, (id) => (id.endsWith('1') ? ['Nobody knows.'] : [])), 'nobody here can ask'],
    ['it marks nothing', changed({ step: ({ untrackedSources: _, ...step }) => step }), 'and its sentences ask for'],
  ] as const)('%s', async (_, recordOf, complaint) => {
    // those sessions, because their words often name a step that changed nothing
    const { wrong } = await across(900, 960, (one) => saysWhatIsSo(one, recordOf), { openedAt: 15, uncounted: true });
    expect(wrong.filter((one) => one.includes(complaint)).length).toBeGreaterThan(5);
  });

  it('a way back that leaves out what a calculation used gives another answer', async () => {
    // what a step used is on its rows too, for a reader that asks which row came from which key
    const forgetful = changed({ step: (one) => ({ ...one, trace: one.trace.map(({ readKeys: _, ...row }) => row) }), used: () => [] });
    const { wrong } = await across(500, 540, (one) => isEnough(one, forgetful));
    expect(wrong.length).toBeGreaterThan(5);
  });
});
