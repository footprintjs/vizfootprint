/**
 * `SelectionInfo.reaches` and `ClearedSelectionInfo.released` — which charts a selection's links
 * reach, by the law the screen uses, derived at the cursor on every read.
 *
 * The case table (also in the pull request text). "today" is release 3.1.0 (`43f6d6c`), where an
 * overview row names no chart a link reaches.
 *
 * | case | today | after |
 * |---|---|---|
 * | 1 brush A, edge A→B `filter` | no chart named | `reaches: [{ view: 'B', response: 'filter', how: 'direct' }]` |
 * | 2 the same edge `highlight` / `navigate` / `mirror` | no chart named | the same entry with that response |
 * | 3 the edge `none` (default `none`) | no chart named | no `reaches` key |
 * | 4 an empty brush (matches no row) | no chart named | `reaches` names B: what is sent does not depend on the rows |
 * | 5 B's table lacks the column | `narrowedFor.B` | `narrowedFor.B` and `{ how: 'narrowed' }` (`narrowedFor.session.test.ts`) |
 * | 6 the edge's mapping aims at a column B lacks | no chart named | `{ how: 'direct' }`: the aim stands and the read door refuses it by name |
 * | 7 a pick over a relation | `travelled.B` | `travelled.B` and `{ how: 'travelled' }` (`via.session.test.ts`, `actFilledTable.test.ts`) |
 * | 8 chain A→B, B→C, brush A | no chart named | A reaches B only: one hop |
 * | 9 cycle A↔B, both selecting | no chart named | A's row names B, B's row names A |
 * | 10 clear A, edge `showAll` (the default) | `clearedSelections` row | the row lists `released: ['B']`, no `reaches` |
 * | 10b brush A over an edge `none`, clear, then the edge set to `filter` | `clearedSelections` row | `released: ['B']`: it names the views a link in force AT THE CURSOR connects to the cleared selection and that, under `showAll`, show all their rows again; not what the clear did |
 * | 11 clear A, edge `leave` / `excludeAll` | `clearedSelections` row | `reaches: [{ …, held: 'leave' }]` / `held: 'excludeAll'` |
 * | 12 an edge edited to `none` after the brush | no chart named | B leaves A's `reaches` from that commit; a seek back brings it again |
 * | 13 seek, undo, a path switch | no chart named | re-derived at the cursor |
 * | 13b export, import and seek to each commit | — | the same answer; a selection and then a link across a relation is `travelled` in both (it was live `narrowed`, replayed `travelled` until the travel was derived at the cursor — `travelReplay.session.test.ts`) |
 * | 14 order | — | the order the definition lists the views in: those `encodings` lists, in its order, then any view only `actors` names, in its key order; each view, then its layers. Not edge order, not name order, not the map's integer-first key order |
 * | 14b cleared and live sources into one chart | `clausesFor` lists the cleared source first | the same, pinned (`clausesReaching.ts` · `carryingEdges`) |
 * | 15 a consumer with no declared label | — | no `label` key |
 * | 16 view ids that are names on every object (`__proto__`, `constructor`) | — | listed like any other id; no property is ever keyed by a view id |
 * | 17 the same act by an agent and by a person | — | equal answers |
 * | 18 a chart that is mounted or not | — | the same answer: it says what is sent, not what is drawn |
 * | 19 a layer consumer | `narrowedFor['view~layer']` | `view: 'view~layer'` (`narrowedFor.session.test.ts` (g)) |
 * | 20 no link reaches any chart | the overview | byte-identical to `43f6d6c` (a comparison run, in the pull request text; case 3 here) |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Actor, Cause } from '../cause/index.js';
import type { InteractionSession } from './index.js';

const ROWS = [
  { id: 'a', region: 'North', product: 'Tea', units: 12, price: 4 },
  { id: 'b', region: 'North', product: 'Coffee', units: 30, price: 6 },
  { id: 'c', region: 'South', product: 'Tea', units: 7, price: 4 },
  { id: 'd', region: 'South', product: 'Coffee', units: 22, price: 6 },
];
const cause = (who: Actor = 'user'): Cause => ({ requestedBy: who, computedBy: who, intent: 'a test' });
const id = (r: { ok: boolean; commit?: { id: string } }): string => (r.ok && r.commit ? r.commit.id : '');

/** Three charts over one table — declared C, A, B so the definition's order is neither alphabetical nor edge order. */
function def(links: readonly Record<string, unknown>[], linkDefault: 'none' | 'crossfilter' = 'none', ids: readonly [string, string, string] = ['A', 'B', 'C']): DashboardDef {
  const [a, b, c] = ids;
  const actors: Record<string, unknown> = {};
  for (const [viewId, label] of [[c, 'C products'], [a, 'A scatter'], [b, undefined]] as const) {
    Object.defineProperty(actors, viewId, { value: { actor: 'user', ...(label !== undefined ? { label } : {}) }, enumerable: true, writable: true, configurable: true });
  }
  return {
    meta: { title: 'reaches' },
    data: { sales: { rows: ROWS, key: 'id' } },
    defaultTable: 'sales',
    actors,
    encodings: [
      { viewId: c, chartKind: 'bar', channels: ['category'], initial: { category: 'product' } },
      { viewId: a, chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
      { viewId: b, chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
    ],
    links,
    linkDefault,
  } as unknown as DashboardDef;
}
const open = (d: DashboardDef, as: Actor = 'user'): InteractionSession => buildDashboard(d).createSession({ as });
const brushA = (s: InteractionSession, range: [number, number] = [20, 40], who: Actor = 'user', viewId = 'A') => s.dispatch({ verb: 'filter', viewId, field: 'units', range, cause: cause(who) });
const pickB = (s: InteractionSession, viewId = 'B') => s.dispatch({ verb: 'select', viewId, field: 'region', value: 'South', cause: cause() });
const rows = async (s: InteractionSession) => {
  const o = await s.overview();
  return { active: o.activeSelections, cleared: o.clearedSelections };
};
const edge = (response: string, extra: Record<string, unknown> = {}) => ({ source: 'A', kind: 'interval', target: 'B', response, ...extra });

describe('cases 1–4: a live selection names each chart its links send it to, with the response', () => {
  it.each(['filter', 'highlight', 'navigate', 'mirror'] as const)('an `interval` edge A→B `%s`', async (response) => {
    const s = open(def([edge(response)]));
    await brushA(s);
    expect((await rows(s)).active).toEqual([expect.objectContaining({ viewId: 'A', reaches: [{ view: 'B', response, how: 'direct' }] })]);
  });

  it('a `none` edge sends nothing: no `reaches` key at all', async () => {
    const s = open(def([edge('none')]));
    await brushA(s);
    const [row] = (await rows(s)).active;
    expect(row).not.toHaveProperty('reaches');
  });

  it('an empty brush still reaches B: what is sent does not depend on the rows it keeps', async () => {
    const s = open(def([edge('filter')]));
    await brushA(s, [100, 200]);
    expect((await rows(s)).active[0]?.reaches).toEqual([{ view: 'B', response: 'filter', how: 'direct' }]);
  });
});

describe('case 6: a mapping that aims at a column B lacks', () => {
  it('the aim stands: `how` is `direct`, and the read door at B refuses the read by name', async () => {
    const s = open(def([edge('filter', { mapping: [{ from: 'units', to: 'qty' }] })]));
    await brushA(s);
    const [row] = (await rows(s)).active;
    expect(row?.reaches).toEqual([{ view: 'B', response: 'filter', how: 'direct' }]);
    expect(row).not.toHaveProperty('narrowedFor');
    const q = await s.viewQuery({ viewId: 'B' });
    expect(q.ok).toBe(false);
  });
});

describe('cases 8–9: one hop, and a cycle', () => {
  it('chain A→B, B→C: a brush on A reaches B only — a response is never passed on', async () => {
    const s = open(def([edge('filter'), { source: 'B', kind: 'point', target: 'C', response: 'filter' }]));
    await brushA(s);
    expect((await rows(s)).active).toEqual([expect.objectContaining({ viewId: 'A', reaches: [{ view: 'B', response: 'filter', how: 'direct' }] })]);
    // C is reached when B itself selects, and by B alone
    await pickB(s);
    const active = (await rows(s)).active;
    expect(active.find((r) => r.viewId === 'A')?.reaches).toEqual([{ view: 'B', response: 'filter', how: 'direct' }]);
    expect(active.find((r) => r.viewId === 'B')?.reaches).toEqual([{ view: 'C', response: 'filter', how: 'direct', label: 'C products' }]);
  });

  it('cycle A↔B: each row names the other chart', async () => {
    const s = open(def([edge('filter'), { source: 'B', kind: 'point', target: 'A', response: 'highlight' }]));
    await brushA(s);
    await pickB(s);
    const active = (await rows(s)).active;
    expect(active.find((r) => r.viewId === 'A')?.reaches).toEqual([{ view: 'B', response: 'filter', how: 'direct' }]);
    expect(active.find((r) => r.viewId === 'B')?.reaches).toEqual([{ view: 'A', response: 'highlight', how: 'direct', label: 'A scatter' }]);
  });
});

describe('cases 10–11: a cleared selection names the views a `showAll` link releases and the ones a link still holds', () => {
  it('`showAll` (the default): `released` names B, and the row has no `reaches`', async () => {
    const s = open(def([edge('filter')]));
    await brushA(s);
    const cleared = await brushA(s, null as never);
    const { active, cleared: rowsCleared } = await rows(s);
    expect(active).toEqual([]);
    expect(rowsCleared).toEqual([{ viewId: 'A', field: 'units', kind: 'interval', value: [20, 40], clearedBy: id(cleared), released: ['B'] }]);
  });

  it('`released` is read at the cursor: an edge `none` at the clear, set to `filter` after it, lists B', async () => {
    // the review's reproduction: the edge never carried the selection and the clear let nothing go, yet B is listed,
    // because `released` names the views a link in force NOW connects to the cleared selection and that, under that
    // link's `onClear: 'showAll'`, show all their rows again — not a history of the clear
    const s = open(def([edge('none')]));
    await brushA(s);
    await brushA(s, null as never);
    expect((await rows(s)).cleared[0]).not.toHaveProperty('released');
    expect((await s.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'filter', cause: cause() })).ok).toBe(true);
    expect((await rows(s)).cleared[0]?.released).toEqual(['B']);
    expect(s.clausesFor('B')).toEqual([]); // and B shows all its rows: no clause reaches it
  });

  it.each(['leave', 'excludeAll'] as const)('`%s`: `reaches` names B with `held`', async (onClear) => {
    const s = open(def([edge('highlight', { onClear })]));
    await brushA(s);
    await brushA(s, null as never);
    const [row] = (await rows(s)).cleared;
    expect(row?.reaches).toEqual([{ view: 'B', response: 'highlight', how: 'direct', held: onClear }]);
    expect(row).not.toHaveProperty('released');
  });

  it('one clear, three policies: held and released split by chart, each list in the definition\'s order', async () => {
    const s = open(def([
      { source: 'A', kind: 'interval', target: 'C', response: 'filter', onClear: 'leave' },
      edge('filter', { onClear: 'showAll' }),
    ], 'none'));
    await brushA(s);
    await brushA(s, null as never);
    const [row] = (await rows(s)).cleared;
    expect(row?.reaches).toEqual([{ view: 'C', response: 'filter', how: 'direct', held: 'leave', label: 'C products' }]);
    expect(row?.released).toEqual(['B']);
  });
});

