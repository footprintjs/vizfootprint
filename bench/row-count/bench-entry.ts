/**
 * ROW-COUNT BENCH — WHAT `views[].rowCount` ADDS TO AN OVERVIEW READ.
 *
 * `overview()` counts the rows each chart a filter reaches keeps
 * (`src/session/rowCount.ts`): one count per reached chart, because
 * `DataProvider` has no batch count, kept for one position. Two questions:
 *
 *   (a) the FIRST read at a new position — a brush, then the overview, the
 *       read an agent makes after a gesture — with every target reached by a
 *       `filter` edge (N counts) against the same graph with `highlight`
 *       edges (the same clauses reach, no filter, no count);
 *   (b) a SECOND read at that position, where the counts are kept.
 *
 * One source chart `S` brushed on `units`, N target charts (4, 16, 64), each
 * reached by one edge from `S`; 1,000 and 100,000 rows; the memory engine, the
 * one a session opens by default. The brush alternates between two ranges, so
 * every repetition of (a) stands at a new position. The dispatch is inside (a)
 * on both arms: the difference between the arms is the counts.
 *
 * `bench/step0-wasm`'s one clock (`createHarness`), its 40 ms control read
 * first; the spread is the MAX under 20 samples. Every arm checks what it
 * measured: the filter arm's overview carries N counts, the highlight arm's
 * none, so a fast number is never a missing one.
 */
import { buildDashboard } from '../../src/def/index.js';
import type { DashboardDef } from '../../src/def/index.js';
import type { Cause } from '../../src/cause/index.js';
import type { InteractionSession } from '../../src/session/index.js';
import { mulberry32 } from '../step0/gen.js';
import { createHarness, spin, type Measure } from '../step0-wasm/measure.js';

const say = (line: string): void => void process.stderr.write(`${line}\n`);
const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'bench' };
const reps = (name: string, fallback: number): number => Number(process.env[name] ?? fallback);
const BUDGET: Readonly<Record<number, { reps: number; warmup: number }>> = {
  1_000: { reps: reps('ROW_COUNT_REPS_1K', 20), warmup: 2 },
  100_000: { reps: reps('ROW_COUNT_REPS_100K', 7), warmup: 1 },
};
const harness = createHarness({ reps: 7, warmup: 1 }, say);
const SIZES = [1_000, 100_000] as const;
const TARGETS = [4, 16, 64] as const;
const RANGES: readonly (readonly [number, number])[] = [[10, 60], [20, 70]];

/** `n` rows, seeded: a numeric `units` (0–99) to brush and a `region` to draw. */
function rows(n: number): Record<string, unknown>[] {
  const rnd = mulberry32(11);
  return Array.from({ length: n }, (_, i) => ({ id: `r${i}`, units: Math.floor(rnd() * 100), region: `g${Math.floor(rnd() * 8)}` }));
}

function def(data: Record<string, unknown>[], targets: number, response: 'filter' | 'highlight'): DashboardDef {
  const views = ['S', ...Array.from({ length: targets }, (_, i) => `v${i + 1}`)];
  return {
    meta: { title: `row-count bench · ${targets} ${response}` },
    data: { sales: { rows: data as never, key: 'id' } },
    defaultTable: 'sales',
    actors: Object.fromEntries(views.map((v) => [v, { actor: 'user' }])),
    encodings: views.map((viewId) => ({ viewId, chartKind: 'bar', channels: ['category'], initial: { category: 'region' } })),
    links: views.slice(1).map((target) => ({ source: 'S', kind: 'interval', target, response })),
    linkDefault: 'none',
  } as unknown as DashboardDef;
}

const counted = async (s: InteractionSession): Promise<number> => (await s.overview()).views.filter((v) => v.rowCount !== undefined).length;

say('row-count bench: the memory engine');
const clock = await harness.timed({ engine: 'memory', arm: 'control: 40 ms block', size: '—', rows: 0, reps: 3, warmup: 0 }, () => spin(40));
say(`control: the clock read a deliberate 40 ms block as ${clock.median.toFixed(1)} ms (median)`);

for (const size of SIZES) {
  const data = rows(size);
  const label = size.toLocaleString('en-US');
  for (const targets of TARGETS) {
    for (const response of ['highlight', 'filter'] as const) {
      const s = buildDashboard(def(data, targets, response)).createSession();
      const counts = response === 'filter' ? `${targets} counts` : 'no count';
      let turn = 0;
      await harness.timed({ engine: 'memory', arm: `${targets} charts · brush + first overview (${response}: ${counts})`, size: label, rows: size, ...BUDGET[size] }, async () => {
        turn += 1;
        const r = await s.dispatch({ verb: 'filter', viewId: 'S', field: 'units', range: [...RANGES[turn % 2]!], cause });
        if (!r.ok) throw new Error(JSON.stringify(r));
        await s.overview();
      });
      const want = response === 'filter' ? targets : 0;
      const got = await counted(s);
      if (got !== want) throw new Error(`${response} · ${targets}: the overview carries ${got} counts, not ${want}`);
      await harness.timed({ engine: 'memory', arm: `${targets} charts · overview again, same position (${response})`, size: label, rows: size, ...BUDGET[size] }, () => s.overview());
    }
  }
}

const out: { readonly node: string; readonly measures: readonly Measure[] } = { node: process.version, measures: harness.results };
process.stdout.write(JSON.stringify(out));
