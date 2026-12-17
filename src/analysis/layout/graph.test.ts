import { it, expect } from 'vitest';
import { DEFAULT_GRAPH_COLUMNS } from './contract.js';
import { adjacencyOf, distancesOf } from './graph.js';

it('an unknown endpoint cannot connect an isolated node', () => {
  const nodes = ['a', 'b', 'c'].map(id => ({ id }));
  const graph = adjacencyOf(nodes, [{ source: 'a', target: 'b' }, { source: 'c', target: '?' }], DEFAULT_GRAPH_COLUMNS);
  expect(graph.dropped).toBe(1);
  // Matrix cells are ordered pairs. Neither a nor b reaches c in either direction.
  const { d, disconnectedPairs } = distancesOf(graph);
  expect(disconnectedPairs).toBe(4);
  expect(Array.from(d)).toEqual([0, 1, 2, 1, 0, 2, 2, 2, 0]);
});
