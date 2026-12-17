/**
 * A refusal for a view or a column that does not exist carries the closest real names as data
 * (`RefusalGap.nearest`, and `nearest` on a `why` miss), beside the sentence it always had. It is
 * part of the ANSWER only: the gap ledger's row, `gaps()` and a checkpoint keep the bytes they had.
 *
 * | door                                        | asked wrong | `nearest` from                    |
 * |---------------------------------------------|-------------|-----------------------------------|
 * | select (a point, a match), filter           | view        | every address `whats_here` lists  |
 * | select (a point, a match), filter           | column      | the view's table's columns        |
 * | select a cell                               | view, column| the same                          |
 * | select a neighbourhood                      | view        | the same                          |
 * | reencode (one channel, or `bindings`)       | view, column| the same (the default table)      |
 * | navigate                                    | view        | the same                          |
 * | describe (and propose / accept / decline)   | view        | the same                          |
 * | mountView                                   | view        | the same                          |
 * | why `{ kind: selection | chart }`, prose     | view        | the same, on the miss             |
 *
 * The generated part: for every view address and every column of two fixtures, one seeded
 * single-character change (replace, insert, delete or swap) puts the real name first; twelve
 * random letters give no `nearest` key.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../../def/index.js';
import type { DashboardDef } from '../../../def/index.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../../../def/network.fixture.js';
import { mulberry32 } from '../../../fdr/rng.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import type { DispatchAction, DispatchResult, InteractionSession, RefusalGap } from '../../index.js';
import { openOrderedHistory, restoreOrderedHistory } from '../../orderedHistory/journal.js';

const cause = { requestedBy: 'user' as const, computedBy: 'user' as const };
const heatmapDef = (): DashboardDef => {
  const base = makeDashboardDef();
  return {
    ...base,
    actors: { ...base.actors, heatmap: { actor: 'user', label: 'Price × category heatmap' } },
    capabilities: [...(base.capabilities ?? []), { viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  };
};
const networkDef = (): DashboardDef => makeNetworkDef(undefined, { relations: NETWORK_RELATIONS, capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }] });
const gapOf = (res: DispatchResult): RefusalGap => {
  if (res.ok) throw new Error('expected a refusal');
  return res.rejection;
};

describe('every door that refuses a missing view or column says the closest names', () => {
  const VIEW = [{ viewId: 'scatter', label: 'Price × rating' }];
  const COLUMN = [{ field: 'price' }];
  it.each<[string, DispatchAction, string, unknown]>([
    ['select a point: the view', { verb: 'select', viewId: 'scater', field: 'price', value: 1, cause }, 'no declared view "scater"', VIEW],
    ['select a point: the column', { verb: 'select', viewId: 'scatter', field: 'prise', value: 1, cause }, 'no column "prise" in table "data"', COLUMN],
    ['select a match: the column', { verb: 'select', viewId: 'scatter', field: 'prise', values: [1, 2], cause } as DispatchAction, 'no column "prise" in table "data"', COLUMN],
    ['filter: the view', { verb: 'filter', viewId: 'scater', field: 'price', range: [1, 2], cause }, 'no declared view "scater"', VIEW],
    ['filter: the column', { verb: 'filter', viewId: 'scatter', field: 'prise', range: [1, 2], cause }, 'no column "prise" in table "data"', COLUMN],
    ['a cell: the view', { verb: 'select', viewId: 'heatmapp', fields: ['price', 'category'], values: [1, 'Formal'], cause } as DispatchAction, 'no declared view "heatmapp"', [{ viewId: 'heatmap', label: 'Price × category heatmap' }]],
    ['a cell: a column', { verb: 'select', viewId: 'heatmap', fields: ['prise', 'category'], values: [1, 'Formal'], cause } as DispatchAction, 'no column "prise" in table "data"', COLUMN],
    ['reencode: the view', { verb: 'reencode', viewId: 'scater', channel: 'x', field: 'rating', cause }, 'no declared view "scater"', VIEW],
    ['reencode: the column', { verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'ratng', cause }, 'no column "ratng" in table "data"', [{ field: 'rating' }]],
    ['reencode bindings: the column', { verb: 'reencode', viewId: 'scatter', bindings: { x: 'ratng' }, cause } as DispatchAction, 'no column "ratng" in table "data"', [{ field: 'rating' }]],
    ['navigate: the view', { verb: 'navigate', viewId: 'scater', cause } as DispatchAction, 'no declared view "scater"', VIEW],
    ['describe: the view', { verb: 'describe', viewId: 'scater', slot: 'caption', record: { text: 'x', author: { kind: 'human' } }, cause } as DispatchAction,
      'no declared view "scater" — the prose subjects are a declared view, "dashboard", or a note ("note:<id>")', VIEW],
  ])('%s', async (_name, action, detail, nearest) => {
    const gap = gapOf(await buildDashboard(heatmapDef()).createSession().dispatch(action));
    expect(gap.detail).toBe(detail); // the sentence is the one it always was
    expect(gap.nearest).toEqual(nearest);
    expect(Object.isFrozen(gap.nearest)).toBe(true);
  });

  it('a neighbourhood on a misspelt layer address: the address, with the label the layer declares', async () => {
    const s = buildDashboard(networkDef()).createSession();
    const gap = gapOf(await s.dispatch({ verb: 'select', viewId: 'net~edgs', field: 'source', seed: 'flu', cause } as DispatchAction));
    expect(gap.code).toBe('needs-view');
    expect(gap.nearest).toEqual([{ viewId: 'net~edges', label: 'Disease network' }]);
  });

  it('a column of a layer is looked for among that layer\'s table, and labels ride', async () => {
    const s = buildDashboard(networkDef()).createSession();
    const gap = gapOf(await s.dispatch({ verb: 'select', viewId: 'net~edges', field: 'wieght', value: 1, cause }));
    expect(gap).toMatchObject({ code: 'needs-column', detail: 'no column "wieght" in table "edges"' });
    expect(gap.nearest).toEqual([{ field: 'weight' }]);
  });

  it('mountView answers `nearest`; the gap ledger files the row it always filed, without it', () => {
    const s = buildDashboard(heatmapDef()).createSession();
    const res = s.mountView('barr', { capabilities: { canProbe: true } });
    expect(res).toMatchObject({ ok: false, gap: { code: 'needs-view', nearest: [{ viewId: 'bar', label: 'Category' }] } });
    const { nearest: _answerOnly, ...row } = (res as { gap: RefusalGap }).gap;
    expect(s.gaps()).toEqual([row]);
    expect(s.gaps()[0]).not.toHaveProperty('nearest');
  });

  it('a view with no label is named by its address alone; a column with a declared label carries it', async () => {
    const base = makeDashboardDef();
    const def: DashboardDef = {
      ...base,
      data: { data: { ...base.data['data']!, columns: { price: { label: 'Price in dollars' } } } },
      actors: { ...base.actors, plain: { actor: 'user' } },
    };
    const s = buildDashboard(def).createSession();
    expect(gapOf(await s.dispatch({ verb: 'navigate', viewId: 'plian', cause } as DispatchAction)).nearest).toEqual([{ viewId: 'plain' }]);
    expect(gapOf(await s.dispatch({ verb: 'select', viewId: 'scatter', field: 'prise', value: 1, cause })).nearest)
      .toEqual([{ field: 'price', label: 'Price in dollars' }]);
  });

  it('why on a view no address answers to: the miss carries the closest addresses; a real view keeps its miss as it was', () => {
    const s = buildDashboard(heatmapDef()).createSession();
    for (const target of [{ kind: 'selection', viewId: 'scater' }, { kind: 'chart', viewId: 'scater' }, { kind: 'prose', viewId: 'scater', slot: 'caption' }] as const) {
      expect(s.why(target), target.kind).toEqual({ ok: false, missing: 'no-such-target', target, nearest: VIEW });
    }
    expect(s.why({ kind: 'selection', viewId: 'scatter' })).toEqual({ ok: false, missing: 'nothing-live', target: { kind: 'selection', viewId: 'scatter' } });
    expect(s.why({ kind: 'prose', viewId: 'scatter', slot: 'caption' })).toEqual({ ok: false, missing: 'no-such-target', target: { kind: 'prose', viewId: 'scatter', slot: 'caption' } });
    expect(s.why({ kind: 'prose', viewId: 'dashboard', slot: 'caption' })).not.toHaveProperty('nearest');
    expect(s.why({ kind: 'chart', viewId: 'qwzxkvbnmplh' })).not.toHaveProperty('nearest');
  });

  it('nothing close: no `nearest` key, and the answer is the ledger\'s own row', async () => {
    const s = buildDashboard(heatmapDef()).createSession();
    const gap = gapOf(await s.dispatch({ verb: 'select', viewId: 'qwzxkvbnmplh', field: 'price', value: 1, cause }));
    expect('nearest' in gap).toBe(false);
    expect(s.gaps().at(-1)).toBe(gap);
  });
});

describe('`nearest` is never stored', () => {
  const identity = { stream: 'visits', generation: 'one', dataRevision: 'rows' };
  const create = (): InteractionSession => buildDashboard(heatmapDef()).createSession();
  // The ledger row as the 4.14.0 ledger files it (`gapLedger.ts` · `file`: code, op, detail, target, ts),
  // so the checkpoint's `gaps` are the bytes the base release writes for the same acts.
  const BASE_GAPS = '"gaps":[{"code":"needs-view","op":"select","detail":"no declared view \\"scater\\"","target":"scater","ts":0},'
    + '{"code":"needs-column","op":"filter","detail":"no column \\"prise\\" in table \\"data\\"","target":"prise","ts":1}]';

  it('a checkpoint after such refusals holds the base release\'s gap bytes; checkpoint, restore, checkpoint gives the same body', async () => {
    const h = openOrderedHistory(create(), identity);
    expect(gapOf(await h.session.dispatch({ verb: 'select', viewId: 'scater', field: 'price', value: 1, cause })).nearest).toEqual([{ viewId: 'scatter', label: 'Price × rating' }]);
    expect(gapOf(await h.session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'prise', range: [1, 2], cause })).nearest).toEqual([{ field: 'price' }]);
    const first = await h.checkpoint();
    expect(first.body).toContain(BASE_GAPS);
    expect(first.body).not.toContain('nearest');
    const cold = await restoreOrderedHistory(create, identity, first.body, first.sha256);
    const second = await cold.checkpoint();
    expect(second.body).toBe(first.body);
    expect(second.sha256).toBe(first.sha256);
  });
});

// ── generated ────────────────────────────────────────────────────────────────────────────────

const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789_~';
/** One seeded single-character change: replace, insert, delete, or swap two neighbours. Never the same text. */
function oneChange(name: string, r: () => number): string {
  const chars = [...name];
  for (;;) {
    const at = Math.floor(r() * chars.length);
    const letter = LETTERS[Math.floor(r() * LETTERS.length)]!;
    const how = Math.floor(r() * 4);
    const next = [...chars];
    if (how === 0) next[at] = letter;
    else if (how === 1) next.splice(at, 0, letter);
    else if (how === 2 && chars.length > 1) next.splice(at, 1);
    else if (how === 3 && at + 1 < chars.length) [next[at], next[at + 1]] = [next[at + 1]!, next[at]!];
    const out = next.join('');
    if (out.toLowerCase() !== name.toLowerCase()) return out;
  }
}
const randomLetters = (r: () => number): string => Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(r() * 26)]).join('');

