// ONE MAP OF A NETWORK WITH BOXES, as the assistant reads it.
import type { BoundDescription } from '../types.js';
import { chosenIn, notInTable } from './chosen.js';
import { above0 } from './description.js';
import { mapIn, type NetworkFrame } from './frame.js';
import { chosenOnMap, networkSelectedInside, selectedElsewhere } from './mapChosen.js';
import { pathNames } from './mapWords.js';
import { plainName } from './words.js';

// `line 3, within 2`: several counts as one detail, so a map keeps to the sixteen.
const asText = (counts: Readonly<Record<string, number>>) => Object.entries(above0(counts)).map(([name, n]) => `${name} ${n}`).join(', ');

// The details of one map of a network with boxes. `openMap` is the one that holds names, and the context hides it with the values.
export function mapDetails(frame: NetworkFrame): { readonly omitted: number; readonly details: NonNullable<BoundDescription['details']> } {
  const map = mapIn(frame)!;
  const { picture: { nodes, edges, counts } } = frame;
  const { reason, boxesGone = 0 } = chosenOnMap(frame, map);
  const chosen = chosenIn(frame), inside = networkSelectedInside(frame), gone = notInTable(frame);
  const here = map.nodes.filter(({ beside }) => !beside);
  const boxes = here.filter(({ box }) => box).length;
  const { nodesWithoutKey, nodesWithHole } = map.omitted;
  const { nodesWithoutPlace, nodesOverlapping, edgesWithoutPlace, edgesWithoutRoom, edgesBehindNodes } = counts;
  const notDrawn = asText({ nodesWithoutKey, nodesWithHole, nodesWithoutPlace, edgesWithoutPlace, edgesWithoutRoom });
  const details = {
    openMap: pathNames(map, plainName).join(' / ') || 'the first map',
    boxes, nodes: here.length - boxes, beside: map.nodes.length - here.length, lines: edges.length, directed: map.directed,
    // what became of each row of the edge table on this map: together they are all of them
    edgeRows: asText(map.fates) || 'none',
    ...(notDrawn && { notDrawn }),
    ...above0({
      nodesOverlapping, selectedNodesNotInTable: gone.nodes, selectedBoxesNotInTable: boxesGone, selectedEdgesNotInTable: gone.edges,
      selectedInsideBoxes: nodes.reduce((sum, node) => sum + inside(node), 0), selectedEdgesNotOnThisMap: selectedElsewhere(frame, map).length,
    }),
    ...(edgesBehindNodes !== 'not checked' && { edgesBehindNodes }),
    ...(map.typesDiffer !== undefined && { keyTypesDiffer: true }),
    ...(reason && { pickShowsNothing: reason === 'gone' ? 'it is not in the table now' : 'it names no place on the map' }),
    ...(chosen.node && { nodesSelected: nodes.filter(chosen.node).length }),
    ...(chosen.edge && { edgesSelected: edges.filter(chosen.edge).length }),
  };
  const omitted = nodesWithoutKey + nodesWithHole + nodesWithoutPlace + map.fates.unknown + edgesWithoutPlace + edgesWithoutRoom;
  return { omitted, details };
}
