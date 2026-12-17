import { applyLinkOverrides, type LinkGraph } from '../../../links/index.js';
import type { LiveSession } from '../state.js';

/** The link graph at the cursor: the def's materialized graph with the edited edges laid over it. */
export function currentGraph(session: LiveSession): LinkGraph {
  // the relations ride along so an EDITED edge says why it crosses tables exactly as the base's do (`LinkEdge.via`)
  return applyLinkOverrides(session.runtime.links, session.activeLinks, session.runtime.relations);
}
