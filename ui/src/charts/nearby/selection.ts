import type { RenderSelection } from '../../contract/types.js';
import type { ChartEmission } from 'vizfootprint/selection';

export {
  bindRowKey, pickField, emitPick, outlineIds, pickQuantity as quantity, pickOrigin,
  pickMethod as methodFor, pickInside as inside, validateNearby, picker, pickRegion, pickKeys,
} from 'vizfootprint/selection';

export interface PickBinding {
  readonly onEmit?: (value: ChartEmission, intent?: string) => void;
  readonly selection?: RenderSelection;
  readonly ready?: boolean;
}

/** A chart can propose a change. Only the self clause returned by the session confirms it. */
export function selectedKeys(field: string | undefined, selection?: RenderSelection) {
  const own = selection?.selfClauseId == null ? undefined : selection.clauses.get(selection.selfClauseId);
  if (!field || own?.field !== field || own.kind !== 'match' || own.narrowed) return;
  const value = own.value as { values?: unknown; exclude?: boolean } | null;
  if (!value?.exclude && Array.isArray(value?.values)) return value.values;
}
