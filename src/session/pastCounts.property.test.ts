/**
 * THE PROPERTY, over generated sessions: picks, brushes, seeks (so acts from
 * the past start branches) and refreshes of every kind — a replacement, the
 * same rows under the same version, the same rows under a new version, an
 * earlier version brought back whole and, on a growing source, rows that
 * arrive. At every commit, live and after a replay of the log:
 *
 *   - wherever a number is served it equals the ORACLE — the test's own filter
 *     over the rows that commit saw when it was made (every landed row at the
 *     head, which is the present);
 *   - wherever the rows now are not those rows (behind the head, another
 *     version now, the source not growing) the three counts are not judged
 *     (`selectedRowCount` null, `rowCount` and `selectedRows` absent),
 *     `time.notJudged` says `data-replaced`, and `viewQuery` serves today's
 *     rows, marked;
 *   - the live session and the replayed one serve the same, byte for byte.
 *
 * The oracle shares no code with the session: it folds the test's own acts
 * per commit and filters the rows it recorded for each.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { keep, linkedDef, person, regionIs, REGIONS, SALES, unitsIn, type SaleRow } from './rowCount.fixture.js';
import type { InteractionSession } from './index.js';
import { allCalculations } from '../calculations/index.js';

/** A small seeded generator (mulberry32), so a failing seed replays. */
function generator(seed: number) {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
  return { int, pick: <T,>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]! };
}

type Held = { readonly pick?: string; readonly brush?: readonly [number, number] };
type Data = { readonly rows: readonly SaleRow[]; readonly version: string };
/** What the oracle knows of a commit: the selections in force there, and the data it was made over. */
type Made = Held & { readonly data: Data };

interface Read {
  readonly selectedRowCount: number | null;
  readonly selectedRows: readonly (number | undefined)[];
  readonly rowCounts: Readonly<Record<string, number>>;
  readonly notJudged?: unknown;
  readonly windowC: unknown;
}
async function read(s: InteractionSession): Promise<Read> {
  const o = await s.overview({ rowCounts: true });
  const rowCounts: Record<string, number> = {};
  for (const v of o.views) if (v.rowCount !== undefined) rowCounts[v.viewId] = v.rowCount;
  const q = await s.viewQuery({ viewId: 'C' });
  return {
    selectedRowCount: o.selectedRowCount,
    selectedRows: o.analyses.map((a) => a.selectedRows),
    rowCounts,
    ...(o.time.notJudged !== undefined ? { notJudged: o.time.notJudged } : {}),
    windowC: q.ok ? { count: q.count, ids: q.rows.map((r) => r['id']), ...(q.notJudged !== undefined ? { notJudged: q.notJudged } : {}) } : q.reason,
  };
}

/** THE ORACLE at one commit: served over `rows` (the rows that commit saw), or not judged with the window over `today`. */
function expected(held: Held, rows: readonly SaleRow[] | undefined, today: readonly SaleRow[]): Read {
  const byPick = (r: readonly SaleRow[]) => (held.pick === undefined ? r : r.filter(regionIs(held.pick)));
  const window = (r: readonly SaleRow[]) => ({ count: byPick(r).length, ids: byPick(r).map((x) => x.id) });
  if (rows === undefined) {
    return { selectedRowCount: null, selectedRows: [undefined], rowCounts: {}, notJudged: [{ table: 'sales', reason: 'data-replaced' }], windowC: { ...window(today), notJudged: [{ table: 'sales', reason: 'data-replaced' }] } };
  }
  const all = keep(rows, ...(held.pick !== undefined ? [regionIs(held.pick)] : []), ...(held.brush !== undefined ? [unitsIn(...held.brush)] : []));
  const rowCounts: Record<string, number> = {};
  if (held.brush !== undefined) rowCounts['B'] = keep(rows, unitsIn(...held.brush));
  if (held.pick !== undefined) for (const v of ['C', 'D', 'E']) rowCounts[v] = keep(rows, regionIs(held.pick));
  return { selectedRowCount: all, selectedRows: [all], rowCounts, windowC: window(rows) };
}

const Tally = () => ({ positions: 0, notJudged: 0, servedBehind: 0, servedAgain: 0, grownBehind: 0, refreshes: 0 });

