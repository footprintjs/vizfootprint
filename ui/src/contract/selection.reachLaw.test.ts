/**
 * ONE LAW, TWO DOORS: which charts a selection reaches, and with which response.
 *
 * The session derives what reaches a view in `src/session/clausesReaching.ts` ·
 * `clausesReaching`; the screen derives it again in `./selection.ts` ·
 * `selectionForView`. Both are pure functions of the link graph at the cursor and
 * the folded clauses. This file holds them to one answer over generated cases:
 * link graphs under both defaults, declared edges of every response (`none`
 * included), cycles (two views linked both ways are generated as often as one
 * way), edits laid over the graph (`applyLinkOverrides`), relations that put a
 * `via` on an edge, field mappings, clauses of every kind, and cleared sources
 * under every `onClear`.
 *
 * The generator is seeded (`mulberry32`), so a failure names its seed and is
 * reproduced by running that seed alone.
 */
import { describe, expect, it } from 'vitest';
import { selectionForView } from './selection.js';
import type { ClearedSelectionView, LinkGraphView, SelectionView } from '../adapter/types.js';
import { clausesReaching, type ClearedSelection } from '../../../src/session/clausesReaching.js';
import { selectionInfoOf } from '../../../src/session/wire.js';
import type { TravelledClause } from '../../../src/session/types.js';
import { applyLinkOverrides, materializeLinks } from '../../../src/links/index.js';
import type { LinkDecl, LinkGraph, LinkView, TableReach } from '../../../src/links/index.js';
import type { PredicateClause } from '../../../src/data/index.js';

// ── a seeded generator ─────────────────────────────────────────────────────────

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Gen {
  readonly int: (lo: number, hi: number) => number;
  readonly pick: <T>(list: readonly T[]) => T;
  readonly chance: (p: number) => boolean;
}
const genOf = (seed: number): Gen => {
  const next = mulberry32(seed);
  const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
  return { int, pick: (list) => list[int(0, list.length - 1)]!, chance: (p) => next() < p };
};

const KINDS = ['point', 'interval', 'cell', 'match', 'neighbourhood'] as const;
const RESPONSES = ['filter', 'highlight', 'navigate', 'mirror', 'none'] as const;
const ON_CLEAR = [undefined, 'leave', 'showAll', 'excludeAll'] as const;
const FIELDS = ['region', 'units', 'price', 'k'] as const;
// view ids a caller may write: plain words, and words that are names on every object
const IDS = ['a', 'b', 'c', 'd', 'e', '__proto__', 'constructor', 'x y'] as const;

function clauseOf(g: Gen, kind: (typeof KINDS)[number]): PredicateClause {
  switch (kind) {
    case 'point':
      return { kind, field: g.pick(FIELDS), value: g.pick(['North', 4, null]) };
    case 'interval':
      return { kind, field: g.pick(FIELDS), value: g.chance(0.1) ? null : [g.int(0, 10), g.int(10, 40)] };
    case 'match':
      return { kind, field: g.pick(FIELDS), values: g.chance(0.2) ? [] : ['North', 'South'].slice(0, g.int(1, 2)), ...(g.chance(0.3) ? { exclude: true } : {}) };
    case 'cell':
      return { kind, fields: ['region', 'units'], value: g.chance(0.1) ? null : ['North', [g.int(0, 10), g.int(10, 40)]] };
    case 'neighbourhood':
      return { kind, fields: ['src', 'dst'], ids: ['n1', 'n2'].slice(0, g.int(0, 2)) };
  }
}

/** One generated case: a graph the session would hold, and the clauses its fold holds. */
interface Case {
  readonly views: readonly string[];
  readonly graph: LinkGraph;
  readonly live: ReadonlyMap<string, PredicateClause>;
  readonly cleared: ReadonlyMap<string, ClearedSelection>;
  readonly travelled: ReadonlyMap<string, Readonly<Record<string, TravelledClause>>>;
}

