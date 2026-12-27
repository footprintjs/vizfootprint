/**
 * EVERY LAYOUT THROUGH A REAL SESSION: declared as a record, landed as two
 * columns, rebuilt from the log. `./layoutAct.test.ts` holds the act itself;
 * this holds what is new once there is more than one layout.
 */
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import { allCalculations } from '../calculations/index.js';

/** A bakery: what goes into what. `crumbs` stands alone. */
const GOODS = [
  { id: 'bread', shelf: 2, slot: 0 },
  { id: 'dough', shelf: 1, slot: 0 },
  { id: 'flour', shelf: 0, slot: 0 },
  { id: 'water', shelf: 0, slot: 1 },
  { id: 'crumbs', shelf: null, slot: null },
];
const USES = [
  { part: 'flour', whole: 'dough' },
  { part: 'water', whole: 'dough' },
  { part: 'dough', whole: 'bread' },
];
const LAYOUT = { builtin: 'layout', table: 'goods', edges: 'uses' } as const;

const bakery = (analyses: DashboardDef['analyses'], goods: readonly object[] = GOODS, uses: readonly object[] = USES): DashboardDef => ({
  meta: { title: 'a bakery' },
  data: { goods: { rows: goods as never, key: 'id' }, uses: { rows: uses as never } },
  relations: [
    { from: { table: 'uses', column: 'part' }, to: { table: 'goods', column: 'id' }, end: 'source' },
    { from: { table: 'uses', column: 'whole' }, to: { table: 'goods', column: 'id' }, end: 'target' },
  ],
  actors: {},
  encodings: [],
  defaultTable: 'goods',
  analyses,
});
const sessionOn = (def: DashboardDef) => buildDashboard(def, { analyses: allCalculations }).createSession();
type Session = ReturnType<typeof sessionOn>;

async function rowsOf(s: Session, columns: string[]): Promise<readonly Record<string, unknown>[]> {
  const result = await s.viewQuery({ columns, limit: 50 });
  if (!result.ok) throw new Error(result.rejected);
  return result.rows as readonly Record<string, unknown>[];
}

