import type { LiveSession } from '../state.js';

/** Move the cursor + rebuild the fold at `commitId` (no head change, no validation — callers pre-validate). */
export function seekTo(session: LiveSession, commitId: string): void {
  session._cursor = commitId;
  session.rebuildFold(commitId);
}
