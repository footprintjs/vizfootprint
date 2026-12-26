/** WHETHER THE CHECKS OF `./sessionRecord.property.test.ts` FIND A RECORD THAT IS WRONG. A check that finds nothing anywhere proves nothing. */
import { describe, expect, it } from 'vitest';
import { across } from './across.coverage.helpers.js';
import { holdsWhatIsShown, isEnough, usesWhatWasAsked } from './checks.coverage.helpers.js';
import { sessionRecord, type SessionRecord } from './index.js';
import { usesWhatItNames } from './named.coverage.helpers.js';
import { saysWhatIsSo } from './said.coverage.helpers.js';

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
