import { describe, expect, it } from 'vitest';
import { travelPositionKey, type TravelPosition } from './travelPosition.js';

const base: TravelPosition = {
  cursor: 's4',
  extents: { sales: 4 },
  links: ['s2'],
  live: [['A', 's3']],
  cleared: [['B', 's1']],
  versions: { sales: 'v1', regions: null },
  writes: 3,
};

describe('travelPositionKey: one key per set of inputs a position\'s travel depends on', () => {
  it('the same inputs give the same key, however the iterables are handed in', () => {
    expect(travelPositionKey({ ...base, links: new Map([['e', 's2']]).values(), live: new Map([['A', 's3']]).entries() })).toBe(travelPositionKey(base));
  });

  it.each([
    ['the cursor', { cursor: 's5' }],
    ['no cursor', { cursor: null }],
    ['the rows the position names (one cursor is the head, then behind it)', { extents: undefined }],
    ['a longer extent', { extents: { sales: 6 } }],
    ['an edited edge', { links: ['s2', 's6'] }],
    ['a live source', { live: [['A', 's7']] }],
    ['a remembered source', { cleared: [] }],
    ['a data version', { versions: { sales: 'v2', regions: null } }],
    ['a record written', { writes: 4 }],
  ] as const)('%s moves it', (_name, change) => {
    expect(travelPositionKey({ ...base, ...change } as TravelPosition)).not.toBe(travelPositionKey(base));
  });

  it('no id is mistaken for a separator: a source moved from the live list to the remembered one is a new key', () => {
    expect(travelPositionKey({ ...base, live: [['A', 's3'], ['B', 's1']], cleared: [] })).not.toBe(travelPositionKey({ ...base, live: [['A', 's3']], cleared: [['B', 's1']] }));
  });
});
