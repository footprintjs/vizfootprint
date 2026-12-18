import { parseAgentCall } from '../../../log/agentCall.js';
import { changed } from '../../../def/changeSignal.js';
import { takeNativeUndo } from '../../orderedHistory/undo/operation.js';
import { actTarget, commitFree, readApproved, NO_COMMIT_TO_APPROVE } from '../../approvedAct.js';
import type { MatchValue } from '../../../data/index.js';
import { kindOfAct } from '../../wire.js';
import type { DispatchAction, DispatchResult, DispatchOptions, RefusalGap, ViewAdapter } from '../../types.js';
import type { LiveSession } from '../state.js';
import { offerGuard, positionGuard } from '../changes/guards.js';
import { clearAllFrom } from '../changes/clear.js';
import { holdsView } from '../read/views.js';
import { doLink } from './link.js';
import { missingView, reject } from '../changes/refusal.js';
import { doProbe } from '../selection/probe.js';
import { doCellProbe } from '../selection/cell.js';
import { doNeighbourhoodProbe } from '../selection/neighbourhood.js';
import { doReencode, doReencodeSet } from './encoding.js';
import { doPropose, doAccept, doDecline } from '../text/proposals.js';
import { doDescribe } from '../text/describe.js';
import { doAnnotate } from './annotate.js';
import { doNavigate } from '../layout/navigate.js';
import { doWindow } from '../layout/window.js';
import { doSort } from '../layout/sort.js';
import { doAnalyze } from './analyze.js';
import { doFork } from './fork.js';
import { doBookmark } from './bookmark.js';

// ── mountView (R3) ───────────────────────────────────────────────────────────
export function mountView(session: LiveSession, viewId: string, adapter: ViewAdapter): { ok: true } | { ok: false; gap: RefusalGap } {
  if (!holdsView(session, viewId)) {
    return { ok: false, gap: missingView(session, 'mountView', viewId) };
  }
  session.adapters.set(viewId, adapter);
  changed(session);
  return { ok: true };
}

