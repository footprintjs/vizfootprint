/**
 * A COUNT READS EVERY TABLE ITS FILTERS CAME FROM. Two sourced tables joined
 * by a relation: `planets` (the default table, the charts `list` and `mass`)
 * and `references` (a layer of `by_year`). A brush on the years travels the
 * relation and filters the planets (`travelBySemiJoin`), so a count over
 * `planets` at that position reads the references' rows too. Every commit
 * stamps every sourced table's version, so each can be asked
 * (`./positionRows.ts` · `rowsAt`): a count is judged only where all of them
 * read, and `time.notJudged` lists each one that does not.
 *
 * | # | since the brush (c1)                          | at c1                                                                                     |
 * |---|-----------------------------------------------|-------------------------------------------------------------------------------------------|
 * | 1 | nothing                                       | served as on main, nothing marked; the record stamps both tables                          |
 * | 2 | `references` replaced                         | `list`/`mass` counts not judged, `time.notJudged` = references; `selectedRowCount` served (the layer's clause does not reach it); windows marked |
 * | 3 | `references` replaced, back at the head        | served over today, nothing marked                                                         |
 * | 4 | `planets` replaced                            | every count not judged, `time.notJudged` = planets                                        |
 * | 5 | nothing; a 3.x log (no stamp for references), replayed | `version-unknown` for references, its counts not judged                          |
 * | 6 | the same years brush landed twice (one travel fold reused by the replay pass), `references` replaced, replayed | both landings not judged, byte for byte as live: judging reads the commit's stamp, never the fold |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboardAsync, layerAddress } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { person } from './rowCount.fixture.js';
import type { InteractionSession } from './index.js';

const PLANETS = [
  { pl_name: 'K', radius_ref: 'ref-A', mass: 1 }, { pl_name: 'T', radius_ref: 'ref-B', mass: 2 }, { pl_name: 'H', radius_ref: 'ref-A', mass: 3 },
  { pl_name: 'G', radius_ref: 'ref-C', mass: 4 }, { pl_name: 'U', radius_ref: null, mass: 5 },
];
const PLANETS2 = [{ pl_name: 'K', radius_ref: 'ref-A', mass: 1 }, { pl_name: 'G', radius_ref: 'ref-C', mass: 4 }];
const REFS = [{ ref: 'ref-A', year: 2011 }, { ref: 'ref-B', year: 2017 }, { ref: 'ref-C', year: 2009 }, { ref: 'ref-D', year: 2020 }];
const REFS2 = [{ ref: 'ref-A', year: 2001 }, { ref: 'ref-B', year: 2001 }, { ref: 'ref-C', year: 2012 }, { ref: 'ref-D', year: 2020 }];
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

async function world() {
  const cur: Record<string, { rows: readonly Record<string, unknown>[]; version: string }> = { planets: { rows: PLANETS, version: 'p1' }, references: { rows: REFS, version: 'r1' } };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async (_d, ctx) => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: cur[ctx.table]!.rows.map((r) => ({ ...r })), version: cur[ctx.table]!.version, retrievedAt: 'now' }), close: async () => {} }),
  };
  const build = () => buildDashboardAsync(DEF, { sources: [carrier] });
  const dash = await build();
  const s = dash.createSession();
  const brush = await s.dispatch({ verb: 'filter', viewId: YEARS, field: 'year', range: [2010, 2018], cause: person('the 2010s') });
  const c1 = brush.ok ? brush.commit!.id : '';
  await s.dispatch({ verb: 'filter', viewId: 'mass', field: 'mass', range: [0, 10], cause: person('all') });
  const replace = async (table: 'planets' | 'references', rows: readonly Record<string, unknown>[], version: string) => {
    cur[table] = { rows, version };
    await dash.refresh([table]);
  };
  return { s, c1, replace, build };
}

async function read(s: InteractionSession) {
  const o = await s.overview({ rowCounts: true });
  const list = await s.viewQuery({ viewId: 'list' });
  const years = await s.viewQuery({ viewId: YEARS });
  return {
    selectedRowCount: o.selectedRowCount,
    notJudged: o.time.notJudged,
    rowCounts: Object.fromEntries(o.views.filter((v) => v.rowCount !== undefined).map((v) => [v.viewId, v.rowCount])),
    list: list.ok ? { count: list.count, notJudged: list.notJudged } : list.reason,
    years: years.ok ? { count: years.count, notJudged: years.notJudged } : years.reason,
  };
}

const REPLACED_REFS = [{ table: 'references', reason: 'data-replaced' }];

describe('a count over a table a replaced table feeds through a relation', () => {
  it('row 1: nothing replaced: the record stamps both tables, and the past position is served as main served it, nothing marked', async () => {
    const { s, c1 } = await world();
    expect(s.log.records.map((r) => r.data)).toEqual([{ planets: 'p1', references: 'r1' }, { planets: 'p1', references: 'r1' }]);
    s.seek(c1);
    expect(await read(s)).toEqual({ selectedRowCount: 5, notJudged: undefined, rowCounts: { list: 3, mass: 3 }, list: { count: 3, notJudged: undefined }, years: { count: 4, notJudged: undefined } });
  });

  it('rows 2–3: the references replaced: at c1 the planets counts are not judged and the fact names references; back at the head, served over today', async () => {
    const { s, c1, replace } = await world();
    await replace('references', REFS2, 'r2');
    s.seek(c1);
    expect(await read(s)).toEqual({ selectedRowCount: 5, notJudged: REPLACED_REFS, rowCounts: {}, list: { count: 1, notJudged: REPLACED_REFS }, years: { count: 4, notJudged: REPLACED_REFS } });
    s.seek(s.head!);
    expect(await read(s)).toEqual({ selectedRowCount: 5, notJudged: undefined, rowCounts: { list: 1, mass: 1 }, list: { count: 1, notJudged: undefined }, years: { count: 3, notJudged: undefined } });
  });

  it('row 4: the default table replaced: every count at c1 is not judged, and the fact names planets', async () => {
    const { s, c1, replace } = await world();
    await replace('planets', PLANETS2, 'p2');
    s.seek(c1);
    const replaced = [{ table: 'planets', reason: 'data-replaced' }];
    expect(await read(s)).toMatchObject({ selectedRowCount: null, notJudged: replaced, rowCounts: {}, list: { notJudged: replaced } });
  });

  it('row 5: a 3.x log, whose commits stamp the default table only, replayed: references is `version-unknown` at c1, and the counts it feeds are not judged', async () => {
    const { s, c1, build } = await world();
    const old = s.log.records.map((r) => ({ ...r, data: { planets: r.data!['planets']! } }));
    const r = (await build()).createSession();
    expect((await r.replay(JSON.stringify(old))).ok).toBe(true);
    r.seek(c1);
    const unknown = [{ table: 'references', reason: 'version-unknown' }];
    expect(await read(r)).toEqual({ selectedRowCount: 5, notJudged: unknown, rowCounts: {}, list: { count: 3, notJudged: unknown }, years: { count: 4, notJudged: unknown } });
  });
  it('row 6: a replay reuses one travel fold for two landings of the same brush, and neither landing is served across a replacement', async () => {
    const { s, c1, replace, build } = await world();
    const again = await s.dispatch({ verb: 'filter', viewId: YEARS, field: 'year', range: [2010, 2018], cause: person('the 2010s again') });
    const c3 = again.ok ? again.commit!.id : '';
    await s.dispatch({ verb: 'filter', viewId: 'mass', field: 'mass', range: [0, 9], cause: person('most') });
    await replace('references', REFS2, 'r2');
    const r = (await build()).createSession();
    expect((await r.replay(JSON.stringify(s.log.records))).ok).toBe(true);
    for (const at of [c1, c3]) {
      s.seek(at);
      r.seek(at);
      const live = await read(s);
      expect(live).toMatchObject({ notJudged: REPLACED_REFS, rowCounts: {}, list: { notJudged: REPLACED_REFS } });
      expect(JSON.stringify(await read(r))).toBe(JSON.stringify(live));
    }
  });
});
