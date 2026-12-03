/**
 * THE PROPERTY, OVER TWO TABLES JOINED BY A RELATION: generated sessions over
 * `planets` (the default table; the charts `list` and `mass`) and
 * `references` (a layer of `by_year`), where a brush on the years travels the
 * relation into the planets. Moves: a years brush, a mass brush, seeks (so
 * acts from the past start branches), and refreshes of EITHER table — a
 * replacement, the same rows under the same version, or an earlier reading
 * brought back whole. At every commit, live and after a replay of the log:
 *
 *   - the counts are the ORACLE's: the test's own filter, the years brush
 *     travelled by hand (`radius_ref` in the refs whose year is in range);
 *   - a count is judged only where every table it reads holds the version the
 *     commit stamped: `planets` always, `references` wherever the years brush
 *     is in force. Elsewhere it is absent (`selectedRowCount` `null` when
 *     `planets` moved), and `time.notJudged` and the window list each such
 *     table with `data-replaced`;
 *   - the live session and the replayed one serve the same, byte for byte.
 *
 * A version names its rows (a reading brought back carries its own), so the
 * rows a commit saw are today's wherever its versions are today's: every
 * number served is computed over today's rows.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboardAsync, layerAddress } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { person } from './rowCount.fixture.js';
import type { InteractionSession } from './index.js';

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

type Planet = { readonly pl_name: string; readonly radius_ref: string | null; readonly mass: number };
type Ref = { readonly ref: string; readonly year: number };
type Reading<T> = { readonly rows: readonly T[]; readonly version: string };
type Held = { readonly years?: readonly [number, number]; readonly mass?: readonly [number, number] };
type Made = Held & { readonly planets: string; readonly references: string };

const KEYS = ['ref-A', 'ref-B', 'ref-C', 'ref-D', 'ref-E'];
const YEARS = layerAddress('by_year', 'references');
const DEF = {
  meta: { title: 'two tables' },
  data: { planets: { source: { format: 'rows', via: 'http', at: 'https://x.test/p' }, key: 'pl_name' }, references: { source: { format: 'rows', via: 'http', at: 'https://x.test/r' }, key: 'ref' } },
  actors: { list: { actor: 'user' }, by_year: { actor: 'user' }, mass: { actor: 'user' } },
  encodings: [
    { viewId: 'list', chartKind: 'bar', channels: ['x'], initial: { x: 'mass' } },
    { viewId: 'mass', chartKind: 'bar', channels: ['x'], initial: { x: 'mass' } },
    { viewId: 'by_year', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'references', table: 'references', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'year' } }] },
  ],
  relations: [{ from: { table: 'planets', column: 'radius_ref' }, to: { table: 'references', column: 'ref' } }],
  defaultTable: 'planets',
} as unknown as DashboardDef;

interface Read {
  readonly selectedRowCount: number | null;
  readonly notJudged?: unknown;
  readonly rowCounts: Readonly<Record<string, number>>;
  readonly list: unknown;
}
async function read(s: InteractionSession): Promise<Read> {
  const o = await s.overview({ rowCounts: true });
  const q = await s.viewQuery({ viewId: 'list' });
  return {
    selectedRowCount: o.selectedRowCount,
    ...(o.time.notJudged !== undefined ? { notJudged: o.time.notJudged } : {}),
    rowCounts: Object.fromEntries(o.views.filter((v) => v.rowCount !== undefined).map((v) => [v.viewId, v.rowCount!])),
    list: q.ok ? { count: q.count, ...(q.notJudged !== undefined ? { notJudged: q.notJudged } : {}) } : q.reason,
  };
}

/** THE ORACLE at one commit, over today's rows; `unread` = the tables whose version moved since the commit (none at the head). */
function expected(held: Held, planets: readonly Planet[], refs: readonly Ref[], unread: ReadonlySet<string>): Read {
  const inMass = (p: Planet) => held.mass === undefined || (p.mass >= held.mass[0] && p.mass <= held.mass[1]);
  const reached = new Set(refs.filter((r) => held.years !== undefined && r.year >= held.years[0] && r.year <= held.years[1]).map((r) => r.ref));
  const inYears = (p: Planet) => held.years === undefined || (p.radius_ref !== null && reached.has(p.radius_ref));
  const read = ['planets', ...(held.years !== undefined ? ['references'] : [])];
  const missing = read.filter((t) => unread.has(t)).map((table) => ({ table, reason: 'data-replaced' }));
  const judged = missing.length === 0;
  const rowCounts: Record<string, number> = {};
  if (judged && (held.mass !== undefined || held.years !== undefined)) rowCounts['list'] = planets.filter((p) => inMass(p) && inYears(p)).length;
  if (judged && held.years !== undefined) rowCounts['mass'] = planets.filter(inYears).length; // its own brush is not its own filter
  return {
    selectedRowCount: unread.has('planets') ? null : planets.filter(inMass).length, // the layer's brush does not reach the default table's count
    ...(missing.length > 0 ? { notJudged: missing } : {}),
    rowCounts,
    list: { count: planets.filter((p) => inMass(p) && inYears(p)).length, ...(missing.length > 0 ? { notJudged: missing } : {}) },
  };
}

