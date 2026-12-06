import { epochOf } from '../../primitives/scales.js';
import type { ResolvedChannel } from '../types.js';
import { valueAt, type PlaceValue, type ValueAxis } from './placeable.js';
import type { ExtentMark } from './types.js';

type Frame = Readonly<Record<string, ResolvedChannel>>;
type Folded = Extract<ResolvedChannel, { readonly mode: 'shared'; readonly domain: readonly [unknown, unknown] }>;

/** One axis of the frame as law 4 reads it: the channels it is bound on, and the axis a value is placed on (`./placeable.ts` · `valueAxis`). */
export interface ExtentAxis {
  readonly channels: readonly string[];
  readonly on: ValueAxis;
}

const AXES = ['x', 'y'] as const;

/** The ends of a pair, low then high, by a key that reads each end. */
function reach<T>(domain: readonly [T, T], values: readonly T[], key: (v: T) => number): readonly [T, T] {
  const lo = values.reduce((low, v) => (key(v) < key(low) ? v : low), domain[0]);
  const hi = values.reduce((high, v) => (key(v) > key(high) ? v : high), domain[1]);
  return [lo, hi];
}

/** Does every value a mark places stand on its axis? A mark that cannot be placed on one axis is not drawn, so it adds nothing on the other either. */
function placeable(mark: ExtentMark, axes: Readonly<Record<'x' | 'y', ExtentAxis>>): boolean {
  return AXES.every((axis) => (mark[axis] ?? []).every((value) => !('refused' in valueAt(axes[axis].on, value))));
}

/**
 * LAW 4 — WHAT THE LAYERS ADD TO THE SHARED SCALES (`LayerFacts.extent`), folded
 * into the frame the stack draws on: a shared number or date axis with no
 * declared bounds reaches the values its layers place there, so a note on it
 * is inside the plot and not clipped (the Vega-Lite `datum` rule: a reference
 * mark's value joins the scale's domain).
 *
 * ONLY WHAT IS DRAWN WIDENS. A mark counts when EVERY value it places stands on
 * its axis, judged by the one owner the notes layer draws by
 * (`./placeable.ts` · `valueAt`): a category the band does not hold, a value
 * outside declared bounds, zero on a logarithm, an unreadable date or an axis
 * the layers do not share each leave the mark undrawn, so it moves no axis —
 * on the axis it failed on or on the other. Declared bounds never widen (they
 * are what the quantity can be), and a band never gains a category (it is the
 * data's).
 *
 * The SAME object comes back when nothing widens, so a frame with no extents
 * draws byte-identically. The frame asks this for drawing only: what a stack
 * refuses is judged on the host's fold, so a note never makes a stack refusable.
 */
export function widenedFrame(frame: Frame | undefined, axes: Readonly<Record<'x' | 'y', ExtentAxis>>, extents: readonly (readonly ExtentMark[] | undefined)[]): Frame | undefined {
  if (frame === undefined) return frame;
  const marks = extents.flatMap((extent) => extent ?? []).filter((mark) => placeable(mark, axes));
  let out = frame;
  for (const axis of AXES) {
    const { channels, on } = axes[axis];
    if ((on.kind !== 'number' && on.kind !== 'date') || on.bounds !== undefined) continue;
    const values = marks.flatMap((mark): readonly PlaceValue[] => mark[axis] ?? []);
    for (const channel of channels) {
      // `valueAxis` read a folded span off this axis's one shared channel, so the entry carries a domain
      const entry = out[channel] as Folded;
      const domain = on.kind === 'number'
        ? reach(entry.domain as readonly [number, number], values as readonly number[], (v) => v)
        : reach(entry.domain as readonly [string, string], values as readonly string[], (v) => epochOf(v)!);
      if (domain[0] !== entry.domain[0] || domain[1] !== entry.domain[1]) out = { ...out, [channel]: { ...entry, domain } as ResolvedChannel };
    }
  }
  return out;
}
