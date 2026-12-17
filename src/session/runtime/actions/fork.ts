import type { Actor } from '../../../cause/index.js';
import { side } from '../../orderedHistory/recording.js';
import type { DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { seekTo } from '../navigation/move.js';
import { reject } from '../changes/refusal.js';

export function doFork(session: LiveSession, fromCommitId: string, intent: DispatchResult['intent'], as?: Actor): DispatchResult {
  const exists = session.log.records.some((r) => r.id === fromCommitId);
  if (!exists) {
    return reject(session, 'fork', intent, session.gapLedger.file('guard-failed', 'fork', `no commit "${fromCommitId}" to fork from`, fromCommitId), as);
  }
  // R8 (DEMO-2 fix): `fork` is an EXPLICIT branch-at-cursor. It moves the
  // read-only CURSOR to the fork point and rebuilds the fold there; the active
  // branch HEAD (the old tip) is left INTACT so the old lineage stays a live,
  // replayable branch. The next dispatch/declareAnalysis parents from the
  // cursor and lands a real sibling (append-only; no history rewritten).
  //
  // Before this fix `doFork` mutated `this._head = fromCommitId` directly (the
  // packet's quoted DEMO-2 flag: "fork only moves the head pointer"): that
  // conflated cursor and head (losing the old tip pointer) AND never rebuilt
  // the resolved selection at the fork point, so `overview()` still reported
  // the pre-fork selection. `fork` and `seek` now share `seekTo` (act-from-past
  // is the IMPLICIT fork; `fork` is the explicit one).
  side(session, as, { kind: 'fork', to: fromCommitId });
  seekTo(session, fromCommitId);
  session.refs.detach(fromCommitId); // BR-1: an explicit fork detaches HEAD too — the sibling act will auto-name its ref
  return { ok: true, verb: 'fork', intent };
}
