/**
 * ONE ACT TO A GESTURE, AS DATA. Each answer is one point select on the node
 * layer. Nothing here records it, and `./pick.ts` reads it back as the map it
 * leads to. The table of gestures is in `./README.md`.
 */
import { isSQLNull } from '../data/predicate/literals.js';
import { clauseMatcher } from '../data/predicate/matcher.js';
import { asSaved } from '../data/rangeEnd.js';
import type { MapNode } from './map.js';
import { said } from './network.js';
import type { NodeTree } from './tree.js';

/** What to select. A `value` of null clears the pick, as the session reads it. */
export interface MapPick {
  readonly field: string;
  readonly value: unknown;
}

/**
 * A press on a box or a node. A box opens. A node, and a box with nothing
 * inside, is chosen by its key. A box whose pick names another box of its level
 * too is refused, with the way out, and so is a key that is no finite number,
 * because the library reads it as an empty cell.
 *
 * ```ts
 * pickOfMark(tree, bakery); // → { field: 'dept', value: 'bakery' }
 * pickOfMark(tree, oven);   // → { field: 'place', value: 'oven' }
 * ```
 */
export function pickOfMark(tree: NodeTree, { key, box }: Pick<MapNode, 'key' | 'box'>): MapPick | { readonly refused: string } {
  if (box === undefined || box.inside === 0) {
    return isSQLNull(key) ? { refused: `${said(key)} in column "${tree.key}" is read as an empty cell, so no pick can choose it; give this row another key` } : { field: tree.key, value: key };
  }
  const value = box.path.at(-1);
  if (box.opens) return { field: box.column, value };
  const keeps = clauseMatcher({ kind: 'point', field: box.column, value: asSaved(value) });
  const other = tree.boxes.find((twin) => twin.box !== box && twin.box!.column === box.column && keeps({ [box.column]: twin.box!.path.at(-1) }));
  // a date of the year 0 is saved as a text that names no date, so its pick reaches not even its own box
  if (other === undefined) return { refused: `a saved pick of ${said(value)} in column "${box.column}" finds no row, so it cannot open this box; give the box another value in "${box.column}"` };
  return { refused: `a pick of ${said(value)} in column "${box.column}" names another box too (${other.box!.path.map(said).join(', ')}), so it cannot open this one; give each of these boxes its own value in "${box.column}"` };
}

/**
 * The pick that shows the map at `path` with nothing chosen on it: to let a
 * node go, or to press a step of the path. A box that no pick can open gives
 * way to the nearest one around it that opens, and in the end to the first
 * map, so this always leads out.
 */
export function pickOfMap(tree: NodeTree, path: readonly unknown[]): MapPick {
  for (let depth = path.length; depth > 0; depth -= 1) {
    const box = tree.boxAt(path.slice(0, depth))?.box;
    if (box?.opens) return { field: box.column, value: box.path.at(-1) };
  }
  return { field: tree.key, value: null };
}

/** The pick that goes one map up from `path`, or undefined on the first map. */
export function pickToGoUp(tree: NodeTree, path: readonly unknown[]): MapPick | undefined {
  return path.length === 0 ? undefined : pickOfMap(tree, path.slice(0, -1));
}
