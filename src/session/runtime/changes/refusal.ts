import type { Actor } from '../../../cause/index.js';
import { rememberDeclinedCall } from '../../orderedHistory/moveCalls.js';
import { side } from '../../orderedHistory/recording.js';
import { declinedDetail, type DeclinedAct } from '../../approvedAct.js';
import type { ResolvedColumn } from '../../../data/index.js';
import { closestNames, withNearest } from '../../nearestNames.js';
import type { DispatchVerb } from '../../../def/types.js';
import type { EncodingProblem } from '../../../encoding/index.js';
import { addressesOf, labelAt } from '../../layers.js';
import type { WhyResult, WhyTarget } from '../../../why/index.js';
import type { DispatchResult, GapOp, NearestView, NearestColumn, RefusalGap, GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';

/**
 * The ONE refusal of an address no view or layer answers to (R14: needs-view), with the
 * closest addresses `whats_here` lists as data (`../../nearestNames.ts`): the sentence stays as it
 * was, `nearest` is absent when nothing is close. The ledger files the row as it always did;
 * `nearest` rides only on the answer (`withNearest`), so `gaps()`, a checkpoint and the log
 * keep their bytes.
 */
export function missingView(session: LiveSession, op: GapOp, viewId: string, detail = `no declared view "${viewId}"`): RefusalGap {
  return withNearest(session.gapLedger.file('needs-view', op, detail, viewId), nearestViews(session, viewId));
}

/** The addresses `whats_here` lists (each view, then its layers) closest to `asked`, with their declared labels. */
export function nearestViews(session: LiveSession, asked: string): NearestView[] {
  const known = addressesOf(session.runtime.views.values()).map((address) => {
    const label = labelAt(session.runtime.views, address);
    return { name: address, ...(label !== undefined ? { label } : {}) };
  });
  return closestNames(asked, known).map(({ name, label }) => ({ viewId: name, ...(label !== undefined ? { label } : {}) }));
}

/** A `why` miss at an address no view answers to, with the closest addresses when any is close (the refusal's `nearest`). */
export function unknownViewMiss(session: LiveSession, target: Extract<WhyTarget, { viewId: string }>): WhyResult {
  const nearest = nearestViews(session, target.viewId);
  return { ok: false, missing: 'no-such-target', target, ...(nearest.length > 0 ? { nearest } : {}) };
}

/**
 * The ONE refusal of a column the table does not have here (R14: needs-column), with the
 * closest columns `whats_here` lists for that table (`columns[table]`, the same facets, labels
 * included) as data. `cols` is the branch-scoped reading the guard just judged against.
 */
export function missingColumn(session: LiveSession, op: GapOp, field: string, table: string, cols: readonly ResolvedColumn[]): RefusalGap {
  return withNearest(session.gapLedger.file('needs-column', op, `no column "${field}" in table "${table}"`, field), nearestColumns(session, field, table, cols));
}

/** The columns `whats_here` lists for a table (`columns[table]`, labels included) closest to `asked`. */
export function nearestColumns(session: LiveSession, asked: string, table: string, cols: readonly ResolvedColumn[]): NearestColumn[] {
  const known = session.runtime.encoding.facetsOf(table, cols).map((f) => ({ name: f.field, ...(f.label !== undefined ? { label: f.label } : {}) }));
  return closestNames(asked, known).map(({ name, label }) => ({ field: name, ...(label !== undefined ? { label } : {}) }));
}

export function reject(session: LiveSession, verb: DispatchVerb, intent: DispatchResult['intent'], gap: RefusalGap, actor: Actor | undefined): DispatchResult {
  noteRefused(session, actor, gap);
  return { ok: false, verb, intent, rejection: gap };
}

/** The journal's record of something not done: the one writer of a `refused` side act, for a refusal and for a decline. */
export function noteRefused(session: LiveSession, actor: Actor | undefined, gap: GapRow, declined?: Pick<DeclinedAct, 'by' | 'reason' | 'what'>) {
  return side(session, actor, {
    kind: 'refused', op: gap.op, code: gap.code, target: gap.target,
    ...(declined === undefined ? {} : {
      declinedBy: declined.by,
      ...(declined.reason !== undefined ? { reason: declined.reason } : {}),
      // what was declined when it was not one act, in the words the gap's sentence says it in (`declinedCall`)
      ...(declined.what !== undefined ? { what: declined.what } : {}),
    }),
  });
}

/**
 * An act a host held, and someone declined (`../../approvedAct.ts`): one gap under `declined` and its side act,
 * through the refusal path every refusal takes. No commit lands, and neither the cursor nor a fold moves.
 */
export function handleDeclineAct(session: LiveSession, declined: DeclinedAct): GapRow {
  const gap = session.gapLedger.file('declined', declined.op, declinedDetail(declined), declined.target);
  const row = noteRefused(session, declined.asked, gap, declined);
  // the call the act was asked in is kept beside the row, never on it, as a move's is (`../../orderedHistory/moveCalls.ts`)
  if (row !== undefined && declined.agentCall !== undefined) rememberDeclinedCall(session, row.id, declined.agentCall);
  return gap;
}

/** The refusal as a gap: every refusing sentence (an explainer's prose when it added one), the law first. */
export function refusalGap(session: LiveSession, judged: readonly EncodingProblem[], target: string): GapRow {
  const sentence = judged.filter((p) => p.severity === 'refused').map((p) => p.explained ?? p.sentence).join('; ');
  return session.gapLedger.file('guard-failed', 'reencode', sentence, target);
}
