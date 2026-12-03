/**
 * ROW-COUNT BENCH — WHAT `overview({ rowCounts: true })` COSTS, AND WHAT NOT ASKING COSTS.
 *
 * `overview()` works out `views[].rowCount` only when asked
 * (`src/session/rowCount.ts`): one engine count per chart a filter reaches on
 * the first read at a position (`DataProvider` has no batch count), none on a
 * repeat. Three reads per shape, the same dashboard:
 *
 *   (a) WITHOUT the option — a brush, then `overview()`: what every existing
 *       caller (the screen included) pays. Run against main too
 *       (`ROW_COUNT_ARMS=without`), it must match within noise;
 *   (b) WITH the option — a brush, then `overview({ rowCounts: true })`: the
 *       read `viz.whats_here` makes after a gesture;
 *   (c) WITH the option again at the same position, where the counts are kept.
 *
 * One source chart `S` brushed on `units`, N target charts (4, 8, 16, 64),
 * each reached by a `filter` edge from `S`; 1,000 and 100,000 rows; the memory
 * engine (the def's own rows, so counts are kept per position). The brush
 * alternates between two ranges, so every repetition of (a) and (b) stands at
 * a new position. `bench/step0-wasm`'s one clock (`createHarness`), its 40 ms
 * control read first; the spread is the MAX under 20 samples. The (b) arm
 * checks that the overview carries N counts, so a fast number is never a
 * missing one.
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
const TARGETS = [4, 8, 16, 64] as const;
const ARMS = (process.env['ROW_COUNT_ARMS'] ?? 'without,with').split(',');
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

const counted = async (s: InteractionSession): Promise<number> => (await s.overview({ rowCounts: true } as never)).views.filter((v) => (v as { rowCount?: number }).rowCount !== undefined).length;

say('row-count bench: the memory engine');
const clock = await harness.timed({ engine: 'memory', arm: 'control: 40 ms block', size: '—', rows: 0, reps: 3, warmup: 0 }, () => spin(40));
say(`control: the clock read a deliberate 40 ms block as ${clock.median.toFixed(1)} ms (median)`);

for (const size of SIZES) {
  const data = rows(size);
  const label = size.toLocaleString('en-US');
  for (const targets of TARGETS) {
    const s = buildDashboard(def(data, targets, 'filter')).createSession();
    let turn = 0;
    const brush = async (): Promise<void> => {
      turn += 1;
      const r = await s.dispatch({ verb: 'filter', viewId: 'S', field: 'units', range: [...RANGES[turn % 2]!], cause });
      if (!r.ok) throw new Error(JSON.stringify(r));
    };
    if (ARMS.includes('without')) {
      await harness.timed({ engine: 'memory', arm: `${targets} charts · brush + overview(), without the option`, size: label, rows: size, ...BUDGET[size] }, async () => {
        await brush();
        await s.overview();
      });
    }
    if (ARMS.includes('with')) {
      await harness.timed({ engine: 'memory', arm: `${targets} charts · brush + overview({ rowCounts: true })`, size: label, rows: size, ...BUDGET[size] }, async () => {
        await brush();
        await s.overview({ rowCounts: true } as never);
      });
      const got = await counted(s);
      if (got !== targets) throw new Error(`${targets}: the overview carries ${got} counts, not ${targets}`);
      await harness.timed({ engine: 'memory', arm: `${targets} charts · overview({ rowCounts: true }) again, same position`, size: label, rows: size, ...BUDGET[size] }, () => s.overview({ rowCounts: true } as never));
    }
  }
}

const out: { readonly node: string; readonly measures: readonly Measure[] } = { node: process.version, measures: harness.results };
process.stdout.write(JSON.stringify(out));
