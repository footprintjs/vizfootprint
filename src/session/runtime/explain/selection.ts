import type { CommitRecord } from '../../../log/index.js';
import type { MatchClause } from '../../../data/index.js';
import { commitsElsewhereThan } from '../../branchPath.js';
import { why, type AgentEventFrame, type CommitResponse, type RelatedCommit, type WhyResult, type WhyTarget } from '../../../why/index.js';
import { foldStateAt } from '../../../branches/index.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';
import { recordAt } from '../navigation/lookups.js';
import { tableReachAt, narrowedAt } from '../read/reach.js';
import { holdsView, tableFor } from '../read/views.js';
import { unknownViewMiss } from '../changes/refusal.js';

/**
 * `why({kind:'selection'})` — R2: the anchor is the commit that LANDED the
 * view's live selection. The input is the OTHER views' clauses live at THAT
 * moment (the neighbourhood a walk was walked under, the filter a match was
 * matched beneath) — read at the landing's own position, never the reader's
 * (R5) — and `origin` / `replaced` / `sibling` name the act that put it there.
 *
 * A view holding nothing is not a view with an empty selection: a cleared
 * brush is gone, so there is no act to be the reason for.
 */
export function whySelection(session: LiveSession, target: Extract<WhyTarget, { kind: 'selection' }>, opts: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult {
  const anchorId = session.activeFilterCommits.get(target.viewId);
  if (anchorId === undefined) {
    // Two different sentences on purpose: a view that is not on this
    // dashboard cannot hold a selection at all, and a view that is here and
    // holds nothing has none AT THIS CURSOR. They send a reader to two
    // different places — one to the definition, one to a seek.
    return holdsView(session, target.viewId) ? { ok: false, missing: 'nothing-live', target } : unknownViewMiss(session, target);
  }
  // the fold names a commit of THIS log: every live clause was landed by a door that records its commit beside it
  const landing = recordAt(session, anchorId)!;
  const relatives = selectionRelatives(session, landing);
  const path = [...branchPath(session, landing.id), ...lineageTail(session, landing.id, relatives)];
  const inputSelectionCommitIds = [...foldStateAt(session.log.records, landing.id).values()].flatMap((e) =>
    e.kind === 'selection' && e.viewId !== target.viewId ? [e.commitId] : [],
  );
  return why(target, {
    vizRecords: path,
    // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
    commitsElsewhere: commitsElsewhereThan(session.log.records, path),
    declaringCommitId: landing.id,
    inputSelectionCommitIds,
    relatedCommits: relatives,
    ...(landing.correlationId !== undefined ? { correlationId: landing.correlationId } : {}),
    ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
  });
}

/**
 * R5 — the commits the TARGET ITSELF named that stand on this cursor's
 * lineage but LATER than the anchor. One rule, because two targets need it
 * for the same reason:
 *
 *   - a BATCH is ONE gesture, and `applySaved` lands its conditions in
 *     SEQUENCE, so whichever condition anchors an answer, the rest of the
 *     batch is newer than it;
 *   - a DERIVED COLUMN is deliberately not an anchor candidate (it made a
 *     column, it did not shape a picture), so the act that computed one can
 *     be newer than the chart's newest shaping act.
 *
 * In both cases those commits stand on this very lineage — not another
 * branch — and dropping them as `off-branch` would tell a reader that their
 * own act happened somewhere else, which is false. The lineage check is what
 * keeps R5 intact: an id from a branch this cursor has LEFT stays out, and
 * `why()` reports it dropped.
 */
export function lineageTail(session: LiveSession, anchorId: string, named: readonly RelatedCommit[]): CommitRecord[] {
  const ids = new Set(named.map((c) => c.id));
  if (ids.size === 0) return []; // the target named nothing, so the anchor's own path is the whole world
  const ancestry = new Set(branchPath(session, anchorId).map((r) => r.id));
  return branchPath(session, session._cursor).filter((r) => ids.has(r.id) && !ancestry.has(r.id));
}

/**
 * The rows a MISS names (`WhyTargetMiss.reached`): every commit the target
 * named that stands on THIS branch, in branch order (root → cursor), one row
 * per commit with the first role it was named in. This is the admission
 * `why()` gives a related commit (`src/why/why.ts` · `addViz`: validated
 * against the branch path, an id off it dropped and never admitted; one row
 * per id, the first role wins), applied here because a miss makes no `why()`
 * call to give it — and the walk `lineageTail` makes, with no anchor whose
 * ancestry could exclude anything. An id off this branch — a derived-column
 * act on a path this cursor has left — stays out, exactly as `why()` drops it.
 */
export function reachedOnBranch(session: LiveSession, named: readonly RelatedCommit[]): RelatedCommit[] {
  const byId = new Map<string, RelatedCommit>();
  for (const c of named) if (!byId.has(c.id)) byId.set(c.id, c); // the first role a commit was named in wins, as in `why()`
  if (byId.size === 0) return []; // the target named nothing, so there is nothing to place on the branch
  return branchPath(session, session._cursor).flatMap((r) => {
    const row = byId.get(r.id);
    return row === undefined ? [] : [row];
  });
}

/**
 * R2 — what PUT this selection here. An undo names the commit it reverted
 * (`origin`, from `cause.revertOf`); everything else that landed in the same
 * batch — one `correlationId`, e.g. one `applySaved` landing several
 * conditions, or the analysis a tool call ran beside its select: a sibling is
 * any act of the same GESTURE, not only a selection — rides as `sibling`,
 * except a clear that was only making room
 * for a saved picture (`cause.replacedBy`), which gets the more specific
 * `replaced`. The correlationId threads the agent tier here exactly as it
 * does for every other target: a batch and a tool call share one key.
 */
export function selectionRelatives(session: LiveSession, landing: CommitRecord): RelatedCommit[] {
  const out: RelatedCommit[] = [];
  if (landing.cause.revertOf !== undefined) out.push({ id: landing.cause.revertOf, kind: 'origin' });
  if (landing.correlationId === undefined) return out; // nothing threads a batch, so this selection landed alone
  for (const rec of session.log.records) {
    if (rec.id === landing.id || rec.correlationId !== landing.correlationId) continue;
    out.push({ id: rec.id, kind: rec.cause.replacedBy !== undefined ? 'replaced' : 'sibling' });
  }
  return out;
}

/**
 * R3 — the clauses that REACH this view through the link graph, each named by
 * the commit that landed it and qualified by what the edge does with it here.
 *
 * WHY no `at` parameter: the reaching set is read from the LIVE fold, and the
 * live fold IS the cursor — `rebuildFold` is what a seek does. A CLEARED
 * source that still reaches (its edge's `onClear` says `leave` or
 * `excludeAll`) is named by its clearing commit: that is the act that shaped
 * what this view shows.
 */
export function reachingCommits(session: LiveSession, viewId: string): RelatedCommit[] {
  // A clause this view's table cannot judge filtered NOTHING, and a commit
  // that shaped nothing is not provenance. It is MARKED here rather than
  // dropped (law 3 — omit, never deny) and `whyChart` keeps it off the anchor.
  // SYNCHRONOUS, with no engine in the room: the definition's columns, and
  // where it declares none, what the engine LANDED — learned once at build
  // (`tableReachAt`). A table nothing describes leaves the marker absent, and
  // the answer is exactly what it was before (`narrowedByDef`).
  const table = tableFor(session, viewId);
  const reach = tableReachAt(session);
  return session.clausesFor(viewId).flatMap((c) => {
    // the two maps are disjoint by construction (`clausesReaching` lists a
    // source that is selecting again only once, from the live map), so the
    // cleared record is asked FIRST and answers for itself
    const cleared = session.clearedFilters.get(c.from);
    const commitId = cleared === undefined ? session.activeFilterCommits.get(c.from) : cleared.clearedBy;
    /* v8 ignore next -- clausesReaching draws only from those two maps, and a live clause always carries its commit; the guard keeps the type honest */
    if (commitId === undefined) return [];
    // `clausesReaching` never yields `none`/`follow` (an edge carrying either
    // does not reach a consumer), so the response is always one of the four
    // qualifiers — asserted here rather than re-checked with a dead arm.
    const narrowed = narrowedAt(session, c, table, reach);
    // …and a clause that TRAVELLED a relation says so (`ClauseTravel`): the relation, and the size of the set the pick became —
    // the count is taken here, where the clause is in hand, and nowhere else
    // (`via` rides only the travelled `match` — `clausesReaching` · `travelledTo` — so the clause beside it is one)
    const via = c.via === undefined ? undefined : { path: c.via.path, ...(c.via.label !== undefined ? { label: c.via.label } : {}), rows: c.via.rows, values: (c.clause as MatchClause).values.length };
    return [{ id: commitId, kind: 'reaching-clause' as const, response: c.response as CommitResponse, ...(narrowed !== undefined ? { narrowed } : {}), ...(via !== undefined ? { via } : {}) }];
  });
}
