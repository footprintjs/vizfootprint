import type { LiveSession } from '../state.js';
import { recordAt } from '../navigation/lookups.js';

/**
 * Rows (default table) under one tip's folded selections. Honest `null`
 * when the backend cannot serve rows — never a fake 0. Selections in a
 * session-authored log always target declared views (doProbe guard), so the
 * fold's selection entries are exactly the active filters at that tip.
 */
/**
 * THE EXTENT ON THE RECORD at one commit: how many rows `table`'s `growing`
 * source had accumulated when that commit landed (`../../../log/log.ts` ·
 * `CommitRecord.extents`), or `undefined` when nothing there names one — which
 * is every commit of every def that declared no arrival.
 */
export function extentStampedAt(session: LiveSession, table: string, at: string): number | undefined {
  // `at` has already been resolved against THIS log by its caller (`rowsAtTip` runs
  // after `foldDiff` proved the tips exist), so there is a record — and a commit made
  // when nothing grew simply names no extent
  const record = recordAt(session, at)!;
  return record.extents?.[table];
}

/**
 * …and what a read AT THE CURSOR is bounded by.
 *
 * **THE LAW: at the head you read what has landed; behind it you read the
 * extent the commit named.** The head is where the present is, and a growing
 * source's whole purpose is that rows arriving there are seen. Behind it the
 * cursor is a position in the record, and the record says how many rows there
 * were — so stepping back shows the number over the prefix that existed THEN,
 * which is correct and was impossible before the stamp existed. It costs
 * nothing when nothing grows: no commit carries an extent, so no read is ever
 * bounded.
 *
 * It is the same law `neighbourhood.ts` already states one axis along — a read
 * at a cursor answers about THAT cursor — extended from which CLAUSES were
 * folded to which ROWS had arrived.
 */
export function extentHere(session: LiveSession, table: string): number | undefined {
  return extentsHere(session)?.[table];
}

/** …every table's at once: the cursor's commit's `extents`, or `undefined` at the head (and before any commit). */
export function extentsHere(session: LiveSession): Readonly<Record<string, number>> | undefined {
  const at = session._cursor;
  return at === null || at === session._head ? undefined : recordAt(session, at)!.extents;
}
