import type { ChartEmission } from 'vizfootprint/selection';
import { selectedKeys } from '../charts/nearby/selection.js';
import type { RenderSelection } from '../contract/types.js';
import { matchEmission } from '../primitives/pointSelect.js';
import type { DescribeOutcome } from './sessionView.js';

/** Bind key-based renderers to the same selection, even when no pointer index is installed. */
export function keyedActions(
  field: string,
  selection: RenderSelection,
  emit?: (emission: ChartEmission) => Promise<DescribeOutcome>,
) {
  const keys = selectedKeys(field, selection) ?? [];
  const key = keys.length === 1 ? keys[0] : null;
  const selectedKey = typeof key === 'string' || typeof key === 'number' ? key : null;
  // A dense plot accepts only text IDs. Never partially display a mixed key set.
  const selected = keys.every((id): id is string => typeof id === 'string') ? keys : [];
  const apply = (values: readonly (string | number)[]) => matchEmission(field, values.length ? values : null);
  return {
    single: {
      selectedKey,
      ...(emit && { onSelect: (value: string | number | null) => emit(apply(value === null ? [] : [value])) }),
    },
    multiple: {
      selected,
      ...(emit && { onPick: (ids: readonly string[]) => emit(apply(ids)) }),
    },
  };
}