/** Every address the overview lists, with a column the view can be asked about, and every column of each address's table. */
async function namesOf(s: InteractionSession): Promise<{ views: string[]; columns: { viewId: string; field: string }[] }> {
  const o = await s.overview();
  const views = Object.keys(o.encodings).filter((a) => o.views.some((v) => v.viewId === a.split('~')[0]));
  const tableOf = (address: string): string => {
    const [viewId, layerId] = address.split('~');
    return layerId === undefined ? o.defaultTable : o.views.find((v) => v.viewId === viewId)!.layers!.find((l) => l.layerId === layerId)!.table;
  };
  // one probe-able address per table: a select on it is judged against that table's columns
  const probe = new Map<string, string>();
  const frame = (a: string): boolean => o.views.some((v) => v.viewId === a && v.layers !== undefined); // a frame reads only through its layers
  const silent = (a: string): boolean => o.views.some((v) => v.viewId === a && v.silent !== undefined);
  for (const a of views) if (!probe.has(tableOf(a)) && !frame(a) && !silent(a)) probe.set(tableOf(a), a);
  const columns = [...probe].flatMap(([table, viewId]) => (o.columns[table] ?? []).map((c) => ({ viewId, field: c.field })));
  return { views: [...new Set([...o.views.map((v) => v.viewId), ...views])], columns };
}

