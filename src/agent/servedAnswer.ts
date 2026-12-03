/**
 * WHAT A PORT SERVES IS WHAT IT NAMES — the JSON value the wire carries.
 *
 * A port names the answers it keeps (`./answerName.ts`) over the JSON it
 * stored, and the door names the answer a caller holds. The two names agree
 * only if the caller holds that same JSON value. So every port (ordinary, with
 * a read grant, with a byte budget) serves the JSON value of the whole answer,
 * made here once: its bytes, and the value parsed back from them. An answer is
 * then one thing in process and over the wire.
 *
 * What that changes for an in-process caller, against the object the session
 * built: a non-finite number (an open filter bound `Infinity`, a `NaN` value)
 * is `null`, as the wire always carried it; `-0` is `0`; nothing is frozen;
 * and no part is shared, with another part of the same answer, with an
 * earlier answer, or with the session (before, `links`, `keys`, `relations`,
 * `engines` and `parts` were the same frozen objects on every read).
 */
import type { AnswerBasis } from './basis.js';

/** The whole answer, before any narrowing (`./overviewReader.ts` · `FullOverview`). */
type Whole = Record<string, unknown> & { asOf: string; basis: AnswerBasis };

/** One answer as a port serves it: the JSON value, and the bytes it was parsed from. */
export interface ServedAnswer<T extends Whole = Whole> {
  readonly full: T;
  readonly bytes: string;
}

/** The JSON value of a whole answer and its bytes: one stringify, one parse. */
export function asServed<T extends Whole>(whole: T): ServedAnswer<T> {
  const bytes = JSON.stringify(whole);
  return { full: JSON.parse(bytes) as T, bytes };
}
