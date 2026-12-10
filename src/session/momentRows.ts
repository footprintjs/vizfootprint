/**
 * THE ROWS A MOMENT SELECTS — a READ, for a pointer: the rows the selection in
 * force at one commit picks over today's rows, by the same read a saved
 * selection's rows are (`./savedRows.ts` · `readRows`).
 *
 * WHY it exists: an agent's note cites the STEPS it rests on ("12 candidates
 * score below 3 [2]"), and a step is a commit. A commit is a moment, and every
 * moment has a selection in force: the selections the fold holds at that commit
 * (`session.ts` · `selectionsAtTip`). Those conditions pick rows exactly as a
 * saved selection's conditions do, so a phrase citing a step lights them.
 *
 * WHAT IT ANSWERS: the saved read's answer (`table`, `rowIds`, `related`,
 * `views`, `notJudged`), with the commit it was asked about.
 *
 * WHAT IT REFUSES, in words, rather than light rows it cannot vouch for:
 *  - a commit the session does not hold (`not-held`);
 *  - a moment with NO selection in force (`no-selection`): it picks no rows,
 *    and lighting every row would claim a choice nobody made;
 *  - everything the saved read refuses — a condition on a view that is gone or
 *    on another table, a walk, a column gone, a window refused, a table
 *    refreshed while read (`version-moved`), more rows than the limit.
 *
 * A commit on another path is read like any other: the fold at that commit is
 * still the selection in force there. Whether the words that cite it may be
 * followed there is the linked words' rule, not this read's (a commit a claim
 * judges `off-branch` is drawn broken, and a broken link lights nothing).
 */
import type { PredicateClause } from '../data/types.js';
import { readRows, type RowsPicked, type RowsReads, type RowsRefusal } from './savedRows.js';

/** Why a moment's rows could not be read — a code beside the sentence. */
export type MomentRowsRefusal = 'not-held' | 'no-selection' | RowsRefusal;

export type MomentRowsResult =
  | ({ readonly ok: true; readonly commitId: string } & RowsPicked)
  | { readonly ok: false; readonly commitId: string; readonly reason: MomentRowsRefusal; readonly rejected: string };

/** What the moment read asks of the session: the rows read's answers, and the selections in force at a commit. */
export interface MomentRowsReads extends RowsReads {
  /** Every selection in force at the commit, by the address that made it — `undefined` when the session holds no such commit. */
  readonly selectionsAt: (commitId: string) => readonly { readonly viewId: string; readonly clause: PredicateClause }[] | undefined;
}

/** The words a moment's refusal names it by. */
const WORDS = {
  subject: 'the selection in force at this step',
  see: 'go to that step to see them',
  walk: 'asked over the rows of that step, and a pointer does not walk it again',
} as const;

export async function readMomentRows(commitId: string, reads: MomentRowsReads): Promise<MomentRowsResult> {
  const selections = reads.selectionsAt(commitId);
  if (selections === undefined) return { ok: false, commitId, reason: 'not-held', rejected: `no commit "${commitId}" is held` };
  if (selections.length === 0) return { ok: false, commitId, reason: 'no-selection', rejected: 'no selection was in force at this step' };
  const read = await readRows(
    selections.map(({ viewId, clause }) => ({ viewId, kind: clause.kind, clause })),
    WORDS,
    reads,
  );
  return 'refused' in read ? { ok: false, commitId, reason: read.refused, rejected: read.rejected } : { ok: true, commitId, ...read };
}