function caseOf(seed: number): Case {
  const g = genOf(seed);
  const views = IDS.slice(0, g.int(2, 5));
  const withRelation = g.chance(0.4);
  // two tables joined by one declared relation: every edge between them carries `via`
  const reach: TableReach | undefined = withRelation ? { relations: [{ from: { table: 't0', column: 'k' }, to: { table: 't1', column: 'k' } }], columns: { t0: ['k', 'region', 'units'], t1: ['k', 'price'] } } : undefined;
  const linkViews: LinkView[] = views.map((viewId) => {
    const voice = KINDS.filter(() => g.chance(0.7));
    return { viewId, voice: voice.length > 0 ? voice : ['point'], ...(withRelation ? { table: g.pick(['t0', 't1']) } : {}) };
  });
  const edge = (): LinkDecl | undefined => {
    const source = g.pick(linkViews);
    const target = g.pick(linkViews.filter((v) => v.viewId !== source.viewId));
    const onClear = g.pick(ON_CLEAR);
    return {
      source: source.viewId,
      kind: g.pick(source.voice.filter((k) => k !== 'encoding')),
      target: target.viewId,
      response: g.pick(RESPONSES),
      ...(onClear !== undefined ? { onClear } : {}),
      ...(g.chance(0.2) ? { mapping: [{ from: g.pick(FIELDS), to: g.pick(['zone', 'k', 'region']) }] } : {}),
    } as LinkDecl;
  };
  const declared = new Map<string, LinkDecl>();
  const add = (d: LinkDecl | undefined): void => {
    if (d !== undefined) declared.set(`${d.source}|${d.kind}|${d.target}`, d); // the declaration door refuses a repeat
  };
  for (let i = g.int(0, 6); i > 0; i--) {
    const d = edge();
    add(d);
    // a cycle: the same pair linked back
    if (d !== undefined && g.chance(0.4)) {
      const back = linkViews.find((v) => v.viewId === d.target)!;
      add({ ...d, source: d.target, target: d.source, kind: g.pick(back.voice) as LinkDecl['kind'], response: g.pick(RESPONSES) });
    }
  }
  let graph = materializeLinks(linkViews, [...declared.values()], g.chance(0.6) ? 'crossfilter' : 'none', reach);
  // run-time edits (`link` commits), laid over the materialized graph by edge id
  if (g.chance(0.5)) {
    const overrides = new Map<string, LinkDecl>();
    for (let i = g.int(1, 3); i > 0; i--) {
      const d = edge();
      if (d !== undefined) overrides.set(`${d.source}:${d.kind}→${d.target}`, d);
    }
    graph = applyLinkOverrides(graph, overrides, reach?.relations);
  }
  const live = new Map<string, PredicateClause>();
  const cleared = new Map<string, ClearedSelection>();
  for (const v of linkViews) {
    const roll = g.int(0, 2);
    const kind = g.chance(0.85) ? g.pick(v.voice.filter((k) => k !== 'encoding')) : g.pick(KINDS);
    const clause = clauseOf(g, kind as (typeof KINDS)[number]);
    if (roll === 1) live.set(v.viewId, clause);
    if (roll === 2) cleared.set(v.viewId, { clause, clearedBy: `c-${v.viewId}`, landedBy: `l-${v.viewId}` });
  }
  // what a pick became across the relation, as the session would have folded it
  const travelled = new Map<string, Record<string, TravelledClause>>();
  if (withRelation) {
    for (const from of [...live.keys(), ...cleared.keys()]) {
      if (!g.chance(0.6)) continue;
      const sets: Record<string, TravelledClause> = Object.create(null) as Record<string, TravelledClause>;
      for (const to of views) if (to !== from && g.chance(0.5)) sets[to] = { clause: { kind: 'match', field: 'k', values: ['k1'] }, via: { path: reach!.relations, rows: 1 } };
      travelled.set(from, sets);
    }
  }
  return { views, graph, live, cleared, travelled };
}

// ── the two derivations, each asked through its own door ───────────────────────

type Reached = Record<string, string>;

function bySession(c: Case, consumer: string): Reached {
  const out: Reached = Object.create(null) as Reached;
  for (const r of clausesReaching({ viewId: consumer, graph: c.graph, live: c.live, cleared: c.cleared, travelled: c.travelled })) out[r.from] = String(r.response);
  return out;
}

