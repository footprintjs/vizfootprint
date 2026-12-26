/** The table reads behind cursor-relative judgements, shared by overview, view windows and claim reads. */
import { actFilledTables } from '../def/filledBy.js';
import { kindsIn, tablesMintedBy } from '../def/builtinAnalyses.js';
import type { DashboardRuntime } from '../def/types.js';
import type { CommitRecord } from '../log/index.js';
import { rowsAt, type PositionRows, type TableData } from './positionRows.js';
import type { NotJudged, ReachingClause } from './types.js';

interface PositionReads {
  pastCursor(): string | null;
  recordAt(id: string): CommitRecord | undefined;
  tableFor(viewId: string): string;
  clausesFor(viewId: string): readonly ReachingClause[];
  landedParentOf(table: string): string | undefined;
}

/** Consult the live session on each read; source versions, the cursor and branch-local parents can all move. */
export class PositionJudgement {
  constructor(private readonly runtime: DashboardRuntime, private readonly defaultTable: string, private readonly reads: PositionReads) {}

  /** Can the cursor still be read over `table` (`./positionRows.ts`)? At the head it reads what has landed; behind it, what its commit saw, or why not. */
  private rowsHere(table: string): PositionRows {
    const at = this.reads.pastCursor();
    // a table no source answers (inline rows, a derived or act-filled table) has no version to compare: read as on main
    if (at === null || this.runtime.sources[table] === undefined) return {};
    return rowsAt(this.reads.recordAt(at)!, table, this.tableDataOf(table));
  }

  /** The tables a read over `table` takes rows from at the cursor: its own, and the source table of every filter that travelled a relation into it. */
  private tablesReadBy(table: string, clauses: readonly ReachingClause[]): string[] {
    return [...new Set([table, ...clauses.filter((c) => c.via !== undefined && c.response === 'filter').map((c) => this.reads.tableFor(c.from))])];
  }

  /** Each of `tables` whose rows here are not the rows the cursor's commit saw, with why: a count that reads any of them is not judged. */
  private unreadAmong(tables: readonly string[]): NotJudged[] {
    return tables.flatMap((table) => { const here = this.rowsHere(table); return 'reason' in here ? [{ table, reason: here.reason }] : []; });
  }

  /** What `table`'s data is now, for the position rule: the version its source vouches for, and whether it only grows. */
  tableDataOf(table: string): TableData {
    const source = this.runtime.sources[table];
    return { ...(source?.version !== undefined ? { version: source.version } : {}), growing: source?.arrival === 'growing' };
  }

  /**
   * The tables this dashboard reads at all: every view's and layer's table, the parent of every derived or
   * act-filled table one of those is (to its root), and both ends of every declared relation. The parent is the
   * DEFINITION's (the analysis that mints or fills the table, and the table it declares), so a refresh that drops
   * a derived table still counts its base as read; one landed at the cursor answers where the def names none.
   * Every table a count reads at a position (`tablesReadBy`: the view's table and the sources its clauses
   * travelled from, which are relation ends) is in it; a sourced table outside it is `TableInfo.unread`.
   */
  tablesTheDashboardReads(): Set<string> {
    const { def } = this.runtime;
    const read = new Set([...this.runtime.views].flatMap(([viewId, v]) => [this.reads.tableFor(viewId), ...(v.layers ?? []).map((l) => l.table)]));
    for (const r of this.runtime.relations) read.add(r.from.table).add(r.to.table);
    const [minted, filled] = [tablesMintedBy(def, kindsIn(this.runtime)), actFilledTables(def)];
    const declared = (t: string): unknown => (def.analyses as Record<string, { table?: unknown }> | undefined)?.[minted.get(t)?.analysisId ?? filled.get(t) ?? '']?.table;
    const parentOf = (t: string): string | undefined => {
      const p = declared(t);
      return typeof p === 'string' ? p : this.reads.landedParentOf(t);
    };
    for (const t of [...read]) for (let p = parentOf(t); p !== undefined && !read.has(p); p = parentOf(p)) read.add(p);
    return read;
  }

  /** The tables the overview's counts read (the default table; each view's own and every table a filter travelled into it from) whose rows here are not the rows the cursor's commit saw, with why. */
  notJudgedHere(): NotJudged[] {
    if (this.reads.pastCursor() === null) return []; // the head reads what has landed: nothing to ask
    const views = [...this.runtime.views.keys()].flatMap((viewId) => this.tablesReadBy(this.reads.tableFor(viewId), this.reads.clausesFor(viewId)));
    return this.unreadAmong([...new Set([this.defaultTable, ...views])]);
  }

  /** Check the view's own table and the source tables of filters that travelled into it. */
  unreadBy(table: string, clauses: readonly ReachingClause[]): NotJudged[] {
    return this.unreadAmong(this.tablesReadBy(table, clauses));
  }
}
