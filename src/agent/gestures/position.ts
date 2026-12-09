/**
 * WHAT WAS COMPUTED FROM THE POSITION LANDS ONLY AT THAT POSITION.
 *
 * `clear_all`, `open` and a relative `step` decide what they do at prepare,
 * from where the session stands: which selections are in force, which layout
 * notes are needed, which commit is one step away. The position is the
 * session's own stamp, the one `whats_here` serves as `asOf`
 * (`../../session/offers.ts`).
 *
 * The SESSION judges it, at the commit. Each clear and each layout note is sent
 * with the position it expects (`asOf`): the position prepare read for the
 * first step, the position this call's previous step left for the next. The
 * act door refuses a stale `asOf` as it refuses any (`stale-offer`), and judges
 * it again just before the commit is written, so no other act can land between
 * the judgement and the commit. A refused step stops the call: nothing more is
 * sent, and the answer is `POSITION_MOVED`, with what this call's own steps
 * landed and how many were not sent. The `stale-offer` gap the session files
 * for the refused step is its own record, and stays.
 *
 * The stamp names the cursor, so it is the same after a person branches and
 * seeks back: what the selections in force and the layout are at one cursor
 * does not change with that, but what "forward" leads to does. So a relative
 * `step` also resolves its target again at the land and compares
 * (`./step.ts`); `seek` is synchronous, so that check and the move are one.
 */
import type { InteractionSession } from '../../session/index.js';
import { offerStampOf } from '../../session/offers.js';
import type { VizGestureRefusal } from './names.js';

/** Where the session stands now: the stamp `whats_here` serves as `asOf`. */
export const positionOf = (session: InteractionSession): string => offerStampOf(session.cursor());

/** Where the session stands once a step of this call landed its commit: the stamp of that commit. */
export const positionAfter = (commitId: string): string => offerStampOf(commitId);

/**
 * The answer of a call the session moved under: `expected` is where its next step was to land, `now` where the
 * session stands; `left` of `total` steps were not sent. What landed before rides beside it, from the caller.
 */
export function positionMoved(expected: string, now: string, left: number, total: number): Extract<VizGestureRefusal, { reason: 'POSITION_MOVED' }> {
  const what = left === total ? 'nothing was done' : `${left} of its ${total} steps were not sent`;
  return { ok: false, reason: 'POSITION_MOVED', detail: `the session moved since this call was prepared or last landed a step (it expected ${expected}, it stands at ${now}), so ${what} — prepare the call again`, left };
}
