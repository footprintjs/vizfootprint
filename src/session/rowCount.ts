/**
 * HOW MANY ROWS EACH LINKED CHART KEEPS — the overview's `views[].rowCount`,
 * worked out only when the caller asks (`OverviewOptions.rowCounts`; the
 * agent's `viz.whats_here` always asks, the screen's adapter does not).
 *
 * ONE LAW. A count is what `viewQuery({ viewId })` would answer for that view
 * at the cursor, counted: the clauses are resolved by the same door the
 * window resolves through (`session.ts` · `viewClauses`: the reaching clauses,
 * a clause on a column the table lacks dropped, a mapped column that is
 * missing refused), and the rows are counted through the same `ask`, under the
 * same version check. Nothing here combines clauses; it only says when a
 * count is served. Behind the head it is served only where the table's rows
 * are the rows the position's commit saw (`./positionRows.ts`, the claim
 * reader's rule): over data replaced since, it is not judged, as
 * `selectedRowCount` and `analyses[].selectedRows` are not, and the overview
 * says why (`time.notJudged`).
 *
 * WHERE. Only for a view at least one FILTER clause reaches at the cursor (a
 * live selection, or a cleared one a `leave` or `excludeAll` link still holds
 * in force). A view nothing filters keeps the table's rows, which the
 * overview already says (`sources[table].rows`), so the cost is one engine
 * count per reached view on the first read at a position, none on a repeat,
 * and none at all on a position no filter reaches.
 *
 * ABSENT MEANS NOT JUDGED. A refused read (`viewQuery` would refuse it: no
 * columns, a mapped column missing, a frame, the engine refusing the count, a
 * refresh landing during the read) serves no count, nor does a position whose
 * data was replaced since (`viewQuery` serves today's rows there, marked), and neither does a pass
 * during which the position moved (a gesture landing while a count was out):
 * a count from another position is never served. A 0 is a real 0.
 *
 * KEPT PER POSITION, ONLY WHERE THE DATA CAN BE SEEN TO MOVE. A position read
 * twice is counted once: the counts are kept under the position's key
 * (`session.ts` · `positionKey`: the cursor, the cursor commit's own extents,
 * the links and clauses in force, each table's data version and the record
 * writes) and dropped when the key moves. A table whose rows can move with no
 * version to say so (one a host answers through `providers`) is never kept:
 * its count is asked on every read (`RowCountPort.keeps`). Only a number is
 * kept; an engine that did not answer is asked again at the next read.
 */
import { isRejection, type DataProviderRejection, type EvaluateResult, type ResolvedColumn } from '../data/index.js';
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
  /** May a count over this table be kept for its position? Only when every change to its rows moves the key. */
  keeps(table: string): boolean;
  /** Are the rows this read takes (its table's, and every table a filter travelled into it from) the rows this position's commit saw (`./positionRows.ts`)? No: no count is judged. */
  judged(reach: ViewReach): boolean;
}

type ColumnsOf = (table: string) => Promise<readonly ResolvedColumn[] | ReadRefusal>;

/** The session's live window and source reads. Each overview pass gets a fresh columns cache. */
export interface RowCountReads extends Pick<RowCountPort, 'key' | 'count' | 'judged' | 'versionOf'> {
  clausesFor(viewId: string): ViewReach['clauses'];
  columnsOf: ColumnsOf;
  reach(viewId: string, columnsOf: ColumnsOf): ReturnType<RowCountPort['reach']>;
  hostTables(): ReadonlySet<string> | undefined;
}

/** A host can change its rows without changing a version. Older hand-built runtimes can only keep versioned tables. */
function keepsCountOver(table: string, reads: RowCountReads): boolean {
  const host = reads.hostTables();
  return host === undefined ? reads.versionOf(table) !== null : !host.has(table);
}

function rowCountPort(reads: RowCountReads): RowCountPort {
  const columnsOf = columnsOncePerVersion(reads.columnsOf, reads.versionOf);
  return {
    key: reads.key,
    count: reads.count,
    judged: reads.judged,
    versionOf: reads.versionOf,
    reachedByFilter: (viewId) => reads.clausesFor(viewId).some((c) => c.response === 'filter'),
    reach: (viewId) => reads.reach(viewId, columnsOf),
    keeps: (table) => keepsCountOver(table, reads),
  };
}

/** One view's count and the table it was counted over. */
export interface Counted {
  readonly count: number;
  readonly table: string;
}

/** One view's count, or `undefined` wherever `viewQuery` would not have answered. */
export async function countOf(port: RowCountPort, viewId: string): Promise<Counted | undefined> {
  const reach = await port.reach(viewId);
  if (!reach.ok) return undefined;
  if ('rejected' in reach.columns) return undefined; // the window refuses `no-columns` here
  if (!port.judged(reach)) return undefined; // the data was replaced since this position: not judged, and the engine is not asked
  const res = await port.count(reach);
  if (isRejection(res)) return undefined;
  if (port.versionOf(reach.table) !== reach.version) return undefined;
  return { count: res.count, table: reach.table };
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

  /** If no filter reaches a view the overview can continue without waiting for counts. */
  rowCountsHere(viewIds: Iterable<string>, reads: RowCountReads): Promise<ReadonlyMap<string, number>> | undefined {
    const counting = rowCountPort(reads);
    const filtered = reachedViews(viewIds, counting);
    return filtered.length === 0 ? undefined : this.read(filtered, counting);
  }

  /**
   * The count of every view in `reached` (see {@link reachedViews}), in that
   * order; a view not judged is left out. When the position moved while a
   * count was out, nothing is served: every count of the pass is either of the
   * position it started at or of the one it ended at, and the overview around
   * it is built at the second.
   */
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
        const counted = await countOf(port, viewId);
        if (port.key() !== key) return new Map(); // the position moved during the read: no count from another position
        if (counted === undefined) continue;
        count = counted.count;
        if (port.keeps(counted.table)) kept.set(viewId, count);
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
