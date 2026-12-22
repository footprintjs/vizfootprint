/** ONE LINE: from border to border, bowed sideways, or a loop. Then what a drawing needs of it. */
import { borderToward, enters, holds, type PlacedNode } from './shape.js';
import type { Point, PictureEdge } from './types.js';

/** Two, three or four stops of one Bezier curve: a straight line, a bow, or a loop. The first and last lie on the line. */
export type Route = readonly Point[];

const SEEN = 2; // px: a shorter gap cannot be told from the two borders beside it
const TOUCH = 1e-6; // px: an end stands on the border, so rounding may put it this far inside
const PIECES = 12; // straight pieces a curve is measured and pressed by
const HEAD = 8; // px, tip to base

/** A route, and the same as straight pieces, both ends included: what it is measured, pressed and led around nodes by. */
export interface Line {
  readonly route: Route;
  readonly points: readonly Point[];
}

/** Where a line leaves `s` and meets `t` when each end aims at a point. Undefined when a point lies in its node. */
function borders(s: PlacedNode, atS: Point, t: PlacedNode, atT: Point): readonly [Point, Point] | undefined {
  const from = borderToward(s, atS), to = borderToward(t, atT);
  return from && to && [from, to];
}

/**
 * A line from `s` to `t`: straight, or with a `bow` to its right (y grows downward). The middle stop of a bow stands twice
 * `bow` px off the middle of the gap between the two borders, and both ends aim at that stop. So the line passes at least
 * `bow` and less than twice `bow` px off the straight way.
 * Undefined when less than 2 px show on the straight way, and when a bow would run inside one of the two nodes.
 */
export function lineBetween(s: PlacedNode, t: PlacedNode, bow: number): Line | undefined {
  const straight = borders(s, t, t, s);
  if (!straight || holds(t, straight[0])) return undefined;
  const [from, to] = straight, dx = to.x - from.x, dy = to.y - from.y, gap = Math.hypot(dx, dy);
  if (gap < SEEN) return undefined;
  if (!bow) return { route: straight, points: straight };
  const stop = { x: from.x + dx / 2 - (dy / gap) * bow * 2, y: from.y + dy / 2 + (dx / gap) * bow * 2 };
  const bowed = borders(s, stop, t, stop);
  if (!bowed) return undefined;
  const route = [bowed[0], stop, bowed[1]], points = pointsAlong(route);
  const inside = (n: PlacedNode) => points.some((p, i) => i > 0 && enters(points[i - 1]!, p, n, -TOUCH));
  return inside(s) || inside(t) ? undefined : { route, points };
}

/** An edge from a node to itself: a loop at its top right corner. Its two middle stops stand `size` px out, and the curve reaches a little less than half as far. */
export function loopAt({ x, y, round, halfWidth, halfHeight }: PlacedNode, size: number): Line {
  const edge = round ? Math.sqrt(3) / 2 : 1; // with the half below, a point on the circle
  const from = { x: x + halfWidth / 2, y: y - halfHeight * edge };
  const to = { x: x + halfWidth * edge, y: y - halfHeight / 2 };
  const route = [from, { x: from.x, y: from.y - size }, { x: to.x + size, y: to.y }, to];
  return { route, points: pointsAlong(route) };
}

/** The point a share `t` of the way along: draw the stops together, pair by pair, until one is left. */
function pointOn(route: Route, t: number): Point {
  let stops = route;
  while (stops.length > 1) {
    stops = stops.slice(1).map((b, i) => {
      const a = stops[i]!;
      return { x: a.x * (1 - t) + b.x * t, y: a.y * (1 - t) + b.y * t };
    });
  }
  return stops[0]!;
}

/** Points at even shares of the way along, both ends included. */
export const pointsAlong = (route: Route): readonly Point[] => Array.from({ length: PIECES + 1 }, (_, i) => pointOn(route, i / PIECES));

function arrowOf({ route, points }: Line): readonly Point[] {
  const tip = route.at(-1)!, before = route.at(-2)!;
  const length = points.reduce((sum, b, i) => (i ? sum + Math.hypot(b.x - points[i - 1]!.x, b.y - points[i - 1]!.y) : 0), 0);
  const size = Math.min(HEAD, length / 2), half = size * 0.45;
  const far = Math.hypot(tip.x - before.x, tip.y - before.y);
  const ux = (tip.x - before.x) / far, uy = (tip.y - before.y) / far;
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  return [tip, { x: base.x - uy * half, y: base.y + ux * half }, { x: base.x + uy * half, y: base.y - ux * half }];
}

const text = ({ x, y }: Point): string => `${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`;

/** What a drawing and a pointer need of one line. */
export function drawnLine(line: Line, directed: boolean): Pick<PictureEdge, 'points' | 'path' | 'middle' | 'arrow'> {
  const { route, points } = line, [from, ...rest] = route.map(text);
  return {
    points,
    path: `M${from}${['L', 'Q', 'C'][rest.length - 1]}${rest.join(' ')}`,
    middle: pointOn(route, 0.5),
    ...(directed && { arrow: arrowOf(line) }),
  };
}
