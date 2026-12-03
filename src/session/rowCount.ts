/**
 * HOW MANY ROWS EACH LINKED CHART KEEPS — the overview's `views[].rowCount`.
 *
 * ONE LAW. A count is what `viewQuery({ viewId })` would answer for that view
 * at the cursor, counted: the clauses are resolved by the same door the
 * window resolves through (`session.ts` · `viewClauses`: the reaching clauses,
 * a clause on a column the table lacks dropped, a mapped column that is
 * missing refused), and the rows are counted through the same `ask`, under the
 * same version check. Nothing here combines clauses; it only says when a
 * count is served.
 *
 * WHERE. Only for a view at least one FILTER clause reaches at the cursor (a
 * live selection, or a cleared one a `leave` or `excludeAll` link still holds
 * in force). A view nothing filters keeps the table's rows, which the
 * overview already says (`sources[table].rows`), so the cost is one count per
 * reached view per read, and none on a dashboard no filter reaches.
 *
 * ABSENT MEANS NOT JUDGED. A refused read (`viewQuery` would refuse it: no
 * columns, a mapped column missing, a frame, the engine refusing the count, a
 * refresh landing during the read) serves no count. A 0 is a real 0.
 *
 * KEPT PER POSITION. A position read twice is counted once: the counts are
 * kept under the position's key (`./travelPosition.ts`, every input the
 * answer depends on) and dropped when the key moves. Only a number is kept;
 * an engine that did not answer is asked again at the next read.
 */
import { isRejection, type DataProviderRejection, type EvaluateResult } from '../data/index.js';
import type { ReadRefusal, ViewReach, ViewReachRefused } from './viewReadTypes.js';

/** What a count may ask of the session: the reads the window door makes, and nothing that moves the cursor or lands a commit. */
export interface RowCountPort {
  /** Every input the counts at this position depend on, as one key: it moves when the cursor, the links, the selections or the data move. */
  key(): string;
  /** Does at least one clause with the response `filter` reach this view at the cursor (`clausesFor`)? */
  reachedByFilter(viewId: string): boolean;
  /** What the view sees: the window door's own resolution (`viewClauses`). */
  reach(viewId: string): Promise<ViewReach | ViewReachRefused>;
  /** The number of rows those filters keep, through the window door's `ask`. */
  count(reach: ViewReach): Promise<EvaluateResult | DataProviderRejection>;
  /** The table's data version now: a count read while a refresh landed is not served (`viewQuery` · `version-moved`). */
  versionOf(table: string): string | null;
}

/** One view's count, or `undefined` wherever `viewQuery` would not have answered. */
export async function countOf(port: RowCountPort, viewId: string): Promise<number | undefined> {
  const reach = await port.reach(viewId);
  if (!reach.ok) return undefined;
  if ('rejected' in reach.columns) return undefined; // the window refuses `no-columns` here
  const res = await port.count(reach);
  if (isRejection(res)) return undefined;
  if (port.versionOf(reach.table) !== reach.version) return undefined;
  return res.count;
}

/**
 * The views in `viewIds` a filter reaches, in that order. Asked BEFORE any
 * count and synchronously, so an overview at a position no filter reaches
 * awaits nothing for counts: it costs what it cost before the key existed.
 */
export function reachedViews(viewIds: Iterable<string>, port: Pick<RowCountPort, 'reachedByFilter'>): string[] {
  return [...viewIds].filter((viewId) => port.reachedByFilter(viewId));
}

/** The counts kept for ONE position: a read at another key starts again. */
export class RowCounts {
  #key: string | undefined;
  #counts = new Map<string, number>();

  /** The count of every view in `reached` (see {@link reachedViews}), in that order; a view not judged is left out. */
  async read(reached: readonly string[], port: RowCountPort): Promise<ReadonlyMap<string, number>> {
    const key = port.key();
    if (key !== this.#key) {
      this.#key = key;
      this.#counts = new Map();
    }
    const kept = this.#counts; // this position's map, even if another read moves the key while this one waits
    const out = new Map<string, number>();
    for (const viewId of reached) {
      let count = kept.get(viewId);
      if (count === undefined) {
        count = await countOf(port, viewId);
        if (count === undefined) continue;
        if (port.key() === key) kept.set(viewId, count); // the data did not move during the read
      }
      out.set(viewId, count);
    }
    return out;
  }
}

/**
 * The table's columns read once per data version within one pass of counts:
 * every view on one table is judged against one reading, so 64 linked charts
 * cost one `columns` ask, not 64. A reading made under one version is never
 * handed to a read under another.
 */
export function columnsOncePerVersion<T extends object>(read: (table: string) => Promise<T | ReadRefusal>, versionOf: (table: string) => string | null): (table: string) => Promise<T | ReadRefusal> {
  const held = new Map<string, Promise<T | ReadRefusal>>();
  return (table) => {
    const at = JSON.stringify([table, versionOf(table)]);
    let reading = held.get(at);
    if (reading === undefined) {
      reading = read(table);
      held.set(at, reading);
    }
    return reading;
  };
}
