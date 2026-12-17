import { commitsElsewhereThan } from '../../branchPath.js';
import { why, type AgentEventFrame, type RelatedCommit, type WhyResult, type WhyTarget } from '../../../why/index.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';
import { recordAt } from '../navigation/lookups.js';
import { holdsView } from '../read/views.js';
import { unknownViewMiss } from '../changes/refusal.js';
import { slotForColumn } from './slots.js';
import { lineageTail, reachedOnBranch, reachingCommits } from './selection.js';

/**
 * R3 — every commit that shaped what `viewId` SHOWS, in the order a reader
 * walks them: the clauses reaching it, the bindings on its channels, the
 * arrangements of its own layout scope, the edits of links into it, and the
 * act that COMPUTED each derived column its encoding draws (so "why does this
 * chart look like this" reaches the arithmetic behind the column it plots).
 *
 * The derived-column entries are the one list that may point OFF this branch
 * — a column computed on a path this cursor has left (see `slotForColumn`) —
 * and `why()` drops those as `off-branch` rather than crediting an act this
 * picture never saw.
 */
export function shapingCommits(session: LiveSession, viewId: string): RelatedCommit[] {
  const out: RelatedCommit[] = [...reachingCommits(session, viewId)];
  for (const commitId of new Set(Object.values(session.activeEncodingCommits.get(viewId) ?? {}))) out.push({ id: commitId, kind: 'binding' });
  for (const [scope, props] of session.activeLayoutCommits) {
    // A layout scope is a free-form string (`dashboard`, `sheet:<viewId>`), so
    // the view's OWN arrangement is the scope that IS its id or ENDS in it.
    // The cockpit's `dashboard` scope is nobody's chart in particular.
    if (scope !== viewId && !scope.endsWith(`:${viewId}`)) continue;
    for (const commitId of new Set(Object.values(props))) out.push({ id: commitId, kind: 'arrangement' });
  }
  for (const [edgeId, decl] of session.activeLinks) {
    if (decl.target !== viewId) continue; // an edge OUT of this view shapes the other end's picture, not this one
    const commitId = session.activeLinkCommits.get(edgeId);
    /* v8 ignore next -- the two link maps are written and cleared together (in `rebuildFold` and in `doLink`), so a live edit always has its commit */
    if (commitId === undefined) continue;
    out.push({ id: commitId, kind: 'link-edit' });
  }
  // the same slot-then-name lookup `why({kind:'column'})` uses — one resolver for "which act made this column", never a second spelling
  for (const column of Object.values(session.viewEncodings(viewId))) {
    const prov = session.whyByColumn.get(slotForColumn(session, column) ?? column);
    if (prov !== undefined) out.push({ id: prov.declaringCommitId, kind: 'derived-column' });
  }
  return out;
}

/**
 * `why({kind:'chart'})` — R3: the anchor is the LAST commit on this branch
 * that shaped what the view shows, and every commit that shaped it rides as a
 * related one. Nothing shaped it → `declared-in-def`: the chart looks the way
 * the definition says, which is an honest answer and not a failure — and the
 * miss still NAMES what reached the chart without shaping it (`reachedOnBranch`
 * → `WhyTargetMiss.reached`), absent when nothing did.
 *
 * The kernel tier is deliberately left an honest miss: a chart may draw
 * SEVERAL derived columns, so there is no one anchor key — the arithmetic is
 * reached by asking `why({kind:'column'})` about the column named here.
 */
export function whyChart(session: LiveSession, target: Extract<WhyTarget, { kind: 'chart' }>, opts: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult {
  if (!holdsView(session, target.viewId)) return unknownViewMiss(session, target);
  const shaping = shapingCommits(session, target.viewId);
  const own = session.activeFilterCommits.get(target.viewId);
  // The view's own brush is DRAWN on the view, so it shapes the picture. It
  // rides as `input-selection` — the existing word for a selection that
  // formed an input — rather than a sixth kind saying the same thing.
  const inputSelectionCommitIds = own === undefined ? [] : [own];
  // "the LAST commit that shaped it" is a POSITION on this branch: the newest
  // candidate by its place root→cursor. A derived-column act is deliberately
  // not a candidate — it made a column, it did not shape this picture, and it
  // may not even be on this branch.
  const position = new Map(branchPath(session, session._cursor).map((r, i) => [r.id, i] as const));
  let anchorId: string | undefined;
  let newest = -1;
  // …and a NARROWED reaching clause is not a candidate either: it reached this view and said nothing about its rows (`reachingCommits`), so naming it the commit that shaped the picture would be a false credit. It still rides in the answer, marked.
  for (const id of [...shaping.filter((c) => c.kind !== 'derived-column' && c.narrowed === undefined).map((c) => c.id), ...inputSelectionCommitIds]) {
    // every candidate came from the fold of THIS branch path, so it has a place on it
    const at = position.get(id)!;
    if (at > newest) {
      newest = at;
      anchorId = id;
    }
  }
  if (anchorId === undefined) {
    // A MISS NAMES WHAT REACHED IT (`WhyTargetMiss.reached`): the picture is the
    // definition's, and the reader is still told about the narrowed clause and
    // the derived-column act that reached this chart without shaping it. The
    // key is absent when nothing did, so an untouched chart's answer is
    // byte-identical to before the field existed.
    const reached = reachedOnBranch(session, shaping);
    return { ok: false, missing: 'declared-in-def', target, ...(reached.length > 0 ? { reached } : {}) };
  }
  const landing = recordAt(session, anchorId)!; // the anchor came off this branch path, so the log holds it
  // the derived-column acts are the one list that may stand LATER than the
  // anchor on this very lineage, so the path admits its tail — see `lineageTail`
  const path = [...branchPath(session, landing.id), ...lineageTail(session, landing.id, shaping)];
  // the anchor is reported ONCE (one row per commit), so when it is itself a
  // reaching clause its qualifiers travel on the anchor row — see
  // `WhySources.declaringResponse` and, for a clause that travelled a
  // relation, `declaringVia`
  const anchor = shaping.find((c) => c.id === anchorId && c.kind === 'reaching-clause');
  return why(target, {
    vizRecords: path,
    // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
    commitsElsewhere: commitsElsewhereThan(session.log.records, path),
    declaringCommitId: landing.id,
    ...(anchor?.response !== undefined ? { declaringResponse: anchor.response } : {}),
    ...(anchor?.via !== undefined ? { declaringVia: anchor.via } : {}),
    inputSelectionCommitIds,
    relatedCommits: shaping,
    ...(landing.correlationId !== undefined ? { correlationId: landing.correlationId } : {}),
    ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
  });
}
