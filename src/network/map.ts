/**
 * ONE MAP: what stands directly inside one box, or on the first map, the
 * places beside it, and the lines between them. The answer has the shape of a
 * network (`./network.ts`), so a picture is made of it as it is. Whoever turns
 * a gesture into a pick, or says what is chosen, must know boxes: a box and a
 * node may hold one key, and a lifted line is no row. So the map answers both
 * itself, and code that also draws networks without boxes needs only its type.
 * What each fate means is in `./README.md`.
 */
import type { PredicateClause } from '../data/types.js';
import { pickOfMap, pickOfMark, type MapPick } from './gestures.js';
import { said, type EdgeEntry, type Network, type NodeEntry } from './network.js';
import { boxesGone, placesOfPick, type PickedMap } from './pick.js';
import type { Box, NodeTree, Place } from './tree.js';

/**
 * A node or a box on one map. Two of them may hold one `key`, a box and a node
 * or two boxes, so tell them apart by their position in `nodes`.
 */
export interface MapNode extends NodeEntry {
  /** -1 for a box that no row describes. */
  readonly row: number;
  /** Present on a box. */
  readonly box?: Box;
  /** Present (true) when it stands outside this map and a line comes from it or goes to it. */
  readonly beside?: true;
}

/** A line on one map. */
export interface MapEdge extends EdgeEntry {
  /** Present on a line lifted to the boxes that hold its ends: every edge row it stands for. `row` is the first of them. */
  readonly rows?: readonly number[];
}

/** What became of one edge row on one map. Each row has exactly one of these. */
export type Fate = 'line' | 'beside' | 'within' | 'own' | 'around' | 'elsewhere' | 'unknown';

/** What a pick names of one node or box on a map. */
export interface ChosenMark {
  /** It is named itself. */
  readonly itself: boolean;
  /** How many of the places it names stand inside this closed box, at any depth. */
  readonly inside: number;
}

/** Experimental. One map of a network with boxes. */
export interface NetworkMap extends Network {
  /** The level values of the open box, outermost first. Empty on the first map. */
  readonly path: readonly unknown[];
  /** First what stands inside, then what stands beside. */
  readonly nodes: readonly MapNode[];
  readonly edges: readonly MapEdge[];
  readonly omitted: Network['omitted'] & {
    /** An outer level is empty and an inner one is not. */
    readonly nodesWithHole: number;
  };
  /** How many edge rows have each fate. Together they are all the edge rows. */
  readonly fates: Readonly<Record<Fate, number>>;
  /** The network this is a map of. */
  readonly whole: Network;
  /** The pick a press on a node or a box of this map makes, or why it makes none. */
  readonly pickOf: (node: Pick<MapNode, 'key' | 'box'>) => MapPick | { readonly refused: string };
  /** The pick that shows the map at `path` with nothing chosen on it. */
  readonly pickOfMap: (path: readonly unknown[]) => MapPick;
  /** The row that describes the box at `path`, wherever that box stands. -1 when none does, or no box is there. */
  readonly boxRow: (path: readonly unknown[]) => number;
  /**
   * What a pick of the node layer names on this map: one answer for each of `nodes`, and why there is none. `boxesGone`:
   * so many of the boxes it names are not in the table now, while others are.
   */
  readonly chosen: (clause: PredicateClause | null) => { readonly nodes: readonly ChosenMark[]; readonly reason?: PickedMap['reason']; readonly boxesGone?: number };
  /**
   * What a node or a box of this map stands for, as positions in `whole.nodes`: a node for itself, and a box for the row
   * that describes it, when one does, and for every node inside it, at any depth.
   */
  readonly within: (node: Pick<MapNode, 'row' | 'box'>) => readonly number[];
}

/** Where an edge's end stands, seen from one map, and what is drawn for it when it is inside or beside. */
type Seen = { readonly at: 'in' | 'out'; readonly drawn: Place } | { readonly at: 'self' | 'above' };

/**
 * Experimental. The map inside the box that `path` leads to, or the first map. Refused when
 * no row is there.
 *
 * ```ts
 * mapAt(tree, ['back']); // → { path: ['back'], nodes: [{ key: 'bakery', row: -1, box: … }], edges: […], fates: … }
 * ```
 */
