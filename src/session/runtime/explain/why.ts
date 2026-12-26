import { type FoldEntry, foldStateAt } from '../../../branches/index.js';
import { DASHBOARD_PROSE_ID, isNoteSubject, type ProseRecord } from '../../../prose/index.js';
import { commitsElsewhereThan } from '../../branchPath.js';
import { analysisActOf } from '../../namespaces.js';
import { why, type AgentEventFrame, type WhyResult, type WhyTarget } from '../../../why/index.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';
import { recordAt } from '../navigation/lookups.js';
import { holdsView } from '../read/views.js';
import { unknownViewMiss } from '../changes/refusal.js';
import { provenanceForAnalysis } from '../analysis/provenance.js';
import { slotForColumn } from './slots.js';
import { whySelection } from './selection.js';
import { whyChart } from './chart.js';

// ── L6 why(target) ─────────────────────────────────────────────────────────────
export function explain(session: LiveSession, target: WhyTarget, opts: { agentEventLog?: readonly AgentEventFrame[] } = {}): WhyResult {
  if (target.kind === 'prose') return whyProse(session, target, opts);
  // R1: the two view-shaped targets ride the SAME join below — only the way
  // this session builds their sources differs, and each has its own anchor law.
  if (target.kind === 'selection') return whySelection(session, target, opts);
  if (target.kind === 'chart') return whyChart(session, target, opts);
  const prov = target.kind === 'column'
    ? session.whyByColumn.get(slotForColumn(session, target.column) ?? target.column)
    : provenanceForAnalysis(session, target.analysisId, session._cursor);
  if (!prov) return { ok: false, missing: 'no-such-target', target };
  const declaringPath = branchPath(session, prov.declaringCommitId);
  const given = analysisActOf(recordAt(session, prov.declaringCommitId)?.value)?.rows === 'given';
  return why(target, {
    // The records this answer may name are the DECLARING COMMIT's own
    // ancestry — the target's position, not the reader's. `why()` validates
    // every id it is handed against this list before letting it into the
    // commit set, so scoping it here is what stops an id from another branch
    // (a stale one, or one an agent supplied) being reported as provenance
    // for an act that never saw it. It costs no honest answer: an act's input
    // selections are, by construction, on the act's own path. Note the anchor
    // may legitimately be off the CURSOR's branch — see `slotForColumn`.
    vizRecords: declaringPath,
    // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
    commitsElsewhere: commitsElsewhereThan(session.log.records, declaringPath),
    declaringCommitId: prov.declaringCommitId,
    ...(given ? { declaringRows: 'given' as const } : {}),
    inputSelectionCommitIds: prov.inputSelectionCommitIds,
    ...(prov.snapshot ? { kernelSnapshot: prov.snapshot } : {}),
    ...(prov.kernelKey !== undefined ? { kernelKey: prov.kernelKey } : {}),
    ...(prov.correlationId !== undefined ? { correlationId: prov.correlationId } : {}),
    ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
    ...(prov.fdrStep ? { fdrStep: prov.fdrStep } : {}),
  });
}

/**
 * `why()` over a view's words: the `describe` commit that landed them is the
 * anchor; the selections live when they landed are the input; the proposal
 * they were accepted from, the commit their basis names and the commits their
 * spans cite ride as related commits; a basis that quotes an analysis
 * inherits that analysis's kernel slice. Words the declaration itself carries
 * have no commit — an honest `declared-in-def`.
 */
export function whyProse(session: LiveSession, target: Extract<WhyTarget, { kind: 'prose' }>, opts: { agentEventLog?: readonly AgentEventFrame[] }): WhyResult {
  const entry = [...foldStateAt(session.log.records, session._cursor).values()].find(
    (e): e is Extract<FoldEntry, { kind: 'prose' }> => e.kind === 'prose' && e.viewId === target.viewId && e.slot === target.slot,
  );
  if (entry === undefined) {
    // no describe commit on this branch (or the last one said null = back to the declaration)
    const declared = session.runtime.prose.get(target.viewId)?.[target.slot] !== undefined;
    if (!declared && target.viewId !== DASHBOARD_PROSE_ID && !isNoteSubject(target.viewId) && !holdsView(session, target.viewId)) return unknownViewMiss(session, target);
    return { ok: false, missing: declared ? 'declared-in-def' : 'no-such-target', target };
  }
  const landing = recordAt(session, entry.commitId)!; // the fold entry names a commit of this log
  // The words' OWN position: root→the commit that landed them. Everything
  // this answer may name is drawn from it, so a ref or a basis pointing at
  // another branch is dropped rather than reported as provenance — the same
  // honesty the door applies when the words are written (see `proseWorld`),
  // applied again on the way out, because a log restored from the wire or
  // written before that door existed can still carry one.
  const path = branchPath(session, landing.id);
  const record = entry.record as unknown as ProseRecord;
  const inputSelectionCommitIds = [...foldStateAt(session.log.records, landing.id).values()].flatMap((e) => (e.kind === 'selection' ? [e.commitId] : []));
  const related: { id: string; kind: 'proposal' | 'basis' | 'ref' }[] = [];
  if (record.author.acceptedFrom !== undefined) related.push({ id: record.author.acceptedFrom, kind: 'proposal' });
  if (typeof record.basis?.atCommit === 'string') related.push({ id: record.basis.atCommit, kind: 'basis' });
  for (const ref of record.refs ?? []) if (ref.commit !== undefined) related.push({ id: ref.commit, kind: 'ref' });
  // the analysis the words quote is resolved at the WORDS' position, not the reader's: they quoted the run they were standing in front of
  const quoted = record.basis?.analysisId !== undefined ? provenanceForAnalysis(session, record.basis.analysisId, landing.id) : undefined;
  return why(target, {
    vizRecords: path,
    // never admitted — only so a dropped id can say "another branch" instead of the untrue "the log does not hold it"
    commitsElsewhere: commitsElsewhereThan(session.log.records, path),
    declaringCommitId: landing.id,
    inputSelectionCommitIds,
    relatedCommits: related,
    ...(landing.correlationId !== undefined ? { correlationId: landing.correlationId } : {}),
    ...(quoted?.snapshot ? { kernelSnapshot: quoted.snapshot } : {}),
    ...(quoted?.kernelKey !== undefined ? { kernelKey: quoted.kernelKey } : {}),
    ...(quoted?.fdrStep ? { fdrStep: quoted.fdrStep } : {}),
    ...(opts.agentEventLog ? { agentEventLog: opts.agentEventLog } : {}),
  });
}
