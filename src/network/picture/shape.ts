/** ONE NODE'S SHAPE: what it holds, where a line meets its border, and what lies over it. */
import { circleHolds, rectHolds } from '../../interaction/contains.js';
import { PLOT_LIMIT } from '../../interaction/coordinates.js';
import type { PlacedShape, Point } from './types.js';

/** A node that has a place. A circle is as wide and as high as its radius to each side. */
export interface PlacedNode extends Point {
  /** Its position in the network's `nodes`. */
  readonly node: number;
  readonly round: boolean;
  readonly halfWidth: number;
  readonly halfHeight: number;
}

const LINE_ROOM = 500; // px a line may run outside the nodes it joins: more than the farthest bow and the largest loop

/**
 * Undefined when the node has no place to stand on. A size that is no size, or a node too far out for a line around it
 * to be pressed, is the caller's mistake, so it is refused.
 */
export function placedNode(place: PlacedShape | null | undefined, node: number): PlacedNode | undefined {
  if (!place || !Number.isFinite(place.x) || !Number.isFinite(place.y)) return undefined;
  const round = 'r' in place;
  const halfWidth = round ? place.r : place.width / 2;
  const halfHeight = round ? place.r : place.height / 2;
  for (const half of [halfWidth, halfHeight]) {
    if (!Number.isFinite(half) || half < 0) throw new RangeError(`Node ${node} needs a radius, or a width and a height, of 0 or more`);
  }
  if (Math.max(Math.abs(place.x) + halfWidth, Math.abs(place.y) + halfHeight) + LINE_ROOM > PLOT_LIMIT) {
    throw new RangeError(`Node ${node} reaches too far out: it must end ${LINE_ROOM} px or more inside ±1 billion px, to leave room for lines`);
  }
  return { node, x: place.x, y: place.y, round, halfWidth, halfHeight };
}

export const boundsOf = ({ x, y, halfWidth, halfHeight }: PlacedNode) =>
  ({ left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight });

/** Is the point in the circle or box itself, its border included? */
export function holds(n: PlacedNode, at: Point): boolean {
  return n.round ? circleHolds(n.x, n.y, n.halfWidth, at) : rectHolds(boundsOf(n), at);
}

/** Where the straight line from the node's middle to `p` leaves the shape. Undefined when `p` is inside. */
export function borderToward(n: PlacedNode, p: Point): Point | undefined {
  const dx = p.x - n.x, dy = p.y - n.y;
  const share = n.round
    ? n.halfWidth / Math.hypot(dx, dy)
    : Math.min(dx ? n.halfWidth / Math.abs(dx) : Infinity, dy ? n.halfHeight / Math.abs(dy) : Infinity);
  return share < 1 ? { x: n.x + dx * share, y: n.y + dy * share } : undefined;
}

/** Do two nodes lie over each other? Nodes that only touch do not. */
export function overlap(a: PlacedNode, b: PlacedNode): boolean {
  const boxWidth = (n: PlacedNode) => (n.round ? 0 : n.halfWidth);
  const boxHeight = (n: PlacedNode) => (n.round ? 0 : n.halfHeight);
  const radius = (n: PlacedNode) => (n.round ? n.halfWidth : 0);
  const dx = Math.abs(a.x - b.x) - boxWidth(a) - boxWidth(b);
  const dy = Math.abs(a.y - b.y) - boxHeight(a) - boxHeight(b);
  if (!a.round && !b.round) return dx < 0 && dy < 0;
  return Math.hypot(Math.max(0, dx), Math.max(0, dy)) < radius(a) + radius(b);
}

/** How many nodes lie over another one or under one. Reads them from the left, so each meets only those it could touch. */
export function countOverlapping(nodes: readonly PlacedNode[]): number {
  const found = new Set<PlacedNode>();
  const across = nodes.map((node) => ({ node, ...boundsOf(node) })).sort((a, b) => a.left - b.left);
  across.forEach((a, i) => {
    for (let j = i + 1; j < across.length && across[j]!.left < a.right; j++) {
      const b = across[j]!;
      if (overlap(a.node, b.node)) found.add(a.node).add(b.node);
    }
  });
  return found.size;
}

/** How far a point is from the straight piece between `a` and `b`. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const u = b.x - a.x, v = b.y - a.y;
  const length = u * u + v * v;
  const along = length ? Math.max(0, Math.min(1, ((p.x - a.x) * u + (p.y - a.y) * v) / length)) : 0;
  return Math.hypot(p.x - a.x - along * u, p.y - a.y - along * v);
}

/** Does the straight piece from `a` to `b` enter the shape, grown by `room` on every side? One that only touches it does not. */
export function enters(a: Point, b: Point, n: PlacedNode, room: number): boolean {
  const w = n.halfWidth + room, h = n.halfHeight + room;
  const ax = a.x - n.x, ay = a.y - n.y, bx = b.x - n.x, by = b.y - n.y;
  // Apart when something separates them: across, down, or along the piece.
  if (Math.min(ax, bx) >= w || Math.max(ax, bx) <= -w || Math.min(ay, by) >= h || Math.max(ay, by) <= -h) return false;
  return n.round ? distanceToSegment(n, a, b) < w : Math.abs(ax * by - ay * bx) < w * Math.abs(by - ay) + h * Math.abs(bx - ax);
}