/** The screen reads the wire: the clauses as `selectionInfoOf` serves them, the graph as JSON. */
function byScreen(c: Case, consumer: string): Reached {
  const wire = (from: string, clause: PredicateClause): SelectionView => {
    const sets = c.travelled.get(from);
    return { ...(selectionInfoOf(from, clause) as SelectionView), ...(sets !== undefined ? { travelled: JSON.parse(JSON.stringify(sets)) as SelectionView['travelled'] } : {}) };
  };
  const selections = [...c.live].map(([from, clause]) => wire(from, clause));
  const cleared: ClearedSelectionView[] = [...c.cleared].map(([from, rec]) => ({ ...wire(from, rec.clause), clearedBy: rec.clearedBy }));
  const links = JSON.parse(JSON.stringify(c.graph)) as LinkGraphView;
  const out: Reached = Object.create(null) as Reached;
  for (const [from, clause] of selectionForView(selections, consumer, 'intersect', links, cleared).clauses) if (from !== consumer) out[from] = String(clause.response);
  return out;
}

const entries = (r: Reached): [string, string][] => Object.keys(r).sort().map((k) => [k, r[k]!]);

// ── the property ──────────────────────────────────────────────────────────────

const SEEDS = 3000;

describe('the session and the screen reach the same views with the same response', () => {
  it(`over ${String(SEEDS)} generated graphs, clause sets and onClear policies`, () => {
    const seen = { reached: 0, held: 0, none: 0, travelled: 0, cycles: 0 };
    for (let seed = 1; seed <= SEEDS; seed++) {
      const c = caseOf(seed);
      if (c.graph.edges.some((e) => e.response === 'none')) seen.none++;
      if (c.graph.edges.some((e) => c.graph.edges.some((f) => f.source === e.target && f.target === e.source))) seen.cycles++;
      for (const consumer of c.views) {
        const session = entries(bySession(c, consumer));
        const screen = entries(byScreen(c, consumer));
        if (JSON.stringify(session) !== JSON.stringify(screen)) {
          throw new Error(`seed ${String(seed)}, consumer ${JSON.stringify(consumer)}: the session says ${JSON.stringify(session)}, the screen says ${JSON.stringify(screen)}\ngraph: ${JSON.stringify(c.graph.edges)}\nlive: ${JSON.stringify([...c.live])}\ncleared: ${JSON.stringify([...c.cleared])}`);
        }
        seen.reached += session.length;
        for (const [from] of session) {
          if (c.cleared.has(from)) seen.held++;
          if (c.travelled.get(from)?.[consumer] !== undefined) seen.travelled++;
        }
      }
    }
    // the generator reached every corner the law has (a property that never met a held clause proves nothing about one)
    expect(seen.reached).toBeGreaterThan(1000);
    expect(seen.held).toBeGreaterThan(100);
    expect(seen.none).toBeGreaterThan(100);
    expect(seen.travelled).toBeGreaterThan(50);
    expect(seen.cycles).toBeGreaterThan(100);
  });
});

// ── the same law on the real path: a session, its acts, the person's store ─────

const ROWS = [
  { id: 'a', region: 'North', units: 12, price: 4 },
  { id: 'b', region: 'North', units: 30, price: 6 },
  { id: 'c', region: 'South', units: 7, price: 4 },
  { id: 'd', region: 'East', units: 22, price: 6 },
];
const CHART_IDS = ['s', 'b', 'h'] as const;
const userCause = { requestedBy: 'user', computedBy: 'user' } as const;
// a cleared source is the rarer corner, so the real path asks for a kept clause more often than the default does
const KEEPING = ['leave', 'excludeAll', 'leave', 'excludeAll', undefined, 'showAll'] as const;

function dashboardOf(g: Gen): Record<string, unknown> {
  const links: Record<string, unknown>[] = [];
  for (let i = g.int(0, 5); i > 0; i--) {
    const source = g.pick(CHART_IDS);
    const target = g.pick(CHART_IDS.filter((v) => v !== source));
    const onClear = g.pick(KEEPING);
    const kind = g.pick(['point', 'interval', 'cell', 'match'] as const);
    if (links.some((l) => l['source'] === source && l['target'] === target && l['kind'] === kind)) continue;
    links.push({ source, kind, target, response: g.pick(RESPONSES), ...(onClear !== undefined ? { onClear } : {}) });
  }
  return {
    meta: { title: 'reach law' },
    data: { sales: { rows: ROWS, key: 'id' } },
    defaultTable: 'sales',
    actors: { s: { actor: 'user', label: 'Sizes' }, b: { actor: 'user' }, h: { actor: 'user', label: 'Grid' } },
    encodings: [
      { viewId: 's', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
      { viewId: 'b', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'h', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'price', y: 'region' } },
    ],
    links,
    linkDefault: g.chance(0.6) ? 'crossfilter' : 'none',
  };
}