// ── dispatch (R4) ─────────────────────────────────────────────────────────────
export async function dispatch(session: LiveSession, action: DispatchAction, opts: DispatchOptions = {}): Promise<DispatchResult> {
  const verb = action.verb;
  const intent = session.runtime.intentOf(verb);
  const as = opts.as;
  const identity = parseAgentCall(opts.agentCall, { optional: true });
  if (!identity.ok) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, identity.detail), as);
  const agentCall = identity.identity;
  // who approved the act, as the host states it BESIDE the act (`../../approvedAct.ts`): read once, as plain data
  const stated = readApproved(opts.approval);
  if (!stated.ok) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, stated.detail), as);
  const approved = stated.approved;
  // an approval is recorded on the commit its act lands: an act that lands none has no place for one, and says so
  const free = approved === undefined ? undefined : commitFree(action);
  if (free !== undefined) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, NO_COMMIT_TO_APPROVE(free), actTarget(action)), as);
  // an approval that names the position its approver was shown lands only there: judged here, at the door, and
  // again just before the commit is written (the act's own `asOf`, when it names one, is judged as it always was)
  const shown = approved?.asOf;
  const elsewhere = positionGuard(session, verb, actTarget(action), shown, intent, as);
  if (elsewhere !== null) return elsewhere;
  // in a session that requires an offer, that position stands as the offer of an act that names none; in any
  // other session an act that names no offer is judged as one always was
  const offered = session.requireOffer ? shown : undefined;
  // the CLEAR form of `select` (`../../clearAll.ts`): several selections clear as one act and one commit; one is the
  // ordinary clear of that one, stored as a single clear always was, and judged below as every select is
  if ('clear' in action) {
    const cleared = clearAllFrom(session, action, intent, as, agentCall, action.asOf ?? shown, approved);
    if (!('cause' in cleared)) return cleared;
    action = cleared;
  }
  switch (action.verb) {
    case 'select': {
      const stale = offerGuard(session, 'select', action.viewId, kindOfAct(action), action.asOf ?? offered, intent, as);
      if (stale !== null) return stale;
      // D30: the cell form of `select` (fields+values) is the compound-cell
      // gesture — one gesture, ONE commit; the plain form stays the point probe.
      // packet 5: the NEIGHBOURHOOD form — one gesture on a node selects that
      // node AND what it touches. Read FIRST: `seed` is the one key no other
      // select form carries, and a walk names a field the way a point does.
      if ('seed' in action) {
        // the point form's law, and for the same reason: a walk must name the node it starts from, or say `null`
        if (action.seed === undefined) {
          return reject(session, 'select', intent, session.gapLedger.file('guard-failed', 'select', 'select.seed is missing — a neighbourhood names the node it walks from, or `null` to clear it (the one spelling of cleared; `undefined` does not survive JSON)', action.field), as);
        }
        return doNeighbourhoodProbe(session, action.viewId, action.field, action.seed, action.walk, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
      }
      if ('fields' in action) {
        return doCellProbe(session, action.viewId, action.fields, action.values, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
      }
      if ('values' in action) {
        // SET-1: the MATCH form — many values on one field, optional exclude; `values: null` clears.
        // ONE shape guard at the boundary (the doors need not each re-check): a typed gap, never a raw TypeError.
        if (action.values !== null && !Array.isArray(action.values)) {
          return reject(session, 'select', intent, session.gapLedger.file('guard-failed', 'select', 'select.values must be an array of values, or null to clear the match', action.field), as);
        }
        const value: MatchValue = action.values === null ? null : { values: action.values, ...(action.exclude === true ? { exclude: true } : {}) };
        return doProbe(session, action.viewId, action.field, value, 'match', action.cause, as, intent, action.correlationId, agentCall, undefined, action.asOf ?? shown, approved);
      }
      // The POINT form. Cleared is `null` — the one spelling every kind uses,
      // because it is the only one that survives JSON (README, law 6). Every
      // other kind says so IN ITS TYPE (`range`, `values` are `… | null`); a
      // point's slot is `unknown`, so the door is where it gets said. A
      // missing value is refused rather than read as a clear: a point must
      // name what it selects, or say `null`.
      if (action.value === undefined) {
        return reject(session, 'select', intent, session.gapLedger.file('guard-failed', 'select', 'select.value is missing — a point names the value it selects, or `null` to clear it (the one spelling of cleared; `undefined` does not survive JSON)', action.field), as);
      }
      return doProbe(session, action.viewId, action.field, action.value, 'point', action.cause, as, intent, action.correlationId, agentCall, undefined, action.asOf ?? shown, approved);
    }
    case 'filter': {
      const stale = offerGuard(session, 'filter', action.viewId, 'interval', action.asOf ?? offered, intent, as);
      if (stale !== null) return stale;
      // The point form's law, for the interval: `undefined` is the one value the selection port
      // (which mints it as CLEARED) and the fold (which keeps it as LIVE) disagree about, and a live
      // clause with no bounds breaks every read after it — so it reaches neither.
      // the caller's range is read ONCE, here; the door judges and records a plain copy of it (`#doProbe`)
      const range: unknown = action.range;
      if (range === undefined) {
        return reject(session, 'filter', intent, session.gapLedger.file('guard-failed', 'filter', 'filter.range is missing — an interval names its bounds, or `null` to clear it (the one spelling of cleared; `undefined` does not survive JSON)', action.field), as);
      }
      return doProbe(session,
        action.viewId,
        action.field,
        range,
        'interval',
        action.cause,
        as,
        intent,
        action.correlationId,
        agentCall,
        takeNativeUndo(session, action),
        action.asOf ?? shown,
        approved,
      );
    }
    case 'annotate':
      return doAnnotate(session, action.target, action.note, action.cause, as, intent, action.correlationId, agentCall, approved);
    case 'link':
      return doLink(session, action, as, intent, agentCall, approved);
    case 'describe':
      // three modes, told apart by the key each REQUIRES (`DispatchAction`): an accept with its key dropped is not a clear
      if ('accept' in action) return doAccept(session, action.viewId, action.slot, action.accept, action.cause, as, intent, action.correlationId, agentCall, approved);
      if ('decline' in action) return doDecline(session, action.viewId, action.slot, action.decline, action.cause, as, intent, action.correlationId, agentCall, approved);
      if (action.proposal === true) return doPropose(session, action.viewId, action.slot, action.record, action.cause, as, intent, action.correlationId, agentCall, approved);
      return doDescribe(session, action.viewId, action.slot, action.record, action.cause, as, intent, action.correlationId, agentCall, approved);
    case 'navigate': {
      // a navigate that names `asOf` lands only at that position. A layout note's door is synchronous (judged once
      // is judged at the commit); a window's door reads the engine first, so it judges again before its commit
      const moved = positionGuard(session, 'navigate', action.viewId, action.asOf, intent, as);
      if (moved !== null) return moved;
      if (action.window !== undefined && action.sort !== undefined) {
        return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', 'one navigate asks for a window or a sort, not both: send them as two acts', action.viewId), as);
      }
      if (action.window !== undefined) return doWindow(session, action.viewId, action.window, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
      if (action.sort !== undefined) return doSort(session, action.viewId, action.sort, action.cause, as, intent, action.correlationId, agentCall, action.asOf ?? shown, approved);
      return doNavigate(session, action.viewId, action.field, action.value, action.cause, as, intent, action.correlationId, agentCall, approved);
    }
    case 'analyze':
      return doAnalyze(session, action, as, intent, agentCall, approved);
    case 'fork':
      return doFork(session, action.fromCommitId, intent, as);
    case 'bookmark':
      return doBookmark(session, action.label, action.cause, as, intent);
    case 'reencode':
      return 'bindings' in action
        ? doReencodeSet(session, action.viewId, action.bindings, action.cause, as, intent, action.correlationId, agentCall, approved)
        : doReencode(session, action.viewId, action.channel, action.field, action.cause, as, intent, action.correlationId, agentCall, approved);
  }
}
