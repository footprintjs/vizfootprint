/**
 * BOXES INSIDE BOXES, READ FROM THE LEVEL COLUMNS. A node table that declares
 * `levels` says in each row what the node is inside of, outermost first, and a
 * box is made from those values. When two values are one box is the rule of a
 * key (`./ties.ts`). Built once for a table; `./map.ts`, `./pick.ts` and
 * `./gestures.ts` only read it. The laws are in `./README.md`.
 */
import { isSQLNull } from '../data/predicate/literals.js';
import { asSaved, dateTimeOf } from '../data/rangeEnd.js';
import { cellReader } from '../data/rowRecord.js';
import type { Row } from '../data/types.js';
import { absentColumn, isNoKey, refuseObject, type Network } from './network.js';
import { oneNodePerDate, sameKey } from './ties.js';

/** Experimental. One box: everything whose level values start with `path`. */
export interface Box {
  /** The level values on the way in, outermost first. The last one is the box's own. */
  readonly path: readonly unknown[];
  /** The level column that holds its own value. */
  readonly column: string;
  /** How many boxes and nodes stand directly inside: what its map shows. */
  readonly inside: number;
  /** True when a saved pick of its value keeps the rows of this box and of no other box on its level. */
  readonly opens: boolean;
}

/** Where a node or a box stands. */
export interface Place {
  /** Every box on the way in from the first map, then the place itself. */
  readonly chain: readonly Place[];
  /** Present on a box. */
  readonly box?: Box;
  /** Its position in `network.nodes`. Absent on a box that no row describes. */
  readonly node?: number;
}

/** The columns a tree is read from: the table's `key`, `levels` and `boxRows`. */
export interface TreeColumns {
  readonly key: string;
  readonly levels: readonly string[];
  /** A row whose key is its last level value describes that box, and is not a node beside it. */
  readonly boxRows?: boolean;
}

/** Experimental. A network and where each of its nodes stands. */
export interface NodeTree extends TreeColumns {
  readonly network: Network;
  /** The rows of the node table, as they were handed in. */
  readonly rows: readonly Row[];
  /** One for each of `network.nodes`. Undefined for a node with a hole in its levels: nobody can say where it stands. */
  readonly places: readonly (Place | undefined)[];
  /** Every box, in the order of the rows. */
  readonly boxes: readonly Place[];
  /** How many nodes have a hole in their levels. */
  readonly nodesWithHole: number;
  /** The box these level values lead to, or undefined when no row is there. */
  readonly boxAt: (path: readonly unknown[]) => Place | undefined;
}

/** A level cell that says nothing: empty text, or a value the library reads as empty, which no pick can name. */
const isBlank = (value: unknown): boolean => value === '' || isSQLNull(value);

/** A place while the tree is built. */
interface Growing {
  chain: Place[];
  box?: { path: readonly unknown[]; column: string; inside: number; opens: boolean };
  node?: number;
}
/** A box while the tree is built, with the boxes directly inside it by their value. */
interface GrowingBox extends Growing {
  box: NonNullable<Growing['box']>;
  within: Map<unknown, GrowingBox>;
}

/**
 * Say of each box whether a pick of its value opens it. A pick is saved with a
 * date as its text, and a text finds every `Date` cell of the moment it names
 * (`dateTimeOf`), so a pick reaches the boxes of that very value and the boxes
 * of that date. Two texts of one moment do not find each other.
 */
function judgeOpens(boxes: readonly GrowingBox[], levels: readonly string[]): void {
  const reach = new Map(levels.map((level) => [level, { values: new Map<unknown, number>(), dates: new Map<number | null, number>() }]));
  const own = ({ path }: GrowingBox['box']): unknown => path.at(-1);
  for (const { box } of boxes) {
    const { values, dates } = reach.get(box.column)!;
    const value = own(box);
    if (value instanceof Date) dates.set(dateTimeOf(value), (dates.get(dateTimeOf(value)) ?? 0) + 1);
    else values.set(value, (values.get(value) ?? 0) + 1);
  }
  for (const { box } of boxes) {
    const { values, dates } = reach.get(box.column)!;
    const pick = asSaved(own(box));
    box.opens = (values.get(pick) ?? 0) + (dates.get(dateTimeOf(pick)) ?? 0) === 1;
  }
}

/**
 * Experimental. Read where each node of `network` stands, or say why not. `nodeRows` are the
 * rows the network was read from, with the level columns in them.
 *
 * ```ts
 * const rows = [{ id: 'oven', area: 'back', dept: 'bakery' }, { id: 'door', area: 'front' }];
 * const tree = treeOf(networkOf(rows, [], …), rows, { key: 'id', levels: ['area', 'dept'] });
 * tree.boxes.map(({ box }) => box.path); // → [['back'], ['back', 'bakery'], ['front']]
 * ```
 */
export function treeOf(network: Network, nodeRows: readonly Row[], columns: TreeColumns): NodeTree | { readonly rejected: string } {
  const { key, levels, boxRows = false } = columns;
  for (const level of levels) {
    const absent = absentColumn(nodeRows, 'node', level);
    if (absent !== undefined) return { rejected: absent };
  }
  // one object for a moment, across the key and every level, as an edge's end and a node's key are one
  const { rows } = oneNodePerDate(nodeRows, [key, ...levels]);
  const keyOf = cellReader(key);
  const readers = levels.map((level) => cellReader(level));

  const first = new Map<unknown, GrowingBox>();
  const boxes: GrowingBox[] = [];

  const boxInside = (parent: GrowingBox | undefined, value: unknown): GrowingBox => {
    const siblings = parent?.within ?? first;
    const known = siblings.get(value);
    if (known !== undefined) return known;
    const made: GrowingBox = { chain: [...(parent?.chain ?? [])], box: { path: [...(parent?.box.path ?? []), value], column: levels[parent?.chain.length ?? 0]!, inside: 0, opens: true }, within: new Map() };
    made.chain.push(made);
    siblings.set(value, made);
    boxes.push(made);
    if (parent !== undefined) parent.box.inside += 1;
    return made;
  };

  const places: (Growing | undefined)[] = [];
  let nodesWithHole = 0;
  for (const [node, { row }] of network.nodes.entries()) {
    const path = readers.map((read) => read(rows[row]!));
    while (path.length > 0 && isBlank(path.at(-1))) path.pop();
    if (path.some(isBlank)) {
      nodesWithHole += 1;
      places.push(undefined);
      continue;
    }
    const noLevel = path.findIndex(isNoKey);
    if (noLevel >= 0) return { rejected: refuseObject(levels[noLevel]!, path[noLevel], 'level') };
    let home: GrowingBox | undefined;
    for (const value of path) home = boxInside(home, value);
    if (boxRows && home !== undefined && sameKey(keyOf(rows[row]!), path.at(-1))) {
      home.node = node;
      places.push(home);
      continue;
    }
    if (home !== undefined) home.box.inside += 1;
    const place: Growing = { chain: [...(home?.chain ?? [])], node };
    place.chain.push(place);
    places.push(place);
  }
  judgeOpens(boxes, levels);

  return {
    network,
    rows: nodeRows,
    key,
    levels,
    boxRows,
    places,
    boxes,
    nodesWithHole,
    boxAt: (path) => {
      let at: GrowingBox | undefined;
      for (const value of path) {
        const here: ReadonlyMap<unknown, GrowingBox> = at?.within ?? first;
        // asked of the boxes that stand here, so no other column or box answers for a date and its text
        at = here.get(oneNodePerDate([...here.keys()].map((box) => ({ box })), ['box']).nodeOf(value));
        if (at === undefined) return undefined;
      }
      return at;
    },
  };
}
