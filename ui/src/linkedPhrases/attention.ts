/**
 * WHAT THE PERSON POINTS AT, FOR AN AGENT TO READ. `attentionOf(hover)` turns
 * the dashboard's one hover (`./dashboardHover.ts`) into the reader an agent
 * port asks at each `viz.whats_here` (`VizToolsOptions.attention`,
 * `vizfootprint/agent`), so a host wires it in one line:
 *
 *   vizAsTools(session, { attention: attentionOf(hover) })
 *
 * It reads the PERSON'S OWN hover (`DashboardHover · of('user')`): the mark
 * or phrase under their pointer or keyboard focus, else the rows a press
 * pinned. Rows an agent's look lit through the same store
 * (`OnScreenOptions.hover`, which sets them in the agent's voice) are never
 * answered, also while they are what the views are drawn under: the agent is
 * told where the person points, not where it pointed itself.
 *
 * It answers the hover's own table: `ids` is every row the hover touches
 * there, and `partly` those of them hovered only in part (a row that stands
 * for more than the mark covers), so a mark whose rows are all hovered in part
 * still reads as rows under the pointer. The rows a relation carries to other
 * tables are not answered.
 *
 * It only reads. Nothing is set, kept or recorded here, and the port asks
 * again at its next answer.
 */
import type { VizAttentionReader } from 'vizfootprint/agent';
import type { DashboardHover } from './dashboardHover.js';

/** The reader of `VizToolsOptions.attention` over one dashboard's hover: the person's own, never an agent's lit rows. */
export function attentionOf(hover: DashboardHover): VizAttentionReader {
  return () => {
    const now = hover.of('user');
    if (now === null) return { hover: null };
    return { hover: now.partly === undefined ? { table: now.table, ids: now.ids } : { table: now.table, ids: now.ids, partly: now.partly } };
  };
}
