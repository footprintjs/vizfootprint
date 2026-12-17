import type { ChartEmission } from '../emission.js';
import { rowIdText } from '../../data/rowId.js';
import type { MarkPickerOptions, NearbyPick, PickMode } from './types.js';

export interface PickTarget {
  readonly onEmit?: (value: ChartEmission, intent: string) => void;
  readonly ready?: boolean;
}

/** The R3 match emission (SET-1): many DATA values on a field — or `null` to clear the match. */
export function matchEmission(field: string, values: readonly unknown[] | null, exclude = false): ChartEmission {
  return { rawValue: values === null ? null : exclude ? { values, exclude: true } : { values }, encoding: { kind: 'match', field } };
}

/** A text mark ID may name a number or a string. Require an exact round trip for the whole set. */
export function outlineIds(values: readonly unknown[], cells?: MarkPickerOptions['cells']): readonly string[] {
  const ids: string[] = [];
  for (const value of values) {
    const id = rowIdText(value);
    if (id === undefined) return [];
    ids.push(id);
  }
  const resolved = cells ? cells(ids) : ids;
  return resolved?.length === ids.length && values.every((value, i) => value === resolved[i]) ? ids : [];
}

/**
 * The host knows which field supplied a projected mark's rowIds. A session or
 * renderer also knows the source key. Conflicting declarations cannot select.
 */
export function bindRowKey<T extends MarkPickerOptions>(
  options: T, key: string | undefined,
): Omit<T, 'idField'> & { readonly idField: string | null } {
  const { idField = key } = options;
  return { ...options, idField: idField === key && key !== undefined ? key : null };
}

/** Use the same key check for picking and highlighting an accepted selection. */
export function pickField({ field, idField = 'id' }: MarkPickerOptions) {
  return field === idField ? field : undefined;
}

export function selectedRows(options: MarkPickerOptions, mode: PickMode, result: NearbyPick) {
  const field = pickField(options);
  const { cells } = options;
  const { rowIds } = result;
  if (!field || !rowIds?.length) return;
  const values = cells ? cells(rowIds) : rowIds;
  if (!values || values.length !== rowIds.length) return;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if ((typeof v !== 'number' && typeof v !== 'string') || rowIdText(v) !== rowIds[i]) return;
  }
  return { field, values, intent: pickIntent(mode, result.markIds.length, rowIds.length, options.k) };
}

export function emitPick(options: MarkPickerOptions, mode: PickMode, result: NearbyPick, binding: PickTarget) {
  if (!options.field) return 'Preview';
  if (!binding.onEmit || binding.ready === false) return 'Unavailable';
  const selected = selectedRows(options, mode, result);
  if (!selected) return 'Unavailable';
  binding.onEmit(matchEmission(selected.field, selected.values), selected.intent);
  return 'Requested';
}

export function pickQuantity(count: number, unit: 'mark' | 'row') {
  return count + ' ' + unit + (count === 1 ? '' : 's');
}

export function pickIntent(mode: PickMode, marks: number, rows: number, k = 1) {
  const tie = mode === 'nearest' && marks > k ? ' including ties' : '';
  return 'Select by ' + mode + ' · ' + pickQuantity(marks, 'mark') + tie + ' · ' + pickQuantity(rows, 'row');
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
