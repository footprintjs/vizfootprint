/**
 * SESSION RECORD BENCH: what `sessionRecord` costs, by the number of steps on the path (`README.md` has the findings).
 *
 * One turn of eight steps is taken from a real session. It is then repeated, one turn after the other under commit ids of their
 * own, until the path is as long as an arm asks. In one half of the arms every turn uses the same names again. In the other half
 * every turn makes a column and two answers under names of its own, so the record holds more and more names.
 *
 * WHY foottrace's writer has an arm of its own: it is handed the very same entries, with nothing asked about any step. What is left
 * between the two arms is this library's part. The arm must write the same record, byte for byte, or the run stops.
 */
import { keysReadFromMap, sliceForKey } from 'foottrace';
import { correlation, formula, groupBy } from '../../src/calculations/index.js';
import { buildDashboard, type DashboardDef } from '../../src/def/index.js';
import { parseCommitLog, serializeLog, type CommitRecord } from '../../src/log/index.js';
import { sessionRecord, type RecordEntry, type SessionRecord, type StartEntry } from '../../src/record/index.js';
import { RecordWriter, type WrittenStep } from '../../src/record/writer.js';
import { createHarness, spin } from '../step0-wasm/measure.js';

const say = (line: string): void => void process.stderr.write(`${line}\n`);
const harness = createHarness({ reps: Number(process.env.SESSION_RECORD_REPS ?? 7), warmup: 2 }, say);
const SIZES = (process.env.SESSION_RECORD_STEPS ?? '1000,2000,4000,8000').split(',').map(Number);

const CHARTS = ['one', 'two', 'three'];
const def: DashboardDef = {
  data: { t: { rows: Array.from({ length: 50 }, (_, i) => ({ id: `r${i}`, a: i, b: (i * 7) % 50, kind: i % 2 ? 'x' : 'y' })), key: 'id' } },
  defaultTable: 't',
  actors: Object.fromEntries(CHARTS.map((viewId) => [viewId, { actor: 'user', label: viewId }])),
  encodings: CHARTS.map((viewId) => ({ viewId, chartKind: 'point', channels: ['x', 'y'], initial: { x: 'a', y: 'b' } })),
};
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'a step' } as const;

/** Eight steps as people make them: a pick, a new column, a pick on it, a correlation, an axis, a title that cites it, a clear and a table of means. */
async function turn(): Promise<readonly CommitRecord[]> {
  const session = buildDashboard(def, { analyses: [correlation, formula, groupBy] }).createSession();
  await session.dispatch({ verb: 'filter', viewId: 'one', field: 'a', range: [5, 40], cause });
  await session.declareAnalysis('double', { def: { builtin: 'formula', table: 't', name: 'double', expression: 'a * 2' }, cause });
  await session.dispatch({ verb: 'filter', viewId: 'two', field: 'double', range: [10, 60], cause });
  await session.declareAnalysis('link', { def: { builtin: 'correlation', x: 'double', y: 'b' }, cause });
  await session.dispatch({ verb: 'reencode', viewId: 'three', channel: 'x', field: 'double', cause });
  const refs = [{ span: [0, 5] as const, commit: session.log.records[3]!.id }];
  await session.dispatch({ verb: 'describe', viewId: 'one', slot: 'title', record: { text: 'words', author: { kind: 'human', by: 'Kim' }, refs }, cause });
  await session.dispatch({ verb: 'filter', viewId: 'two', field: 'double', range: null, cause });
  await session.declareAnalysis('means', { def: { builtin: 'groupBy', by: 'kind', measure: 'double' }, cause });
  if (session.log.records.length !== 8) throw new Error(`a turn has ${session.log.records.length} steps, not 8`);
  return session.log.records;
}

/** A path of `steps` steps: the turn again and again. `ownNames` gives the column and the two answers of every turn names of their own. */
function pathOf(one: readonly CommitRecord[], steps: number, ownNames: boolean): CommitRecord[] {
  return Array.from({ length: steps }, (_, at) => {
    const round = Math.floor(at / one.length);
    let text = JSON.stringify(one[at % one.length]).replace(/"commit":"s(\d+)"/g, (_all, id: string) => `"commit":"s${round * one.length + Number(id)}"`);
    if (ownNames) text = text.replaceAll('double', `double${round}`).replaceAll('"link"', `"link${round}"`).replaceAll('analysis:link', `analysis:link${round}`);
    return { ...(JSON.parse(text) as CommitRecord), id: `s${at + 1}`, parent: at === 0 ? null : `s${at}`, ts: at };
  });
}

/** What foottrace's writer was handed for a record. */
function entriesOf({ record, reads }: SessionRecord): { readonly start: ReadonlyMap<string, StartEntry>; readonly steps: readonly WrittenStep[] } {
  const steps = record.commitLog.map((commit): WrittenStep => {
    const values = commit.overwrite as Record<string, RecordEntry | undefined>;
    const changes = commit.trace.map(({ path }) => [path, values[path]] as const);
    return { id: commit.runtimeStageId, verb: commit.stageId, name: commit.stage, reads: reads.get(commit.runtimeStageId)!, marks: new Set(commit.untrackedSources), changes };
  });
  return { start: new Map(Object.entries(record.initialState as Record<string, StartEntry>)), steps };
}
function write({ start, steps }: ReturnType<typeof entriesOf>): SessionRecord['record'] {
  const writer = new RecordWriter(start);
  for (const step of steps) writer.step(step);
  return writer.record;
}

say('session record bench:');
await harness.timed({ engine: 'memory', arm: 'control: 40 ms block', size: '—', rows: 0, reps: 3, warmup: 0 }, () => spin(40));
const one = await turn();
const names: { readonly steps: number; readonly ownNames: boolean; readonly names: number }[] = [];
for (const steps of SIZES) {
  for (const ownNames of [false, true]) {
    const log = pathOf(one, steps, ownNames);
    const text = serializeLog(log);
    const made = sessionRecord({ def, log });
    if (made.record.commitLog.length !== steps || made.unknown.size > 0) throw new Error(`the record of ${steps} steps is not whole`);
    const entries = entriesOf(made);
    if (JSON.stringify(write(entries)) !== JSON.stringify(made.record)) throw new Error('the writer alone made another record');
    const written = new Set(made.record.commitLog.flatMap(({ trace }) => trace.map(({ path }) => path)));
    names.push({ steps, ownNames, names: written.size });
    const answer = `analysis:link${ownNames ? Math.ceil(steps / 8) - 1 : ''}`;
    if (!written.has(answer)) throw new Error(`no step wrote ${answer}`);
    const reads = keysReadFromMap(made.reads);
    const ask = (arm: string, reps?: number) => ({ engine: 'memory' as const, arm: `${ownNames ? 'new names' : 'same names'} · ${arm}`, size: `${steps.toLocaleString('en-US')} steps`, rows: steps, ...(reps === undefined ? {} : { reps }) });
    const few = ownNames && steps > 4_000 ? 3 : undefined;
    await harness.timed(ask('sessionRecord, from records', few), () => sessionRecord({ def, log }));
    await harness.timed(ask('sessionRecord, from the saved text', few), () => sessionRecord({ def, log: text }));
    await harness.timed(ask('the log alone: parseCommitLog'), () => parseCommitLog(log));
    await harness.timed(ask('foottrace’s writer alone, the same entries', few), () => write(entries));
    await harness.timed(ask('foottrace’s sliceForKey, the last answer'), () => sliceForKey(made.record.commitLog, answer, reads));
  }
}
process.stdout.write(JSON.stringify({ node: process.version, names, measures: harness.results }));
