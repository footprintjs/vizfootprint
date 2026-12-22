import { describe, expect, it } from 'vitest';
import { bundlesOf, lanesOf, startOf, stepOf } from './bundle.js';
import { networkOfPairs } from './network.fixture.js';

const lanes = (pairs: readonly (readonly [number, number])[], directed = true) => {
  const network = networkOfPairs(2, pairs, directed);
  return lanesOf(bundlesOf(network, () => true)[0]!, network);
};
const [there, back] = [[0, 1], [1, 0]] as const;

describe('bundlesOf', () => {
  it('puts the edges of one pair together, whichever end they name first, and leaves out a node that is not drawn', () => {
    const network = networkOfPairs(12, [[1, 11], [0, 1], [11, 1], [2, 2], [3, 1], [2, 2], [1, 11]]);
    expect(bundlesOf(network, (node) => node !== 3)).toEqual([
      { a: 1, b: 11, edges: [0, 2, 6] }, { a: 0, b: 1, edges: [1] }, { a: 2, b: 2, edges: [3, 5] },
    ]);
  });
});

describe('lanesOf', () => {
  it('parts edges of one direction evenly, with both sides open', () => {
    expect(lanes([there])).toEqual([{ edges: [0], slots: [0], sides: [1, -1] }]);
    expect(lanes([there, there])).toEqual([{ edges: [0, 1], slots: [-0.5, 0.5], sides: [1, -1] }]);
    expect(lanes([back, back, back])).toEqual([{ edges: [0, 1, 2], slots: [-1, 0, 1], sides: [1, -1] }]);
  });

  it('gives each way of a two-way bundle its own right-hand side and no other', () => {
    expect(lanes([back, there, there, back, there])).toEqual([
      { edges: [1, 2, 4], slots: [0.5, 1.5, 2.5], sides: [1] }, { edges: [0, 3], slots: [-0.5, -1.5], sides: [-1] },
    ]);
  });

  it('does not ask which end a row names first when there is no direction', () => {
    for (const pairs of [[there, back, there], [back, there, there]]) expect(lanes(pairs, false)).toEqual(lanes([there, there, there], false));
  });
});

describe('startOf', () => {
  it('is the source, or without a direction the node that comes first', () => {
    const [forward, turned, self] = [{ row: 0, source: 1, target: 4 }, { row: 0, source: 4, target: 1 }, { row: 0, source: 2, target: 2 }];
    expect([forward, turned, self].map((edge) => startOf(true, edge))).toEqual(['source', 'source', 'source']);
    expect([forward, turned, self].map((edge) => startOf(false, edge))).toEqual(['source', 'target', 'source']);
  });
});

describe('stepOf', () => {
  it('is the usual step until the bundle would pass its spread', () => {
    expect(stepOf(2, 22)).toBe(22);
    expect(stepOf(6, 22)).toBe(22);
    for (const count of [7, 12, 40, 1000]) expect(stepOf(count, 22) * count).toBeCloseTo(132, 9);
  });
});
