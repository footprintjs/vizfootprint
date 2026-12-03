/**
 * THE KEY ONE POSITION'S TRAVEL IS REUSED UNDER (`session.ts` · `travelledSets`).
 *
 * What a selection travels across a relation is derived at the cursor, from
 * the record, every time it is read (`./README.md`, "A clause travels a
 * relation"). A dashboard reads it once per chart, so with many travelling
 * selections the same answer was worked out once per chart per read. The
 * session now works it out once per position and reuses it, and this key
 * names everything that answer depends on: the cursor (the columns there),
 * the rows the position names (its extent: the commit's stamp behind the
 * head, every landed row at it — one cursor can be either, so it is named),
 * the link graph there (each edited edge's commit), each live or remembered
 * source and the commit that landed its clause, the data versions (the rows
 * and the columns a source landed), and how many times a travel record was
 * written or the fold rebuilt. It never names the moment a selection landed:
 * that was the fault the derivation removed.
 */
export interface TravelPosition {
  readonly cursor: string | null;
  /** The extents the position names (its commit's stamp; `undefined` at the head, where every landed row is read): the rows a travel is folded over there. */
  readonly extents: Readonly<Record<string, number>> | undefined;
  /** The commit of each edited edge in force (`activeLinkCommits`): the link graph at the cursor, beside the declared one. */
  readonly links: Iterable<string>;
  /** Each live source and the commit that landed its clause. */
  readonly live: Iterable<readonly [source: string, commitId: string]>;
  /** Each cleared source an edge may still `leave` in force, and the commit that landed the clause it keeps. */
  readonly cleared: Iterable<readonly [source: string, landedBy: string]>;
  /** Every declared table's data version. */
  readonly versions: Readonly<Record<string, string | null>>;
  /** Travel records written and fold rebuilds so far: a fold again over moved rows, or a column a replay put back at this commit. */
  readonly writes: number;
}

/** The key, as one string (JSON, so no id can be mistaken for a separator); two positions share it only when every input above is the same. */
export function travelPositionKey(p: TravelPosition): string {
  return JSON.stringify([p.cursor, p.extents ?? null, p.writes, p.versions, [...p.links], [...p.live], [...p.cleared]]);
}
