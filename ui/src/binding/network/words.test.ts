import { describe, expect, it } from 'vitest';
import type { NetworkMark } from 'vizfootprint/interaction';
import { networkDescription } from './description.js';
import { NAMES, PLACES, point, recipe, UNKEYED } from './recipe.fixture.js';
import { blank, cellName, markWords, networkNotes, plainName } from './words.js';

const words = (frame: Parameters<typeof markWords>[0], mark: NetworkMark) => markWords(frame, mark, plainName);

describe('the words for a person', () => {
  it('says what is drawn and which way an edge points', () => {
    expect(networkNotes(recipe())).toEqual(['4 nodes and 4 edges.', 'Each edge points from uses to makes.']);
    expect(networkNotes({ ...recipe(), labels: { source: 'need', target: 'result' } })[1]).toBe('Each edge points from need to result.');
    expect(networkNotes(recipe({ directed: false }))).toEqual(['4 nodes and 4 edges.']);
    expect(networkNotes(recipe({ places: PLACES.slice(0, 1), ends: [] }))).toEqual(['1 node and 0 edges.']);
    expect(networkNotes(recipe({ places: [], ends: [] }))).toEqual(['There are no nodes to draw.']);
  });

  it('says what else the drawing knows of an edge right after its ends, and selects by that column', () => {
    const plain = recipe(), [mark] = plain.picture.edges, at = { edge: mark!.edge };
    expect(words({ ...plain, edgeFacts: { wordsOf: () => [] } }, at)).toBe(words(plain, at));
    const facts = { wordsOf: ({ row }: { readonly row: number }) => [`row ${row}`], field: 'how', cellOf: ({ row }: { readonly row: number }) => (row === mark!.row ? 'hand' : 'oven') };
    const chosen = { ...plain, edgeFacts: facts, edgeSelection: recipe({ selected: [point('steps', 'how', 'hand')] }).edgeSelection };
    expect(words(chosen, at)).toBe(`${words(plain, at).split('. ')[0]!.replace(/\.$/, '')}. row ${mark!.row}. Selected.`);
    expect(plain.picture.edges.map((edge) => words(chosen, { edge: edge.edge }).includes('Selected'))).toEqual(plain.picture.edges.map((edge) => edge === mark));
  });

  it('says every reason, for one and for several', () => {
    const one = recipe({
      keyOf: (i) => (i === 4 ? null : i === 1 ? 1 : NAMES[i]), places: [...PLACES.slice(0, 3), undefined, { x: 0, y: 900, r: 5 }], ends: [[0, 2], [2, 3]],
      more: [{ uses: 'flour' }, { uses: '1', makes: 'dough' }], selected: [point('items', 'item', 'yeast')],
    });
    expect(networkNotes(one)).toEqual([
      '3 nodes and 1 edge.', 'Each edge points from uses to makes.',
      'Not drawn: 1 node with no key, 1 node with no place, 1 edge with an end missing, 1 edge to a node that is not in the table, 1 edge of a node with no place.',
      '1 edge names a node by a key of another type (an edge holds the text "1" and the node the number 1); make the columns one type.',
      'A layout has to give every node a place.',
      'Selected, but not in the table now: 1 node.',
    ]);
    const two = recipe({ places: [{ x: 0, y: 0, r: 50 }, { x: 5, y: 0, r: 50 }, { x: 10, y: 0, r: 50 }, { x: 500, y: 0, r: 5 }], more: [{}, { uses: 'flour' }] });
    expect(networkNotes(two).slice(2)).toEqual(['Not drawn: 2 edges with an end missing, 2 edges between nodes that leave them no room.', '3 nodes lie over or under another.']);
  });

  it('says how many lines run behind a node only when somebody looked and there are some', () => {
    const frame = recipe();
    const at = (edgesBehindNodes: number | 'not checked') => networkNotes({ ...frame, picture: { ...frame.picture, counts: { ...frame.picture.counts, edgesBehindNodes } } }).slice(2);
    expect([at('not checked'), at(0), at(1), at(2)]).toEqual([[], [], ['1 edge runs behind a node.'], ['2 edges run behind a node.']]);
  });

  it('says which selected edges left the table, beside the nodes', () => {
    const gone = recipe({ selected: [point('items', 'item', 'yeast'), point('steps', 'step', 's9')] });
    expect(networkNotes(gone).at(-1)).toBe('Selected, but not in the table now: 1 node, 1 edge.');
  });

  it('leaves out the same rows as the description does', () => {
    const frame = recipe({ keyOf: (i) => (i === 3 ? null : NAMES[i]), more: [{ uses: 'flour' }, {}] });
    const spoken = networkNotes(frame).find((note) => note.startsWith('Not drawn'))!.match(/\d+/g)!.map(Number);
    expect(spoken.reduce((a, b) => a + b)).toBe(networkDescription(frame).omitted);
  });

  it('names a node with its edges, and an edge with both ends', () => {
    const frame = recipe({ selected: [point('items', 'item', 'dough'), point('steps', 'step', 's0')] });
    expect(words(frame, { node: 2 })).toBe('dough. 2 edges in, 2 out. Selected.');
    expect(words(frame, { node: 0 })).toBe('flour. 0 edges in, 1 out.');
    expect(words(frame, { edge: 0 })).toBe('Edge from flour to dough. Selected.');
    expect(words(frame, { edge: 2, from: 'target' })).toBe('Edge from dough to bread. 1 of 2 with these ends.');
  });

  it('claims no way where there is no direction', () => {
    const frame = recipe({ directed: false });
    for (const { node } of frame.picture.nodes) expect(words(frame, { node })).toMatch(/^\w+\. \d edges?\.$/);
    expect(words(frame, { edge: 0 })).toBe('Edge between flour and dough.');
    expect(words(frame, { edge: 0, from: 'target' })).toBe('Edge between dough and flour.');
  });

  it('says which of several edges it is, and when a press takes them all', () => {
    const half = recipe({ stepOf: (i) => (i === 3 ? null : i) });
    expect(words(half, { edge: 2 })).toBe('Edge from dough to bread. 1 of 2 with these ends.');
    expect(words(half, { edge: 3 })).toBe('Edge from dough to bread. 2 of 2 with these ends. 2 are selected together.');
    expect(words(recipe({ columns: UNKEYED }), { edge: 2 })).toBe('Edge from dough to bread. 1 of 2 with these ends. 2 are selected together.');
    expect(words(recipe({ columns: UNKEYED }), { edge: 0 })).toBe('Edge from flour to dough.');
    // both ways between two nodes, and one at a node: with no direction the first two read alike
    const both = { ends: [[2, 3], [3, 2], [3, 2], [1, 1]], columns: UNKEYED };
    const said = (directed: boolean) => [0, 1, 2, 3].map((edge) => words(recipe({ ...both, directed }), { edge }));
    expect(said(true)).toEqual([
      'Edge from dough to bread.', 'Edge from bread to dough. 1 of 2 with these ends. 2 are selected together.',
      'Edge from bread to dough. 2 of 2 with these ends. 2 are selected together.', 'Edge from water to water.',
    ]);
    expect(said(false)).toEqual([
      'Edge between dough and bread. 1 of 3 with these ends.', 'Edge between bread and dough. 2 of 3 with these ends. 2 are selected together.',
      'Edge between bread and dough. 3 of 3 with these ends. 2 are selected together.', 'Edge between water and water.',
    ]);
  });

  it('writes a key as a person does', () => {
    expect([0, false, '', new Date(Date.UTC(2026, 2, 1)), new Date(Date.UTC(2026, 2, 1, 6, 30))].map(plainName)).toEqual(['0', 'false', '', '2026-03-01', '2026-03-01T06:30:00.000Z']);
  });

  it('writes a cell that names something with its digits as they are, a broken date too, and knows when there is nothing to see', () => {
    expect([2019, 1234.5, null, undefined, 'Oven', true, new Date(Date.UTC(2026, 2, 1))].map(cellName)).toEqual(['2019', '1234.5', '', '', 'Oven', 'true', '2026-03-01']);
    expect(() => cellName(new Date(NaN))).not.toThrow();
    expect(['', ' \n', '\u200b\u2060', '\u2066\u2069'].map(blank)).toEqual([true, true, true, true]);
    expect(['0', ' a ', '\u200ba'].map(blank)).toEqual([false, false, false]);
  });
});
