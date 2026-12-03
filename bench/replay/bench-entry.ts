/**
 * REPLAY BENCH — WHAT A REPLAY COSTS WHEN ITS SELECTIONS TRAVEL RELATIONS.
 *
 * A host rebuilds a session from its log through ONE door: `session.ts` ·
 * `InteractionSession.replay(log)` (law 6, `src/session/README.md`), handed the
 * serialized log (`src/log` · `serializeLog`) on a fresh session. Since 3.2.0
 * the replay folds every selection the log landed against the source's rows
 * ("A clause travels a relation", `foldEveryLanding`); before it, a record
 * carried no travel and the replay asked the engine nothing for one. This bench
 * puts a number on that, so a claimed slowdown is measured rather than argued.
 *
 * The shape: a source table of N rows with five near columns `k0`..`k4`, each
 * keyed into its own far table `f0`..`f4` (1,000 codes); R of those relations
 * declared (1 or 5); S selections recorded on the source view (each a pick of
 * one of 100 categories, so each names about N/100 rows, and picks repeat past
 * 100; two arms pick a different row by its id each time, so none repeats), then ONE replay of
 * that log into a fresh session on the same dashboard. The control is the same
 * session with NO relation declared: nothing travels, so its replay is the
 * replay's own cost.
 *
 * Both engines, opened the way a session opens them (`bench/via`'s rule), and
 * `bench/step0-wasm`'s one clock (`createHarness`, the 40 ms control read first).
 * The fresh sessions a replay needs are made BEFORE the clock starts (a replay
 * is a beginning: it refuses a session that holds commits), so a sample is the
 * replay alone. The recording itself is timed once per arm — S live
 * dispatches — and reported as the live cost, never as a replay sample.
 *
 * REPLAY_RECORD="rows:relations:selections:reps" measures only the recording,
 * repeated (memory engine), for a recording that looked slow.
 *
 * Nothing here names an API that exists only after 3.2.0: `buildDashboard`,
 * `createSession`, `dispatch`, `log.records`, `serializeLog` and `replay` all
 * exist at 3.1.0, so the same file runs at both commits unchanged.
 */
import { buildDashboard, layerAddress } from '../../src/def/index.js';
import type { BuildDashboardOptions, DashboardDef } from '../../src/def/index.js';
import type { Cause } from '../../src/cause/index.js';
import type { Row } from '../../src/data/index.js';
import { canLoad } from '../../src/data/index.js';
import { duckdbConnection } from '../../src/data/duckdbConnection.js';
import { serializeLog } from '../../src/log/index.js';
import { mulberry32 } from '../step0/gen.js';
import { createHarness, spin, type BenchEngine, type Measure } from '../step0-wasm/measure.js';

const say = (line: string): void => void process.stderr.write(`${line}\n`);
const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'bench' };
const REPS = Number(process.env.REPLAY_REPS ?? 7);
const WARMUP = 1;
const harness = createHarness({ reps: REPS, warmup: WARMUP }, say);

/** The big arms (rows × selections past 30,000,000) get 3 repetitions: one replay there is seconds, not milliseconds. */
const repsOf = (arm: { readonly rows: number; readonly selections: number }): number => (arm.rows * arm.selections > 30_000_000 ? Math.min(3, REPS) : REPS);

const NEAR = 5;
const CODES = 1_000;
const CATEGORIES = 100;
const SOURCE = layerAddress('source', 'src');

/** N source rows: an id, a category (the pick), a measure, and one near column per far table — seeded. */
function sourceRows(n: number): Row[] {
  const rnd = mulberry32(11);
  const rows: Row[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const row: Row = { id: `r${i}`, cat: `c${Math.floor(rnd() * CATEGORIES)}`, v: Math.round(rnd() * 1000) / 10 };
    for (let j = 0; j < NEAR; j++) row[`k${j}`] = `f${j}-${Math.floor(rnd() * CODES)}`;
    rows[i] = row;
  }
  return rows;
}

/** One far table: CODES codes with a label. */
function farRows(j: number): Row[] {
  return Array.from({ length: CODES }, (_, i) => ({ code: `f${j}-${i}`, label: `label ${i % 37}` }));
}
const FAR = Array.from({ length: NEAR }, (_, j) => farRows(j));

