/**
 * THE ROWS A MOMENT SELECTED — a READ, for a pointer: the rows the selection
 * in force at one commit picked, as the rows stood at that commit, by the same
 * read a saved selection's rows are (`./savedRows.ts` · `readRows`).
 *
 * WHY it exists: an agent's note cites the STEPS it rests on ("12 candidates
 * score below 3 [2]"), and a step is a commit. A commit is a moment, and every
 * moment has a selection in force: the selections the fold holds at that commit
 * (`session.ts` · `selectionsAtTip`). Those conditions pick rows exactly as a
 * saved selection's conditions do, so a phrase citing a step lights them.
 *
 * WHAT IT ANSWERS: the saved read's answer (`table`, `rowIds`, `related`,
 * `views`), with the commit it was asked about.
 *
 * AT THE COMMIT, NOT AT THE CURSOR. The rows picked are the rows that stood
 * when the commit landed, by the session's one rule for reading a position
 * again (`./positionRows.ts` · `rowsAt`, the rule the claim reader and the
 * overview's counts at a past cursor use): a growing source is read at the
 * extent the commit recorded, so a row that arrived after it is never one of
 * its rows; a table whose data version moved since the commit is refused, in
 * the claim reader's words (`data-replaced`, `version-unknown`,
 * `version-incomparable`), never answered with today's rows. Each view's count
 * is what it draws NOW of those rows (the rows both then and at the cursor),
 * so the cursor's own judgement (`notJudged`) is never the moment's.
 *
 * WHAT IT REFUSES, in words, rather than light rows it cannot vouch for:
 *  - a commit the session does not hold (`not-held`);
 *  - a moment with NO selection in force (`no-selection`): it picks no rows,
 *    and lighting every row would claim a choice nobody made;
 *  - a table whose rows then cannot be known now: replaced since the commit,
 *    or a version the commit did not record or that cannot be compared;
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
import type { DataReason, PositionRows } from './positionRows.js';
import { readRows, type RowsPicked, type RowsReads, type RowsRefusal } from './savedRows.js';

/** Why a moment's rows could not be read — a code beside the sentence. */
export type MomentRowsRefusal = 'not-held' | 'no-selection' | RowsRefusal | DataReason;

export type MomentRowsResult =
  | ({ readonly ok: true; readonly commitId: string } & RowsPicked)
  | { readonly ok: false; readonly commitId: string; readonly reason: MomentRowsRefusal; readonly rejected: string };

/** What the moment read asks of the session: the rows read's answers, and the selections in force at a commit. */
export interface MomentRowsReads extends Omit<RowsReads, 'standing'> {
  /** Every selection in force at the commit, by the address that made it — `undefined` when the session holds no such commit. */
  readonly selectionsAt: (commitId: string) => readonly { readonly viewId: string; readonly clause: PredicateClause }[] | undefined;
  /** Whether `table`'s rows as they stood at the (held) commit can be read now, and at which extent (`./positionRows.ts` · `rowsAt`). */
  readonly standingAt: (commitId: string, table: string) => PositionRows;
}

/** The words a moment's refusal names it by. */
const WORDS = {
  subject: 'the selection in force at this step',
  see: 'go to that step to see them',
  walk: 'asked over the rows of that step, and a pointer does not walk it again',
} as const;

/** Why the rows of `table` at this step cannot be known now, in words. */
function unknownSince(table: string, reason: DataReason): string {
  switch (reason) {
    case 'data-replaced':
      return `the rows of "${table}" were replaced since this step, so the rows it picked are not known`;
    case 'version-unknown':
      return `this step names no data version for "${table}", so the rows it picked are not known`;
    case 'version-incomparable':
      return `the data version this step names for "${table}" cannot be compared with today's, so the rows it picked are not known`;
  }
}

export async function readMomentRows(commitId: string, reads: MomentRowsReads): Promise<MomentRowsResult> {
  const selections = reads.selectionsAt(commitId);
  if (selections === undefined) return { ok: false, commitId, reason: 'not-held', rejected: `no commit "${commitId}" is held` };
  if (selections.length === 0) return { ok: false, commitId, reason: 'no-selection', rejected: 'no selection was in force at this step' };
  const read = await readRows(
    selections.map(({ viewId, clause }) => ({ viewId, kind: clause.kind, clause })),
    WORDS,
    {
      ...reads,
      standing: (table) => {
        const stood = reads.standingAt(commitId, table);
        return 'reason' in stood ? { refused: stood.reason, rejected: unknownSince(table, stood.reason) } : stood;
      },
    },
  );
  return 'refused' in read ? { ok: false, commitId, reason: read.refused, rejected: read.rejected } : { ok: true, commitId, ...read };
}
