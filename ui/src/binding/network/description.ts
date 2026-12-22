import type { BoundDescription } from '../types.js';
import { chosenIn, notInTable, ownClause } from './chosen.js';
import { boxesIn, labelsOf, type NetworkFrame } from './frame.js';

/** The context keeps sixteen details, so a reason is sent only when it applies. */
export const above0 = (counts: Readonly<Record<string, number>>) => Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));

/** The clauses that reach the nodes, and what the edges have selected beside them. */
function bothLayers({ selection, edgeSelection }: NetworkFrame): BoundDescription['selection'] {
  const nodes = ownClause(selection), edges = ownClause(edgeSelection);
  if (!selection || !edges) return selection ?? edgeSelection;
  const id = edgeSelection!.selfClauseId!;
  // the selected edges are picked out in the drawing: they take no node away unless a link says so
  const linked = selection.clauses.get(id)?.response === undefined ? { ...edges, response: 'highlight' as const } : selection.clauses.get(id)!;
  // the drawing's own two come first, because the context keeps only so many
  const first = [...(nodes ? [[selection.selfClauseId!, nodes] as const] : []), [id, linked] as const];
  return { ...selection, clauses: new Map([...first, ...[...selection.clauses].filter(([other]) => other !== id)]) };
}

/**
 * Experimental. What the assistant reads about a drawn network, for a {@link ContextSink}. `networkSurface` commits it after
 * every draw. `details` holds counts and two yes-or-no facts, never a node's name. A reason that is not there counts 0.
 * `more` are the columns a node says more with, by name and label.
 * On a map of a network with boxes, `openMap` also names the open boxes, and is hidden wherever values are.
 */
export function networkDescription(frame: NetworkFrame, more?: object): BoundDescription {
  const { network, picture, columns, title } = frame;
  const { nodesWithoutKey, edgesWithoutEnd, edgesWithoutNode } = network.omitted;
  const { nodesWithoutPlace, nodesOverlapping, edgesWithoutPlace, edgesWithoutRoom, edgesBehindNodes } = picture.counts;
  const labels = labelsOf(frame);
  const chosen = chosenIn(frame);
  const gone = notInTable(frame);
  return {
    kind: 'network', title,
    channels: {
      node: { field: columns.key, label: labels.node },
      source: { field: columns.source, label: labels.source },
      target: { field: columns.target, label: labels.target },
      ...more,
    },
    marks: picture.nodes.length + picture.edges.length,
    omitted: nodesWithoutKey + nodesWithoutPlace + edgesWithoutEnd + edgesWithoutNode + edgesWithoutPlace + edgesWithoutRoom,
    selection: bothLayers(frame),
    details: {
      nodes: picture.nodes.length, edges: picture.edges.length, directed: network.directed,
      ...above0({
        nodesWithoutKey, nodesWithoutPlace, nodesOverlapping,
        nodesWithoutEdges: picture.nodes.filter((n) => n.edgeCount === 0).length,
        edgesWithoutEnd, edgesWithoutNode, edgesWithoutPlace, edgesWithoutRoom,
        selectedNodesNotInTable: gone.nodes, selectedEdgesNotInTable: gone.edges,
      }),
      // here 0 is an answer: nobody looked is said by leaving it out
      ...(edgesBehindNodes !== 'not checked' && { edgesBehindNodes }),
      ...(network.typesDiffer !== undefined && { keyTypesDiffer: true }),
      ...(chosen.node && { nodesSelected: picture.nodes.filter(chosen.node).length }),
      ...(chosen.edge && { edgesSelected: picture.edges.filter(chosen.edge).length }),
    },
    ...boxesIn(frame)?.describe(frame), // a map says these two in its own way
  };
}
