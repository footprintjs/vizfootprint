// WHAT IS SELECTED ON ONE MAP OF A NETWORK WITH BOXES. The map answers for the nodes, and the clause judges the edges.
import { clauseFromWire } from 'vizfootprint/data';
import type { ChosenMark, NetworkMap, PictureEdge, PictureNode } from 'vizfootprint/interaction';
import { judge, ownClause, type Chosen } from './chosen.js';
import { linesUnder, mapIn, type NetworkFrame } from './frame.js';

// What is selected in a network with boxes, as the open map shows it.
interface OnMap {
  /** One answer for each of the map's nodes: is it named itself, and how many are named inside it. Undefined when nothing is picked. */
  readonly nodes?: readonly ChosenMark[] | undefined;
  /** Why the pick names nothing. */
  readonly reason?: 'gone' | 'no-place' | undefined;
  /** How many of the boxes it names are not in the table now, when others are. */
  readonly boxesGone?: number | undefined;
  /** The edge rows that are selected. Undefined when none can be. */
  readonly rows?: ReadonlySet<number> | undefined;
}
// Asked once for each frame, because it looks at the whole network and not only at what is drawn.
const answers = new WeakMap<NetworkFrame, OnMap>();

export function chosenOnMap(frame: NetworkFrame, map: NetworkMap): OnMap {
  const known = answers.get(frame);
  if (known) return known;
  const { selection, edgeSelection, edgeFacts, columns: { source, target, edgeKey } } = frame;
  const { whole: { nodes, edges } } = map;
  const own = ownClause(selection);
  const pick = own ? clauseFromWire(own.kind, own.field, own.value, own.fields) : null;
  const ofEdge = judge(edgeSelection, [source, target, edgeKey, edgeFacts?.field]);
  const answer: OnMap = {
    ...(pick && map.chosen(pick)),
    rows: ofEdge && new Set(edges.filter((e) => ofEdge({ ...(edgeFacts?.field !== undefined && { [edgeFacts.field]: edgeFacts.cellOf?.(e) }), ...(edgeKey !== undefined && { [edgeKey]: e.key }), [source]: nodes[e.source]!.key, [target]: nodes[e.target]!.key })).map(({ row }) => row)),
  };
  answers.set(frame, answer);
  return answer;
}

// On a map a line that stands for others is no edge, so it is never selected itself. `networkSelectedInside` counts what is under it.
export function chosenHere(frame: NetworkFrame): Chosen {
  const { nodes, reason, rows } = chosenOnMap(frame, mapIn(frame)!);
  return { node: nodes && !reason ? ({ node }) => nodes[node]!.itself : undefined, edge: rows && ((e) => !linesUnder(e) && rows.has(e.row)) };
}

/**
 * Experimental. For the drawing of a map: how many of the selected nodes stand inside this closed box, and how many of
 * the selected edges this line stands for. 0 for any other mark, and in a network without boxes.
 */
export function networkSelectedInside(frame: NetworkFrame): (mark: PictureNode | PictureEdge) => number {
  const map = mapIn(frame);
  const { nodes, rows } = map ? chosenOnMap(frame, map) : {} as OnMap;
  return (mark) => ('edge' in mark ? linesUnder(mark)?.filter((row) => rows?.has(row)).length : nodes?.[mark.node]!.inside) ?? 0;
}

// The selected edges of the whole network that this map does not draw as a line of their own.
export function selectedElsewhere(frame: NetworkFrame, map: NetworkMap): NetworkMap['whole']['edges'] {
  const { rows } = chosenOnMap(frame, map);
  if (!rows?.size) return [];
  const here = new Set(map.edges.flatMap((edge) => (edge.rows ? [] : [edge.row])));
  return map.whole.edges.filter(({ row }) => rows.has(row) && !here.has(row));
}
