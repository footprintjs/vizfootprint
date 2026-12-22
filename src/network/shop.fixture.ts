/** A small shop for the examples: areas, their departments, and the things in them. */
import { expect } from 'vitest';
import type { Row } from '../data/types.js';
import { mapAt, type NetworkMap } from './map.js';
import { networkOf } from './network.js';
import { treeOf, type NodeTree } from './tree.js';

export const THINGS: readonly Row[] = [
  { id: 'door', area: 'front' },
  { id: 'oven', area: 'back', dept: 'bakery' },
  { id: 'mixer', area: 'back', dept: 'bakery' },
  { id: 'shelf', area: 'back', dept: 'store' },
  { id: 'till', area: 'front', dept: 'sales' },
  { id: 'van' },
];
/** The same shop with a row for each area and department, and an office with nothing in it. */
export const WITH_BOXES: readonly Row[] = [...THINGS, { id: 'front', area: 'front' }, { id: 'back', area: 'back' }, { id: 'bakery', area: 'back', dept: 'bakery' }, { id: 'office', area: 'back', dept: 'office' }];

export function answered<T extends object>(answer: T | { readonly rejected: string }): T {
  expect(answer).not.toHaveProperty('rejected');
  return answer as T;
}
export function treeOfShop(rows: readonly Row[], ties: readonly (readonly [unknown, unknown])[] = [], { boxRows = false, directed = true } = {}): NodeTree {
  const network = answered(networkOf(rows, ties.map(([from, to]) => ({ from, to })), { key: 'id', source: 'from', target: 'to' }, { directed }));
  return answered(treeOf(network, rows, { key: 'id', levels: ['area', 'dept'], boxRows }));
}
export const mapOf = (tree: NodeTree, ...path: unknown[]): NetworkMap => answered(mapAt(tree, path));
/** The lines of a map in words: `oven > shelf`, and `front > store ×2` for a lifted one. */
export const linesOf = ({ nodes, edges }: NetworkMap): string[] =>
  edges.map(({ source, target, rows }) => `${String(nodes[source]!.key)} > ${String(nodes[target]!.key)}${rows === undefined ? '' : ` ×${rows.length}`}`);
