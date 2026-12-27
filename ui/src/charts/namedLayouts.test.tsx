// @vitest-environment jsdom
/** A layout by its name, from the definition to the drawing: a real session lays the network out, and the real network chart draws the columns it recorded. */
import { afterEach, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { networkRenderer } from '../contract/renderers.js';
import { selectionForView } from '../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type RenderState } from '../contract/types.js';
import { allCalculations } from 'vizfootprint/calculations';

const GOODS = [
  { id: 'bread', shelf: 2, slot: 0 },
  { id: 'dough', shelf: 1, slot: 0 },
  { id: 'flour', shelf: 0, slot: 0 },
  { id: 'water', shelf: 0, slot: 1 },
  { id: 'crumbs', shelf: null, slot: null },
];
const USES = [{ part: 'flour', whole: 'dough' }, { part: 'water', whole: 'dough' }, { part: 'dough', whole: 'bread' }];
const LAYOUT = { builtin: 'layout', table: 'goods', edges: 'uses' };
const silent = { emit() {}, hover() {}, navigate() {}, reencodeRequest() {} };

const mounts: { unmount(): void }[] = [];
afterEach(() => {
  act(() => mounts.splice(0).forEach((mounted) => mounted.unmount()));
  document.body.replaceChildren();
});

/** One session with both maps, each in its own two columns, and the drawing of the pair asked for. */
async function drawn(name: 'layers' | 'shelves') {
  const session = buildDashboard({
    data: { goods: { rows: GOODS, key: 'id' }, uses: { rows: USES } },
    defaultTable: 'goods',
    relations: [
      { from: { table: 'uses', column: 'part' }, to: { table: 'goods', column: 'id' }, end: 'source' },
      { from: { table: 'uses', column: 'whole' }, to: { table: 'goods', column: 'id' }, end: 'target' },
    ],
    actors: {},
    encodings: [],
    analyses: {
      layers: { ...LAYOUT, algo: 'layered', xColumn: 'layers_x', yColumn: 'layers_y' },
      shelves: { ...LAYOUT, algo: 'grid', row: 'shelf', column: 'slot', xColumn: 'shelves_x', yColumn: 'shelves_y' },
    },
  } as never, { analyses: allCalculations }).createSession();
  for (const each of ['layers', 'shelves']) expect((await session.declareAnalysis(each)).gap).toBeUndefined();
  const [x, y] = [`${name}_x`, `${name}_y`];
  const answer = await session.viewQuery({ columns: ['id', x, y], limit: 50 });
  if (!answer.ok) throw new Error(answer.rejected);
  const nodes = answer.rows as unknown as Record<string, unknown>[];
  const at = (id: string) => nodes.find((row) => row['id'] === id)!;
  const ties = USES.map((row) => ({ ...row, sx: at(row.part)[x], sy: at(row.part)[y], tx: at(row.whole)[x], ty: at(row.whole)[y] }));

  const selection = selectionForView([], 'net');

  const el = document.body.appendChild(document.createElement('div'));
  act(() => {
    const mounted = networkRenderer().mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'net', callbacks: silent, layers: { goods: silent, uses: silent } });
    mounts.push(mounted);
    mounted.update({
      rows: nodes, encodings: {}, selection, hover: null, theme: {}, size: { width: 480, height: 320 },
      layers: [
        { layerId: 'uses', table: 'uses', rows: ties, encodings: { source: 'part', target: 'whole', sourceX: 'sx', sourceY: 'sy', targetX: 'tx', targetY: 'ty' }, selection },
        { layerId: 'goods', table: 'goods', rows: nodes, encodings: { x, y, key: 'id' }, selection },
      ],
    } as unknown as RenderState);
  });
  const mark = (id: string) => el.querySelector(`[data-node="${id}"]`);
  /** The height of a node on the page: 0 is the top edge. */
  const down = (id: string) => {
    const height = Number(mark(id)!.getAttribute('cy') ?? NaN);
    expect(height).not.toBeNaN();
    return height;
  };
  return { el, mark, down };
}

it('draws the first layer at the top, and every layer below the one before it', async () => {
  const { down } = await drawn('layers');
  expect(down('flour')).toBe(down('water'));
  expect(down('flour')).toBeLessThan(down('dough'));
  expect(down('dough')).toBeLessThan(down('bread'));
});

it('draws row 0 of a grid at the top, and says that a node with no cell is missing', async () => {
  const { down, mark, el } = await drawn('shelves');
  expect(down('flour')).toBe(down('water'));
  expect(down('flour')).toBeLessThan(down('dough'));
  expect(down('dough')).toBeLessThan(down('bread'));
  expect(mark('crumbs')).toBeNull();
  expect(el.textContent).toContain('1 point is not drawn: it has no value to draw');
});
