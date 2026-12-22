import { describe, expect, it } from 'vitest';
import { bundlesOf, slotsOf, stepOf } from './bundle.js';
import { networkOfPairs } from './network.fixture.js';

const slots = (pairs: readonly (readonly [number, number])[], directed = true) => {
  const network = networkOfPairs(2, pairs, directed);
  return slotsOf(bundlesOf(network, () => true)[0]!, network);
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

describe('slotsOf', () => {
  it('parts edges of one direction evenly to both sides', () => {
    expect(slots([there])).toEqual([0]);
    expect(slots([there, there])).toEqual([-0.5, 0.5]);
    expect(slots([back, back, back])).toEqual([-1, 0, 1]);
  });

  it('keeps each edge of a two-way bundle to its own right-hand side', () => {
    expect(slots([there, back])).toEqual([0.5, -0.5]);
    expect(slots([back, there, there, back, there])).toEqual([-0.5, 0.5, 1.5, -1.5, 2.5]);
  });

  it('does not ask which end a row names first when there is no direction', () => {
    expect(slots([there, back, there], false)).toEqual([-1, 0, 1]);
    expect(slots([back, there, there], false)).toEqual([-1, 0, 1]);
  });
});

describe('stepOf', () => {
  it('is the usual step until the bundle would pass its spread', () => {
    expect(stepOf(2, 22)).toBe(22);
    expect(stepOf(6, 22)).toBe(22);
    for (const count of [7, 12, 40, 1000]) expect(stepOf(count, 22) * count).toBeCloseTo(132, 9);
  });
});