/** One act. A clear is made by the view that is selecting, in the shape it selected with, so a clear always lands. */
function actOf(g: Gen, selecting: Map<string, number>): Record<string, unknown> {
  const clear = selecting.size > 0 && g.chance(0.4);
  const viewId = clear ? g.pick([...selecting.keys()]) : g.pick(CHART_IDS);
  const shape = clear ? selecting.get(viewId)! : g.int(0, 5);
  if (shape < 4) {
    if (clear) selecting.delete(viewId);
    else selecting.set(viewId, shape);
  }
  switch (shape) {
    case 0:
      return { verb: 'select', viewId, field: 'region', value: clear ? null : g.pick(['North', 'South']), cause: userCause };
    case 1:
      return { verb: 'select', viewId, field: 'region', values: clear ? null : ['North', 'East'], ...(g.chance(0.4) ? { exclude: true } : {}), cause: userCause };
    case 2:
      return { verb: 'filter', viewId, field: 'units', range: clear ? null : [g.int(0, 10), g.int(15, 40)], cause: userCause };
    case 3:
      return { verb: 'select', viewId, fields: ['region', 'price'], values: clear ? null : ['North', [3, 5]], cause: userCause };
    default: {
      const target = g.pick(CHART_IDS.filter((v) => v !== viewId));
      const onClear = g.pick(KEEPING);
      return { verb: 'link', source: viewId, kind: g.pick(['point', 'interval', 'cell', 'match'] as const), target, response: g.pick(RESPONSES), ...(onClear !== undefined ? { onClear } : {}), cause: userCause };
    }
  }
}

describe('on the real path, the session\'s `clausesFor` and the screen\'s fold of the served state agree', () => {
  it('over generated dashboards and act sequences, at every position and after a seek back', async () => {
    const { buildDashboard } = await import('vizfootprint/def');
    const { createSessionView, sessionSource } = await import('../adapter/sessionView.js');
    let compared = 0;
    const seen = { landed: 0, reached: 0, held: 0, links: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const g = genOf(10_000 + seed);
      const session = buildDashboard(dashboardOf(g) as never).createSession();
      const view = createSessionView(sessionSource(session), { as: 'user' });
      const check = async (where: string): Promise<void> => {
        await view.refresh();
        const state = view.getState();
        for (const consumer of CHART_IDS) {
          const session_: Reached = Object.create(null) as Reached;
          for (const r of session.clausesFor(consumer)) session_[r.from] = String(r.response);
          const screen: Reached = Object.create(null) as Reached;
          for (const [from, clause] of selectionForView(state.selections, consumer, 'intersect', state.links, state.cleared ?? []).clauses) if (from !== consumer) screen[from] = String(clause.response);
          expect(entries(screen), `seed ${String(seed)} ${where}, consumer ${consumer}`).toEqual(entries(session_));
          compared++;
          seen.reached += Object.keys(screen).length;
          seen.held += Object.keys(screen).filter((from) => (state.cleared ?? []).some((c) => c.viewId === from)).length;
        }
      };
      const landed: string[] = [];
      const selecting = new Map<string, number>();
      for (let i = g.int(3, 9); i > 0; i--) {
        const act = actOf(g, selecting);
        const result = await session.dispatch(act as never);
        if (result.ok) {
          landed.push(session.cursor()!);
          seen.landed++;
          if (act['verb'] === 'link') seen.links++;
        }
        await check(`after act ${String(landed.length)}`);
      }
      if (landed.length > 1) {
        session.seek(g.pick(landed.slice(0, -1)));
        await check('after a seek back');
      }
      view.dispose();
    }
    expect(compared).toBeGreaterThan(500);
    expect(seen.landed).toBeGreaterThan(200);
    expect(seen.links).toBeGreaterThan(50);
    expect(seen.held).toBeGreaterThan(20);
  });
});
