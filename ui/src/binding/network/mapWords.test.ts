import { describe, expect, it, vi } from 'vitest';
import { createDashboardContext } from '../../chartContext/store.js';
import { bindChartContext } from '../bind.js';
import { networkSelected } from './chosen.js';
import { networkDescription } from './description.js';
import type { NetworkFrame } from './frame.js';
import { networkSelectedInside } from './mapChosen.js';
import { mapAnswer } from './mapWords.js';
import { recipe } from './recipe.fixture.js';
import { asks, lineAt, nameOf, nodeAt, shopMap, things, THINGS } from './shopMap.fixture.js';
import { markWords, networkNotes } from './words.js';

const WITH_BOXES = [...THINGS, { id: 'front', area: 'front' }, { id: 'back', area: 'back' }, { id: 'bakery', area: 'back', dept: 'bakery' }, { id: 'office', area: 'back', dept: 'office' }];
const notes = (frame: NetworkFrame) => networkNotes({ ...frame, nameOf });

describe('the words for a person on a map', () => {
  it('say where the person is, how much is here, and what each edge that is not here is', () => {
    expect(notes(shopMap([]))).toEqual(['The first map. 2 boxes and 1 node here, 2 lines.', 'Each edge points from from to to.', 'Not on this map: 2 edges inside a box here.']);
    expect(notes(shopMap(['back', 'bakery']))).toEqual(['Back of house, Bakery. 2 nodes here, 3 beside, 4 lines.', 'Each edge points from from to to.']);
    expect(notes(shopMap(['front', 'sales']))[2]).toBe('Not on this map: 4 edges elsewhere.');
    const lines = [['bakery', 'office'], ['oven', 'back'], ['ghost', 'oven'], ['ghost', 'van'], ['oven', 'nobody'], ['bakery', 'mixer']] as const;
    const holes = shopMap(['back', 'bakery'], { rows: [...WITH_BOXES, { id: 'ghost', dept: 'x' }, { id: null, area: 'back' }], lines, boxRows: true });
    expect(notes(holes)).toEqual([
      'Back of house, Bakery. 2 nodes here, 0 lines.',
      'Not drawn: 1 node with no key, 1 node with a hole in its levels, 1 edge to a node that is not in the table.',
      'Not on this map: 1 edge of the open box itself, 2 edges to a box around this map, 2 edges of a node with a hole in its levels.',
    ]);
  });

  it('say that nothing is inside, on an empty box and on an empty table', () => {
    expect(notes(shopMap(['back', 'office'], { rows: WITH_BOXES, boxRows: true, lines: [] }))[0]).toBe('Back of house, office. Nothing inside office, 0 lines.');
    expect(notes(shopMap([], { rows: [], lines: [] }))[0]).toBe('The first map. There are no nodes to draw, 0 lines.');
  });

  it('name a box, how many are inside and what a press does, here and beside', () => {
    const say = (frame: ReturnType<typeof shopMap>, key: unknown) => markWords(frame, nodeAt(frame, key), nameOf);
    const back = shopMap(['back']);
    expect(say(back, 'bakery')).toBe('Bakery, 2 inside, press to open. 2 lines in, 1 out.');
    expect(say(back, 'front')).toBe('Front of house, beside this map, 2 inside, press to open. 0 lines in, 1 out.');
    expect(say(back, 'van')).toBe('van, beside this map. 0 lines in, 1 out.');
    expect(say(shopMap([], { directed: false }), 'van')).toBe('van. 1 line.');
    expect(say(shopMap(['back'], { rows: WITH_BOXES, boxRows: true, lines: [] }), 'office')).toBe('office, nothing inside. 0 lines in, 0 out.');
    const twins = shopMap(['back'], { rows: [{ id: 'a', area: 'back', dept: 'support' }, { id: 'b', area: 'front', dept: 'support' }], lines: [] });
    expect(say(twins, 'support')).toBe('support, 1 inside, and it cannot open: a pick of the text "support" in column "dept" names another box too (the text "front", the text "support"), so it cannot open this one; give each of these boxes its own value in "dept". 0 lines in, 0 out.');
  });

  it('say more of a node and of a box that has a row, and of a box made from values its name alone', () => {
    const wordsOf = (key: unknown) => `${nameOf(key)}, open`;
    const say = (frame: ReturnType<typeof shopMap>, key: unknown) => markWords(frame, nodeAt(frame, key), nameOf, wordsOf);
    expect(say(shopMap([]), 'van')).toBe('van, open. 0 lines in, 1 out.');
    expect(say(shopMap(['back']), 'van')).toBe('van, open, beside this map. 0 lines in, 1 out.');
    expect(say(shopMap(['back']), 'bakery')).toBe('Bakery, 2 inside, press to open. 2 lines in, 1 out.');
    const rows = shopMap(['back'], { rows: WITH_BOXES, boxRows: true });
    expect(say(rows, 'bakery')).toBe('Bakery, open, 2 inside, press to open. 2 lines in, 1 out.');
    // a line says the names
    expect(markWords(rows, lineAt(rows, 'bakery', 'store'), nameOf, wordsOf)).toBe('Bakery to Store room, stands for 1 line.');
  });

  it('name a line that stands for others by both ends and how many, and one of a single row as an edge', () => {
    const say = (frame: ReturnType<typeof shopMap>, from: unknown, to: unknown) => markWords(frame, lineAt(frame, from, to), nameOf);
    expect(say(shopMap([]), 'front', 'back')).toBe('Front of house to Back of house, stands for 2 lines.');
    expect(say(shopMap([], { directed: false }), 'front', 'back')).toBe('Front of house and Back of house, stands for 2 lines.');
    expect(say(shopMap([]), 'van', 'back')).toBe('van to Back of house, stands for 1 line.');
    // with no direction the end the keyboard came from is said first
    const loose = shopMap([], { directed: false });
    expect(markWords(loose, { ...lineAt(loose, 'front', 'back'), from: 'target' }, nameOf)).toBe('Back of house and Front of house, stands for 2 lines.');
    expect(say(shopMap(['back', 'bakery']), 'mixer', 'oven')).toBe('Edge from mixer to oven.');
    // a row that names two boxes is a line of its own beside the lifted one, and is counted among its own kind only
    const both = shopMap([], { rows: WITH_BOXES, boxRows: true, lines: [['front', 'back'], ['door', 'oven'], ['back', 'front'], ['oven', 'door']], directed: false, keyed: false });
    expect(markWords(both, { edge: both.network.edges.findIndex(({ rows }) => !rows) }, nameOf)).toBe('Edge between Front of house and Back of house. 1 of 2 with these ends.');
  });

  it('say what is chosen inside a closed box and under a line, and call neither selected', () => {
    const frame = shopMap([], { selected: [things('id', 'oven', 'mixer', 'van'), asks('ask0', 'ask3')] });
    expect(markWords(frame, nodeAt(frame, 'back'), nameOf)).toBe('Back of house, 2 inside, press to open. 2 lines in, 0 out. 2 selected inside.');
    expect(markWords(frame, nodeAt(frame, 'van'), nameOf)).toBe('van. 0 lines in, 1 out. Selected.');
    expect(markWords(frame, lineAt(frame, 'front', 'back'), nameOf)).toBe('Front of house to Back of house, stands for 2 lines. 1 of them selected.');
    const [is, inside] = [networkSelected(frame), networkSelectedInside(frame)];
    expect(frame.picture.nodes.map((node) => [node.key, is(node), inside(node)])).toEqual([['front', false, 0], ['back', false, 2], ['van', true, 0]]);
    expect(frame.picture.edges.map((edge) => [is(edge), inside(edge)])).toEqual([[false, 1], [false, 0]]);
    // a network without boxes holds nothing inside
    const flat = recipe();
    expect(networkSelectedInside(flat)(flat.picture.nodes[0]!)).toBe(0);
  });

  it('light the boxes a pick of several names, and never count a node inside a closed box as gone', () => {
    const lit = shopMap(['back'], { selected: [things('dept', 'bakery', 'store')] });
    expect(lit.picture.nodes.filter(networkSelected(lit)).map(({ key }) => key)).toEqual(['bakery', 'store']);
    const closed = shopMap([], { selected: [things('id', 'oven', 'van')] });
    expect(notes(closed).join(' ')).not.toContain('not in the table');
    expect(networkDescription(closed).details).not.toHaveProperty('selectedNodesNotInTable');
    expect(notes(shopMap([], { selected: [things('id', 'oven', 'van', 'lamp')] })).at(-1)).toBe('Selected, but not in the table now: 1 node.');
  });

  it('say how many of the picked boxes are gone, in one sentence with the edges', () => {
    const some = shopMap(['back'], { selected: [things('dept', 'bakery', 'garden')] });
    expect(notes(some).at(-1)).toBe('Selected, but not in the table now: 1 box.');
    expect(networkDescription(some).details).toMatchObject({ nodesSelected: 1, selectedBoxesNotInTable: 1 });
    expect(notes(shopMap(['back'], { selected: [things('dept', 'bakery', 'garden', 'attic'), asks('ask0', 'ask9')] }))).toContain('Selected, but not in the table now: 2 boxes, 1 edge.');
    const all = shopMap(['back'], { selected: [things('dept', 'bakery', 'store')] });
    expect(notes(all).join(' ')).not.toContain('not in the table');
    expect(networkDescription(all).details).not.toHaveProperty('selectedBoxesNotInTable');
  });

  it('say why a pick shows the first map', () => {
    const last = (...selected: Parameters<typeof things>) => notes(shopMap([], { selected: [things(...selected)] })).at(-1);
    expect(last('id', 'lamp')).toBe('lamp is not in the table now.');
    expect(notes(shopMap([], { selected: [things('id', 'lamp')] })).join(' ')).not.toContain('Selected, but'); // said once
    expect(last('dept', 'garden')).toBe('garden is not in the table now.');
    expect(last('dept', 'garden', 'attic')).toBe('garden, attic are not in the table now.');
    expect(last('dept', 'a', 'b', 'c', 'd')).toBe('a, b, c and 1 more are not in the table now.');
    expect(last('colour', 'red')).toBe('What is picked names no place on the map.');
    for (const pick of [{ kind: 'interval', field: 'id', value: [5, 6] }, { kind: 'match', field: 'area', value: { values: ['front', 'back', null], exclude: true } }]) {
      const rows = THINGS.filter(({ id }) => id !== 'van');
      expect(notes(shopMap([], { rows, selected: [{ viewId: 'things', ...pick } as never] })).at(-1)).toBe('Nothing that is picked is in the table now.');
    }
  });

  it('name a selected line that this map does not draw, also one that is part of another line', () => {
    const last = (path: readonly string[], keys: readonly string[], directed = true) => notes(shopMap(path, { selected: [asks(...keys)], directed })).at(-1);
    expect(last(['front'], ['ask3'])).toBe('The edge from mixer to oven is still selected.');
    expect(last([], ['ask0'], false)).toBe('The edge between till and oven is still selected.');
    expect(last(['front'], ['ask2', 'ask3', 'ask4'])).toBe('The edge from oven to shelf and 2 more are still selected.');
    expect(last(['back', 'bakery'], ['ask3'])).not.toContain('still');
  });

  it('hand on why nothing was recorded, and what an empty press or a step did', () => {
    const done = { kind: 'dispatched', result: { ok: true } } as never;
    expect(mapAnswer({ kind: 'walk', mark: { node: 0 } }, { kind: 'refused', sentence: 'No walk here.' })).toBe('No walk here.');
    expect(mapAnswer({ kind: 'press' }, done)).toBe('Let go.');
    expect(mapAnswer({ kind: 'open', path: [] }, { kind: 'miss' })).toBe('This map is open already.');
    expect(mapAnswer({ kind: 'open', path: [] }, done)).toBeUndefined();
  });
});

