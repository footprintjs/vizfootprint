import { pathMoveInProgress } from '../../orderedHistory/pathOrigin/state.js';
import { capturePathEventOverview } from '../../pathEventOverview.js';
import type { ViewActsNow } from '../../viewActs.js';
import { listSessionPaths } from '../../pathQueries.js';
import type { Overview, OverviewOptions } from '../../types.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';
import { frameOf } from '../read/views.js';
import { probeCapability } from '../actions/capabilities.js';
import { voiceFacts } from './voice.js';
import { buildOverview } from './build.js';

// ── the whats_here projection ────────────────────────────────────────────────
export function overview(session: LiveSession, options?: OverviewOptions): Promise<Overview> { return buildOverview(session, options); }

export function handlePathEventOverview(session: LiveSession, actors: boolean, includePaths: boolean, authorized: () => boolean) {
  return capturePathEventOverview(() => session.refs, refs => listSessionPaths(refs, session.log.records, id => branchPath(session, id), {}),
    readPaths => buildOverview(session, { selectionActors: actors, rowCounts: true, selectionCounts: true }, readPaths), includePaths, authorized, () => !pathMoveInProgress(session));
}

export function handleViewActsNow(session: LiveSession): readonly ViewActsNow[] {
  return [...session.runtime.views.values()].map((view) => {
    const frame = frameOf(session, view.viewId); // where its gestures land, the act door's own answer
    return { viewId: view.viewId, ...voiceFacts(session, probeCapability(session, view.viewId), view.picture !== undefined), ...(frame === undefined ? {} : { frame }) };
  });
}
