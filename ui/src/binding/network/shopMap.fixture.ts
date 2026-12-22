/** One map of a small shop with boxes, drawn, for the tests of this folder. */
import { expect } from 'vitest';
import { grid, placesOnMap, type PlacedMap } from 'vizfootprint/analysis';
import type { Row } from 'vizfootprint/data';
import { mapAt, networkOf, networkPicture, treeOf, type Network, type NetworkMap, type NodeTree } from 'vizfootprint/interaction';
import type { SelectionView } from '../../adapter/types.js';
import { networkBoxes } from './boxes.js';
import type { NetworkFrame } from './frame.js';
import { own, point } from './recipe.fixture.js';

export const THINGS: readonly Row[] = [
  { id: 'door', area: 'front' },
  { id: 'oven', area: 'back', dept: 'bakery' },
  { id: 'mixer', area: 'back', dept: 'bakery' },
  { id: 'shelf', area: 'back', dept: 'store' },
  { id: 'till', area: 'front', dept: 'sales' },
  { id: 'van' },
];
export const LINES = [['till', 'oven'], ['door', 'oven'], ['oven', 'shelf'], ['mixer', 'oven'], ['van', 'mixer']] as const;
const SIZE = { width: 80, height: 30 };
const answered = <T extends object>(answer: T | { readonly rejected: string }): T => { expect(answer).not.toHaveProperty('rejected'); return answer as T; };

export interface ShopMap {
  readonly rows?: readonly Row[];
  readonly lines?: readonly (readonly [unknown, unknown])[];
  readonly boxRows?: boolean;
  readonly directed?: boolean;
  readonly selected?: readonly SelectionView[];
  readonly keyed?: boolean;
}
/** The map at `path`. `things` is the node layer, `asks` the edge layer, and an edge's key is `ask0`, `ask1`, … */
export function shopMap(path: readonly unknown[], { rows = THINGS, lines = LINES, boxRows = false, directed = true, selected = [], keyed = true }: ShopMap = {}): NetworkFrame & { readonly network: NetworkMap } {
  const columns = { key: 'id', source: 'from', target: 'to', ...(keyed && { edgeKey: 'ask' }) };
  const network = answered<Network>(networkOf(rows, lines.map(([from, to], at) => ({ from, to, ask: `ask${at}` })), columns, { directed }));
  const map = answered<NetworkMap>(mapAt(answered<NodeTree>(treeOf(network, rows, { key: 'id', levels: ['area', 'dept'], boxRows })), path));
  const { places } = answered<PlacedMap>(placesOnMap(map, { size: { width: 600, height: 400 }, sizes: map.nodes.map(() => SIZE), layout: grid }));
  return {
    network: map, boxes: networkBoxes, columns, picture: networkPicture(map, places.map((place) => place && { ...place, ...SIZE })),
    selection: own('things', selected), edgeSelection: own('asks', selected),
  };
}
/** The mark of a node or a box by its key, on the map or beside it. */
export const nodeAt = ({ network }: { readonly network: NetworkMap }, key: unknown) => ({ node: network.nodes.findIndex((node) => node.key === key) });
/** The mark of the line between two keys. */
export const lineAt = ({ network: { nodes, edges } }: { readonly network: NetworkMap }, from: unknown, to: unknown) => ({ edge: edges.findIndex(({ source, target }) => nodes[source]!.key === from && nodes[target]!.key === to) });
export const things = (field: string, ...values: unknown[]): SelectionView => (values.length === 1 ? point('things', field, values[0]) : { viewId: 'things', kind: 'match', field, value: { values } } as SelectionView);
export const asks = (...keys: string[]): SelectionView => ({ viewId: 'asks', kind: 'match', field: 'ask', value: { values: keys } }) as SelectionView;
/** What a person may call them. A box is told from a node of the same key by its way in. */
export const NAMES: Readonly<Record<string, string>> = { front: 'Front of house', back: 'Back of house', bakery: 'Bakery', store: 'Store room', sales: 'Sales' };
export const nameOf = (key: unknown): string => NAMES[String(key)] ?? String(key);