const Tally = () => ({ positions: 0, planetsMoved: 0, referencesMoved: 0, travelledJudged: 0 });

async function runSession(seed: number, tally: ReturnType<typeof Tally>): Promise<void> {
  const g = generator(seed);
  let minted = 1;
  const planetsOf = (): Reading<Planet> => ({ rows: Array.from({ length: g.int(3, 8) }, (_, i) => ({ pl_name: `p${minted}-${i}`, radius_ref: g.pick([...KEYS, null]), mass: g.int(1, 10) })), version: `p${minted}` });
  const refsOf = (): Reading<Ref> => ({ rows: KEYS.filter(() => g.int(0, 4) > 0).map((ref) => ({ ref, year: g.int(2000, 2020) })), version: `r${minted}` });
  const cur = { planets: planetsOf() as Reading<Record<string, unknown>>, references: refsOf() as Reading<Record<string, unknown>> };
  const history = { planets: [cur.planets], references: [cur.references] };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async (_d, ctx) => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => { const now = cur[ctx.table as 'planets' | 'references']; return { rows: now.rows.map((r) => ({ ...r })), version: now.version, retrievedAt: 'now' }; }, close: async () => {} }),
  };
  const dash = await buildDashboardAsync(DEF, { sources: [carrier] });
  const s = dash.createSession();
  const made = new Map<string, Made>();

  for (let step = 0; step < 12; step++) {
    const move = g.pick(['years', 'years', 'mass', 'seek', 'refresh', 'refresh'] as const);
    if (move === 'years' || move === 'mass') {
      const parent = s.cursor();
      const before: Held = parent === null ? {} : made.get(parent)!;
      const range = move === 'years' ? ((lo) => [lo, lo + g.int(0, 12)] as const)(g.int(2000, 2016)) : ((lo) => [lo, lo + g.int(0, 6)] as const)(g.int(1, 8));
      const r = await s.dispatch({ verb: 'filter', viewId: move === 'years' ? YEARS : 'mass', field: move === 'years' ? 'year' : 'mass', range: [...range], cause: person(move) } as never);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      made.set(r.ok ? r.commit!.id : '', { ...before, [move]: range, planets: cur.planets.version, references: cur.references.version });
    } else if (move === 'seek' && made.size > 0) {
      s.seek(g.pick([...made.keys()]));
    } else if (move === 'refresh') {
      const table = g.pick(['planets', 'references'] as const);
      const kind = g.pick(['replace', 'replace', 'same', 'back'] as const);
      minted++;
      if (kind === 'replace') cur[table] = (table === 'planets' ? planetsOf() : refsOf()) as Reading<Record<string, unknown>>;
      else if (kind === 'back') cur[table] = g.pick(history[table]);
      history[table].push(cur[table]);
      await dash.refresh([table]);
    }
  }
  if (made.size === 0) return;

  const fresh = (await buildDashboardAsync(DEF, { sources: [carrier] })).createSession();
  expect((await fresh.replay(JSON.stringify(s.log.records))).ok).toBe(true);
  if (fresh.head !== s.head) expect(fresh.newPathAt(s.head!, 'the-walk-head').ok).toBe(true); // a replay ends on the last lineage it landed

  for (const [id, commit] of made) {
    s.seek(id);
    fresh.seek(id);
    const atHead = id === s.head;
    const unread = new Set(atHead ? [] : (['planets', 'references'] as const).filter((t) => commit[t] !== cur[t].version));
    const live = await read(s);
    expect(live, `seed ${seed} at ${id}${atHead ? ' (head)' : ''}`).toEqual(expected(commit, cur.planets.rows as readonly Planet[], cur.references.rows as readonly Ref[], unread));
    expect(JSON.stringify(await read(fresh)), `seed ${seed} at ${id}, replayed`).toBe(JSON.stringify(live));
    tally.positions++;
    if (unread.has('planets')) tally.planetsMoved++;
    if (unread.has('references') && commit.years !== undefined) tally.referencesMoved++;
    if (!atHead && unread.size === 0 && commit.years !== undefined) tally.travelledJudged++;
  }
}

describe('the property over two related tables: a count is judged only where every table it reads holds its commit\'s version', () => {
  it('generated sessions with brushes on both tables and refreshes of either', async () => {
    const seeds = Number(process.env['PAST_COUNT_SEEDS'] ?? 40);
    const tally = Tally();
    for (let seed = 1; seed <= seeds; seed++) await runSession(seed, tally);
    if (process.env['PAST_COUNT_SEEDS'] !== undefined) process.stderr.write(`relation tally ${JSON.stringify(tally)}\n`);
    expect(tally.planetsMoved).toBeGreaterThan(0);
    expect(tally.referencesMoved).toBeGreaterThan(0); // only the related table moved, and a travelled count reads it
    expect(tally.travelledJudged).toBeGreaterThan(0);
  });
});
