/**
 * WHICH TABLE A VIEW DRAWS — the table its port on the dashboard's hover reads
 * (`hoverPortOn`): a plain view draws the default table, a layer
 * (`viewId~layerId`) its own declared one. An address the state does not hold
 * answers `undefined`, and a view there lights nothing: a row id names a row
 * only within its table, so a guessed table would light another table's rows.
 */
import { splitLayerAddress } from 'vizfootprint/def';
import type { SessionViewState } from '../adapter/types.js';

export function viewTableOf(state: Pick<SessionViewState, 'defaultTable' | 'views'>, address: string): string | undefined {
  const { viewId, layerId } = splitLayerAddress(address);
  const view = state.views.find((v) => v.viewId === viewId);
  if (view === undefined) return undefined;
  if (layerId === undefined) return state.defaultTable;
  return view.layers?.find((l) => l.layerId === layerId)?.table;
}
