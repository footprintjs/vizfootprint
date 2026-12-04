/**
 * WHERE A PAST POSITION'S COUNTS ARE NOT JUDGED — `time.notJudged` carried
 * from the wire into the screen's state, never worked out here.
 *
 * The session lists, behind the head, each table whose rows at the cursor are
 * not the rows its commit saw, with why (`src/session/positionRows.ts`):
 * `data-replaced` or `version-unknown`. There it judges no count over that
 * table, and the charts draw today's rows under that position's selections.
 *
 * Read the way the adapter reads every served shape (`./linkedView.ts`): a
 * list, entry by entry; an entry it cannot read (a table that is not a
 * string, a reason this build does not know) is dropped, never guessed; the
 * key is absent when nothing is left, never `[]`; every field is read as an
 * OWN data property, so `__proto__` on the wire or an inherited field is
 * never read as data. A table name is caller text: it is only ever a value.
 */
import { own } from './linkedView.js';
import type { NotJudgedView } from './types.js';

const REASONS: ReadonlySet<unknown> = new Set(['data-replaced', 'version-unknown', 'version-incomparable']);

/** The served list, entry by entry; absent when none survives. */
export function notJudgedOf(raw: unknown): { readonly notJudged?: readonly NotJudgedView[] } {
  if (!Array.isArray(raw)) return {};
  const entries = raw.flatMap((entry: unknown): NotJudgedView[] => {
    const [table, reason] = [own(entry, 'table'), own(entry, 'reason')];
    return typeof table === 'string' && REASONS.has(reason) ? [{ table, reason: reason as NotJudgedView['reason'] }] : [];
  });
  return entries.length > 0 ? { notJudged: entries } : {};
}
