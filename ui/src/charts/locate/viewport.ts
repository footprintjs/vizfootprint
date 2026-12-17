/**
 * FROM THE CHART'S SVG UNITS TO THE PAGE — viewport CSS pixels, the space
 * `getBoundingClientRect` uses.
 *
 * In a browser the SVG element's own screen matrix (`getScreenCTM`) maps a
 * user-space point to the viewport, through its viewBox, its
 * `preserveAspectRatio`, its CSS size and every transform above it. Where an
 * environment has no screen matrix, the same map is built from the element's
 * box, its `viewBox` and its `preserveAspectRatio`, by the SVG specification's
 * viewBox-to-viewport rule (`xMidYMid meet` when none is written).
 *
 * A chart that takes no room on the page (hidden, detached, of no size) has no
 * screen position, and says so.
 */
import { boxTransform, type MeasuredSvg } from '../../primitives/viewBox.js';
export type { MeasuredSvg } from '../../primitives/viewBox.js';
import type { Place, ScreenBox } from '../../contract/locate.js';
import type { SvgBox, SvgPlace } from './answer.js';

/** A user-space point to a viewport point. */
export type ScreenMap = (x: number, y: number) => { readonly x: number; readonly y: number };

/** The element's map to the viewport, or `undefined` when it takes no room on the page. */
export function screenMapOf(svg: MeasuredSvg): ScreenMap | undefined {
  const rect = svg.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return undefined;
  const m = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (m === null) {
    const { vx, vy, sx, sy, left, top } = boxTransform(svg, rect);
    return (x, y) => ({ x: left + (x - vx) * sx, y: top + (y - vy) * sy });
  }
  return (x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });
}

/** A user-space box on the page: the four corners mapped, and the box around them (what `getBoundingClientRect` gives a transformed element). */
export function screenBoxOf(map: ScreenMap, box: SvgBox): ScreenBox {
  const corners = [map(box.left, box.top), map(box.right, box.top), map(box.left, box.bottom), map(box.right, box.bottom)];
  const left = Math.min(...corners.map((c) => c.x));
  const top = Math.min(...corners.map((c) => c.y));
  return { left, top, width: Math.max(...corners.map((c) => c.x)) - left, height: Math.max(...corners.map((c) => c.y)) - top };
}

/** A found answer in user units, carried to the page. */
export function toPage(map: ScreenMap, place: Extract<SvgPlace, { found: true }>): Extract<Place, { found: true }> {
  return place.kind === 'position' ? { found: true, kind: 'position', point: map(place.x, place.y) } : { found: true, kind: 'box', box: screenBoxOf(map, place.box) };
}
