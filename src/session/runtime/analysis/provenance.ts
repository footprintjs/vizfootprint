import type { AnalysisOutput } from '../../../analysis/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { RunTrace } from '../../../why/types.js';
import type { LiveSession } from '../state.js';
import type { WhyProvenance } from './record.js';
import { branchPath } from '../navigation/lineage.js';

/** What an act of a session computed, and the slots its columns landed in. */
export interface Computed {
  readonly kind: RegisteredAnalysis['kind'];
  readonly output: AnalysisOutput;
  readonly slots: ReadonlyMap<string, string>;
}

/**
 * File one act's provenance under what `why` is asked by: the columns it landed, or the analysis.
 *
 * A `kind: 'test'` analysis is a HYPOTHESIS whichever channel it produced on.
 * `why({kind:'hypothesis'})` names it by its analysis id, and the columns
 * channel must not be the reason that question has no answer: the test really
 * ran, and its ledger row is right there in `prov`. A table and a geometry are
 * filed for that question too, without a kernel key (the kernel tier reports
 * `kernel-key-unresolved`, honestly).
 */
export function noteProvenance(session: LiveSession, { kind, output, slots }: Computed, prov: WhyProvenance): void {
  if (output.as === 'columns') session.noteColumnProvenance(slots, prov);
  if (output.as === 'columns' && kind !== 'test') return;
  const kernelKey = provenName(output, prov.trace);
  noteAnalysisProvenance(session, prov.analysisId, { ...prov, ...(kernelKey !== undefined ? { kernelKey } : {}) });
}

/**
 * The name under which the run wrote this very answer, asked of the output that LANDS: whoever wraps a calculation may
 * have changed the number. The commit stands by now, so a `keyOf` that an app wrote and that throws proves nothing, and undoes nothing.
 */
function provenName(output: AnalysisOutput, trace: RunTrace | undefined): string | undefined {
  if (output.as !== 'scalar') return undefined;
  try {
    return trace?.keyOf?.(output);
  } catch {
    return undefined;
  }
}

/**
 * Index one act's landed columns for `why({kind:'column'})`.
 *
 * Keyed by the SLOT, not the name: two branches computing `risk` are two
 * acts, and each must answer `why` with its own. The kernel key stays the
 * logical NAME — that is the key the analysis kernel wrote into committed
 * state. The twin of {@link noteAnalysisProvenance}, for the columns channel.
 */
export function noteColumnProvenance(session: LiveSession, slots: ReadonlyMap<string, string>, prov: WhyProvenance): void {
  for (const [name, slot] of slots) {
    session.whyByColumn.set(slot, { ...prov, kernelKey: name });
    const made = session.whyColumnSlots.get(name);
    if (made) made.push(slot);
    else session.whyColumnSlots.set(name, [slot]);
  }
}

/** File one invocation's provenance under its analysis id, appended — a re-run never erases the run before it (they may be on different branches). */
export function noteAnalysisProvenance(session: LiveSession, analysisId: string, prov: WhyProvenance): void {
  const made = session.whyByAnalysisId.get(analysisId);
  if (made) made.push(prov);
  else session.whyByAnalysisId.set(analysisId, [prov]);
}

/**
 * The invocation a hypothesis NAME asks about at a position — the exact law
 * {@link slotForColumn} states for a column name, and for the same reason.
 * The run on the branch in front of you is the one you mean (the LAST of
 * them, since a re-run supersedes). Off every such branch the name still
 * answers IF exactly one act in this session ever ran it, which is what keeps
 * `why()` working after the branch that ran it is archived or switched away
 * from (TL-1: parking a path must not destroy the statistics). Only when
 * SEVERAL runs made that name and none is here is there no answer, because
 * any one of them would be a guess. A run that a replay could not make again
 * is one of them (`../replay/notMade.ts`): where it is the last on the branch,
 * the name means that one, and its answer is not here.
 */
export function provenanceForAnalysis(session: LiveSession, analysisId: string, at: string | null): WhyProvenance | undefined {
  const made = session.whyByAnalysisId.get(analysisId);
  if (made === undefined) return undefined;
  const byCommit = new Map<string, WhyProvenance | undefined>(made.map((prov) => [prov.declaringCommitId, prov]));
  for (const name of session.notMade) if (name.analysisId === analysisId) byCommit.set(name.commitId, undefined);
  const last = branchPath(session, at).filter((record) => byCommit.has(record.id)).at(-1);
  if (last !== undefined) return byCommit.get(last.id);
  return byCommit.size === 1 ? made[0] : undefined;
}
