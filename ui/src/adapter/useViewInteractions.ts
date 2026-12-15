import { useMemo } from 'react';
import type { DataViewId } from 'vizfootprint/branches';
import type { ChartEmission } from 'vizfootprint/selection';
import { hoverPortOn } from '../charts/hover/tableHover.js';
import { brightPredicate, keepPredicate, navigateDomain, selectionForView } from '../contract/selection.js';
import { createDashboardHover, useDashboardHover, type DashboardHover } from '../linkedPhrases/dashboardHover.js';
import { viewTableOf } from '../linkedPhrases/viewTable.js';
import { pointEmission } from '../primitives/pointSelect.js';
import type { SessionView } from './sessionView.js';
import { useSessionView } from './useSessionView.js';

export interface ViewInteractionOptions {
  /** Pass the same hover owner to related views. Only rows on a known table can light up. */
  readonly hover?: DashboardHover;
  readonly resolve?: 'union' | 'intersect';
}

// Read-only fallback for callers without a hover owner. No port can write to it.
const silent = createDashboardHover();

/**
 * Bind a chart or control to one session address. The existing link graph decides
 * how selections reach this view. The hover store never dispatches an act.
 * Pass onEmit directly to a chart, or await it to inspect the session outcome.
 */
export function useViewInteractions<Id extends string>(
  view: SessionView,
  address: Id & DataViewId<Id>,
  { hover, resolve = 'intersect' }: ViewInteractionOptions = {},
) {
  const state = useSessionView(view);
  const preview = useDashboardHover(hover ?? silent);
  const table = viewTableOf(state, address);
  const port = useMemo(() => hover && table !== undefined
    ? hoverPortOn(preview, table, hover.set) : undefined, [hover, table, preview]);

  // A mouse move should never recompile the committed predicates or change the emitter.
  const committed = useMemo(() => {
    const selection = selectionForView(state.selections, address, resolve, state.links, state.cleared);
    return {
      selection,
      own: selection.clauses.get(address),
      keep: keepPredicate(selection),
      bright: brightPredicate(selection),
      domain: navigateDomain(selection),
    };
  }, [address, resolve, state.selections, state.links, state.cleared]);

  const actions = useMemo(() => ({
    onEmit: (emission: ChartEmission, intent?: string) => view.emit<Id>(address, emission, intent),
    select: (field: string, value: unknown, intent?: string) => view.emit<Id>(address, pointEmission(field, value), intent),
    clear: (intent?: string) => view.clear<Id>(address, intent),
  }), [address, view]);

  return { ...committed, ...actions, hover: port };
}
