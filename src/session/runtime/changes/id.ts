import { COMMIT_ID_PREFIX } from '../../../def/recordIds.js';
import type { LiveSession } from '../state.js';

// ── ids ────────────────────────────────────────────────────────────────────
/**
 * THE IDENTITY LAW: mint the next commit id from the DASHBOARD's counter, not
 * a session-local one. Two sessions on one `buildDashboard` used to both mint
 * `s1`, `s2`, `s3` — and because bookmarks and saved pictures live in a
 * dashboard-level store and NAME COMMIT IDS, a bookmark made in session A was
 * visible in session B and seeking it there silently landed on B's different
 * `s1`. The same name meant one act in A and another in B, with no error.
 *
 * The consequence is that a session's own log has GAPS in its numbering
 * (A holds `s1, s3`; B holds `s2, s4`). That is correct and expected:
 * nothing reads an id as a position — order is the parent chain and `ts` —
 * and the gaps are the visible sign that the identity is dashboard-wide.
 * The spelling is unchanged: still `s` + a number.
 */
export function nextId(session: LiveSession): string {
  return `${COMMIT_ID_PREFIX}${++session.runtime.commitIds.minted}`;
}
