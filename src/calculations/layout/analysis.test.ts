/** The act of a layout: two tables in, two columns out, whichever layout ran. What each layout draws is tested beside it. */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../statistics/index.js';
import type { ColumnInfo } from '../../data/types.js';
import { makeRng } from '../../fdr/rng.js';
import { layoutAnalysis, OMITTED_SUFFIX, type LayoutOptions } from './analysis.js';
import { DEFAULT_GRAPH_COLUMNS, LayoutError } from '../../analysis/layout/contract.js';
import { adjacencyOf, distancesOf } from '../../analysis/layout/graph.js';
import { place } from '../../analysis/layout/place.js';
import type { LayoutInput, NetworkLayout } from '../../analysis/layout/slot.js';

/** Bread: flour and water make dough, dough makes bread. */
const NODES: readonly DataRow[] = [{ id: 'bread' }, { id: 'dough' }, { id: 'flour' }, { id: 'water' }];
const EDGES: readonly DataRow[] = [
  { source: 'flour', target: 'dough' },
  { source: 'water', target: 'dough' },
  { source: 'dough', target: 'bread' },
];

async function columnsOf(opts: LayoutOptions, nodes: readonly DataRow[] = NODES, edges: readonly DataRow[] = EDGES) {
  const run = await layoutAnalysis(opts).run(nodes, { related: { [opts.edges ?? 'edges']: edges } });
  expect(run.result.ok).toBe(true);
  const [xs, ys] = [opts.xColumn ?? 'x', opts.yColumn ?? 'y'];
  const state = run.snapshot!.sharedState as Record<string, unknown>;
  return { x: state[xs] as (number | null)[], y: state[ys] as (number | null)[], omitted: state[`${xs} ${ys}${OMITTED_SUFFIX}`] };
}

describe('stress keeps every number it recorded before there was a slot', () => {
  it('for random networks, new and with some nodes already placed, zeros of both signs included', async () => {
    const rng = makeRng(20261221);
    const whole = (below: number) => Math.floor(rng.next() * below);
    const START = [0, -0, 3, -2.5, 'far', null, undefined, NaN];
    for (let at = 0; at < 80; at += 1) {
      const n = 2 + whole(14);
      const nodes = Array.from({ length: n }, (_, i): DataRow => ({ id: whole(8) === 0 ? null : i, x: START[whole(8)], y: START[whole(8)] } as DataRow));
      const edges = Array.from({ length: whole(20) }, (): DataRow => ({ source: String(whole(n + 1)), target: whole(n + 1) }));
      const seed = whole(100);

      // the three phases as they always ran, over the rows themselves
      const placedAt = (cell: unknown): cell is number => typeof cell === 'number' && Number.isFinite(cell);
      const kept = nodes.map((row) => placedAt(row['x']) && placedAt(row['y']));
      const wanted = place({
        distances: distancesOf(adjacencyOf(nodes, edges, DEFAULT_GRAPH_COLUMNS)),
        seed,
        iterations: 4,
        x0: nodes.map((row, i) => (kept[i] ? (row['x'] as number) : NaN)),
        y0: nodes.map((row, i) => (kept[i] ? (row['y'] as number) : NaN)),
        anchored: kept.map(Number),
      });
      const { x, y, omitted } = await columnsOf({ seed, iterations: 4 }, nodes, edges);
      expect(x).toEqual([...wanted.x]); // `toEqual` tells 0 from -0
      expect(y).toEqual([...wanted.y]);
      expect(omitted).toBeUndefined();
    }
  });
});