describe('cases 12–13: derived at the cursor, so an edit, a seek, an undo and a path switch move it', () => {
  it('an edge edited to `none` leaves `reaches` from that commit on, and is still there at the earlier position', async () => {
    const s = open(def([edge('filter'), { source: 'A', kind: 'interval', target: 'C', response: 'highlight' }]));
    const brush = await brushA(s);
    expect((await rows(s)).active[0]?.reaches?.map((r) => r.view)).toEqual(['C', 'B']);
    const off = await s.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'none', cause: cause() });
    expect(off.ok).toBe(true);
    expect((await rows(s)).active[0]?.reaches).toEqual([{ view: 'C', response: 'highlight', how: 'direct', label: 'C products' }]);
    s.seek(id(brush));
    expect((await rows(s)).active[0]?.reaches?.map((r) => r.view)).toEqual(['C', 'B']);
    s.seek(id(off));
    expect((await rows(s)).active[0]?.reaches?.map((r) => r.view)).toEqual(['C']);
  });

  it('undo takes the selection back, and its row with it; a path switch reads the other path\'s graph', async () => {
    const s = open(def([edge('filter')]));
    const brush = await brushA(s);
    const undone = await s.undo(id(brush));
    expect(undone.ok).toBe(true);
    expect((await rows(s)).active).toEqual([]);
    // a path where the edge is `highlight`, and main where it is `filter`
    const branch = s.newPathAt(id(brush), 'dim');
    expect(branch.ok).toBe(true);
    await s.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'highlight', cause: cause() });
    expect((await rows(s)).active[0]?.reaches).toEqual([{ view: 'B', response: 'highlight', how: 'direct' }]);
    expect(s.switchPath('main').ok).toBe(true);
    expect((await rows(s)).active).toEqual([]);
    expect(s.switchPath('dim').ok).toBe(true);
    expect((await rows(s)).active[0]?.reaches).toEqual([{ view: 'B', response: 'highlight', how: 'direct' }]);
  });
});

