import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity, StatedApproval } from '../../../log/index.js';
import { parseAgentCall } from '../../../log/agentCall.js';
import { readApproved } from '../../approvedAct.js';
import { messageOf } from '../../gapLedger.js';
import { landedBefore } from '../../landedThrow.js';
import { movedWhileRunning, offerStampOf } from '../../offers.js';
import { stepsSinceAncestor } from '../../branchPath.js';
import { CHART_VIEW_PREFIX, planBringOver } from '../../../branches/index.js';
import type { AdoptPathResult, AdoptStep, BringOverResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { offerStamp, movedSince } from '../changes/guards.js';
import { refusedElsewhere, lifecycleGap } from './paths.js';
import { executePlan } from './applyRecipe.js';
import { LeftBehind } from './leftBehind.js';
import { isAnalysisStep, refuseCarried } from '../analysis/carriedStep.js';
import { showDeclarationsOf } from '../analysis/shown.js';
import { noteRefused } from '../changes/refusal.js';

export async function adoptPath(session: LiveSession, name: string, opts: { as?: Actor; agentCall?: AgentCallIdentity; correlationId?: string; approval?: StatedApproval } = {}): Promise<AdoptPathResult> {
  const identity = parseAgentCall(opts.agentCall, { optional: true });
  const refusedFor = opts.as ?? session.defaultActor;
  if (!identity.ok) return lifecycleGap(session, 'adoptPath', identity.detail, name, refusedFor);
  // who approved the adopt, as the host states it beside it (`../../approvedAct.ts`): recorded on every commit the adopt
  // lands. The approval of an adopted step's ORIGINAL stays on the original; this one is of the adopt itself.
  const stated = readApproved(opts.approval);
  if (!stated.ok) return lifecycleGap(session, 'adoptPath', stated.detail, name, refusedFor);
  const approved = stated.approved;
  // a position the approver was shown: the adopt starts only there, and each step lands only where the adopt's
  // own last step left the session (the act door judges each, at its door and again at its commit)
  let expected = approved?.asOf;
  if (expected !== undefined && expected !== offerStamp(session)) return refusedElsewhere(session, 'adoptPath', expected, name, refusedFor);
  // an approval is for what its approver was shown, and the same position does not say that (`../../shownPath.ts`)
  if (approved?.isReplaced?.() === true) {
    return lifecycleGap(session, 'adoptPath', `what path "${name}" would bring over is not known to be the same as when this call was prepared, so the approval does not count for it — nothing landed; prepare the call again and ask again`, name, refusedFor);
  }
  opts = { as: opts.as, agentCall: identity.identity, correlationId: opts.correlationId };
  const sourceTip = session.refs.tipOf(name); // archived paths answer too — adopting from one is fair
  if (sourceTip === undefined) return lifecycleGap(session, 'adoptPath', `no path named "${name}"`, name, opts.as ?? session.defaultActor);
  if (name === session.refs.currentBranch()) {
    return lifecycleGap(session, 'adoptPath', `"${name}" is the path you are on — there is nothing to adopt`, name, opts.as ?? session.defaultActor);
  }
  const { ancestor, steps } = stepsSinceAncestor(session.log.records, sourceTip, session._cursor);
  // Every plan is measured against where the adopt STARTED, so a conflict
  // means "your own path already touched this since the fork" — never "an
  // earlier step of this same replay touched it".
  const originTip = session._cursor;

  const report: AdoptStep[] = [];
  const left = new LeftBehind(session);
  /** Why no later step is sent. */
  let stopped: string | undefined;
  // an agent carries an analysis step only as the declarations in force allow. Under a yes they stay the ones that its
  // approver was shown, up to the last step: with others a step could stay behind, and the one after it come over alone
  const isDeclaredAnew = approved !== undefined && refusedFor === 'agent' && steps.some(isAnalysisStep) ? showDeclarationsOf(session, report) : () => false;
  // AN ADOPT IS BOUND TO THE POSITION IT READ (`heldGuard`): each step lands only where the adopt's own last
  // step left the session. A move between steps stops it — that step and every later one are not sent
  let standsAt = originTip;
  for (const step of steps) {
    // asked before the position is judged, as it may read
    const asked = stopped === undefined ? left.why(step) : undefined;
    const stays = asked instanceof Promise ? await asked : asked;
    if (stopped !== undefined) {
      report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: stopped });
      continue;
    }
    if (session._cursor !== standsAt) {
      // an approval names the position its approver was shown, and is refused in those words
      stopped = expected !== undefined
        ? movedSince(session, expected)
        : movedWhileRunning(standsAt, session._cursor, report.some((r) => r.applied) ? 'the steps it adopted stay landed and the rest of the path was not adopted' : undefined);
      noteRefused(session, refusedFor, session.gapLedger.file('stale-offer', 'adoptPath', stopped, name));
      report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: stopped });
      continue;
    }
    if (isDeclaredAnew()) {
      stopped = `another analysis was declared while path "${name}" was brought over, so the approval does not count for the rest of it — the steps it adopted stay landed; prepare the call again and ask again`;
      noteRefused(session, refusedFor, session.gapLedger.file('guard-failed', 'adoptPath', stopped, name));
      report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: stopped });
      continue;
    }
    if (step.viewId.startsWith(CHART_VIEW_PREFIX)) {
      // RP-3: a chart registration is a proposal, not a state change — it has
      // to pass its own governed pipeline here, so replaying its commit would
      // be a forgery. Honest skip; propose it again on this path.
      report.push({
        commitId: step.id,
        applied: false,
        conflicts: [],
        skippedReason: 'an agent-authored chart is proposed, not replayed — propose it again on this path',
      });
      continue;
    }
    const plan = planBringOver(session.log.records, step.id, originTip);
    /* v8 ignore next 4 -- planBringOver rejects ONLY unknown commit ids; `step.id` came from this log's own ancestor chain and `originTip` is the live cursor, so both are always present — this arm is a type guard, never a reachable path */
    if (!plan.ok) {
      report.push({ commitId: step.id, applied: false, conflicts: [], skippedReason: plan.detail });
      continue;
    }
    // A replay runs REAL third-party code — an analysis def's own stage — and
    // it can THROW. One throwing step must not abort the run and lose the
    // report the caller is owed: catch it, file the typed gap (R14 — never a
    // silent drop), and carry on with the next step. The report stays honest
    // about exactly which step failed and why.
    //
    // A mounted adapter used to be the other source of throws here, and the
    // report it produced was a LIE: the step's commit had already landed, and
    // the run reported it `applied: false`. Adapter notification is outbound
    // now (see `notifyAdapter`), so a throwing renderer leaves an applied
    // step and an `effect-failed` gap — which is what actually happened. A step
    // that lands and then throws is the same case: applied, with its gap filed.
    let landed: BringOverResult | { readonly ok: true; readonly commit: { readonly id: string } };
    const filedBefore = session.gapLedger.size;
    try {
      landed = stays !== undefined ? { ok: false, gap: refuseCarried(session, 'adoptPath', stays, refusedFor) } : await executePlan(session, plan, { replayedFrom: step.id }, 'adoptPath', opts.as, {
        ...opts,
        ...(approved !== undefined ? { approval: { ...approved.approval, ...(expected !== undefined ? { asOf: expected } : {}) } } : {}),
      });
    } catch (error) {
      const id = landedBefore(session.gapLedger.rows().slice(filedBefore), error).at(-1);
      if (id === undefined) {
        const detail = `replaying this step threw: ${messageOf(error)}`; // ONE spelling of "what did it say" — see messageOf
        session.gapLedger.file('guard-failed', 'adoptPath', detail, step.id);
        report.push({ commitId: step.id, applied: false, conflicts: plan.conflicts, skippedReason: detail });
        continue;
      }
      landed = { ok: true, commit: { id } };
    }
    if (!landed.ok) {
      report.push({ commitId: step.id, applied: false, conflicts: plan.conflicts, skippedReason: landed.gap.detail });
      left.refused(step, stays);
      // the session moved under the step while it read: nothing more is sent (the step's own refusal is its record)
      if (landed.gap.code === 'stale-offer' && session._cursor !== standsAt) stopped = landed.gap.detail;
      continue;
    }
    // the next step lands only where this one left the session
    if (landed.commit) {
      standsAt = landed.commit.id;
      left.carried(step);
      if (expected !== undefined) expected = offerStampOf(landed.commit.id);
    }
    report.push({
      commitId: step.id,
      applied: true,
      recipe: plan.recipe,
      // Absent when the replay honestly landed nothing (a degenerate analysis
      // re-run spends no wealth and commits nothing — R14).
      ...(landed.commit ? { landedAs: landed.commit.id } : {}),
      conflicts: plan.conflicts,
    });
  }

  const applied = report.filter((s) => s.applied).length;
  return {
    ok: true,
    path: name,
    ancestor,
    steps: report,
    applied,
    skipped: report.length - applied,
    conflicts: [...new Set(report.flatMap((s) => s.conflicts))],
  };
}
