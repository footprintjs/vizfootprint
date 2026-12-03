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

/**
 * The near columns `table` holds of every relation with an end on it, each
 * once, in declaration order — the columns a clause landed on `table` is
 * folded over so it can travel any edge a relation explains (`session.ts` ·
 * `foldTravel`). The other end is always another table: the def door refuses
 * a relation joining a table to itself.
 */
export function nearColumnsOf(relations: readonly ReachRelation[], table: string): readonly string[] {
  const near = new Set<string>();
  for (const r of relations) {
    if (r.from.table !== table && r.to.table !== table) continue;
    near.add(relationEnds(r, table).near);
  }
  return [...near];
}
