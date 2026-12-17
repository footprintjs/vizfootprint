import type { ResolvedColumn } from '../../../data/index.js';
import { DASHBOARD_PROSE_ID, isNoteSubject, PROSE_SLOTS, type ProseSlot, type ProseWorld } from '../../../prose/index.js';
import { surfacedAddressesOf } from '../../layers.js';
import type { RefusalGap } from '../../types.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';
import { holdsView } from '../read/views.js';
import { missingView } from '../changes/refusal.js';

/** The guards a propose / accept / decline share: a declared view and a real slot. */
export function proseGuards(session: LiveSession, viewId: string, slot: ProseSlot, op: 'describe'): RefusalGap | null {
  if (viewId !== DASHBOARD_PROSE_ID && !isNoteSubject(viewId) && !holdsView(session, viewId)) return missingView(session, op, viewId, `no declared view "${viewId}" — the prose subjects are a declared view, "dashboard", or a note ("note:<id>")`);
  if (!(PROSE_SLOTS as readonly string[]).includes(slot)) return session.gapLedger.file('guard-failed', op, `"${String(slot)}" is not a prose slot — the slots are ${PROSE_SLOTS.join(', ')}`, String(slot));
  if (isNoteSubject(viewId) && slot !== 'title' && slot !== 'caption') return session.gapLedger.file('guard-failed', op, `a note carries a title and a caption — "${slot}" is not a note slot`, slot);
  return null;
}

/**
 * The world a prose record is judged against at dispatch, from the columns
 * already in hand.
 *
 * Every member of this world that comes from the MAP — the columns, the
 * declared analyses, the views with an encoding surface — is global, because
 * the map does not move with the walker. The one member that comes from the
 * TRACE, the commits a `refs[].commit` may cite, is scoped to THIS POSITION:
 * a citation is a claim about evidence, and a commit on another branch is
 * evidence these words never stood in front of. The bookmark and picture ids
 * beside it stay whole-store on purpose — those are names on records that are
 * dashboard-wide by design, not moments on this walk.
 *
 * The off-branch commits are gathered too, and never admitted: they only pick
 * the refusal's sentence, so a writer is told "it is on another branch"
 * rather than the untrue "the log does not hold it".
 */
export function proseWorld(session: LiveSession, cols: readonly ResolvedColumn[], mode: 'set' | 'proposal'): ProseWorld & { readonly mode: 'set' | 'proposal' } {
  // the ids come straight off the stores: `bookmarks()` / `saved()` would sort and copy every
  // record on EVERY describe and every proposal, and the answer is the same set of ids.
  // The names ride along for the refusal sentence — one pass, no copies.
  const bookmarks = new Set<string>();
  const bookmarkNames: string[] = [];
  const bookmarkCommits = new Map<string, string>();
  for (const t of session.runtime.bookmarks.list) {
    bookmarks.add(t.id);
    bookmarkNames.push(t.name);
    bookmarkCommits.set(t.id, t.commitId);
  }
  const saved = new Set<string>();
  const savedNames: string[] = [];
  for (const c of session.runtime.saved.list) {
    saved.add(c.id);
    savedNames.push(c.name);
  }
  const commits = new Set(branchPath(session, session._cursor).map((r) => r.id));
  const commitsElsewhere = new Set<string>();
  for (const r of session.log.records) if (!commits.has(r.id)) commitsElsewhere.add(r.id);
  return {
    columns: new Set(cols.map((c) => c.name)),
    analyses: new Set(session.runtime.analyses.keys()),
    // every address with a surface, layers included: a layer declares the same chartKind and channels a view does, so it has as much to derive from
    surfaced: surfacedAddressesOf(session.runtime.views.values()),
    commits,
    commitsElsewhere,
    // a ref links a record's ID, not its name — that is why renaming a bookmark or a picture never breaks a note
    bookmarks,
    bookmarkNames,
    // a claim is made about a commit: one on a bookmark is refused, naming the commit it marks (`../../../prose/claimDoor.ts`)
    bookmarkCommits,
    saved,
    savedNames,
    // a claim names a table readable here, or none when there is only one (`../../../prose/claimDoor.ts`)
    tables: session.tablesAt(),
    mode,
  };
}