describe('generated: one character off finds the real name first; twelve random letters find nothing', () => {
  it.each([['the dresses fixture', makeDashboardDef], ['the network fixture', networkDef]] as const)('%s', async (_name, def) => {
    const s = buildDashboard(def()).createSession();
    const { views, columns } = await namesOf(s);
    expect(views.length).toBeGreaterThan(1);
    expect(columns.length).toBeGreaterThan(3);
    const real = new Set([...views, ...columns.map((c) => c.field)].map((n) => n.toLowerCase()));
    const r = mulberry32(2026);
    let asked = 0;
    for (let round = 0; round < 25; round++) {
      for (const viewId of views) {
        const wrong = oneChange(viewId, r);
        // a change that spells another real name is not a miss; one character is the one-character rule's (nearestNames.test.ts)
        if (real.has(wrong.toLowerCase()) || [...wrong].length < 2) continue;
        const gap = gapOf(await s.dispatch({ verb: 'navigate', viewId: wrong, cause } as DispatchAction));
        expect(gap.code, wrong).toBe('needs-view');
        expect((gap.nearest as { viewId: string }[] | undefined)?.[0]?.viewId, `${viewId} → ${wrong}`).toBe(viewId);
        asked++;
      }
      for (const { viewId, field } of columns) {
        const wrong = oneChange(field, r);
        if (real.has(wrong.toLowerCase()) || [...wrong].length < 2) continue;
        const gap = gapOf(await s.dispatch({ verb: 'select', viewId, field: wrong, value: 0, cause }));
        expect(gap.code, wrong).toBe('needs-column');
        expect((gap.nearest as { field: string }[] | undefined)?.[0]?.field, `${field} → ${wrong}`).toBe(field);
        asked++;
      }
      const noise = randomLetters(r);
      expect(gapOf(await s.dispatch({ verb: 'navigate', viewId: noise, cause } as DispatchAction)), noise).not.toHaveProperty('nearest');
      expect(gapOf(await s.dispatch({ verb: 'select', viewId: columns[0]!.viewId, field: noise, value: 0, cause })), noise).not.toHaveProperty('nearest');
    }
    expect(asked).toBeGreaterThanOrEqual(150);
  });
});
