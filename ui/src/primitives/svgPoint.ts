import type { PointerEvent } from 'react';
import { boxTransform } from '../charts/locate/viewBox.js';

type OnSvg = Pick<PointerEvent<SVGSVGElement>, 'currentTarget' | 'clientX' | 'clientY'>;
type Position = { x: number; y: number };

export function validPoint(point: Position): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

/**
 * A pointer or wheel event in the current SVG user space. The screen matrix includes
 * ancestors, rotation and aspect fitting. A singular matrix can throw or return NaNs.
 * In either case cancel the interaction, since its location cannot be recovered.
 */
export function svgPoint({ currentTarget: svg, clientX, clientY }: OnSvg): Position {
  try {
    const forward = svg.getScreenCTM?.();
    // Remove the translation before dividing for an axis-aligned map. Multiplying
    // by a rounded inverse and adding its offset can slip past an inclusive bound.
    if (forward && forward.b === 0 && forward.c === 0) {
      if (forward.a === 0 || forward.d === 0) return { x: NaN, y: NaN };
      return { x: (clientX - forward.e) / forward.a, y: (clientY - forward.f) / forward.d };
    }
    const m = forward?.inverse();
    if (m) return {
      x: m.a * clientX + m.c * clientY + m.e,
      y: m.b * clientX + m.d * clientY + m.f,
    };
  } catch {
    return { x: NaN, y: NaN };
  }
  // In environments without a screen matrix use the same layout as the locator.
  // Layout-free renderers deliver synthetic events directly in chart units.
  const rect = svg.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return { x: clientX, y: clientY };
  const { vx, vy, sx, sy, left, top } = boxTransform(svg, rect);
  return { x: vx + (clientX - left) / sx, y: vy + (clientY - top) / sy };
}
