import { keyedActions } from './keyedActions.js';
import { bindRowKey, pickField, outlineIds, pickOrigin, selectedKeys } from '../charts/nearby/selection.js';
import type { NearbyInput } from '../charts/nearby/types.js';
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
  /** Disable this binding's action methods and omit the chart's gesture handlers. */
  readonly readOnly?: boolean;
  /** Enroll a spatial selector. The field must name a stable key in the source table. */
  readonly nearby?: NearbyInput & { readonly field: string };
  /** Pass the same hover owner to related views. Only rows on a known table can light up. */
  readonly hover?: DashboardHover;
  readonly resolve?: 'union' | 'intersect';
}

// Read-only fallback for callers without a hover owner. No port can write to it.
const silent = createDashboardHover();
const decline = () => Promise.resolve({ ok: false, sentence: 'This view is read-only.' } as const);

/**
 * Bind a chart or control to one session address. The existing link graph decides
 * how selections reach this view. The hover store never dispatches an act.
 * Pass onEmit directly to a chart, or await it to inspect the session outcome.
 */
export function useViewInteractions<Id extends string>(
  view: SessionView,
  address: Id & DataViewId<Id>,
  { hover, nearby, readOnly, resolve = 'intersect' }: ViewInteractionOptions = {},
) {
  const state = useSessionView(view);
  const preview = useDashboardHover(hover ?? silent);
  const table = viewTableOf(state, address);
  const port = useMemo(
    () => (hover && table !== undefined ? hoverPortOn(preview, table, hover.set) : undefined),
    [hover, table, preview],
  );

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

  const actions = useMemo(
    () =>
      readOnly
        ? { onEmit: decline, select: decline, clear: decline }
        : {
            onEmit: (emission: ChartEmission, intent?: string) => view.emit<Id>(address, emission, intent),
            select: (field: string, value: unknown, intent?: string) =>
              view.emit<Id>(address, pointEmission(field, value), intent),
            clear: (intent?: string) => view.clear<Id>(address, intent),
          },
    [address, view, readOnly],
  );

  const source = nearby && state.selections.find((s) => s.viewId === address);
  // A frame has no rows of its own. Only its layer addresses name tables.
  const bound = nearby && bindRowKey(nearby,
    state.links?.views.find(v => v.viewId === address)?.frame ||
    state.views.find(v => v.viewId === address)?.silent?.reason === 'picture'
      ? undefined
      : state.tables?.find(t => t.name === table)?.key,
  );
  const keys = selectedKeys(bound && pickField(bound), committed.selection);
  const intent =
    keys && source?.commitId ? state.commits.find((c) => c.id === source.commitId)?.intent : undefined;
  const origin = keys && pickOrigin(intent, keys.length);
  const rowOutline = useMemo(
    () => readOnly && keys ? outlineIds(keys, nearby?.cells) : undefined,
    [readOnly, keys, nearby?.cells],
  );
  const selection = origin || rowOutline ? { ...committed.selection, pickOrigin: origin, rowOutline } : committed.selection;
  // This bag alone is safe to spread on a chart. The view's domain is a navigation clause.
  const chart = {
    viewId: address,
    selection,
    hover: port,
    ...(readOnly ? {} : { onEmit: actions.onEmit, nearby: bound }),
  };
  const byKey = (field: string) => keyedActions(field, selection, chart.onEmit);
  return { ...committed, ...actions, selection, hover: port, chart, byKey };
}
