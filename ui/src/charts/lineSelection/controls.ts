import { useMemo } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from '../../contract/types.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { seriesIdentities, type LineSeriesPoint } from './identity.js';
import { seriesSelection } from './selection.js';

/** One focus target per drawn series. The brush handles pointer activation after a completed tap. */
export function useSeriesControls(
  field: string | undefined,
  points: readonly LineSeriesPoint[],
  selection?: RenderSelection,
  emit?: (emission: ChartEmission) => void,
) {
  const identities = useMemo(() => seriesIdentities(field === undefined ? [] : points), [field, points]);
  const state = useMemo(() => field === undefined ? undefined : seriesSelection(field, selection), [field, selection]);

  function group(name: string | undefined, visible: boolean) {
    if (!state || !visible || name === undefined) return {};
    const value = identities.get(name);
    if (value == null) return {};
    const { selected, excluded, dim } = state.appearance(value);
    const classes = ['vzf-line-series'];
    if (selected) classes.push('vzf-series-selected');
    if (excluded) classes.push('vzf-series-excluded');
    if (dim) classes.push('vzf-dim');
    return {
      className: classes.join(' '),
      ...(emit && {
        role: 'button', tabIndex: 0, 'aria-label': 'Select series ' + name, 'aria-pressed': selected,
        'data-vzf-series': name, onKeyDown: keyActivates(() => emit(state.pick(value))),
      }),
    };
  }

  function tap(target: EventTarget) {
    const element = target as Element;
    if (!state || !emit || typeof element.closest !== 'function') return false;
    const group = element.closest('[data-vzf-series]');
    if (!group) return false;
    const name = group.getAttribute('data-vzf-series')!;
    const value = identities.get(name);
    if (value == null) return false;
    emit(state.pick(value));
    return true;
  }

  return { group, tap };
}