export function mapAt(tree: NodeTree, path: readonly unknown[] = []): NetworkMap | { readonly rejected: string } {
  const { network, places } = tree;
  const box = tree.boxAt(path);
  if (box === undefined && path.length > 0) return { rejected: `no row is inside the box ${path.map(said).join(', ')}; open a box the rows name, or the first map` };
  const open = box?.chain ?? [];
  const depth = open.length;

  const nodes: MapNode[] = [];
  const at = new Map<Place, number>();
  const draw = (place: Place, beside: boolean): number => {
    const known = at.get(place);
    if (known !== undefined) return known;
    const entry = place.node === undefined ? { key: place.box!.path.at(-1), row: -1 } : network.nodes[place.node]!;
    at.set(place, nodes.length);
    return nodes.push({ ...entry, ...(place.box && { box: place.box }), ...(beside && { beside }) }) - 1;
  };
  for (const place of places) if (place !== undefined && place.chain.length > depth && (depth === 0 || place.chain[depth - 1] === box)) draw(place.chain[depth]!, false);

  const seen = ({ chain }: Place): Seen => {
    let shared = 0;
    while (shared < depth && chain[shared] === open[shared]) shared += 1;
    if (shared === chain.length) return { at: shared === depth ? 'self' : 'above' };
    return { at: shared === depth ? 'in' : 'out', drawn: chain[shared]! };
  };

  const fates: Record<Fate, number> = { line: 0, beside: 0, within: 0, own: 0, around: 0, elsewhere: 0, unknown: network.omitted.edgesWithoutEnd + network.omitted.edgesWithoutNode };
  const edges: MapEdge[] = [];
  const lifted = new Map<string, number[]>();
  for (const edge of network.edges) {
    const [from, to] = [places[edge.source], places[edge.target]];
    if (from === undefined || to === undefined) {
      fates.unknown += 1;
      continue;
    }
    const [a, b] = [seen(from), seen(to)];
    if (a.at !== 'in' && b.at !== 'in') {
      fates[a.at === 'self' || b.at === 'self' ? 'own' : 'elsewhere'] += 1;
      continue;
    }
    if (!('drawn' in a) || !('drawn' in b)) {
      fates.around += 1;
      continue;
    }
    const itsOwn = a.drawn === from && b.drawn === to;
    if (a.drawn === b.drawn && !itsOwn) {
      fates.within += 1;
      continue;
    }
    fates[a.at === b.at ? 'line' : 'beside'] += 1;
    const [source, target] = [draw(a.drawn, true), draw(b.drawn, true)];
    if (itsOwn) {
      edges.push({ ...edge, source, target });
      continue;
    }
    const pair = network.directed || source < target ? `${source} ${target}` : `${target} ${source}`;
    const rows = lifted.get(pair);
    if (rows !== undefined) rows.push(edge.row);
    else {
      const own = [edge.row];
      lifted.set(pair, own);
      edges.push({ row: edge.row, source, target, rows: own });
    }
  }

  // no two places of one map hold each other, so at most one is on the way to this one
  const drawnFor = ({ chain }: Place): Place | undefined => chain.find((on) => at.has(on));
  let held: Map<Box | number, number[]> | undefined; // worked out when it is first asked for

  return {
    ...network,
    path: box?.box?.path ?? [],
    nodes,
    edges,
    omitted: { ...network.omitted, nodesWithHole: tree.nodesWithHole },
    fates,
    whole: network,
    pickOf: (node) => pickOfMark(tree, node),
    pickOfMap: (to) => pickOfMap(tree, to),
    boxRow: (to) => network.nodes[tree.boxAt(to)?.node ?? -1]?.row ?? -1,
    chosen: (clause) => {
      const { named, reason } = placesOfPick(tree, clause);
      const marks = nodes.map(() => ({ itself: false, inside: 0 }));
      for (const place of named) {
        const drawn = drawnFor(place);
        if (drawn === undefined) continue;
        const mark = marks[at.get(drawn)!]!;
        if (drawn === place) mark.itself = true;
        else mark.inside += 1;
      }
      const gone = reason === undefined && boxesGone(tree, clause);
      return { nodes: marks, ...(reason && { reason }), ...(gone && { boxesGone: gone }) };
    },
    within: ({ row, box }) => {
      if (held === undefined) {
        held = new Map(nodes.map((node) => [node.box ?? node.row, []]));
        places.forEach((place, node) => {
          const drawn = place && drawnFor(place);
          if (drawn !== undefined) held!.get(drawn.box ?? network.nodes[drawn.node!]!.row)!.push(node);
        });
      }
      return held.get(box ?? row) ?? [];
    },
  };
}
