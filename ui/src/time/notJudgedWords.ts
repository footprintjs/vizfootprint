/**
 * WHAT THE TIME BAR SAYS WHEN A PAST POSITION'S DATA MOVED — one sentence per
 * table the session lists in `time.notJudged` (`../adapter/notJudged.ts`).
 *
 * Each is true in every case it can appear in: the session lists a table only
 * behind the head, and only when the cursor's commit names another data
 * version than the table holds now (`data-replaced`) or names none while the
 * table has one (`version-unknown`). The charts draw the table's rows as they
 * are now, under that position's selections, in both.
 */
import type { NotJudgedView } from '../adapter/types.js';

export function notJudgedSentence({ table, reason }: NotJudgedView): string {
  if (reason === 'version-incomparable') return `A version of "${table}" was named with the 3.x check. Its rows at this point are not judged.`;
  return reason === 'data-replaced'
    ? `The data in "${table}" was replaced since this point: the charts show today's rows.`
    : `This point does not record which data in "${table}" it saw: the charts show today's rows.`;
}
