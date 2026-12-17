import type { ChartCellView } from '../model/layout.js';
import { COCKPIT_LAYOUT_SCOPE, layoutViewId } from '../../layout/arrangement.js';
import type { RawChart } from '../session/sources.js';

/**
 * LY-1: the ONE dashboard-level layout identity, v1. The literal is pinned to
 * `src/branches/fold.LAYOUT_VIEW_PREFIX + 'dashboard'` (a parity test imports
 * both) — the adapter states it locally so a POLL consumer never needs a src
 * value import, matching the HONESTY_LINE precedent.
 */
export const LAYOUT_DASHBOARD_VIEW_ID = layoutViewId(COCKPIT_LAYOUT_SCOPE);

/** Normalize agent-authored charts (RP-3). A pre-RP-3 source has none — render the empty case. */
export function mapCharts(charts: readonly RawChart[] | undefined): ChartCellView[] {
  return (charts ?? []).map((c) => ({
    chartId: c.chartId,
    viewId: c.viewId,
    spec: c.spec,
    claim: c.claim,
    authoredBy: c.authoredBy,
    ledgerStep: c.ledgerStep,
  }));
}
