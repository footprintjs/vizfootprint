import { describe, expect, it } from 'vitest';
import type { SelfSelectedNeighbourhood } from '../../contract/selection.js';
import type { NetworkNode } from './types.js';
import { walkedNodes } from './walkedNodes.js';

const day = (n: number) => new Date(Date.UTC(2026, 2, n));
const node = (id: string, cell?: unknown): NetworkNode => ({ id, x: 0, y: 0, ...(cell === undefined ? {} : { cell }) });
const walk = (seed: unknown, ids: readonly unknown[]): SelfSelectedNeighbourhood => ({ fields: ['from', 'to'], seed, derivation: 'ego', hops: 1, ids });
const named = (seed: unknown, ids: readonly unknown[], nodes: readonly NetworkNode[]) => {
  const { reached, seed: from } = walkedNodes(walk(seed, ids), nodes);
  return { reached: [...reached], seed: from };
};

describe('walkedNodes', () => {
  it('names a node by its text, whatever kind of key the edges hold', () => {
    expect(named('7', [7, 8], [node('7'), node('8', 8), node('9')])).toEqual({ reached: ['7', '8'], seed: '7' });
  });

  it('names the node of the same moment, whichever way each table writes a date', () => {
    const [first, second] = [String(day(1)), String(day(2))];
    const dated = [node(first, day(1)), node(second, day(2))];
    for (const write of [day, (n: number) => day(n).toISOString(), (n: number) => day(n).toISOString().slice(0, 10)]) {
      expect(named(write(1), [write(1), write(2)], dated)).toEqual({ reached: [first, second], seed: first });
    }
    expect(named(day(1), [day(1)], [node('2026-03-01')])).toEqual({ reached: ['2026-03-01'], seed: '2026-03-01' });
  });

  it('prefers the node with the very text over another node of the same moment', () => {
    const [short, full] = ['2026-03-01', '2026-03-01T00:00:00.000Z'];
    expect(named(short, [full, short], [node(full), node(short)])).toEqual({ reached: [full, short], seed: short });
  });

  it('keeps the text of a key that no drawn node has', () => {
    expect(named('gone', ['gone', '2026-03-09'], [node('a')])).toEqual({ reached: ['gone', '2026-03-09'], seed: 'gone' });
  });

  it('gives no seed to a record that names none, and never the node whose key is the text "null"', () => {
    expect(named(null, ['null'], [node('null')])).toEqual({ reached: ['null'], seed: null });
  });
});
