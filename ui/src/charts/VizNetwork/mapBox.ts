/**
 * THE BOX OF A MAP DRAWN ONE TO ONE. Where the host gives the places, the drawing fits the chart (`viewBoxOf` in
 * `./joined.ts`). Where a layout found them, nothing is made smaller: this box is as large as the map needs, and the
 * chart scrolls it.
 */
import type { NetworkPicture } from 'vizfootprint/interaction';
import { PAD } from './layout.js';

export interface MapBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The focus ring stands 3 px outside a node, and is 2 px wide. */
export const RING = 5;

/** In whole pixels, with every node, its ring, every line and the margin of the chart inside. The map itself begins at 0, 0. */
export function mapBoxOf({ nodes, edges }: NetworkPicture): MapBox {
  let [left, top, right, bottom] = [0, 0, 0, 0];
  const hold = (x: number, y: number, dx: number, dy: number) => {
    [left, top, right, bottom] = [Math.min(left, x - dx), Math.min(top, y - dy), Math.max(right, x + dx), Math.max(bottom, y + dy)];
  };
  for (const node of nodes) {
    const [dx, dy] = halfOf(node);
    hold(node.x, node.y, dx + RING, dy + RING);
  }
  for (const { points } of edges) for (const { x, y } of points) hold(x, y, 2, 2);
  const room = PAD.l - RING;
  const [x, y] = [Math.floor(left - room), Math.floor(top - room)];
  return { x, y, width: Math.ceil(right + room) - x, height: Math.ceil(bottom + room) - y };
}

/** Half of a node's width and half of its height. */
export const halfOf = (shape: { readonly r: number } | { readonly width: number; readonly height: number }): readonly [number, number] =>
  ('r' in shape ? [shape.r, shape.r] : [shape.width / 2, shape.height / 2]);
