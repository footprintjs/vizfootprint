/**
 * WHICH ROWS A POSITION READS — the shared rule for whether a commit can still
 * be read over a table, used by every read that answers at a position: the
 * claim reader (`./claims/position.ts` · `standAt`), the overview's counts
 * (`selectedRowCount`, `analyses[].selectedRows`, `views[].rowCount`) and the
 * mark on `viewQuery` (`positionJudgement.ts` · `rowsHere`).
 *
 * A commit says which data version it was true of (`CommitRecord.data`) and,
 * for a growing source, which extent (`CommitRecord.extents`). Three answers:
 *  - the same version (or no version on either side: nothing versions the
 *    table, and its rows never move): read, at the commit's extent if it has
 *    one;
 *  - a growing source that read more rows since, and the commit recorded its
 *    extent: read at that extent (a growing reading only appends, so the
 *    extent still names the same rows);
 *  - otherwise not judged, with the reason in the claim reader's words:
 *    `data-replaced` (the commit names a version, and the table holds another
 *    now) or `version-unknown` (the commit names none, and the table has one).
 *
 * A 3.x check on either side is version-incomparable, even when an extent is known.
 */
import { compareSourceVersions } from '../source/version.js';
import type { CommitRecord } from '../log/index.js';
import type { DATA_VERSION_REASONS } from '../prose/index.js';

/** Reasons shared by position reads, claim checks and their UI readers. */
export type DataReason = (typeof DATA_VERSION_REASONS)[number];

/** What a table's data is NOW, for the rule. */
export interface TableData {
  /** The data version the table's source vouches for now; absent = nothing versions the table. */
  readonly version?: string;
  /** The source declares `arrival: 'growing'`: a new reading only appends. */
  readonly growing: boolean;
}

/** A position that can be read (at the extent it recorded, if any), or why it cannot. */
export type PositionRows = { readonly extent?: number } | { readonly reason: DataReason };

export function rowsAt(commit: Pick<CommitRecord, 'data' | 'extents'>, table: string, now: TableData): PositionRows {
  const extent = commit.extents?.[table];
  const read = extent !== undefined ? { extent } : {};
  const stamped = commit.data?.[table];
  const comparison = compareSourceVersions(stamped, now.version);
  if (comparison === 'not-judged') return { reason: 'version-incomparable' };
  if (comparison === 'same') return read;
  if (now.growing && extent !== undefined) return read;
  return { reason: stamped === undefined ? 'version-unknown' : 'data-replaced' };
}

/**
 * The rows read at BOTH of two extents: a growing source only appends, so an extent names a prefix of the rows,
 * and the narrower prefix is the one both hold. Absent = every row that has landed.
 */
export function narrowerExtent(a: number | undefined, b: number | undefined): number | undefined {
  return a === undefined ? b : b === undefined ? a : Math.min(a, b);
}