/** The desk: a source view, one view per far table, and `relations` of the near columns declared. */
function deskDef(rows: Row[], engine: 'memory' | 'wasm', relations: number): DashboardDef {
  const data: Record<string, unknown> = {
    src: {
      rows,
      key: 'id',
      engine,
      columns: { id: { role: 'identifier' }, cat: { role: 'dimension' }, v: { role: 'measure' }, ...Object.fromEntries(Array.from({ length: NEAR }, (_, j) => [`k${j}`, { role: 'dimension' }])) },
    },
  };
  const actors: Record<string, unknown> = { source: { actor: 'user', label: 'Source' } };
  const encodings: unknown[] = [{ viewId: 'source', chartKind: 'point', channels: ['x', 'y'], layers: [{ layerId: 'src', table: 'src', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'v' } }] }];
  for (let j = 0; j < NEAR; j++) {
    data[`f${j}`] = { rows: FAR[j], key: 'code', columns: { code: { role: 'identifier' }, label: { role: 'dimension' } } };
    actors[`far${j}`] = { actor: 'user', label: `Far ${j}` };
    encodings.push({ viewId: `far${j}`, chartKind: 'bar', channels: ['x'], layers: [{ layerId: `f${j}`, table: `f${j}`, chartKind: 'bar', channels: ['x'], initial: { x: 'label' } }] });
  }
  return {
    meta: { title: 'replay (bench)' },
    data,
    actors,
    encodings,
    ...(relations > 0 ? { relations: Array.from({ length: relations }, (_, j) => ({ from: { table: 'src', column: `k${j}` }, to: { table: `f${j}`, column: 'code' } })) } : {}),
    defaultTable: 'src',
  } as DashboardDef;
}

/** The build options an engine needs (`bench/via` · `optionsFor`). */
async function optionsFor(engine: BenchEngine): Promise<BuildDashboardOptions> {
  if (engine === 'memory') return {};
  const connection = await duckdbConnection()();
  if (!canLoad(connection)) throw new Error('the shipped opener answered a connection that cannot land a table');
  return { openSqlConnection: async () => connection };
}

interface Arm {
  readonly engine: BenchEngine;
  readonly rows: number;
  readonly relations: number;
  readonly selections: number;
  /** Every pick a different row (`id`), so no two landings ask the same question; otherwise a category, which repeats past 100. */
  readonly distinct?: boolean;
}
interface Live {
  readonly engine: BenchEngine;
  readonly rows: number;
  readonly relations: number;
  readonly selections: number;
  readonly distinct: boolean;
  /** The S live dispatches that recorded the log, one sample, ms. */
  readonly recordMs: number;
}
interface Failure {
  readonly arm: string;
  readonly cause: string;
}
const live: Live[] = [];
const failures: Failure[] = [];
const causeOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The grid. Memory: the S × R grid at 30,000, and the N sweep at R = 5. Wasm: the S sweep at 30,000, R = 5, and one 300,000 point. */
function arms(): Arm[] {
  const out: Arm[] = [];
  for (const relations of [5, 1]) for (const selections of [30, 100, 300, 1_000]) out.push({ engine: 'memory', rows: 30_000, relations, selections });
  for (const selections of [300, 1_000]) out.push({ engine: 'memory', rows: 30_000, relations: 5, selections, distinct: true });
  for (const rows of [3_000, 300_000]) for (const selections of [30, 300, 1_000]) out.push({ engine: 'memory', rows, relations: 5, selections });
  for (const selections of [30, 100, 300]) out.push({ engine: 'wasm', rows: 30_000, relations: 5, selections });
  out.push({ engine: 'wasm', rows: 300_000, relations: 5, selections: 300 });
  const only = process.env.REPLAY_ONLY; // e.g. "memory:30000:5:300" — one arm, for a profile
  if (process.env.REPLAY_RECORD !== undefined) return []; // the recording alone, below
  return only === undefined ? out : out.filter((a) => `${a.engine}:${a.rows}:${a.relations}:${a.selections}${a.distinct ? ':distinct' : ''}` === only);
}

const clock = await harness.timed({ engine: 'memory', arm: 'control: 40 ms block', size: '—', rows: 0, reps: 3, warmup: 0 }, () => spin(40));
say(`control: the clock read a deliberate 40 ms block as ${clock.median.toFixed(1)} ms (median)`);

