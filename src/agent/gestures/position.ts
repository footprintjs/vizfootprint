/**
 * WHAT WAS COMPUTED FROM THE POSITION LANDS ONLY AT THAT POSITION.
 *
 * `clear_all`, `open` and a relative `step` decide what they will do at
 * prepare, from where the session stands: which selections are in force,
 * which layout notes are needed, which commit is one step away. The land
 * compares the position prepare read with the position now, before anything
 * is sent to the session. If it moved, the land answers `POSITION_MOVED`,
 * sends nothing and files nothing: the caller prepares again.
 *
 * The position is the session's own stamp, the one `whats_here` serves as
 * `asOf` and the act door checks an offer against (`../../session/offers.ts`).
 *
 * The check and the acts after it are one turn: the session's act door does
 * not take one act at a time (each `dispatch` awaits before it commits), so
 * two lands started back to back would both read the old position before
 * either moved it. `inTurn` runs the lands of this port's gesture tools on one
 * session one after another; the later one then reads the position the
 * earlier one left, and is refused. An act sent by another door while a land
 * is under way is not held: the session does not order its own doors.
 */
import type { InteractionSession } from '../../session/index.js';
import { offerStampOf } from '../../session/offers.js';
import { gestureRefusal, type VizGestureRefusal } from './names.js';

/** Where the session stands now: the stamp `whats_here` serves as `asOf`. */
export const positionOf = (session: InteractionSession): string => offerStampOf(session.cursor());

/** The refusal of a land whose position moved since its prepare, or `undefined` when it stands where it was read. */
export function movedSince(session: InteractionSession, at: string): VizGestureRefusal | undefined {
  const now = positionOf(session);
  if (now === at) return undefined;
  return gestureRefusal('POSITION_MOVED', `the session moved since this call was prepared (from ${at} to ${now}), so nothing was done — prepare the call again`);
}

/** The last land started on each session, settled or not. */
const turns = new WeakMap<InteractionSession, Promise<unknown>>();

/** Run `land` once every land started before it on `session` has settled: its position check and its acts are one turn. */
export function inTurn<T>(session: InteractionSession, land: () => T | Promise<T>): Promise<T> {
  const mine = (turns.get(session) ?? Promise.resolve()).then(land);
  // a land that rejects ends its turn all the same: the next one runs
  turns.set(session, mine.catch(() => undefined));
  return mine;
}
