import { useContext, useMemo } from 'react';
import { markRefs, type MarkScreen } from '../contract/locate.js';
import type { ChartDescriptionInput } from './types.js';
import { Registry, useChartDescription } from './useChartDescription.js';

/** Commit a custom picture and, with a separate grant, read its mounted marks.
 * Without the provider, visible values or a screen grant this returns no refs. */
export function useCustomChart(
  description: ChartDescriptionInput & { readonly kind: 'custom' },
  screen?: MarkScreen,
) {
  const store = useContext(Registry);
  useChartDescription(() => description);
  const enabled = store && store.options.includeValues !== false && !description.unavailable;
  const omitted = description.omitted ?? 0;
  return useMemo(() => enabled && screen ? markRefs(screen, omitted) : undefined, [store, description.viewId, enabled, screen, omitted]);
}
