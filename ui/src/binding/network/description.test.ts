import { describe, expect, it } from 'vitest';
import type { RenderSelection } from '../../contract/types.js';
import type { SelectionView } from '../../adapter/types.js';
import { createDashboardContext } from '../../chartContext/store.js';
import { bindChartContext } from '../bind.js';
import { networkSelected } from './chosen.js';
import { networkDescription } from './description.js';
import type { NetworkFrame } from './frame.js';
import { COLUMNS, NAMES, PLACES, point, recipe, UNKEYED } from './recipe.fixture.js';

const select = (viewId: string, more: object) => ({ viewId, ...more }) as SelectionView;

describe('networkDescription', () => {
  it('fills the fields the context has from the picture', () => {
    const frame = recipe();
    expect(networkDescription({ ...frame, title: 'Recipe', labels: { source: 'needs', target: 'gives' } })).toEqual({
      kind: 'network', title: 'Recipe', marks: 8, omitted: 0, selection: frame.selection,
      channels: { node: { field: 'item', label: 'item' }, source: { field: 'uses', label: 'needs' }, target: { field: 'makes', label: 'gives' } },
      details: { nodes: 4, edges: 4, directed: true },
    });
    expect(networkDescription(recipe({ directed: false })).details).toMatchObject({ directed: false });
    // what a node says beside its key, by column and label
    expect(networkDescription(frame, { badge: { field: 'left', label: 'Left' } }).channels).toEqual({ ...networkDescription(frame).channels, badge: { field: 'left', label: 'Left' } });
  });

  it('gives every reason its own count, and marks with omitted make up the rows', () => {
    const frame = recipe({
      keyOf: (i) => (i === 1 ? 1 : i === 4 ? null : i === 5 ? 'lonely' : NAMES[i]),
      places: [...PLACES.slice(0, 3), undefined, { x: 0, y: 900, r: 5 }, { x: 60, y: 50, r: 10 }],
      ends: [[0, 2], [2, 3], [0, 0]],
      more: [{ uses: 'flour' }, { uses: 'flour', makes: 'gone' }, { uses: '1', makes: 'dough' }],
    });
    const { marks, omitted, details } = networkDescription(frame);
    expect(details).toEqual({ nodes: 4, edges: 2, directed: true, nodesWithoutKey: 1, nodesWithoutPlace: 1, nodesOverlapping: 2, nodesWithoutEdges: 2, edgesWithoutEnd: 1, edgesWithoutNode: 2, edgesWithoutPlace: 1, keyTypesDiffer: true });
    expect(marks! + omitted!).toBe(6 + 6);
    const close = networkDescription(recipe({ places: [{ x: 0, y: 0, r: 50 }, { x: 5, y: 0, r: 50 }, { x: 10, y: 0, r: 50 }, { x: 500, y: 0, r: 5 }] }));
    expect([close.omitted, close.details!['edgesWithoutRoom']]).toEqual([2, 2]);
  });

  it('says nothing about lines behind nodes unless somebody looked', () => {
    expect(networkDescription(recipe()).details).not.toHaveProperty('edgesBehindNodes');
    expect(networkDescription(recipe({ around: true })).details).toHaveProperty('edgesBehindNodes', 0);
  });

  it('counts what is selected in each layer, and what is no longer in the table', () => {
    const details = (columns: typeof COLUMNS, ...selected: SelectionView[]) => networkDescription(recipe({ columns, selected })).details;
    expect(details(COLUMNS)).not.toHaveProperty('nodesSelected');
    expect(details(COLUMNS, point('items', 'item', 'dough'), point('steps', 'step', 's1'))).toMatchObject({ nodesSelected: 1, edgesSelected: 1 });
    expect(details(COLUMNS, select('items', { kind: 'match', field: 'item', value: { values: ['dough', 'yeast', 'salt'] } }))).toMatchObject({ nodesSelected: 1, selectedNodesNotInTable: 2 });
    expect(details(COLUMNS, point('items', 'item', 'yeast'))).toMatchObject({ nodesSelected: 0, selectedNodesNotInTable: 1 });
    expect(details(COLUMNS, select('items', { kind: 'match', field: 'item', value: { values: ['yeast'], exclude: true } }))).toMatchObject({ nodesSelected: 4 });
    expect(details(COLUMNS, select('items', { kind: 'match', field: 'item', value: { values: ['yeast'], exclude: true } }))).not.toHaveProperty('selectedNodesNotInTable');
    expect(details(COLUMNS, select('items', { kind: 'interval', field: 'item', value: null }))).not.toHaveProperty('selectedNodesNotInTable');
    expect(details(COLUMNS, select('items', { kind: 'interval', field: 'item', value: [1, 2] }))).not.toHaveProperty('selectedNodesNotInTable');
    expect(details(UNKEYED, select('steps', { kind: 'cell', field: 'uses x makes', fields: ['uses', 'makes'], value: ['dough', 'bread'] }))).toMatchObject({ edgesSelected: 2 });
    expect(details(COLUMNS, select('steps', { kind: 'neighbourhood', field: 'uses - makes', fields: ['uses', 'makes'], value: { seed: 'flour', derivation: 'ego', hops: 1, ids: ['flour', 'dough'] } }))).toMatchObject({ edgesSelected: 1 });
    // a clause on a column the drawing never read cannot be counted, so nothing is said
    expect(details(COLUMNS, point('items', 'shelf', 2), point('steps', 'grams', 5))).not.toHaveProperty('nodesSelected');
    expect(details(COLUMNS, point('items', 'shelf', 2), point('steps', 'grams', 5))).not.toHaveProperty('edgesSelected');
    expect(details(COLUMNS, select('items', { kind: 'match', field: 'shelf', value: { values: [1, 2, 3, 4, 5, 6] } }))).toEqual({ nodes: 4, edges: 4, directed: true });
    const mixed = networkDescription(recipe({ selected: [select('steps', { kind: 'cell', field: 'uses x grams', fields: ['uses', 'grams'], value: ['dough', 5] })] }));
    expect(mixed.details).not.toHaveProperty('edgesSelected'); // it knows one of the two columns, which is not enough to tell
    // an edge with an empty key cell is not the one that is selected
    expect(networkDescription(recipe({ stepOf: (i) => (i ? `s${i}` : null), selected: [point('steps', 'step', 's1')] })).details).toMatchObject({ edgesSelected: 1 });
    const dates = recipe({ keyOf: (i) => new Date(Date.UTC(2026, 0, i + 1)), selected: [select('items', { kind: 'match', field: 'item', value: { values: [new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 5, 1))] } })] });
    expect(networkDescription(dates).details).toMatchObject({ nodesSelected: 1, selectedNodesNotInTable: 1 });
    // one gone date held twice is one that is gone
    const twice = select('items', { kind: 'match', field: 'item', value: { values: [new Date(0), new Date(0), new Date(1)] } });
    expect(networkDescription(recipe({ keyOf: (i) => new Date(Date.UTC(2026, 0, i + 1)), selected: [twice] })).details).toMatchObject({ nodesSelected: 0, selectedNodesNotInTable: 2 });
  });

  it('carries the selections of both layers, and only a link makes an edge a filter of the nodes', () => {
    const selected = [point('items', 'item', 'dough'), point('steps', 'step', 's1')];
    const both = networkDescription(recipe({ selected }));
    const effects = (selection: RenderSelection | undefined) => [...selection!.clauses].map(([id, { response }]) => [id, response]);
    expect(effects(both.selection)).toEqual([['items', undefined], ['steps', 'highlight']]);
    const frame = recipe({ selected });
    const reaching = (...clauses: readonly (readonly [string, object])[]) =>
      effects(networkDescription({ ...frame, selection: { ...frame.selection!, clauses: new Map(clauses) as RenderSelection['clauses'] } }).selection);
    const [items, steps] = [frame.selection!.clauses.get('items')!, frame.edgeSelection!.clauses.get('steps')!];
    expect(reaching(['items', items])).toEqual([['items', undefined], ['steps', 'highlight']]);
    expect(reaching(['list', { ...items, response: 'filter' }], ['steps', { ...steps, response: 'filter' }], ['items', items]))
      .toEqual([['items', undefined], ['steps', 'filter'], ['list', 'filter']]);
    expect(reaching(['list', { ...items, response: 'filter' }])).toEqual([['steps', 'highlight'], ['list', 'filter']]);
    expect(networkDescription({ ...frame, selection: undefined }).selection).toBe(frame.edgeSelection);
    expect(networkDescription({ ...frame, edgeSelection: undefined }).selection).toBe(frame.selection);
    expect(networkDescription({ ...frame, edgeSelection: { ...frame.edgeSelection!, selfClauseId: null } }).selection).toBe(frame.selection);
    expect(networkDescription({ ...frame, selection: undefined, edgeSelection: undefined })).toMatchObject({ selection: undefined, marks: 8 });
  });

  it('counts the selected edges that left the table, and says nothing where a row left out may hold one', () => {
    const chosen = select('steps', { kind: 'match', field: 'step', value: { values: ['s1', 's8', 's9'] } });
    const details = (more: Parameters<typeof recipe>[0]) => networkDescription(recipe({ selected: [chosen], ...more })).details;
    expect(details({})).toMatchObject({ edgesSelected: 1, selectedEdgesNotInTable: 2 });
    expect(details({ more: [{ uses: 'flour', step: 's8' }] })).not.toHaveProperty('selectedEdgesNotInTable'); // s8 is in the table, and is not drawn
    expect(details({ more: [{ uses: 'flour', makes: 'gone', step: 's8' }] })).not.toHaveProperty('selectedEdgesNotInTable');
    expect(details({ columns: UNKEYED })).not.toHaveProperty('selectedEdgesNotInTable');
    expect(details({ selected: [point('steps', 'step', 's1')] })).not.toHaveProperty('selectedEdgesNotInTable');
    // a node with no place takes its edge out of the drawing, and not out of the table
    expect(details({ places: [PLACES[0], undefined, PLACES[2], PLACES[3]] })).toMatchObject({ edgesSelected: 0, selectedEdgesNotInTable: 2 });
  });

  it('never needs more than the sixteen details the context keeps', () => {
    const frame = recipe({ around: true, selected: [point('items', 'item', 'yeast'), point('steps', 'step', 's9')] });
    const omittedAll = { nodesWithoutKey: 1, edgesWithoutEnd: 1, edgesWithoutNode: 1 }, omittedNone = { nodesWithoutKey: 1, edgesWithoutEnd: 0, edgesWithoutNode: 0 };
    const counts = { nodesWithoutPlace: 1, nodesOverlapping: 1, edgesWithoutPlace: 1, edgesWithoutRoom: 1, edgesBehindNodes: 0 };
    const sizes = [omittedAll, omittedNone].map((omitted) => {
      const details = networkDescription({ ...frame, network: { ...frame.network, omitted, typesDiffer: 'yes' }, picture: { ...frame.picture, counts, nodes: [...frame.picture.nodes, { ...frame.picture.nodes[0]!, edgeCount: 0 }] } }).details!;
      for (const value of Object.values(details)) expect(['number', 'boolean']).toContain(typeof value);
      return Object.keys(details).length;
    });
    expect(sizes).toEqual([16, 15]);
  });

  it('hides every key and name from the committed context when values are withheld, and shows none in the details otherwise', () => {
    const keys = ['Zq-flour', 'Zq-water', 'Zq-dough', 'Zq-bread'];
    const selected = [
      select('items', { kind: 'match', field: 'item', value: { values: [keys[0], 'Zq-yeast'] } }),
      select('steps', { kind: 'neighbourhood', field: 'uses - makes', fields: ['uses', 'makes'], value: { seed: keys[2], derivation: 'ego', hops: 1, ids: keys } }),
    ];
    const frame = recipe({ keyOf: (i) => keys[i], stepOf: (i) => `Zq-step${i}`, selected, more: [{ uses: 'Zq-flour', makes: 'Zq-gone', step: 'Zq-last' }] });
    const committed = (includeValues: boolean) => {
      const context = createDashboardContext({ includeValues });
      bindChartContext(context, { viewId: 'recipe' }).commit(networkDescription({ ...frame, title: 'Recipe' }));
      return context.read().charts[0]!;
    };
    expect(JSON.stringify(committed(false))).not.toMatch(/Zq-/i);
    expect(committed(false)).toMatchObject({ marks: 8, omitted: 1, channels: { source: { field: 'uses' } }, selections: [{ kind: 'match' }, { kind: 'neighbourhood' }] });
    const open = committed(true);
    expect(open).not.toHaveProperty('partial');
    expect(JSON.stringify(open.details)).not.toMatch(/Zq-/i);
    expect(JSON.stringify(open.selections)).toMatch(/Zq-flour/);
    expect(open.details).toMatchObject({ edgesWithoutNode: 1, selectedNodesNotInTable: 1 });
  });

  it('names what is selected for the drawing as the counts do', () => {
    const selectedIn = (frame: NetworkFrame) => ({ nodes: frame.picture.nodes.filter(networkSelected(frame)).map(({ node }) => node), edges: frame.picture.edges.filter(networkSelected(frame)).map(({ edge }) => edge) });
    expect(selectedIn(recipe())).toEqual({ nodes: [], edges: [] });
    expect(selectedIn(recipe({ selected: [point('items', 'item', 'flour'), point('steps', 'step', 's2')] }))).toEqual({ nodes: [0], edges: [2] });
    // all but two, and one of the two is in no row
    const rest = recipe({ selected: [select('items', { kind: 'match', field: 'item', value: { values: ['flour', 'yeast'], exclude: true } })] });
    expect(selectedIn(rest)).toEqual({ nodes: [1, 2, 3], edges: [] });
    const none = recipe({ selected: [select('items', { kind: 'match', field: 'item', value: { values: NAMES, exclude: true } })] });
    for (const frame of [rest, none]) expect(networkDescription(frame).details).not.toHaveProperty('selectedNodesNotInTable');
  });
});