describe('layered and grid as an act', () => {
  it('records y growing upward: the first layer holds the largest y', async () => {
    const { x, y, omitted } = await columnsOf({ algo: 'layered' });
    expect(y).toEqual([-280, -152, -24, -24]);
    expect(x).toEqual([152, 152, 64, 240]);
    expect(omitted).toEqual({ nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 0 });
  });

  it('records the grid with row 0 on top, and nothing for a node with no cell', async () => {
    expect(await columnsOf({ algo: 'grid' })).toMatchObject({ x: [64, 240, 64, 240], y: [-24, -24, -120, -120] });
    const shelved = NODES.map((row, i) => ({ ...row, shelf: i === 1 ? null : i, slot: 0 }) as DataRow);
    expect(await columnsOf({ algo: 'grid', row: 'shelf', column: 'slot' }, shelved)).toMatchObject({ x: [64, null, 64, 64], y: [-24, null, -216, -312] });
  });

  it('takes the declared box, and places in its unit', async () => {
    const { y } = await columnsOf({ algo: 'layered', width: 10, height: 2 });
    expect(y).toEqual([-165, -83, -1, -1]);
  });

  it('places a row with no key nowhere, keeps every other row on its own place, and counts what it left out', async () => {
    const { x, y, omitted } = await columnsOf(
      { algo: 'layered' },
      [{ id: 'flour' }, { id: null }, { id: 'dough' }] as DataRow[],
      [{ source: 'flour', target: 'dough' }, { source: 'flour', target: 'salt' }, { source: null, target: 'dough' }] as DataRow[],
    );
    expect([x, y]).toEqual([[64, null, 64], [-24, null, -152]]);
    expect(omitted).toEqual({ nodesWithoutKey: 1, edgesWithoutEnd: 1, edgesWithoutNode: 1 });
  });

  it('lays out no node, one node and two', async () => {
    for (const algo of ['layered', 'grid'] as const) {
      expect((await columnsOf({ algo }, [], [])).x).toEqual([]);
      expect((await columnsOf({ algo }, NODES.slice(0, 1), [])).x).toEqual([64]);
      expect((await columnsOf({ algo }, NODES.slice(0, 2), [])).x).toHaveLength(2);
    }
  });

  it('refuses what the reader refuses, and edges that would be missing on the map, by the layout’s name', async () => {
    await expect(columnsOf({ algo: 'layered' }, [{ id: 'flour' }, { id: 'flour' }])).rejects.toThrow('the layout "layered" cannot read this network: two node rows hold the text "flour"');
    await expect(columnsOf({ algo: 'grid' }, [{ id: 1 }, { id: 2 }], [{ source: '1', target: 2 }])).rejects.toThrow(
      'the layout "grid" cannot read this network: 1 edge names a node by a key of another type (an edge holds the text "1" and the node the number 1); make the columns one type',
    );
  });

  it('reads its own columns and not its last positions', () => {
    expect(layoutAnalysis({ algo: 'layered' }).def.inputs).toEqual([{ column: 'id', role: 'identifier' }]);
    expect(layoutAnalysis({ algo: 'grid', row: 'shelf', column: 'slot' }).def.inputs).toEqual([
      { column: 'id', role: 'identifier' },
      { column: 'shelf', role: 'y' },
      { column: 'slot', role: 'x' },
    ]);
    expect(layoutAnalysis({ algo: 'grid', table: 'goods' }).id).toBe('layout:grid:goods');
  });
});

describe('what the options say against each other, the relations and the table', () => {
  const problemsOf = (opts: LayoutOptions, columns = ['id', 'shelf']) => layoutAnalysis(opts).def.judgeTable?.('goods', columns.map((name) => ({ name }) as ColumnInfo));
  const refusal = (opts: LayoutOptions) => expect(() => layoutAnalysis(opts));

  it('refuses an unknown layout, an option of another layout, and a box with no size', () => {
    refusal({ algo: 'spring' as never }).toThrow(new LayoutError('there is no layout "spring"; the layouts are stress, layered, grid'));
    refusal({ algo: 'layered', iterations: 4 }).toThrow(new LayoutError('"iterations" is an option of the layout "stress", and the layout "layered" takes width, height'));
    refusal({ algo: 'grid', width: 0, height: Infinity }).toThrow(new LayoutError('"width" must be a number above 0, and it is 0; "height" must be a number above 0, and it is Infinity'));
    refusal({ algo: 'grid', column: 'slot' }).toThrow('"column" needs "row" beside it: name both columns, or neither to fill a block in row order');
  });

  it('takes the ends the relations declare, and refuses an analysis that turns them around', async () => {
    const ends = { source: 'source', target: 'target' };
    expect((await columnsOf({ algo: 'layered', ends }, NODES, EDGES)).y).toEqual([-280, -152, -24, -24]);
    const renamed = EDGES.map((row) => ({ part: row['source'], whole: row['target'] }) as DataRow);
    expect((await columnsOf({ algo: 'layered', ends: { source: 'part', target: 'whole' } }, NODES, renamed)).y).toEqual([-280, -152, -24, -24]);
    expect(problemsOf({ algo: 'layered', ends, from: 'source', to: 'target' })).toEqual([]);
    for (const algo of ['layered', 'stress'] as const) {
      expect(problemsOf({ algo, id: 'map', ends, from: 'target', to: 'source' })).toEqual([
        'analysis "map" runs its edges from "target" to "source", and the relations of "edges" declare "source" the source and "target" the target; remove "from" and "to" from the analysis, or change the ends on the relations',
      ]);
    }
    expect(problemsOf({ algo: 'layered', ends, to: 'whole' })).toHaveLength(1);
    expect(problemsOf({ algo: 'layered', ends, from: 'part' })).toHaveLength(1);
    // a plain stress never asked for the table's columns, and still does not
    expect(problemsOf({ algo: 'stress' })).toBeUndefined();
  });

  it('refuses a cell column the table does not have, and names the ones it has', () => {
    expect(problemsOf({ algo: 'grid', id: 'map', row: 'shelf', column: 'slot' })).toEqual([
      'analysis "map" reads its column numbers from column "slot", which table "goods" does not have; the columns are id, shelf',
    ]);
  });
});

