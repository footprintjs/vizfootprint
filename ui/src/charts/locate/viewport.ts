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
import type { Place, ScreenBox } from '../../contract/locate.js';
import type { SvgBox, SvgPlace } from './answer.js';

/** A user-space point to a viewport point. */
export type ScreenMap = (x: number, y: number) => { readonly x: number; readonly y: number };

/** The parts of an SVG element this reads, so a test can hand a plain object. */
export interface MeasuredSvg {
  getBoundingClientRect(): { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  getAttribute(name: string): string | null;
  getScreenCTM?: () => { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number } | null;
}

const ALIGN = /^(none|x(Min|Mid|Max)Y(Min|Mid|Max))(?:\s+(meet|slice))?$/;
const SHARE = { Min: 0, Mid: 0.5, Max: 1 } as const;

/** The map from the element's box, its viewBox and its `preserveAspectRatio` (SVG 2, "the equivalent transform of an SVG viewport"). */
function boxMap(svg: MeasuredSvg, rect: ReturnType<MeasuredSvg['getBoundingClientRect']>): ScreenMap {
  const numbers = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const [vx, vy, vw, vh] = numbers.length === 4 && numbers.every(Number.isFinite) && numbers[2]! > 0 && numbers[3]! > 0 ? numbers as [number, number, number, number] : [0, 0, rect.width, rect.height];
  const ratio = ALIGN.exec((svg.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet').trim()) ?? ALIGN.exec('xMidYMid meet')!;
  let sx = rect.width / vw;
  let sy = rect.height / vh;
  let tx = 0;
  let ty = 0;
  if (ratio[1] !== 'none') {
    const s = ratio[4] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
    sx = s;
    sy = s;
    tx = (rect.width - vw * s) * SHARE[ratio[2] as keyof typeof SHARE];
    ty = (rect.height - vh * s) * SHARE[ratio[3] as keyof typeof SHARE];
  }
  return (x, y) => ({ x: rect.left + tx + (x - vx) * sx, y: rect.top + ty + (y - vy) * sy });
}

/** The element's map to the viewport, or `undefined` when it takes no room on the page. */
export function screenMapOf(svg: MeasuredSvg): ScreenMap | undefined {
  const rect = svg.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return undefined;
  const m = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (m === null) return boxMap(svg, rect);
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
