/** ONE LINE: from border to border, bowed sideways, or a loop. Then what a drawing needs of it. */
import { borderToward, holds, type PlacedNode } from './shape.js';
import type { Point, PictureEdge } from './types.js';

/** Two, three or four stops of one Bezier curve: a straight line, a bow, or a loop. The first and last lie on the line. */
export type Route = readonly Point[];

const SEEN = 2; // px: a shorter line cannot be told from the two borders it joins
const PIECES = 12; // straight pieces a curve is measured and pressed by
const HEAD = 8; // px, tip to base

/**
 * A line from `s` to `t` that bows to its right (y grows downward). Its middle stop stands twice `bow` px off the
 * straight way, and both ends aim at that stop, so the line leaves and arrives from outside. It passes at least `bow`
 * and less than twice `bow` px off. Undefined when the two shapes leave no room for it to be seen.
 */
export function lineBetween(s: PlacedNode, t: PlacedNode, bow: number): Route | undefined {
  const dx = t.x - s.x, dy = t.y - s.y, far = Math.hypot(dx, dy);
  if (!far) return undefined;
  const stop = { x: s.x + dx / 2 - (dy / far) * bow * 2, y: s.y + dy / 2 + (dx / far) * bow * 2 };
  const from = borderToward(s, bow ? stop : t), to = borderToward(t, bow ? stop : s);
  if (!from || !to || holds(t, from) || holds(s, to) || Math.hypot(to.x - from.x, to.y - from.y) < SEEN) return undefined;
  return bow ? [from, stop, to] : [from, to];
}

/** An edge from a node to itself: a loop at its top right corner. Its two middle stops stand `size` px out, and the curve reaches a little less than half as far. */
export function loopAt({ x, y, round, halfWidth, halfHeight }: PlacedNode, size: number): Route {
  const edge = round ? Math.sqrt(3) / 2 : 1; // with the half below, a point on the circle
  const from = { x: x + halfWidth / 2, y: y - halfHeight * edge };
  const to = { x: x + halfWidth * edge, y: y - halfHeight / 2 };
  return [from, { x: from.x, y: from.y - size }, { x: to.x + size, y: to.y }, to];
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

/** The line as straight pieces, both ends included. */
export const pointsOf = (route: Route): readonly Point[] => (route.length === 2 ? route : pointsAlong(route));

function arrowOf(route: Route, points: readonly Point[]): readonly Point[] {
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
export function drawnLine(route: Route, points: readonly Point[], directed: boolean): Pick<PictureEdge, 'points' | 'path' | 'middle' | 'arrow'> {
  const [from, ...rest] = route.map(text);
  return {
    points,
    path: `M${from}${['L', 'Q', 'C'][rest.length - 1]}${rest.join(' ')}`,
    middle: pointOn(route, 0.5),
    ...(directed && { arrow: arrowOf(route, points) }),
  };
}
