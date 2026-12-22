/**
 * THE PICTURE OF A NETWORK, as plain data: what to draw, what is under a point,
 * where a key goes and what is not shown. It knows no renderer and no session.
 * The rules, with the numbers behind them, are in `./README.md`.
 */
import { hitTest } from './hit.js';
import { keyMoves } from './keys.js';
import { drawnLine } from './line.js';
import { routesOf } from './routes.js';
import { countOverlapping, placedNode } from './shape.js';
import type { NetworkShape, NetworkPicture, PlacedShape, PictureEdge, PictureNode } from './types.js';

/**
 * Draws up a network. `places` holds one entry per node, undefined for a node with no place. Keep the answer until
 * the places, the sizes or the edges change. `around` leads lines around nodes in their way, and counts those that stay behind one.
 *
 * ```ts
 * const network = { directed: true, nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }], edges: [{ row: 0, source: 0, target: 1 }] };
 * const picture = networkPicture(network, [{ x: 0, y: 0, r: 10 }, { x: 100, y: 0, r: 10 }]);
 * picture.edges[0].path;                   // → 'M10,0L90,0'
 * picture.markAt({ x: 50, y: 4 }, 6);      // → { edge: 0 }
 * picture.next({ node: 0 }, 'ArrowRight'); // → { edge: 0, from: 'source' }
 * ```
 */
export function networkPicture(network: NetworkShape, places: readonly (PlacedShape | undefined)[], { around = false }: { readonly around?: boolean } = {}): NetworkPicture {
  const { directed } = network;
  if (places.length !== network.nodes.length) {
    throw new RangeError(`Expected one place per node, undefined for a node with none: ${network.nodes.length} nodes and ${places.length} places`);
  }
  const placed = places.map(placedNode);
  const standing = placed.filter((n) => n !== undefined);

  const touching = places.map(() => ({ edgeCount: 0, edgesIn: 0, edgesOut: 0 }));
  let edgesWithoutPlace = 0;
  for (const { source, target } of network.edges) {
    touching[source]!.edgesOut++;
    touching[target]!.edgesIn++;
    touching[source]!.edgeCount++;
    if (source !== target) touching[target]!.edgeCount++;
    if (!placed[source] || !placed[target]) edgesWithoutPlace++;
  }

  const nodes: PictureNode[] = standing.map(({ node }) => {
    const { edgeCount, ...ways } = touching[node]!;
    return { ...places[node]!, ...network.nodes[node]!, node, edgeCount, ...(directed && ways) };
  });

  const edges: PictureEdge[] = [];
  let behind = 0;
  routesOf(network, placed, around).forEach((way, edge) => {
    if (!way) return;
    const { row, source, target } = network.edges[edge]!;
    edges.push({ edge, row, source, target, ...drawnLine(way.route, way.points, directed) });
    if (way.behind) behind++;
  });

  return {
    nodes,
    edges,
    counts: {
      nodesWithoutPlace: places.length - standing.length,
      nodesOverlapping: countOverlapping(standing),
      edgesWithoutPlace,
      edgesWithoutRoom: network.edges.length - edgesWithoutPlace - edges.length,
      edgesBehindNodes: around ? behind : 'not checked',
    },
    markAt: hitTest(standing, edges),
    next: keyMoves(directed, nodes, edges),
  };
}