const rowsBySize = new Map<number, Row[]>();
const connections = new Map<BenchEngine, BuildDashboardOptions>();
for (const arm of arms()) {
  const rows = rowsBySize.get(arm.rows) ?? sourceRows(arm.rows);
  rowsBySize.set(arm.rows, rows);
  const size = `${arm.rows.toLocaleString('en-US')} rows`;
  for (const relations of [arm.relations, 0]) {
    const label = `replay, ${relations === 0 ? 'no relation (control)' : `${relations} relation${relations === 1 ? '' : 's'}`}, ${arm.selections.toLocaleString('en-US')} ${arm.distinct ? 'distinct picks' : 'selections'}`;
    try {
      if (!connections.has(arm.engine)) connections.set(arm.engine, await optionsFor(arm.engine));
      const dash = buildDashboard(deskDef(rows, arm.engine, relations), connections.get(arm.engine)!);
      // record the log: S live picks on the source view, each a category
      const walked = dash.createSession();
      const t0 = performance.now();
      for (let i = 0; i < arm.selections; i++) {
        const r = await walked.dispatch(arm.distinct ? { verb: 'select', viewId: SOURCE, field: 'id', value: `r${i}`, cause } : { verb: 'select', viewId: SOURCE, field: 'cat', value: `c${(i * 7) % CATEGORIES}`, cause });
        if (!r.ok) throw new Error(JSON.stringify(r.rejection));
      }
      const recordMs = performance.now() - t0;
      if (relations > 0) live.push({ engine: arm.engine, rows: arm.rows, relations, selections: arm.selections, distinct: arm.distinct === true, recordMs });
      say(`  live: ${arm.selections} dispatches recorded in ${recordMs.toFixed(1)} ms (${label})`);
      const log = serializeLog(walked.log.records);
      // the fresh sessions, made before the clock: a replay refuses a session that holds commits
      const fresh = Array.from({ length: repsOf(arm) + WARMUP }, () => dash.createSession());
      await harness.timed({ engine: arm.engine, arm: label, size, rows: arm.rows, reps: repsOf(arm), note: `${relations}:${arm.selections}` }, async () => {
        const r = await fresh.shift()!.replay(log);
        if (!r.ok) throw new Error(`replay refused: ${JSON.stringify(r)}`);
        if (r.landed !== arm.selections) throw new Error(`replay landed ${r.landed} of ${arm.selections}`);
      });
    } catch (error) {
      failures.push({ arm: `${arm.engine} · ${size} · ${label}`, cause: causeOf(error) });
      say(`${arm.engine} · ${size} · ${label}: FAILED — ${causeOf(error)}`);
    }
  }
}
// THE RECORDING ALONE, repeated: REPLAY_RECORD="rows:relations:selections:reps" times S live picks on a fresh
// session per repetition (memory engine), so one slow recording can be told from a slow machine moment
if (process.env.REPLAY_RECORD !== undefined) {
  const [rows, relations, selections, reps] = process.env.REPLAY_RECORD.split(':').map(Number) as [number, number, number, number];
  const dash = buildDashboard(deskDef(sourceRows(rows), 'memory', relations), {});
  const label = `record, ${relations} relations, ${selections.toLocaleString('en-US')} live picks`;
  await harness.timed({ engine: 'memory', arm: label, size: `${rows.toLocaleString('en-US')} rows`, rows, reps, warmup: 0, note: `${relations}:${selections}` }, async () => {
    const s = dash.createSession();
    for (let i = 0; i < selections; i++) {
      const r = await s.dispatch({ verb: 'select', viewId: SOURCE, field: 'cat', value: `c${(i * 7) % CATEGORIES}`, cause });
      if (!r.ok) throw new Error(JSON.stringify(r.rejection));
    }
  });
}
for (const options of connections.values()) await (options.openSqlConnection === undefined ? undefined : (await options.openSqlConnection()).close?.());

const out: { readonly node: string; readonly measures: readonly Measure[]; readonly live: readonly Live[]; readonly failures: readonly Failure[] } = {
  node: process.version,
  measures: harness.results,
  live,
  failures,
};
process.stdout.write(JSON.stringify(out));