async function runSession(seed: number, tally: ReturnType<typeof Tally>): Promise<void> {
  const g = generator(seed);
  const growing = seed % 3 === 0;
  let current: Data = { rows: SALES.slice(0, growing ? 6 : 12), version: 'v1' };
  const history: Data[] = [current];
  let minted = 1;
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
  };
  const def = {
    ...linkedDef(),
    data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', ...(growing ? { arrival: 'growing' } : {}) }, key: 'id' } },
    analyses: { revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: 'sales' } },
  } as unknown as DashboardDef;
  const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] });
  const s = dash.createSession();
  const made = new Map<string, Made>();
  const row = (id: string): SaleRow => ({ id, region: g.pick(REGIONS), units: 5 * g.int(1, 12), price: g.pick([10, 13, 16, 19]) });

  for (let step = 0; step < 12; step++) {
    const move = g.pick(['pick', 'pick', 'brush', 'brush', 'seek', 'refresh', 'refresh'] as const);
    if (move === 'pick' || move === 'brush') {
      const parent = s.cursor();
      const before: Held = parent === null ? {} : made.get(parent)!;
      const pick = g.pick(REGIONS);
      const lo = 5 * g.int(1, 8);
      const brush = [lo, lo + 5 * g.int(1, 6)] as const;
      const r = await s.dispatch(move === 'pick'
        ? { verb: 'select', viewId: 'B', field: 'region', value: pick, cause: person('pick') }
        : { verb: 'filter', viewId: 'A', field: 'units', range: [...brush], cause: person('brush') });
      expect(r.ok).toBe(true);
      const held: Held = move === 'pick' ? { ...(before.brush !== undefined ? { brush: before.brush } : {}), pick } : { ...(before.pick !== undefined ? { pick: before.pick } : {}), brush };
      made.set(r.ok ? r.commit!.id : '', { ...held, data: current });
    } else if (move === 'seek' && made.size > 0) {
      s.seek(g.pick([...made.keys()]));
    } else if (move === 'refresh') {
      const kind = growing ? g.pick(['grow', 'grow', 'same'] as const) : g.pick(['replace', 'same', 'renamed', 'back'] as const);
      if (kind === 'grow') current = { rows: [...current.rows, ...Array.from({ length: g.int(1, 3) }, (_, i) => row(`v${minted + 1}-${i}`))], version: `v${++minted}` };
      else if (kind === 'replace') current = { rows: Array.from({ length: g.int(4, 12) }, (_, i) => row(`v${minted + 1}-${i}`)), version: `v${++minted}` };
      else if (kind === 'renamed') current = { rows: current.rows, version: `v${++minted}` }; // the same rows under a new version
      else if (kind === 'back') current = g.pick(history); // an earlier reading, whole: its rows under its own version
      history.push(current);
      await dash.refresh(['sales']);
      tally.refreshes++;
    }
  }
  if (made.size === 0) return;

  // the exported log, replayed into a fresh dashboard over the same rows, stood on the walk's head (a replay ends on the
  // last lineage it landed; the head is the present, so both must stand on the same one)
  const fresh = (await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] })).createSession();
  expect((await fresh.replay(JSON.stringify(s.log.records))).ok).toBe(true);
  if (fresh.head !== s.head) expect(fresh.newPathAt(s.head!, 'the-walk-head').ok).toBe(true);

  for (const [id, commit] of made) {
    s.seek(id);
    fresh.seek(id);
    const atHead = id === s.head;
    const same = commit.data.version === current.version;
    // the rows that commit saw, where the session can still read them: the present at the head; its own version
    // behind it; on a growing source, the prefix it stamped (rows only append, so that prefix IS what it saw)
    const rows = atHead ? current.rows : same ? commit.data.rows : growing ? current.rows.slice(0, commit.data.rows.length) : undefined;
    const live = await read(s);
    expect(live, `seed ${seed} at ${id}${atHead ? ' (head)' : ''}`).toEqual(expected(commit, rows, current.rows));
    expect(JSON.stringify(await read(fresh)), `seed ${seed} at ${id}, replayed`).toBe(JSON.stringify(live));
    tally.positions++;
    if (rows === undefined) tally.notJudged++;
    else if (!atHead) {
      tally.servedBehind++;
      if (same && history.indexOf(commit.data) < history.lastIndexOf(current) && history.slice(history.indexOf(commit.data) + 1).some((d) => d.version !== current.version)) tally.servedAgain++;
      if (growing && !same) tally.grownBehind++;
    }
  }
}

describe('the property: a served count is the oracle\'s, a replaced position is not judged, live equals replay', () => {
  it('generated sessions with refreshes of every kind, one in three over a growing source', async () => {
    const seeds = Number(process.env['PAST_COUNT_SEEDS'] ?? 60);
    const tally = Tally();
    for (let seed = 1; seed <= seeds; seed++) await runSession(seed, tally);
    if (process.env['PAST_COUNT_SEEDS'] !== undefined) process.stderr.write(`past counts tally ${JSON.stringify(tally)}\n`);
    // the generator reached every corner it names
    expect(tally.notJudged).toBeGreaterThan(0);
    expect(tally.servedBehind).toBeGreaterThan(0);
    expect(tally.servedAgain).toBeGreaterThan(0); // replaced, then that version brought back: read again
    expect(tally.grownBehind).toBeGreaterThan(0);
  });
});
