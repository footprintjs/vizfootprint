import { epochOf, placeable } from '../../primitives/scales.js';
import type { SharedChannel } from '../sharedChannel.js';
import type { ResolvedChannel } from '../types.js';
import type { LayerFacts } from './types.js';

type Frame = Readonly<Record<string, ResolvedChannel>>;
type Value = number | string;

/** The ends of a pair, low then high, by a key that reads each end. */
function reach<T>(domain: readonly [T, T], values: readonly T[], key: (v: T) => number): readonly [T, T] {
  const lo = values.reduce((low, v) => (key(v) < key(low) ? v : low), domain[0]);
  const hi = values.reduce((high, v) => (key(v) > key(high) ? v : high), domain[1]);
  return [lo, hi];
}

/**
 * ONE SHARED CHANNEL, WIDENED to reach the values a layer places on it — or the
 * entry as it was. Only a span FOLDED FROM THE ROWS widens: a declared extent
 * (`bounds`) is what the quantity can be, and a value outside it is said by the
 * layer, never allowed to move the axis; an independent or unfolded channel
 * has no span to widen; a band is the data's, so a category it does not hold
 * is not added. On a number axis only what its curve can place counts (a
 * logarithm has no place for zero or a negative number), and on a date axis
 * only a date the axis can read.
 */
function widened(entry: ResolvedChannel | undefined, values: readonly Value[]): ResolvedChannel | undefined {
  if (entry === undefined || entry.mode !== 'shared' || entry.bounds !== undefined) return entry;
  const shared: SharedChannel = entry;
  if (shared.scale === 'quantitative') {
    const numbers = values.filter((v): v is number => typeof v === 'number' && placeable(shared.transform, v));
    const domain = reach(shared.domain, numbers, (v) => v);
    return domain[0] === shared.domain[0] && domain[1] === shared.domain[1] ? entry : { ...shared, domain };
  }
  if (shared.scale === 'temporal' && epochOf(shared.domain[0]) !== null && epochOf(shared.domain[1]) !== null) {
    const dates = values.filter((v): v is string => typeof v === 'string' && epochOf(v) !== null);
    const domain = reach(shared.domain, dates, (v) => epochOf(v)!);
    return domain[0] === shared.domain[0] && domain[1] === shared.domain[1] ? entry : { ...shared, domain };
  }
  return entry;
}

/**
 * LAW 4 — WHAT THE LAYERS ADD TO THE SHARED SCALES (`LayerFacts.extent`), folded
 * into the frame the stack draws on: every channel an axis is bound on reaches
 * the values its layers place there, so a note on a number or date axis with no
 * declared bounds is inside the plot and not clipped (the Vega-Lite `datum`
 * rule: a reference mark's value joins the scale's domain).
 *
 * The SAME object comes back when nothing widens, so a frame with no extents
 * draws byte-identically. The frame asks this for drawing only: what a stack
 * refuses is judged on the host's fold, so a note never makes a stack refusable.
 */
export function widenedFrame(frame: Frame | undefined, axes: Readonly<Record<'x' | 'y', readonly string[]>>, extents: readonly (LayerFacts['extent'] | undefined)[]): Frame | undefined {
  if (frame === undefined) return frame;
  let out = frame;
  for (const axis of ['x', 'y'] as const) {
    const values = extents.flatMap((extent) => extent?.[axis] ?? []);
    if (values.length === 0) continue;
    for (const channel of axes[axis]) {
      const entry = out[channel];
      const wide = widened(entry, values);
      if (wide !== entry) out = { ...out, [channel]: wide! };
    }
  }
  return out;
}
