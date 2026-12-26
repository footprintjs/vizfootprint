import { escapeQuote } from '../../../name/quote.js';
import { notCarriedFor, type NotCarried } from '../analysis/carriedStep.js';
import { tableFor } from '../read/views.js';
import { absentHere, picksHere, pickMissing, pickMissingWords, type Absent, type PickSaid } from '../replay/notMade.js';
import type { LiveSession } from '../state.js';

/**
 * A WALK IS ASKED AGAIN where it is carried to, and where an undo brings it back: over the ties as they are there, under
 * the picks of the other views (`../selection/neighbourhood.ts`). Every other pick lands the values that its commit has.
 *
 * So a walk reads the columns that those picks name. Where one of them is not here, that pick chooses nothing, and the
 * walk would reach other nodes without a word. It is refused instead.
 */
export async function walkMissing(session: LiveSession, viewId: string, picks: readonly PickSaid[], missingAt: Absent): Promise<NotCarried | undefined> {
  const table = tableFor(session, viewId);
  // its own pick is not asked: a view is never filtered by itself
  const missing = await pickMissing(session, table, picks.filter((pick) => pick.viewId !== viewId), missingAt.columnsOf(table));
  if (missing?.pick === undefined) return undefined;
  const { pick } = missing;
  const then = pick.apart === undefined ? '' : ', then bring over what that view picked, and then this step';
  return notCarriedFor(missing, viewId, `view ${escapeQuote(viewId)} walked its ties ${pickMissingWords({ ...missing, pick })}: asked again here, the walk would reach other nodes — run analysis ${escapeQuote(missing.analysisId)} here first${then}`);
}

/** …of what no replay made again, asked where the session stands. */
export async function walkMissingHere(session: LiveSession, viewId: string): Promise<NotCarried | undefined> {
  return walkMissing(session, viewId, picksHere(session), absentHere(session));
}
