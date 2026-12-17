import type { NearFold } from '../../nearFold.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { TravelledClause } from '../../types.js';

/**
 * WHAT THE ENGINE SAID ABOUT ONE LANDED CLAUSE'S ROWS
 * (`SessionState.travelledByCommit`): for every near column of every
 * relation the source's table has (`nearColumnsOf`), the near values its rows
 * held under the clause — or the engine's refusal — and the data versions they
 * were folded at. It holds NO consumer and no edge: which consumers a clause
 * travels to is read at the cursor, from the graph and the columns there
 * (`travelOf`), so a `link` or `analyze` commit, a seek or an undo moves the
 * answer and the record never needs folding again for it.
 *
 * WHY the versions ride the record: the near values are a fact about ROWS, and
 * a re-land moves them. The record carries every declared table's version as
 * of the fold (`versionsNow`), and a record whose versions have moved is folded
 * again at the next door that can ask an engine (`retravelStale`), never
 * re-judged by a synchronous read.
 */
export interface TravelRecord {
  readonly at: Readonly<Record<string, string | null>>;
  readonly near: ReadonlyMap<string, NearFold | ReadRefusal>;
}

/** Source address → consumer address → the clause as it travelled there: what `clausesReaching` reads (`travelledSets`). */
export type TravelledSets = ReadonlyMap<string, Readonly<Record<string, TravelledClause>>>;
