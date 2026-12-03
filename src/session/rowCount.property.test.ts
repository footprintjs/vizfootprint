/**
 * PROPERTY: over generated link graphs, clauses and positions, `rowCount` is
 * present exactly where a filter reaches the chart, and where it is present it
 * equals an independent count.
 *
 * Seeded (a failing seed runs again by its number). Each seed declares a
 * random set of edges between four charts (every response, both kinds, every
 * `onClear`; cycles happen), then acts at random: a brush on `units`, a pick
 * on `region`, a clear, or a `link` edit. At the end it seeks to random
 * commits of the lineage and reads the overview at each.
 *
 * The ORACLE shares no code with the session: it folds the acts up to the
 * commit itself (the live clause per chart, the last clause of a cleared one,
 * the edges with the edits laid over), finds the filter edges into each chart
 * from another chart's live clause or from a cleared one a `leave` or
 * `excludeAll` edge holds, and filters the rows in plain JavaScript (an
 * `excludeAll` edge keeps nothing). The served count is also held to the
 * chart's own window count.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import { REGIONS, SALES, person, type SaleRow } from './rowCount.fixture.js';
import type { DispatchAction } from './index.js';

const VIEWS = ['A', 'B', 'C', 'D'] as const;
const RESPONSES = ['filter', 'highlight', 'navigate', 'mirror', 'none'] as const;
const ON_CLEAR = ['showAll', 'leave', 'excludeAll'] as const;
type Kind = 'point' | 'interval';
type Clause = { readonly kind: 'point'; readonly region: string } | { readonly kind: 'interval'; readonly lo: number; readonly hi: number };
interface Edge { readonly response: (typeof RESPONSES)[number]; readonly onClear: (typeof ON_CLEAR)[number] }
interface State {
  readonly live: ReadonlyMap<string, Clause>;
  readonly cleared: ReadonlyMap<string, Clause>;
  readonly edges: ReadonlyMap<string, Edge>;
}
const edgeKey = (source: string, kind: Kind, target: string): string => `${source}|${kind}|${target}`;
const keeps = (clause: Clause) => (row: SaleRow): boolean => (clause.kind === 'point' ? row.region === clause.region : row.units >= clause.lo && row.units <= clause.hi);

/** The oracle: present exactly where a filter reaches; the count by the test's own filter. */
function expected(state: State): Record<string, number> {
  const out: Record<string, number> = {};
  for (const target of VIEWS) {
    const kept: ((row: SaleRow) => boolean)[] = [];
    let reached = false;
    for (const source of VIEWS) {
      if (source === target) continue;
      const live = state.live.get(source);
      const cleared = state.cleared.get(source);
      const clause = live ?? cleared;
      if (clause === undefined) continue;
      const edge = state.edges.get(edgeKey(source, clause.kind, target));
      if (edge === undefined || edge.response !== 'filter') continue;
      if (live === undefined && edge.onClear === 'showAll') continue;
      reached = true;
      kept.push(live === undefined && edge.onClear === 'excludeAll' ? () => false : keeps(clause));
    }
    if (reached) out[target] = SALES.filter((row) => kept.every((k) => k(row))).length;
  }
  return out;
}

/** mulberry32: a small seeded generator. */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe('rowCount is present exactly where a filter reaches, and equals an independent count there', () => {
  it.each(SEEDS)('seed %i', async (seed) => {
    const pick = seeded(seed);
    const edges = new Map<string, Edge>();
    const links: Record<string, unknown>[] = [];
    for (const source of VIEWS) {
      for (const target of VIEWS) {
        if (source === target) continue;
        for (const kind of ['point', 'interval'] as const) {
          if (pick(3) === 0) continue; // some pairs have no edge at all
          const edge: Edge = { response: RESPONSES[pick(RESPONSES.length)]!, onClear: ON_CLEAR[pick(ON_CLEAR.length)]! };
          edges.set(edgeKey(source, kind, target), edge);
          links.push({ source, kind, target, response: edge.response, onClear: edge.onClear });
        }
      }
    }
    const def = {
      meta: { title: `seed ${seed}` },
      data: { sales: { rows: SALES, key: 'id' } },
      defaultTable: 'sales',
      actors: Object.fromEntries(VIEWS.map((v) => [v, { actor: 'user' }])),
      encodings: VIEWS.map((viewId) => ({ viewId, chartKind: 'bar', channels: ['category'], initial: { category: 'region' } })),
      links,
      linkDefault: 'none',
    } as unknown as DashboardDef;
    const s = buildDashboard(def).createSession();
    const stateAt = new Map<string, State>();
    let live = new Map<string, Clause>();
    let cleared = new Map<string, Clause>();
    let now = new Map(edges);
    for (let step = 0; step < 10; step++) {
      const view = VIEWS[pick(VIEWS.length)]!;
      const roll = pick(4);
      let action: DispatchAction;
      if (roll === 0) {
        const lo = 5 * pick(12);
        const clause: Clause = { kind: 'interval', lo, hi: lo + 5 * pick(8) };
        action = { verb: 'filter', viewId: view, field: 'units', range: [clause.lo, clause.hi], cause: person() };
        live = new Map(live).set(view, clause);
        cleared = new Map(cleared);
        cleared.delete(view);
      } else if (roll === 1) {
        const clause: Clause = { kind: 'point', region: REGIONS[pick(REGIONS.length)]! };
        action = { verb: 'select', viewId: view, field: 'region', value: clause.region, cause: person() };
        live = new Map(live).set(view, clause);
        cleared = new Map(cleared);
        cleared.delete(view);
      } else if (roll === 2) {
        const was = live.get(view);
        if (was === undefined) continue; // nothing to clear here
        action = { verb: 'select', viewId: view, field: 'region', value: null, cause: person() };
        live = new Map(live);
        live.delete(view);
        cleared = new Map(cleared).set(view, was);
      } else {
        const target = VIEWS.filter((v) => v !== view)[pick(VIEWS.length - 1)]!;
        const kind = (['point', 'interval'] as const)[pick(2)]!;
        const edge: Edge = { response: RESPONSES[pick(RESPONSES.length)]!, onClear: ON_CLEAR[pick(ON_CLEAR.length)]! };
        action = { verb: 'link', source: view, kind, target, response: edge.response, onClear: edge.onClear, cause: person() };
        now = new Map(now).set(edgeKey(view, kind, target), edge);
      }
      const r = await s.dispatch(action);
      expect(r.ok, `seed ${seed} step ${step}: ${JSON.stringify(r)}`).toBe(true);
      stateAt.set(s.cursor()!, { live, cleared, edges: now });
    }
    const lineage = [...stateAt.keys()];
    const positions = [lineage.at(-1)!, ...Array.from({ length: 3 }, () => lineage[pick(lineage.length)]!)];
    for (const at of positions) {
      s.seek(at);
      const served: Record<string, number> = {};
      for (const v of (await s.overview({ rowCounts: true })).views) if (v.rowCount !== undefined) served[v.viewId] = v.rowCount;
      expect(served, `seed ${seed} at ${at}`).toEqual(expected(stateAt.get(at)!));
      for (const [viewId, n] of Object.entries(served)) {
        const q = await s.viewQuery({ viewId });
        expect(q.ok && q.count, `seed ${seed} at ${at}, window of ${viewId}`).toBe(n);
      }
    }
  });
});
