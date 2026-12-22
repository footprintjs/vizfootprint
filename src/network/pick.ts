/**
 * WHICH MAP A PICK SHOWS. A step inside is an ordinary pick, so the map is
 * read from the pick and never kept beside it. What the pick keeps is asked
 * from the library's one reader of a clause. The table of answers is in
 * `./README.md`.
 */
import { clauseMatcher } from '../data/predicate/matcher.js';
import { asSaved } from '../data/rangeEnd.js';
import { hasCell } from '../data/rowRecord.js';
import { clauseFields, type PredicateClause } from '../data/types.js';
import type { NodeTree, Place } from './tree.js';

export interface PickedMap {
  /** The level values of the box to open, outermost first. Empty for the first map. */
  readonly path: readonly unknown[];
  /**
   * Why a pick shows the first map. `gone`: it keeps no row of the table. `no-place`: it keeps rows, and none of them
   * stands on a map, because each has no key or a hole in its levels; or no row has a column the pick reads.
   */
  readonly reason?: 'gone' | 'no-place';
}

/** Does the pick name one value, and not a list, a range or all but some? */
const namesOne = (clause: PredicateClause): boolean => clause.kind === 'point' || (clause.kind === 'match' && new Set(clause.values.map(asSaved)).size === 1);

/**
 * The map that `clause`, the node layer's own pick, shows. `tree.rows` must
 * hold every column the clause reads (`clauseFields`); a column that no row
 * has names no place.
 */
export function mapOfPick(tree: NodeTree, clause: PredicateClause | null): PickedMap {
  const keeps = clauseMatcher(clause);
  // the reader answers a pick that was cleared with the very test it gives no pick
  if (clause === null || keeps === clauseMatcher(null)) return { path: [] };
  const { rows, places, levels, network } = tree;
  const noColumn = (field: string): boolean => rows.length > 0 && !rows.some((row) => hasCell(row, field));
  if (clauseFields(clause).some(noColumn)) return { path: [], reason: 'no-place' };

  // values of a level column name boxes; everything else, and all but some values, names the rows it keeps
  const level = 'field' in clause && !(clause.kind === 'match' && clause.exclude === true) ? levels.indexOf(clause.field) : -1;
  const named = new Set<Place>();
  for (const [node, { row }] of network.nodes.entries()) {
    if (!keeps(rows[row]!)) continue;
    const place = places[node];
    if (place !== undefined) named.add(place.chain[level] ?? place);
  }
  const [one, ...others] = named;
  // a row without a key is no node, and it is still a row of the table
  if (one === undefined) return { path: [], reason: rows.some(keeps) ? 'no-place' : 'gone' };
  if (one.box !== undefined && one.box.column === levels[level] && others.length === 0 && namesOne(clause)) return { path: one.box.path };

  // the deepest box that holds every one of them, itself not counted
  let shared = one.chain.length - 1;
  for (const { chain } of others) {
    shared = Math.min(shared, chain.length - 1);
    while (shared > 0 && chain[shared - 1] !== one.chain[shared - 1]) shared -= 1;
  }
  return { path: shared === 0 ? [] : one.chain[shared - 1]!.box!.path };
}
