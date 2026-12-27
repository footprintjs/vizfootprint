/**
 * THE REPLAY PASS REUSES A FOLD ONLY OVER THE SAME PHYSICAL ROWS — one table
 * name can name two physical tables in one log: an act-filled table filled
 * twice lands each fill in its own slot (`../def/actFilled.ts`), and a read at
 * a commit reads the slot that commit sees (`session.ts` · `physicalTableOf`).
 * So the same clause landed after each fill asks two questions, and the
 * pass's reuse key (`./travelFoldKey.ts`) names the physical table.
 *
 * | case | after (live and replayed) |
 * |---|---|
 * | `edges` filled (flu → cold, weight 1), pick weight 1, filled again (strep → flu, weight 1), pick weight 1, then pick weight 2 | the first pick travels `id IN [flu]`, the second `id IN [strep]`, live and after a replay |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, layerAddress } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { defineAnalysis, type DataRow } from '../calculations/index.js';
import type { AnalysisModule, TableOutput } from '../analysis/index.js';
import { flowChart } from 'footprintjs';
import type { Row } from '../data/index.js';
import { serializeLog } from '../log/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const MAP = layerAddress('map', 'nodes');
const TIES_AT = layerAddress('ties', 'edges');
const FILLS: readonly (readonly Row[])[] = [
  [{ source: 'flu', target: 'cold', weight: 1 }, { source: 'cold', target: 'strep', weight: 2 }],
  [{ source: 'strep', target: 'flu', weight: 1 }, { source: 'flu', target: 'cold', weight: 2 }],
];

/** The act that fills `edges`: the first, third, fifth … run answers the first fill, every other run the second, so a replay of two fills re-performs both. */
function alternating(): AnalysisModule<readonly DataRow[], TableOutput> {
  let runs = 0;
  return defineAnalysis<readonly DataRow[], TableOutput>({
    id: 'buildEdges',
    kind: 'transform',
    produces: 'table',
    inputs: [{ column: 'id', role: 'group' }],
    build: () => flowChart<Record<string, unknown>>('ties', (scope) => { scope.$setValue('done', true); }, 'load').build(),
    toRunInput: (rows) => ({ n: rows.length }),
    readOutput: () => ({ ok: true, output: { as: 'table', name: 'ties', schema: { source: 'string', target: 'string', weight: 'int' }, rows: FILLS[runs++ % 2]!.map((r) => ({ ...r })) } }),
  });
}

function network(): DashboardDef {
  return {
    meta: { title: 'a table filled twice' },
    data: {
      nodes: { rows: [{ id: 'flu', size: 12 }, { id: 'cold', size: 7 }, { id: 'strep', size: 3 }], key: 'id', columns: { id: { role: 'identifier' }, size: { role: 'measure' } } },
      edges: { filledBy: 'buildEdges', columns: { source: { role: 'dimension' }, target: { role: 'dimension' }, weight: { role: 'measure' } } },
    },
    actors: { map: { actor: 'user', label: 'The map' }, ties: { actor: 'user', label: 'The ties' } },
    encodings: [
      { viewId: 'map', chartKind: 'point', channels: ['x', 'y'], layers: [{ layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'size' } }] },
      { viewId: 'ties', chartKind: 'line', channels: ['x', 'y'], layers: [{ layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'weight' } }] },
    ],
    capabilities: [{ viewId: 'ties', canProbe: true, encodings: ['point', 'interval', 'match', 'neighbourhood'] }],
    analyses: { buildEdges: alternating() },
    relations: [{ from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } }],
    defaultTable: 'nodes',
  } as DashboardDef;
}

const travelled = (s: ReturnType<ReturnType<typeof buildDashboard>['createSession']>): unknown => s.clausesFor(MAP).map((c) => (c.via !== undefined ? c.clause : 'not travelled'));

describe('one table name, two physical tables in one log', () => {
  it('the same clause after each fill travels each fill\'s rows, live and after a replay', async () => {
    const s = buildDashboard(network()).createSession();
    const weightOne = async (): Promise<string> => {
      const r = await s.dispatch({ verb: 'select', viewId: TIES_AT, field: 'weight', value: 1, cause });
      expect(r.ok, JSON.stringify(r)).toBe(true);
      return s.cursor()!;
    };
    expect((await s.declareAnalysis('buildEdges', { cause })).commit).toBeDefined();
    const first = await weightOne();
    expect((await s.declareAnalysis('buildEdges', { cause })).commit).toBeDefined();
    const second = await weightOne();
    expect((await s.dispatch({ verb: 'select', viewId: TIES_AT, field: 'weight', value: 2, cause })).ok).toBe(true); // replaces it: no door at the head folds it again

    const f = buildDashboard(network()).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const [at, id] of [[first, 'flu'], [second, 'strep']] as const) {
      s.seek(at);
      f.seek(at);
      expect(travelled(s), `live, at ${at}`).toEqual([{ kind: 'match', field: 'id', values: [id] }]);
      expect(travelled(f), `replayed, at ${at}`).toEqual(travelled(s));
    }
  });
});
