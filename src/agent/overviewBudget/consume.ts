import { declaredUnchanged, isMadeFrom, namedBase, omittedRows, sameSession } from '../admitDelta.js';
import { isEarlierAnswerName } from '../answerName.js';
import { earlierRevisionOf } from '../earlierRevision.js';
import { asPlainObject as object } from '../plainObject.js';
import type { ApplyResult } from '../narrow.js';
import { doorSentence, type DoorCause } from './doorRefusal.js';
import type { Reply } from './wire.js';

type Overlay = (previous: Reply, delta: Reply) => ApplyResult;

const refused = (cause: DoorCause): ApplyResult => ({ ok: false, detail: doorSentence(cause) });
const position = (value: unknown): value is string =>
  typeof value === 'string' && /^r-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
function complete(value: Reply): boolean {
  return value.ok === true && value.overviewCoverage === 'complete' && !Object.hasOwn(value, 'omitted');
}
/** The `since.reason` values a complete reply carries when it was served in place of a delta (`./plan.ts`). */
const WHOLE_IN_PLACE_OF_DELTA = new Set<unknown>(['not-held', 'delta-not-served']);

/** What makes a reply one this form never rebuilds from, before any field of a complete or delta reply is judged. */
function replyCause(reply: Reply): DoorCause | undefined {
  if (reply.ok !== true) return { why: 'not-answer' };
  const coverage = reply.overviewCoverage;
  if (coverage === 'partial') {
    if (Object.hasOwn(reply, 'pathEventsPage')) return { why: 'paging' };
    const rows = (omittedRows(reply) ?? []).map(row => object(row));
    const overBudget = rows.filter(row => row?.reason === 'over-budget').map(row => row!.part);
    return { why: 'partial', overBudget, notAsked: rows.filter(row => row?.reason === 'not-asked').length };
  }
  if (coverage === 'complete' || coverage === 'delta') return undefined;
  return { why: 'coverage', present: Object.hasOwn(reply, 'overviewCoverage'), value: coverage };
}

function heldCause(previous: Reply | undefined, requested: unknown): DoorCause | undefined {
  if (!previous) return { why: 'held', requested, held: 'nothing' };
  if (!complete(previous)) return { why: 'held', requested, held: 'not-complete' };
  if (Object.hasOwn(previous, 'since')) return { why: 'held', requested, held: 'reply' };
  return undefined;
}

/** The caller enrolls explicitly and keeps only complete snapshots from its own trusted port. */
export function consumeOverview(previous: Reply | undefined, reply: Reply, overlay: Overlay): ApplyResult {
  const next = object(reply.basis);
  if (!next || !position(next.readPosition) || typeof next.session !== 'string' || typeof next.revision !== 'string') {
    return refused(replyCause(reply) ?? { why: 'shape', field: 'basis' });
  }
  const since = object(reply.since);
  if (complete(reply) && (!Object.hasOwn(reply, 'since') ||
      (since?.served === 'full' && WHOLE_IN_PLACE_OF_DELTA.has(since.reason)))) {
    const { since: _delivery, ...answer } = reply;
    return { ok: true, answer };
  }
  const fault = replyCause(reply);
  if (fault) return refused(fault);
  if (reply.overviewCoverage === 'complete') return refused({ why: 'shape', field: Object.hasOwn(reply, 'omitted') ? 'omitted' : 'since' });
  if (since?.served !== 'delta') return refused({ why: 'shape', field: 'since' });
  const requested = since.requested;
  const notHeld = heldCause(previous, requested);
  if (notHeld) return refused(notHeld);
  const held = object(previous!.basis);
  if (!held || !position(held.readPosition)) return refused({ why: 'held', requested, held: 'no-position' });
  const earlier = earlierRevisionOf(next, held);
  if (earlier !== undefined) return refused({ why: 'earlier-revision', earlier });
  if (!sameSession(held, next)) {
    return refused({ why: 'mismatch', requested, by: 'session', made: [next.session, next.revision], holds: [held.session, held.revision] });
  }
  if (held.readPosition !== requested) return refused({ why: 'mismatch', requested, by: 'position', heldAt: held.readPosition });
  if (!omittedRows(reply)?.every(declaredUnchanged)) return refused({ why: 'shape', field: 'omitted' });
  const base = namedBase(since);
  if (base === undefined) {
    return refused(isEarlierAnswerName(since.madeFrom) ? { why: 'earlier-name', name: since.madeFrom } : { why: 'shape', field: 'since' });
  }
  if (!isMadeFrom(previous!, since)) return refused({ why: 'mismatch', requested, by: 'content', base });

  const applied = overlay(previous!, reply);
  if (!applied.ok) return refused({ why: 'overlay' });
  return { ok: true, answer: { ...applied.answer, overviewCoverage: 'complete' } };
}