describe('a layout by its name', () => {
  it('lands a map that reads downward, along the ends the relations declare', async () => {
    const s = sessionOn(bakery({ map: { ...LAYOUT, algo: 'layered' } }));
    expect((await s.declareAnalysis('map')).materialized).toEqual(['x', 'y']);
    const y = Object.fromEntries((await rowsOf(s, ['id', 'y'])).map((row) => [row['id'], row['y'] as number]));
    expect(y['flour']).toBe(y['water']);
    expect(y['flour']!).toBeGreaterThan(y['dough']!);
    expect(y['dough']!).toBeGreaterThan(y['bread']!);
    expect(s.log.records.at(-1)!.value).toMatchObject({ def: { builtin: 'layout', algo: 'layered' } });
  });

  it('finds the declared ends of the tables it reads when the record names none', async () => {
    const plain = bakery({ map: { builtin: 'layout', algo: 'layered' } });
    const s = sessionOn({
      ...plain,
      data: { nodes: plain.data['goods']!, edges: plain.data['uses']! },
      relations: plain.relations!.map((relation) => ({ ...relation, from: { ...relation.from, table: 'edges' }, to: { ...relation.to, table: 'nodes' } })),
      defaultTable: 'nodes',
    });
    expect((await s.declareAnalysis('map')).gap).toBeUndefined();
    expect((await rowsOf(s, ['y'])).map((row) => row['y'])).toEqual([-280, -152, -24, -24, -24]);
  });

  it('lands a grid from two columns, and nothing for a row with nothing there', async () => {
    const s = sessionOn(bakery({ map: { ...LAYOUT, algo: 'grid', row: 'shelf', column: 'slot' } }));
    await s.declareAnalysis('map');
    const rows = await rowsOf(s, ['id', 'x', 'y']);
    expect(rows.slice(0, 4).map((row) => [row['x'], row['y']])).toEqual([[64, -216], [64, -120], [64, -24], [240, -24]]);
    expect([rows[4]!['x'] ?? null, rows[4]!['y'] ?? null]).toEqual([null, null]);
  });

  it('gives each layout its own two columns, and a stress beside a layered moves freely', async () => {
    const own = (algo: 'stress' | 'layered' | 'grid') => ({ ...LAYOUT, algo, xColumn: `${algo}_x`, yColumn: `${algo}_y` });
    const s = sessionOn(bakery({ layers: own('layered'), net: own('stress'), block: own('grid') }));
    for (const name of ['layers', 'net', 'block']) expect((await s.declareAnalysis(name)).gap).toBeUndefined();
    const alone = sessionOn(bakery({ net: own('stress') }));
    await alone.declareAnalysis('net');
    const pair = ['stress_x', 'stress_y'];
    expect(await rowsOf(s, pair)).toEqual(await rowsOf(alone, pair));
    const every = await rowsOf(s, ['layered_x', 'layered_y', 'grid_x', 'grid_y']);
    expect(every.map((row) => [row['layered_x'], row['layered_y']])).not.toEqual(every.map((row) => [row['grid_x'], row['grid_y']]));

    // the trap this avoids: into the SAME two columns, stress finds every node already placed
    const shared = sessionOn(bakery({ layers: { ...LAYOUT, algo: 'layered' }, net: { ...LAYOUT, algo: 'stress' } }));
    await shared.declareAnalysis('layers');
    const before = await rowsOf(shared, ['x', 'y']);
    await shared.declareAnalysis('net');
    expect(await rowsOf(shared, ['x', 'y'])).toEqual(before);
  });

  it('is rebuilt from the log alone, ends included', async () => {
    const source = sessionOn(bakery({ map: { ...LAYOUT, algo: 'layered', width: 90 } }));
    await source.declareAnalysis('map');
    const fresh = sessionOn(bakery({}));
    expect(await fresh.replay(JSON.stringify(source.log.records))).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
    expect(await rowsOf(fresh, ['x', 'y'])).toEqual(await rowsOf(source, ['x', 'y']));
  });

  it('places one node and no node', async () => {
    const one = sessionOn(bakery({ map: { ...LAYOUT, algo: 'layered' } }, GOODS.slice(0, 1), []));
    expect((await one.declareAnalysis('map')).gap).toBeUndefined();
    expect(await rowsOf(one, ['x', 'y'])).toMatchObject([{ x: 64, y: -24 }]);
    const none = sessionOn(bakery({ map: { ...LAYOUT, algo: 'layered' } }, [], []));
    expect((await none.declareAnalysis('map')).gap).toBeUndefined();
    expect(await rowsOf(none, ['x', 'y'])).toEqual([]);
  });
});

describe('what a declaration is refused for, before anything lands', () => {
  const refused = async (map: object) => {
    const s = sessionOn(bakery({ map: { ...LAYOUT, ...map } as never }));
    const out = await s.declareAnalysis('map');
    expect(out.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(0);
    return out.gap!.detail;
  };

  it('ends that disagree with the relations, and a cell column that is not there', async () => {
    expect(await refused({ algo: 'layered', from: 'whole', to: 'part' })).toBe(
      'analysis "map" runs its edges from "whole" to "part", and the relations of "uses" declare "part" the source and "whole" the target; remove "from" and "to" from the analysis, or change the ends on the relations',
    );
    expect(await refused({ algo: 'grid', row: 'shelf', column: 'place' })).toContain('reads its column numbers from column "place", which table "goods" does not have; the columns are id, shelf, slot');
  });

  it('keys of two types', async () => {
    const s = sessionOn(bakery({ map: { ...LAYOUT, algo: 'layered' } }, [{ id: 1 }, { id: 2 }], [{ part: '1', whole: '2' }]));
    await expect(s.declareAnalysis('map')).rejects.toThrow('the layout "layered" cannot read this network: 1 edge names a node by a key of another type');
  });
});

it('the runnable example in the guide draws what the guide says', async () => {
  const said = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  try {
    await import(/* @vite-ignore */ fileURLToPath(new URL('../../examples/network-layouts.mjs', import.meta.url))); // it checks its own answers
    expect(JSON.parse(String(said.mock.calls.at(-1)?.[0])).pantry.toast).toBeNull();
  } finally {
    said.mockRestore();
  }
});
