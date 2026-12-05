import { createContext, useMemo } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from '../../contract/types.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { seriesIdentities, type LineSeriesPoint } from './identity.js';
import { seriesSelection } from './selection.js';

export interface SeriesAction {
  readonly label: string;
  readonly pressed: boolean;
  activate(): void;
}

/** A frame key takes keyboard focus for the series named in its own layer. */
export const FrameLegendActions = createContext<ReadonlyMap<string, SeriesAction> | undefined>(undefined);

export function useSeriesControls(
  field: string | undefined,
  points: readonly LineSeriesPoint[],
  selection?: RenderSelection,
  emit?: (emission: ChartEmission) => void,
) {
  return useMemo(() => lineSeriesControls(field, points, selection, emit), [field, points, selection, emit]);
}

/** Resolve the same typed action for a plotted mark and either form of legend. */
export function lineSeriesControls(
  field: string | undefined,
  points: readonly LineSeriesPoint[],
  selection?: RenderSelection,
  emit?: (emission: ChartEmission) => void,
) {
  const identities = seriesIdentities(field === undefined ? [] : points);
  const state = field === undefined ? undefined : seriesSelection(field, selection);

  function series(name: string | undefined) {
    const value = name === undefined ? undefined : identities.get(name);
    if (!state || value == null) return;
    return { ...state.appearance(value), pick: () => emit?.(state.pick(value)) };
  }

  function action(name: string, info: NonNullable<ReturnType<typeof series>>): SeriesAction {
    return { label: 'Select series ' + name, pressed: info.selected, activate: info.pick };
  }

  function group(name: string | undefined, visible: boolean, legend?: ReadonlyMap<string, SeriesAction>) {
    if (!visible || name === undefined) return {};
    const info = series(name);
    if (!info) return {};
    const classes = ['vzf-line-series'];
    if (info.selected) classes.push('vzf-series-selected');
    if (info.excluded) classes.push('vzf-series-excluded');
    if (info.dim) classes.push('vzf-dim');
    const mark = { className: classes.join(' ') };
    if (!emit) return mark;
    const pick = action(name, info);
    return {
      ...mark, 'data-vzf-series': name,
      ...(!legend?.has(name) && {
        role: 'button', tabIndex: 0, 'aria-label': pick.label, 'aria-pressed': pick.pressed,
        onKeyDown: keyActivates(pick.activate),
      }),
    };
  }

  function tap(target: EventTarget) {
    const element = target as Element;
    if (!emit || typeof element.closest !== 'function') return false;
    const name = element.closest('[data-vzf-series]')?.getAttribute('data-vzf-series');
    const info = series(name ?? undefined);
    if (!info) return false;
    info.pick();
    return true;
  }

  function legendActions(names: readonly (string | undefined)[]) {
    const actions = new Map<string, SeriesAction>();
    if (!emit) return actions;
    for (const name of names) {
      const info = series(name);
      if (name !== undefined && info) actions.set(name, action(name, info));
    }
    return actions;
  }

  return { group, tap, legendActions };
}
