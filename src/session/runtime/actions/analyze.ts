import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import type { Approved } from '../../approvedAct.js';
import { CalculationNotBrought, registerAnalysisSlot } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { messageOf } from '../../gapLedger.js';
import { takeVouch } from '../../names/hostDoor.js';
import type { DispatchAction, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { reject } from '../changes/refusal.js';
import { takeCarried } from '../analysis/carriedStep.js';
import { broughtContext } from '../analysis/context.js';
import { declareWith } from '../analysis/declare.js';

export async function doAnalyze(session: LiveSession,
  action: Extract<DispatchAction, { verb: 'analyze' }>,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): Promise<DispatchResult> {
  const { analysisId, input, def, table, cause, correlationId } = action;
  // a library door's vouch that it fixed this act's rows: membership of THIS object, spent here (`../../names/hostDoor.ts`)
  const rowsFixedByHostDoor = takeVouch(action);
  // a step carried from another path runs what it ran there, never a caller's word (`../analysis/carriedStep.ts`)
  const carried = takeCarried(cause);
  // an approval is for the analysis its approver was shown (`../../shownAnalysis.ts`), and no commit says that another one stands there
  if (approved?.isReplaced?.() === true) {
    return reject(session, 'analyze', intent, session.gapLedger.file('guard-failed', 'analyze', `analysis "${analysisId}" was registered after this call was prepared and is not known to be the one that was shown, so the approval does not count for it — nothing landed; prepare the call again and ask again`, analysisId), as);
  }
  // An act may bring its own declaration — `declareAnalysis(id, def)` as a
  // dispatch, which is what lets a person add a formula column from a screen.
  // Building it is the FIRST thing, and it is built ONCE: a record that cannot
  // be built reads as a sentence and touches nothing, and the module built
  // here is the one the act runs (`declareWith`) — registered at once for an
  // act no agent made, as it always was, and private to an agent's act until
  // its commit.
  let built: RegisteredAnalysis | undefined;
  if (def !== undefined) {
    try {
      built = registerAnalysisSlot(analysisId, def, broughtContext(session, table));
    } catch (error) {
      const code = error instanceof CalculationNotBrought ? 'needs-analysis-kind' : 'guard-failed';
      return reject(session, 'analyze', intent, session.gapLedger.file(code, 'analyze', `analysis "${analysisId}" could not be declared: ${messageOf(error)}`, analysisId), as);
    }
  }
  // (a carried step brings what it ran, also where nothing is in force under its id)
  if (!session.hasAnalysis(analysisId) && built === undefined && carried === undefined) {
    return reject(session, 'analyze', intent, session.gapLedger.file('needs-analysis-kind', 'analyze', `no declared analysis "${analysisId}"`, analysisId), as);
  }
  const analysis = await declareWith(session, analysisId, {
    ...(agentCall !== undefined ? { agentCall } : {}),
    ...(input !== undefined ? { input } : {}),
    ...(def !== undefined ? { def } : {}),
    ...(table !== undefined ? { table } : {}),
    cause,
    ...(as !== undefined ? { as } : {}),
    ...(correlationId !== undefined ? { correlationId } : {}),
  }, built, rowsFixedByHostDoor, approved, carried);
  // An act that landed NO commit and filed a gap did not happen, and a
  // dispatch that answered `ok` for it would tell the caller the opposite of
  // the truth — the one thing law 1 is about. The gap is already on the
  // ledger; this carries its sentence back out of the door the caller used.
  if (analysis.commit === undefined && analysis.gap !== undefined) {
    return reject(session, 'analyze', intent, analysis.gap, as);
  }
  return { ok: true, verb: 'analyze', intent, analysis };
}
