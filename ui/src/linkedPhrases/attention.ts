/**
 * WHAT THE PERSON POINTS AT, FOR AN AGENT TO READ. `attentionOf(hover)` turns
 * the dashboard's one hover (`./dashboardHover.ts`) into the reader an agent
 * port asks at each `viz.whats_here` (`VizToolsOptions.attention`,
 * `vizfootprint/agent`), so a host wires it in one line:
 *
 *   vizAsTools(session, { attention: attentionOf(hover) })
 *
 * It reads what every view is drawn under now (`DashboardHover · get`): the
 * mark or phrase under the person's pointer or keyboard focus, else the rows a
 * press pinned. It answers the rows on the hover's own table, and of those only
 * the ones hovered wholly (`hoverOn`, the rule for every reader that takes ids
 * alone); the rows a relation carries to other tables are not answered.
 *
 * It only reads. Nothing is set, kept or recorded here, and the port asks
 * again at its next answer.
 *
 * THE OTHER DIRECTION IS NOT THIS. `viz.hover` and `OnScreenOptions.hover`
 * are the agent pointing and the host lighting what it points at. The store
 * does not say who lit its rows: a host that lights the agent's looks through
 * this same store hands the agent its own pointing back as the person's.
 */
import type { VizAttentionReader } from 'vizfootprint/agent';
import { hoverOn } from '../charts/hover/index.js';
import type { DashboardHover } from './dashboardHover.js';

/** The reader of `VizToolsOptions.attention` over one dashboard's hover. */
export function attentionOf(hover: DashboardHover): VizAttentionReader {
  return () => {
    const now = hover.get();
    if (now === null) return {};
    // on the hover's own table `hoverOn` always answers a list
    return { hover: { table: now.table, ids: hoverOn(now, now.table) as readonly string[] } };
  };
}
