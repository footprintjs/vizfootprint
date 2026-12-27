import type { BringOverJoin } from '../../analysis/bringOver/columns.js';
import { declaredEnds, relationsFrom } from '../relations.js';
import type { RelationEdge } from '../types.js';
import type { LayoutDecl } from './analyses.js';
import type { BringOverDecl, RollupDecl } from './transforms.js';

/**
 * WHICH DECLARED RELATIONS A RECORD FOLLOWS. No record may name a join of its own, so whoever builds its act
 * (`../../calculations/`) and whoever asks which columns it reads (`./kinds/`) find them here, among the dashboard's.
 */

/** The ties a `bringOver` record follows: one per declared relation pointing from its table at the related one. */
export function joinsFor(decl: BringOverDecl, relations: readonly RelationEdge[]): BringOverJoin[] {
  return relationsFrom(relations, decl.table, decl.from).map((r) => ({ column: r.from.column, key: r.to.column }));
}

/** The ties a `rollup` record may follow: the same edges read from the other side, one per declared relation pointing at its table. */
export function tiesFor(decl: RollupDecl, relations: readonly RelationEdge[] = []): BringOverJoin[] {
  return relationsFrom(relations, decl.from, decl.table).map((r) => ({ column: r.from.column, key: r.to.column }));
}

/** The ends the relations of this layout's edges declare, when they declare them (law 8: both or neither). */
export function endsFor(decl: LayoutDecl, relations: readonly RelationEdge[]): { readonly ends?: { readonly source: string; readonly target: string } } {
  const ends = declaredEnds(relations, decl.edges ?? 'edges', decl.table ?? 'nodes');
  return ends === undefined ? {} : { ends: { source: ends.source, target: ends.target } };
}