it('looks through the whole network once for each draw, however many marks and words ask', () => {
  const frame = shopMap([], { selected: [things('id', 'oven')] });
  const chosen = vi.fn(frame.network.chosen);
  const counted = { ...frame, network: { ...frame.network, chosen } };
  networkNotes(counted);
  networkDescription(counted);
  counted.picture.nodes.map(networkSelected(counted));
  expect(chosen).toHaveBeenCalledTimes(1);
});

it('refuses a map that came without what knows boxes, with the way out', () => {
  const { boxes: _, ...frame } = shopMap([]);
  expect(() => networkNotes(frame)).toThrow('pass `boxes: networkBoxes` with a map of boxes');
});

describe('what the assistant reads of a map', () => {
  it('counts what is here, beside, and what became of each edge row', () => {
    const { details, marks, omitted } = networkDescription(shopMap(['back', 'bakery'], { selected: [things('id', 'oven'), asks('ask0')] }));
    expect(details).toEqual({
      openMap: 'back / bakery', boxes: 0, nodes: 2, beside: 3, lines: 4, directed: true, edgeRows: 'line 1, beside 4',
      selectedEdgesNotOnThisMap: 1, nodesSelected: 1, edgesSelected: 0,
    });
    expect([marks, omitted]).toEqual([9, 0]);
    expect(networkDescription(shopMap([], { lines: [], selected: [things('id', 'lamp')] })).details).toEqual({
      openMap: 'the first map', boxes: 2, nodes: 1, beside: 0, lines: 0, directed: true, edgeRows: 'none', selectedNodesNotInTable: 1, pickShowsNothing: 'it is not in the table now',
    });
    expect(networkDescription(shopMap([], { selected: [things('colour', 'red')] })).details).toMatchObject({ pickShowsNothing: 'it names no place on the map' });
  });

  it('leaves out the same rows as the person hears, and never needs more than sixteen details', () => {
    const rows = [...THINGS, { id: 'ghost', dept: 'x' }, { id: null }, { id: 1, area: 'back' }];
    const frame = shopMap(['back'], { rows, lines: [['ghost', 'oven'], ['oven', null], ['oven', '1'], ['till', 'oven'], ['oven', 'shelf']], selected: [things('id', 'oven', 1, 'lamp'), asks('ask3', 'ask4', 'ask9')] });
    const description = networkDescription({ ...frame, picture: { ...frame.picture, counts: { nodesWithoutPlace: 1, nodesOverlapping: 1, edgesWithoutPlace: 1, edgesWithoutRoom: 1, edgesBehindNodes: 0 } } });
    expect(description.details).toMatchObject({ notDrawn: 'nodesWithoutKey 1, nodesWithHole 1, nodesWithoutPlace 1, edgesWithoutPlace 1, edgesWithoutRoom 1', edgeRows: 'line 1, beside 1, unknown 3', keyTypesDiffer: true, selectedInsideBoxes: 1, nodesSelected: 1 });
    expect(description.omitted).toBe(8);
    expect(Object.keys(description.details!).length).toBeLessThanOrEqual(16);
  });

  it('names the columns a node says more with, beside the open map', () => {
    const more = { label: { field: 'title', label: 'Title' } };
    const { channels, details } = networkDescription(shopMap(['back']), more);
    expect(channels).toEqual({ ...networkDescription(shopMap(['back'])).channels, ...more });
    expect(details).toHaveProperty('openMap', 'back');
  });

  it('hides the names of the open boxes with every other value', () => {
    const rows = THINGS.map((row) => Object.fromEntries(Object.entries(row).map(([column, value]) => [column, `Zq-${String(value)}`])));
    const frame = shopMap(['Zq-back', 'Zq-bakery'], { rows, lines: [['Zq-oven', 'Zq-shelf']], selected: [things('dept', 'Zq-bakery'), asks('ask0')] });
    const [open, hidden] = [true, false].map((includeValues) => {
      const context = createDashboardContext({ includeValues });
      bindChartContext(context, { viewId: 'map' }).commit(networkDescription({ ...frame, nameOf }));
      return JSON.stringify(context.read());
    });
    expect(open).toContain('Zq-back / Zq-bakery');
    expect(hidden).not.toContain('Zq-');
  });
});
