import type { ReachRelation } from '../links/index.js';

/**
 * A relation's two ends as ONE side sees them: `near` is the column on `table`,
 * `far` the column on the other table. A relation on an edge's `via` always has
 * exactly one end on each of the edge's tables (`../links/reach.ts` ·
 * `relationPath`), whichever way round it was declared — so this is total.
 */
export function relationEnds(r: ReachRelation, table: string): { readonly near: string; readonly far: string } {
  return r.from.table === table ? { near: r.from.column, far: r.to.column } : { near: r.to.column, far: r.from.column };
}

/** The same relation, end for end — how a `via` entry (two ends, nothing else) finds its declaration (`RelationEdge`, which carries the `label`). */
export function sameRelation(a: ReachRelation, b: ReachRelation): boolean {
  return a.from.table === b.from.table && a.from.column === b.from.column && a.to.table === b.to.table && a.to.column === b.to.column;
}
