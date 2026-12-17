import type { CommitRecord } from '../../../log/index.js';
import type { FdrStep } from '../../../fdr/index.js';
import type { BookmarkView, GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';

// ── ledgers ────────────────────────────────────────────────────────────────
export function gaps(session: LiveSession): readonly GapRow[] {
  return session.gapLedger.rows();
}

/**
 * The online-FDR audit trail. DETACHED by COPYING: `_ledger` is a list the
 * session still appends to, so a reader must not be handed the array itself
 * (it used to be — `ledger()` returned `this._ledger`, which a caller could
 * push a fabricated discovery onto). Cold enough that a copy per call is the
 * right trade.
 */
export function ledger(session: LiveSession): readonly FdrStep[] {
  return Object.freeze([...session._ledger]);
}

/** The commits, scoped as the caller asks — see {@link InteractionSession.commits}. The whole log is already a frozen array of frozen records; a path is a fresh array over the same records. */
export function commits(session: LiveSession, scope: 'path' | 'anywhere'): readonly CommitRecord[] {
  return scope === 'anywhere' ? session.log.records : Object.freeze(branchPath(session, session._cursor));
}

/** The wire's view of the bookmarks: `id` = the bookmark's own id (what a note links, and what a badge keys on), `label` = the name, `commitId` and `at` = the bookmarked moment, `ts` = that commit's position in the log — one truth, the bookmark store. */
export function bookmarkViews(session: LiveSession): readonly BookmarkView[] {
  const position = new Map(session.log.records.map((r, i) => [r.id, i] as const));
  // The store's record, projected — including the CREATION stamp (`by`, and `at` under the name
  // `madeAt`, which the view already spends on the commit a bookmark names). `restoreBookmarks`
  // requires both, so a wire that dropped them left every consumer of this projection to stamp a
  // provenance it could not vouch for: a projection that discards a fact the store holds and a
  // consumer needs is a door discarding its own answer (`../../../../ui/src/adapter/README.md`, law 3).
  return session.bookmarks().map((t) =>
    Object.freeze({ id: t.id, label: t.name, commitId: t.commitId, at: t.commitId, ts: position.get(t.commitId) ?? -1, by: t.by, madeAt: t.at }),
  );
}
