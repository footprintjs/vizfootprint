import { clauseFields } from '../../../data/index.js';
import type { LiveSession } from '../state.js';

/**
 * Does this act TAKE BACK the pick that is in force on the view: a clear, naming that pick's own column (either
 * column of a pair)?
 *
 * WHY the doors ask: a clear reads no rows, so nothing about the data can stand against it. A pick that is in force
 * has its column in every session that made it. A session opened from a log may lack it, or the whole table
 * (`../replay/notMade.ts`), and the pick is in force there all the same: it has to be possible to take it back. What
 * the VIEW declares is judged for a clear as for every pick, and a clear that names any other column is judged on it.
 */
export function takesBackPick(session: LiveSession, viewId: string, field: string, value: unknown): boolean {
  if (value !== null) return false;
  const inForce = session.activeFilters.get(viewId);
  return inForce !== undefined && clauseFields(inForce).includes(field);
}
