import type { RenderSelection } from '../../contract/types.js';
import type { NearbyOptions, NearbyPick, PickMode } from './types.js';
import { matchEmission } from '../../primitives/pointSelect.js';
import type { ChartEmission } from 'vizfootprint/selection';
import { rowIdOf } from '../hover/index.js';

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

export function emitPick(options: NearbyOptions, mode: PickMode, result: NearbyPick, binding: PickBinding) {
  const { field, cells } = options;
  const { rowIds } = result;
  if (!field) return 'Preview';
  if (!binding.onEmit || binding.ready === false || !rowIds?.length) return 'Unavailable';
  const values = cells ? cells(rowIds) : rowIds;
  if (!values || values.length !== rowIds.length) return 'Unavailable';
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if ((typeof v !== 'number' && typeof v !== 'string') || rowIdOf(v) !== rowIds[i]) return 'Unavailable';
  }
  binding.onEmit(matchEmission(field, values), pickIntent(mode, result.markIds.length, rowIds.length, options.k));
  return 'Requested';
}

export function quantity(count: number, unit: 'mark' | 'row') {
  return count + ' ' + unit + (count === 1 ? '' : 's');
}

export function pickIntent(mode: PickMode, marks: number, rows: number, k = 1) {
  const tie = mode === 'nearest' && marks > k ? ' including ties' : '';
  return 'Select by ' + mode + ' · ' + quantity(marks, 'mark') + tie + ' · ' + quantity(rows, 'row');
}

/** Only the fixed vocabulary in our own intent format is eligible. No user prose is copied into context. */
export function pickOrigin(intent: string | undefined, rows: number) {
  const found =
    /^Select by (nearest|radius|box|lasso) · ([1-9]\d{0,8}) marks?( including ties)? · ([1-9]\d{0,8}) rows?$/.exec(
      intent ?? '',
    );
  if (found && +found[4]! === rows)
    return {
      method: found[1] as PickMode,
      marks: +found[2]!,
      tied: !!found[3],
    };
}
