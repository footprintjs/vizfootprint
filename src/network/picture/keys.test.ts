import { describe, expect, it } from 'vitest';
import { networkOfPairs } from './network.fixture.js';
import { networkPicture } from './picture.js';
import type { NetworkMark, NetworkPicture } from './types.js';

/** 0 at the top. Below it, from the left: 2, 1. Then 3. Node 4 has no place. */
const PLACES = [{ x: 100, y: 0, r: 8 }, { x: 200, y: 100, r: 8 }, { x: 0, y: 100, r: 8 }, { x: 100, y: 200, r: 8 }, undefined];
const PAIRS = [[0, 4], [0, 1], [0, 2], [1, 3], [2, 3], [3, 3]] as const;
const directed = networkPicture(networkOfPairs(5, PAIRS), PLACES);
const undirected = networkPicture(networkOfPairs(5, PAIRS, false), PLACES);

/** Press the keys one after another, and answer every place on the way. */
const press = (picture: NetworkPicture, from: NetworkMark | undefined, ...keys: string[]) => keys.map((key) => (from = picture.next(from, key)));

describe('keys between nodes', () => {
  it('go down and up the page, line by line, and stay at its ends', () => {
    expect(press(directed, { node: 0 }, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown')).toEqual([{ node: 2 }, { node: 1 }, { node: 3 }, { node: 3 }]);
    expect(press(directed, { node: 1 }, 'ArrowUp', 'ArrowUp', 'ArrowUp')).toEqual([{ node: 2 }, { node: 0 }, { node: 0 }]);
  });

  it('go to the first and the last node from anywhere', () => {
    for (const from of [undefined, { node: 2 }, { edge: 3 }]) {
      expect(directed.next(from, 'Home')).toEqual({ node: 0 });
      expect(directed.next(from, 'End')).toEqual({ node: 3 });
    }
  });

  it('start at the first node from nowhere, or from a mark that is not drawn', () => {
    for (const from of [undefined, { node: 4 }, { node: 99 }, { edge: 0 }, { edge: 99 }]) {
      expect(directed.next(from, 'ArrowRight'), JSON.stringify(from)).toEqual({ node: 0 });
      expect(directed.next(from, 'Escape')).toBeUndefined();
    }
  });

  it('lead nowhere when they are not ours, or when there is nothing to go to', () => {
    for (const key of ['a', 'Enter', 'Tab', 'PageDown']) for (const from of [undefined, { node: 0 }, { edge: 1 }]) expect(directed.next(from, key)).toBeUndefined();
    expect(directed.next({ node: 0 }, 'Escape')).toBeUndefined();
    expect(directed.next({ node: 0 }, 'ArrowLeft')).toBeUndefined(); // nothing comes in
    const empty = networkPicture(networkOfPairs(1, []), [undefined]);
    for (const key of ['ArrowDown', 'Home', 'End']) expect(empty.next(undefined, key)).toBeUndefined();
  });
});

describe('keys along edges with a direction', () => {
  it('right follows an edge out and lands on its target, left goes back', () => {
    expect(press(directed, { node: 0 }, 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'))
      .toEqual([{ edge: 1, from: 'source' }, { node: 1 }, { edge: 3, from: 'source' }, { node: 3 }]);
    expect(press(directed, { node: 3 }, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'))
      .toEqual([{ edge: 3, from: 'target' }, { node: 1 }, { edge: 1, from: 'target' }, { node: 0 }]);
    expect(press(directed, { node: 0 }, 'ArrowRight', 'ArrowLeft')).toEqual([{ edge: 1, from: 'source' }, { node: 0 }]);
    expect(press(directed, { node: 3 }, 'ArrowLeft', 'ArrowRight')).toEqual([{ edge: 3, from: 'target' }, { node: 3 }]);
  });

  it('down and up step through the edges beside it, those that go out or those that come in, and only the drawn ones', () => {
    expect(press(directed, { node: 0 }, 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp').map((mark) => (mark as { edge: number }).edge)).toEqual([1, 2, 2, 1, 1]);
    expect(press(directed, { node: 3 }, 'ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowDown')).toEqual([3, 4, 5, 5].map((edge) => ({ edge, from: 'target' })));
  });

  it('escape goes back to the node the edge was stepped onto from, and a pressed edge counts as left from its source', () => {
    expect(press(directed, { node: 3 }, 'ArrowLeft', 'Escape')).toEqual([{ edge: 3, from: 'target' }, { node: 3 }]);
    expect(directed.next(directed.markAt({ x: 150, y: 50 }, 6), 'Escape')).toEqual({ node: 0 });
    expect(directed.next({ edge: 1 }, 'ArrowDown')).toEqual({ edge: 2, from: 'source' });
  });

  it('an edge to itself is left at its node, both ways', () => {
    for (const from of ['source', 'target'] as const) for (const key of ['ArrowRight', 'ArrowLeft', 'Escape']) expect(directed.next({ edge: 5, from }, key)).toEqual({ node: 3 });
  });
});

describe('keys along edges with no direction', () => {
  const chain = (pairs: readonly (readonly [number, number])[]) => networkPicture(networkOfPairs(3, pairs, false), [0, 100, 200].map((x) => ({ x, y: 0, r: 8 })));

  it('right goes on along a chain and left comes back, whichever end each row names first', () => {
    for (const pairs of [[[0, 1], [1, 2]], [[1, 0], [2, 1]], [[1, 0], [1, 2]]] as const) {
      const picture = chain(pairs), nodesOf = (marks: (NetworkMark | undefined)[]) => marks.filter((mark) => mark && 'node' in mark);
      expect(nodesOf(press(picture, { node: 0 }, 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'))).toEqual([{ node: 1 }, { node: 2 }]);
      expect(nodesOf(press(picture, { node: 2 }, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'))).toEqual([{ node: 1 }, { node: 0 }]);
      expect(picture.next({ node: 2 }, 'ArrowRight')).toBeUndefined();
      expect(picture.next({ node: 0 }, 'ArrowLeft')).toBeUndefined();
    }
  });

  it('left and escape lead back from an edge, and a pressed edge counts as left from its start', () => {
    const picture = chain([[1, 0], [1, 2]]);
    expect(press(picture, { node: 0 }, 'ArrowRight', 'ArrowLeft')).toEqual([{ edge: 0, from: 'target' }, { node: 0 }]);
    expect(press(picture, { node: 0 }, 'ArrowRight', 'Escape')).toEqual([{ edge: 0, from: 'target' }, { node: 0 }]);
    expect(press(picture, { node: 1 }, 'ArrowLeft', 'Escape')).toEqual([{ edge: 0, from: 'source' }, { node: 1 }]);
    expect(picture.next({ edge: 0 }, 'Escape')).toEqual({ node: 0 });
  });

  it('goes the same ways as a network whose edges all run from the earlier node', () => {
    const earlierFirst = networkPicture(networkOfPairs(5, PAIRS), PLACES);
    const turned = networkPicture(networkOfPairs(5, PAIRS.map(([a, b]) => [b, a] as const), false), PLACES);
    const place = (mark: NetworkMark | undefined) => mark && ('node' in mark ? mark : { edge: mark.edge });
    for (const picture of [undirected, turned]) for (const { node } of picture.nodes) {
      for (const keys of [['ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowRight'], ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowLeft'], ['ArrowLeft', 'ArrowDown', 'ArrowDown', 'Escape']]) {
        expect(press(picture, { node }, ...keys).map(place), `${node}: ${keys.join()}`).toEqual(press(earlierFirst, { node }, ...keys).map(place));
      }
    }
  });
});
