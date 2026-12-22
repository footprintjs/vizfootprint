/** WHAT IS UNDER A POINT. A node wins over a line. The nearest line wins over the rest, and a tie goes to the one drawn last. */
import { isCoordinate, PLOT_LIMIT } from '../../interaction/coordinates.js';
import { createGeometryIndex, type GeometryIndex } from '../../interaction/geometry/index.js';
import { createBoundsCandidates } from '../../interaction/search/boxes.js';
import { boundsOf, distanceToSegment, holds, type PlacedNode } from './shape.js';
import type { NetworkMark, PictureEdge, Point } from './types.js';

const SAME = 1e-6; // px: two lines on one spot differ by rounding alone

/** Both indexes wait for the first question, and the one for lines is built again only for a longer reach. */
export function hitTest(nodes: readonly PlacedNode[], edges: readonly PictureEdge[]): (at: Point, reach: number) => NetworkMark | undefined {
  const pieces = () => edges.flatMap(({ edge, points }) => points.slice(1).map((to, i) => ({ edge, from: points[i]!, to })));
  let boxes: { near: (at: Point) => readonly { readonly n: PlacedNode }[] } | undefined;
  let lines: { reach: number; of: ReturnType<typeof pieces>; index: GeometryIndex } | undefined;

  const nodeAt = (at: Point) => {
    if (!boxes) {
      const entries = nodes.map((n) => ({ n, bounds: boundsOf(n) }));
      boxes = { near: createBoundsCandidates(entries) ?? (() => entries) };
    }
    return boxes.near(at).filter(({ n }) => holds(n, at)).at(-1)?.n.node;
  };

  const edgeAt = (at: Point, reach: number) => {
    if (!lines || reach > lines.reach) {
      const of = pieces();
      lines = { reach, of, index: createGeometryIndex(of.map(({ from, to }) => ({ kind: 'segment', from, to, radius: reach }))) };
    }
    let edge: number | undefined, nearest = Infinity;
    for (const i of lines.index.hit(at)) {
      const piece = lines.of[i]!, away = distanceToSegment(at, piece.from, piece.to);
      if (away > reach + SAME || away > nearest + SAME) continue;
      edge = piece.edge; // the pieces come in drawing order, so among equals the last one stays
      nearest = away;
    }
    return edge;
  };

  return (at, asked) => {
    const reach = Math.min(asked, PLOT_LIMIT);
    if (!(reach >= 0)) throw new RangeError('The reach is a distance in pixels, 0 or more');
    if (!isCoordinate(at.x) || !isCoordinate(at.y)) return undefined;
    const node = nodeAt(at);
    if (node !== undefined) return { node };
    const edge = edgeAt(at, reach);
    return edge === undefined ? undefined : { edge };
  };
}
