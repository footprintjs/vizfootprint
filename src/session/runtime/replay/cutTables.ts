/** One cut on a path, and the cut before it. */
interface Cut {
  readonly table: string;
  readonly before: Cut | undefined;
}

/**
 * WHICH TABLES THE LOG CUTS, path by path.
 *
 * A summary is a table on the path that cut it (`../../../data/derivedTables.ts`), so a
 * later step of that path may read it. A replay judges its log before it cuts anything
 * again, so it reads here what will stand: the tables that the earlier steps of a path
 * cut, and none of another path.
 */
export class CutTables {
  private readonly last = new Map<string, Cut | undefined>();

  /** One commit, in log order, with the table it cut where it cut one. */
  step(commitId: string, parent: string | null, table: string | undefined): void {
    const before = this.lastAt(parent);
    this.last.set(commitId, table === undefined ? before : { table, before });
  }

  /** The tables cut on the path that ends at `commitId`, in the order they were cut first. */
  at(commitId: string | null): ReadonlySet<string> {
    const names: string[] = [];
    for (let cut = this.lastAt(commitId); cut !== undefined; cut = cut.before) names.push(cut.table);
    return new Set(names.reverse());
  }

  /** …none for a commit the log has not come to: what lands later cannot be read earlier. */
  private lastAt(commitId: string | null): Cut | undefined {
    return commitId === null ? undefined : this.last.get(commitId);
  }
}