describe('cases 14–16: order, labels, and view ids that are names on every object', () => {
  it('the list follows the definition (C, A, B), not the order the edges were declared in nor the names', async () => {
    const s = open(def([], 'crossfilter'));
    await pickB(s);
    expect((await rows(s)).active[0]?.reaches?.map((r) => r.view)).toEqual(['C', 'A']);
  });

  it('integer-like ids keep the order the definition lists them in (`encodings`: S, b, 10, a, 2), not the map\'s (2, 10, …)', async () => {
    const bar = (viewId: string) => ({ viewId, chartKind: 'bar', channels: ['category'], initial: { category: 'region' } });
    const actors = Object.fromEntries(['S', 'b', '10', 'a', '2'].map((v) => [v, { actor: 'user' }]));
    expect(Object.keys(actors)).toEqual(['2', '10', 'S', 'b', 'a']); // what any reader of the `actors` object sees
    const d = { ...def([], 'crossfilter'), actors, encodings: [{ viewId: 'S', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } }, bar('b'), bar('10'), bar('a'), bar('2')] } as unknown as DashboardDef;
    const s = open(d);
    await brushA(s, [20, 40], 'user', 'S');
    expect((await rows(s)).active[0]?.reaches?.map((r) => r.view)).toEqual(['b', '10', 'a', '2']);
    await brushA(s, null as never, 'user', 'S');
    expect((await rows(s)).cleared[0]?.released).toEqual(['b', '10', 'a', '2']);
  });

  it('a view only `actors` names comes after the ones `encodings` lists, in `actors`\' key order', async () => {
    const actors = Object.fromEntries(['A', 'B', 'C', 'z', '7'].map((v) => [v, { actor: 'user' }]));
    const s = open({ ...def([], 'crossfilter'), actors } as unknown as DashboardDef);
    await brushA(s);
    // `encodings` lists C, A, B; `z` and `7` have none, and the `actors` object iterates `7` before `z`
    expect((await rows(s)).active[0]?.reaches?.map((r) => r.view)).toEqual(['C', 'B', '7', 'z']);
  });

  it('a chart reached by a cleared source and a live one lists the cleared source\'s clause first (`carryingEdges`)', async () => {
    const s = open(def([
      { source: 'A', kind: 'interval', target: 'C', response: 'filter', onClear: 'leave' },
      { source: 'B', kind: 'point', target: 'C', response: 'highlight' },
    ]));
    await pickB(s); // B lands first, so a list in landing order would start with B
    await brushA(s);
    await brushA(s, null as never);
    expect(s.clausesFor('C').map((c) => [c.from, c.response])).toEqual([['A', 'filter'], ['B', 'highlight']]);
  });

  it('a consumer with a label carries it; one with none carries no key', async () => {
    const s = open(def([], 'crossfilter'));
    await brushA(s);
    expect((await rows(s)).active[0]?.reaches).toEqual([
      { view: 'C', response: 'filter', how: 'direct', label: 'C products' },
      { view: 'B', response: 'filter', how: 'direct' },
    ]);
  });

  it('`__proto__` and `constructor` are listed like any other view id, and nothing is keyed by them', async () => {
    const s = open(def([], 'crossfilter', ['__proto__', 'constructor', 'toString']));
    await brushA(s, [20, 40], 'user', '__proto__');
    await pickB(s, 'constructor');
    const active = (await rows(s)).active;
    expect(active.find((r) => r.viewId === '__proto__')?.reaches).toEqual([
      { view: 'toString', response: 'filter', how: 'direct', label: 'C products' },
      { view: 'constructor', response: 'filter', how: 'direct' },
    ]);
    expect(active.find((r) => r.viewId === 'constructor')?.reaches).toEqual([
      { view: 'toString', response: 'filter', how: 'direct', label: 'C products' },
      { view: '__proto__', response: 'filter', how: 'direct', label: 'A scatter' },
    ]);
    expect(Object.getPrototypeOf(active[0])).toBe(Object.prototype);
  });
});

