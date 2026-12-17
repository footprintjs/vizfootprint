import type { EmissionKind } from '../../../links/index.js';
import type { Actor } from '../../../cause/index.js';
import type { DispatchVerb } from '../../../def/types.js';
import { liveWalkQuestion } from '../../walkSelection/source.js';
import { isEarlierOfferStamp, movedWhileRunning, offerStampOf, offersOf } from '../../offers.js';
import type { Offer, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { reject } from './refusal.js';

/** Every (view, emission kind) this dashboard can be acted on with — see `../../offers.ts`. */
export function offersNow(session: LiveSession): Offer[] {
  return offersOf(session.runtime.links.views);
}

/** The current cursor — the one id every offer in an answer is good at. See `../../offers.ts`. */
export function offerStamp(session: LiveSession): string {
  return offerStampOf(session._cursor);
}

/** The act door's half of the offer: the named offer must be current, and its node must have that voice; a session may require one. */
export function offerGuard(session: LiveSession, verb: DispatchVerb, viewId: string, kind: EmissionKind, asOf: string | undefined, intent: DispatchResult['intent'], actor?: Actor): DispatchResult | null {
  if (asOf === undefined && !session.requireOffer) return null;
  const voiced = offersNow(session).some((o) => o.viewId === viewId && o.kind === kind);
  const current = offerStamp(session);
  if (asOf === undefined) {
    return reject(session, verb, intent, session.gapLedger.file('stale-offer', verb, `this session requires the \`asOf\` from whats_here${voiced ? ` — the current position is ${current}` : ` — and view "${viewId}" has no ${kind} voice`}`, viewId), actor);
  }
  if (!voiced) return reject(session, verb, intent, session.gapLedger.file('stale-offer', verb, `asOf ${asOf} names view "${viewId}" ${kind} — view "${viewId}" has no ${kind} voice`, viewId), actor);
  if (isEarlierOfferStamp(asOf)) return reject(session, verb, intent, session.gapLedger.file('stale-offer', verb, 'This offer uses the 3.x stamp. Read whats_here again and use its asOf for this position.', viewId), actor);
  return positionGuard(session, verb, viewId, asOf, intent, actor);
}

/**
 * The position half of the offer: an act that names `asOf` lands only where the session stands at that stamp.
 * Judged at the door AND again just before the commit is written (the probe doors read the engine in between,
 * so another act can commit meanwhile): nothing slips between the judgement and the commit. An act that names
 * no `asOf` is not judged here.
 */
export function positionGuard(session: LiveSession, verb: DispatchVerb, viewId: string | undefined, asOf: string | undefined, intent: DispatchResult['intent'], actor?: Actor): DispatchResult | null {
  if (asOf === undefined || asOf === offerStamp(session)) return null;
  return reject(session, verb, intent, session.gapLedger.file('stale-offer', verb, movedSince(session, asOf), viewId), actor);
}

/** The one sentence of a position that moved: the stamp an act or an approval named, and where the session stands. */
export function movedSince(session: LiveSession, asOf: string): string {
  return `asOf ${asOf} is stale — the position moved since whats_here answered; the current position is ${offerStamp(session)}`;
}

/**
 * AN ACT LANDS ONLY WHERE IT READ. An act reads the session (its rows, its selections, the cursor), may await
 * the engine, and then commits; if the history moved in between (a seek, a step, a fork, another act landing
 * first), a commit at the new place would claim an act on a state it never saw. So every door that awaits
 * before its commit judges here, just before it, with nothing awaited between: the position it read
 * (`readAt`, the cursor when its invocation opened) must still be where the session stands. If not, it lands
 * nothing and answers the refusal of a moved position (`stale-offer`), naming where it read and where the
 * session is now. An act that names `asOf` is judged by that first, in the words it always was.
 */
export function heldGuard(session: LiveSession, verb: DispatchVerb, viewId: string | undefined, asOf: string | undefined, readAt: string | null, intent: DispatchResult['intent'], actor?: Actor): DispatchResult | null {
  const named = positionGuard(session, verb, viewId, asOf, intent, actor);
  if (named !== null) return named;
  const moved = movedFrom(session, readAt);
  return moved === undefined ? null : reject(session, verb, intent, session.gapLedger.file('stale-offer', verb, moved, viewId), actor);
}

/** The sentence of a position that moved since an act read it at `readAt`, or `undefined` while the session still stands there. */
export function movedFrom(session: LiveSession, readAt: string | null, what?: string): string | undefined {
  return readAt === session._cursor ? undefined : movedWhileRunning(readAt, session._cursor, what);
}

/** A clear remembers what it cleared (only a live clause can be cleared; clearing nothing notes nothing). */
export function liveQuestionOf(session: LiveSession, viewId: string): unknown {
  return session.activeFilters.get(viewId)?.kind === 'neighbourhood'
    ? liveWalkQuestion(session.log, session.activeFilterCommits.get(viewId))
    : undefined;
}