describe('a layout of the host’s own', () => {
  /** Every node on one line, one step for each edge that comes in; a node nothing touches has no place. */
  const line: NetworkLayout = {
    name: 'line',
    place: ({ nodes, edges, options }) =>
      nodes.map((_, v) => (edges.some(({ source, target }) => source === v || target === v) ? { x: Number(options?.['step'] ?? 1) * edges.filter(({ target }) => target === v).length, y: v } : null)),
  };

  it('runs in place of a built-in: its places land turned over, and null lands as an empty cell', async () => {
    const { x, y } = await columnsOf({ layout: line, options: { step: 10 } }, [...NODES, { id: 'salt' }]);
    expect(x).toEqual([10, 20, 0, 0, null]);
    expect(y).toEqual([0, -1, -2, -3, null]);
    expect(layoutAnalysis({ layout: line }).id).toBe('layout:line:nodes');
  });

  it('is handed plain data it may change, the box, the direction and its own options', async () => {
    const seen: LayoutInput[] = [];
    const nosy: NetworkLayout = {
      name: 'nosy',
      place: (input) => {
        seen.push(structuredClone(input) as LayoutInput);
        (input.edges as LayoutInput['edges'][number][]).sort((a, b) => a.source - b.source).forEach((edge) => Object.assign(edge, { source: edge.target }));
        Object.assign(input.nodes[0]!, { width: 5 });
        expect(input.nodes.slice(1).every((node) => node.width !== 5)).toBe(true);
        return input.nodes.map(() => null);
      },
    };
    const act = layoutAnalysis({ layout: nosy, width: 30, height: 20, options: { step: 2 } });
    const run = await act.run(NODES, { related: { edges: EDGES } });
    expect(run.result.ok).toBe(true);
    // what the run committed is not what the layout changed
    expect(run.snapshot!.sharedState['x y loaded']).toMatchObject({ edges: [[2, 1], [3, 1], [1, 0]] });
    await act.run(NODES, { related: { edges: EDGES } });
    expect(seen.pop()).toEqual(seen[0]);
    await columnsOf({ layout: nosy, directed: true });
    await columnsOf({ layout: nosy, ends: { source: 'source', target: 'target' } });
    expect(seen.map((input) => input.directed)).toEqual([false, true, true]);
    expect(seen[0]).toEqual({ nodes: NODES.map(() => ({ width: 30, height: 20 })), edges: [{ source: 2, target: 1 }, { source: 3, target: 1 }, { source: 1, target: 0 }], directed: false, options: { step: 2 } });
    expect(seen[1]!.options).toEqual({});
  });

  it('gets its options as a copy for each run, so what it or the host does to them later moves nothing', async () => {
    const greedy: NetworkLayout = {
      name: 'greedy',
      place: ({ nodes, options }) => nodes.map(() => ({ x: (options!['order'] as number[]).pop()!, y: 0 })),
    };
    const options = { order: [4, 3, 2, 1] };
    const act = layoutAnalysis({ layout: greedy, options });
    const placed = async () => (await act.run(NODES, { related: { edges: EDGES } })).snapshot!.sharedState['x'];
    expect(await placed()).toEqual([1, 2, 3, 4]);
    expect(await placed()).toEqual([1, 2, 3, 4]); // what a replay with the same module runs
    options.order.reverse();
    expect(await placed()).toEqual([1, 2, 3, 4]);
    expect(options.order).toEqual([1, 2, 3, 4]);
  });

  it('takes plain data as options, and only beside a layout that reads them', () => {
    expect(() => layoutAnalysis({ layout: line, options: { step: () => 4 } })).toThrow(/^the "options" of the layout "line" must be plain data, and these cannot be copied \(.+\); keep a function in the layout itself$/);
    expect(() => layoutAnalysis({ algo: 'grid', options: { cells: [] } })).toThrow(new LayoutError('"options" go to a "layout" of your own, and this names "grid"'));
    expect(() => layoutAnalysis({ options: {} })).toThrow('this names "stress"');
  });

  it('is refused by its name when it answers wrong, and may not stand beside a built-in', async () => {
    const answering = (answer: unknown): LayoutOptions => ({ layout: { name: 'shelf', place: () => answer as never } });
    for (const [answer, said] of [
      [[{ x: 1, y: 2 }], 'nodes: 4, places answered: 1'],
      [Array(5).fill({ x: 1, y: 2 }), 'nodes: 4, places answered: 5'],
      [Array(4).fill({ x: 1, y: NaN }), 'it answered { x: 1, y: NaN } for node 0'],
      [Array(4).fill('top'), 'it answered the text "top" for node 0'],
    ] as const) {
      const failed = columnsOf(answering(answer));
      await expect(failed).rejects.toThrow('the layout "shelf" must');
      await expect(failed).rejects.toThrow(said);
    }
    expect(() => layoutAnalysis({ algo: 'grid', layout: line })).toThrow('name "algo" or bring a "layout", not both: this names "grid" and brings "line"');
    expect(() => layoutAnalysis({ layout: line, seed: 4 })).toThrow('"seed" is an option of the layout "stress", and the layout "line" takes width, height');
  });
});