describe('cases 17–18: the same answer whoever acted, mounted or not', () => {
  it('an agent\'s brush and a person\'s brush read the same `reaches`', async () => {
    const person = open(def([edge('navigate')]), 'user');
    const agent = open(def([edge('navigate')]), 'agent');
    await brushA(person, [20, 40], 'user');
    await brushA(agent, [20, 40], 'agent');
    expect((await rows(agent)).active[0]?.reaches).toEqual((await rows(person)).active[0]?.reaches);
  });

  it('mounting the target chart changes nothing: `reaches` says what is sent', async () => {
    const s = open(def([edge('mirror')]));
    await brushA(s);
    const before = JSON.stringify((await rows(s)).active);
    expect(s.mountView('B', { capabilities: { canHighlight: true } } as never).ok).toBe(true);
    expect(JSON.stringify((await rows(s)).active)).toBe(before);
  });
});

describe('ruling 7: derive at commit k; export, import and seek to k; the answers are equal', () => {
  it('at every position of a history with a link edit to `none`, a clear under `leave`, a re-select and a branch', async () => {
    const { serializeLog } = await import('../log/index.js');
    const d = def([edge('filter', { onClear: 'leave' }), { source: 'A', kind: 'interval', target: 'C', response: 'highlight' }, { source: 'B', kind: 'point', target: 'C', response: 'mirror' }]);
    const live = open(d);
    const ids: string[] = [];
    const land = async (r: Promise<{ ok: boolean; commit?: { id: string } }>) => ids.push(id(await r));
    await land(brushA(live));
    await land(pickB(live));
    await land(live.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'none', cause: cause() }));
    await land(brushA(live, null as never));
    await land(live.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'navigate', onClear: 'excludeAll', cause: cause() }));
    await land(brushA(live, [5, 15]));
    live.seek(ids[1]!);
    await land(brushA(live, [0, 50], 'agent'));
    expect(ids.every((k) => k !== '')).toBe(true);

    // the answer at each position, read on the live session as the walk passes it
    const atLive = new Map<string, string>();
    for (const k of ids) {
      live.seek(k);
      atLive.set(k, JSON.stringify(await rows(live)));
    }
    // a fresh session of the same definition, the exported log replayed into it
    const imported = open(d);
    const replayed = await imported.replay(serializeLog(live.log.records));
    expect(replayed.ok).toBe(true);
    for (const k of ids) {
      imported.seek(k);
      expect(JSON.stringify(await rows(imported)), k).toBe(atLive.get(k));
    }
    // and the walk passed every corner it names: B left after the edit, came back with a new response, held under `excludeAll`
    expect(atLive.get(ids[1]!)).toContain('"view":"B","response":"filter"');
    expect(atLive.get(ids[2]!)).not.toContain('"view":"B"');
    expect(atLive.get(ids[3]!)).toContain('"clearedBy"');
    expect(atLive.get(ids[5]!)).toContain('"view":"B","response":"navigate"');
  });

  it('a selection, then a link across a relation: `travelled` live and after replay (once a known fault: live `narrowed`)', async () => {
    // On 3.1.0 the same input gave `narrowedFor` live and `travelled` after replay, and the chart kept 3 rows live and 2
    // after replay: the relation-travel record was filled at landing from the links in force then. The travel is now
    // derived at the cursor (`session.ts` · `travelOf`), so a `link` commit moves it on both paths.
    const { serializeLog } = await import('../log/index.js');
    const d = {
      meta: { title: 'relation travel' },
      data: {
        sales: { rows: [{ id: 'a', units: 12, price: 4, k: 'k1' }, { id: 'b', units: 30, price: 6, k: 'k2' }, { id: 'c', units: 7, price: 4, k: 'k1' }, { id: 'd', units: 22, price: 6, k: 'k3' }], key: 'id' },
        regions: { rows: [{ k: 'k1', zone: 'Z1' }, { k: 'k2', zone: 'Z2' }, { k: 'k3', zone: 'Z1' }], key: 'k' },
      },
      defaultTable: 'sales',
      actors: { A: { actor: 'user' }, R: { actor: 'user' } },
      encodings: [
        { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
        { viewId: 'R', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } }] },
      ],
      links: [],
      linkDefault: 'none',
      relations: [{ from: { table: 'sales', column: 'k' }, to: { table: 'regions', column: 'k' } }],
    } as unknown as DashboardDef;
    const live = open(d);
    await brushA(live);
    expect((await live.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'R~L', response: 'filter', cause: cause() })).ok).toBe(true);
    const imported = open(d);
    expect((await imported.replay(serializeLog(live.log.records))).ok).toBe(true);
    expect((await rows(live)).active[0]?.reaches).toEqual([{ view: 'R~L', response: 'filter', how: 'travelled' }]);
    expect((await rows(imported)).active[0]?.reaches).toEqual((await rows(live)).active[0]?.reaches);
    expect(imported.clausesFor('R~L')).toEqual(live.clausesFor('R~L'));
    const [a, b] = await Promise.all([live.viewQuery({ viewId: 'R~L' }), imported.viewQuery({ viewId: 'R~L' })]);
    expect([a.ok && a.count, b.ok && b.count]).toEqual([2, 2]);
  });
});
