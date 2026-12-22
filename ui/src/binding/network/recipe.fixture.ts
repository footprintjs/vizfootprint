/** A small bakery as a drawn network, for the tests of this folder. Keys are made by `keyOf`: text unless a test says otherwise. */
import { networkOf, networkPicture, type Network, type NetworkColumns, type PlacedShape } from 'vizfootprint/interaction';
import { selectionForView } from '../../contract/selection.js';
import type { SelectionView } from '../../adapter/types.js';
import type { NetworkFrame } from './frame.js';

export const NAMES = ['flour', 'water', 'dough', 'bread'];
export const PLACES: readonly PlacedShape[] = [{ x: 50, y: 50, r: 10 }, { x: 250, y: 50, width: 40, height: 20 }, { x: 150, y: 150, r: 10 }, { x: 150, y: 300, r: 10 }];
export const COLUMNS: NetworkColumns = { key: 'item', source: 'uses', target: 'makes', edgeKey: 'step' };
export const UNKEYED: NetworkColumns = { key: 'item', source: 'uses', target: 'makes' };
export const own = (viewId: string, selections: readonly SelectionView[]) => selectionForView(selections, viewId);

/** flour and water make dough, dough makes bread twice. */
export function recipe({ keyOf = (i: number): unknown => NAMES[i], directed = true, columns = COLUMNS, places = PLACES as readonly (PlacedShape | undefined)[], ends = [[0, 2], [1, 2], [2, 3], [2, 3]], stepOf = (i: number): unknown => `s${i}`, more = [] as readonly Record<string, unknown>[], selected = [] as readonly SelectionView[], around = false } = {}): NetworkFrame {
  const network = networkOf(places.map((_, i) => ({ item: keyOf(i) })), [...ends.map(([a, b], i) => ({ uses: keyOf(a!), makes: keyOf(b!), step: stepOf(i) })), ...more], columns, { directed }) as Network;
  return {
    network, columns, picture: networkPicture(network, network.nodes.map(({ row }) => places[row]), { around }),
    selection: own('items', selected), edgeSelection: own('steps', selected),
  };
}
export const point = (viewId: string, field: string, value: unknown): SelectionView => ({ viewId, kind: 'point', field, value }) as SelectionView;
