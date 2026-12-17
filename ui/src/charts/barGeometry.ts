import { countSpan, domainOr, type ChartDomain, type LinearScale } from '../primitives/scales.js';
import type { Share } from './share/index.js';
import { withYTarget } from '../primitives/yTarget.js';

/** A count keeps the frame's count scale. Measures can extend either way from zero. */
export function barDomain(values: readonly number[], domain: ChartDomain | undefined, measured: boolean): [number, number] {
  let low = 0, high = 0;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  if (!measured) return countSpan(domain?.y, withYTarget([0, high], domain?.yTarget, 'count'));
  const [from, to] = domainOr(domain?.y, withYTarget([low, high], domain?.yTarget));
  if (from === 0 && to === 0) return [0, 1];
  return [Math.min(0, from), Math.max(0, to)];
}

/** Normalize before subtraction only when the endpoints would overflow their span. */
export function barScale(domain: readonly [number, number], bottom: number, top: number): LinearScale {
  const [min, max] = domain;
  const unit = Number.isFinite(max - min) ? 1 : 2;
  const low = min / unit;
  const span = max / unit - low;
  const scale = (value: number) => bottom - ((value / unit - low) / span) * (bottom - top);
  const invert = (y: number) => (low + ((bottom - y) / (bottom - top)) * span) * unit;
  return Object.assign(scale, { domain, range: [bottom, top] as const, invert });
}

export interface BarExtent { readonly y: number; readonly height: number; readonly visible: number }

/** Clip the highlighted part on the same scale as its total. Only the paint
 * uses this ratio. The tooltip and label always use the original quantities. */
export function visibleShare(share: Share, visible: number): Share {
  return share.state === 'known' && visible < share.total
    ? { state: 'known', total: visible, part: Math.min(share.part, visible) }
    : share;
}

/** The same visible rectangle for SVG, grouped bars and the locator. The true value
 * stays on the label. Do not let a clipped measure overwrite another band of text. */
export function barExtent(scale: LinearScale, value: number, measured: boolean): BarExtent {
  const [min, max] = scale.domain;
  if (!measured) {
    // Keep the original count arithmetic (including sub-pixel heights) on shared axes.
    const [bottom, top] = scale.range;
    const height = value / max * (bottom - top);
    return { y: bottom - height, height, visible: value };
  }
  const zero = scale(0);
  const visible = Math.max(min, Math.min(max, value));
  const end = scale(visible);
  return { y: Math.min(zero, end), height: Math.abs(end - zero), visible };
}
