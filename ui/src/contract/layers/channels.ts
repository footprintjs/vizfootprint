import { scaleKindOf, type ResolvedChannel } from 'vizfootprint/def';
import type { MarkDraw } from '../markDraw.js';
import { sharedOn, type SharedChannel } from '../sharedChannel.js';
import type { FramedLayer } from './framed.js';
import { bandOrder, epochOf } from '../../primitives/scales.js';

/** The three kinds a shared channel folds as. */
type ScaleOfColumn = ReturnType<typeof scaleKindOf>;

/**
 * WHAT A SHARED CHANNEL'S COLUMN IS: a number, a date or a category
 * (`scaleKindOf`, `vizfootprint/def`, its one owner): the fold's `scale` where
 * a span was folded, and the entry's `scaleKind` where the channel was
 * declared but had no span to fold (`UnfoldedDomain`). Every question about
 * the COLUMN asks it (is this x a band? which words name its type?), so a
 * declared axis with no readable cell is still the axis its column makes it.
 * A question about the SPAN asks {@link spanOf}.
 */
export const kindOf = scaleKindOf;

/**
 * What this layer binds to x — the column, and the scale the frame folded it as
 * (`undefined` where it folded none: independent, or not shared) — or nothing
 * where the layer binds no x at all. The `layerDomain` law, read the other way
 * round: a scale folded over somebody else's column says nothing about an axis
 * this layer never declared.
 */
export function xBinding(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): { readonly column: string; readonly scale: SharedChannel['scale'] | undefined } | undefined {
  const channel = f.facts.channels.x;
  const column = f.layer.encodings[channel];
  if (column === undefined) return undefined;
  const resolved = frame?.[channel];
  return { column, scale: resolved !== undefined && resolved.mode === 'shared' ? kindOf(resolved) : undefined };
}

/**
 * IS THIS LAYER'S x A BAND? Band versus run is a property of the x COLUMN, not
 * of the mark — except for the marks that decide it by themselves: a bar and a
 * box plot make slots of whatever they are given, and a histogram's bins sit
 * on a number (`LayerFacts.x`). A line and a point take it from the column they
 * bind to x: categorical means a band, a number or a date means a run. The
 * column's kind is the FOLD's answer (`frameScaleOf` in `src/encoding/frame.ts`
 * is the one owner of "a string or a boolean folds as categorical"; the frame
 * carries it as `ResolvedChannel.scale`), so this never re-derives a type from
 * the rows.
 */
export function bandX(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): boolean {
  if (f.facts.x === 'band') return true;
  if (f.facts.x !== 'column') return false;
  return xBinding(f, frame)?.scale === 'categorical';
}

/** The words for a folded scale's column type, as the fold's `frameScaleOf` reads them back. */
export const SCALE_TYPE_WORDS: Readonly<Record<ScaleOfColumn, string>> = Object.freeze({
  quantitative: 'a number',
  temporal: 'a date',
  categorical: 'a category',
});

/** Why this layer's x is a run, naming the column and its type — or the fact that the frame folded nothing for it. */
export function runXWords(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): string {
  if (typeof f.facts.x === 'object') return f.facts.x.run;
  const x = xBinding(f, frame);
  if (x === undefined) return 'it binds no column to x';
  return x.scale === undefined ? `column "${x.column}" was not folded on this frame` : `column "${x.column}" is ${SCALE_TYPE_WORDS[x.scale]}`;
}

/** The two axes a frame has, in reading order — spelled once for the walks that ask about both. */
export const AXES: readonly ('x' | 'y')[] = Object.freeze(['x', 'y']);

/**
 * The CHANNELS a stack's axis is bound on, in declaration order, first-seen: one
 * name when every mark agrees (`x`, or `y`), and TWO on x when a bar — whose x
 * is its `category` channel — stands with a mark whose x is `x`. The def shares
 * CHANNELS, and an axis is where the marks' channels MEET: `LayerFacts.channels` is
 * what knows a bar's `category` is its x, so this is the one place that can say
 * two names are one axis.
 */
export function axisChannels(framed: readonly FramedLayer[], axis: 'x' | 'y'): readonly string[] {
  return [...new Set(framed.map((f) => f.facts.channels[axis]))];
}

/**
 * THE ONE DOOR to a stack's shared axis: the channels it is bound on and the
 * resolution the host folded for them — or nothing where it was not shared.
 *
 * ONE name: that channel's resolution, as it always was. TWO names (a bar's
 * `category` beside a line's `x`): one band, when BOTH were folded as
 * categories — the two lists become one order the way `fullBandOrder` already
 * folds every layer's own rows in, first name first, the second's categories
 * appended (`bandOrder`), so a bar's "Formal" and the line's "Formal" are one
 * slot. Anything else under two names — one not folded, one a number — is not
 * one axis, and the stack gets the refusal that says so.
 */
export function sharedAxis(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, axis: 'x' | 'y'): { readonly channels: readonly string[]; readonly resolved: SharedChannel } | undefined {
  const channels = axisChannels(framed, axis);
  const resolved = channels.map((channel) => sharedOn(frame, channel));
  const first = resolved[0];
  if (first === undefined) return undefined;
  if (channels.length === 1) return { channels, resolved: first };
  const bands = resolved.map((r) => bandsOf(r));
  if (bands.some((b) => b === undefined)) return undefined; // two names are one axis only as one band
  const domain = bands.slice(1).reduce<readonly string[]>((union, b) => bandOrder(union, b!), bands[0]!);
  return { channels, resolved: { ...first, scale: 'categorical', domain } };
}

/**
 * One shared channel as a SPAN a chart can scale by: its numbers, or a temporal
 * pair converted to the epoch milliseconds every chart positions dates on
 * (`epochOf`, the same function the charts use on their own rows). A category
 * list is not a span, and a date the parser cannot read is no axis at all.
 *
 * (`quantitativeDomain` above answers a different question — whether a channel
 * is a px-per-unit SUBSTRATE, which a date can never be.)
 */
export function spanOf(channel: SharedChannel | undefined): readonly [number, number] | undefined {
  if (channel === undefined) return undefined;
  // WHAT THE QUANTITY CAN BE WINS OVER WHAT THESE ROWS REACH (law 14,
  // `ChannelResolution.bounds`): a torsion angle is −180…180 by definition, and an axis folded from the
  // residues that happen to be in the table draws one at 107° hard against the right edge, where it reads
  // as the edge of torsion space. The fold carries BOTH (`ResolvedChannel.bounds` beside `domain`), so
  // nothing is lost by preferring one here — and only on a QUANTITATIVE axis, because bounds are numbers
  // and the def door refuses them on a channel bound to anything else.
  // A DECLARED AXIS WITH NO SPAN TO FOLD (`UnfoldedDomain`) has only what was declared: its bounds, where
  // its column is a number (bounds on a date or a category axis are refused before any span is asked
  // for, `numberSettingRefusal`), or nothing, and then the mark draws on its own extent. No span is
  // invented for it.
  if (channel.scale === undefined) return channel.scaleKind === 'quantitative' ? channel.bounds : undefined;
  if (channel.scale === 'quantitative') return channel.bounds ?? channel.domain;
  if (channel.scale === 'categorical') return undefined;
  const lo = epochOf(channel.domain[0]);
  const hi = epochOf(channel.domain[1]);
  return lo === null || hi === null ? undefined : [lo, hi];
}

/** One shared channel as a BAND ORDER, when the frame folded it as categories. */
export function bandsOf(channel: SharedChannel | undefined): readonly string[] | undefined {
  return channel !== undefined && channel.scale === 'categorical' ? channel.domain : undefined;
}

/**
 * ONE GUIDE, OR ONE PER LAYER. Merged only while every channel the frame folded
 * asks for a merged guide: a chart draws BOTH its axes or neither (`axes` is one
 * prop), so a single `guide: 'per-layer'` channel gives every layer its own
 * pair. A frame that folded nothing has nothing merged to draw, and each layer
 * draws its own on its own extents — the honest `independent` picture.
 */
export function frameGuide(frame: Readonly<Record<string, ResolvedChannel>> | undefined): 'merged' | 'per-layer' {
  const channels = Object.values(frame ?? {});
  return channels.length > 0 && channels.every((channel) => channel.guide === 'merged') ? 'merged' : 'per-layer';
}

/**
 * THE FOLD AS ONE LAYER IS HANDED IT (`MarkDraw.frame`): the channels this
 * layer binds and no other — the `layerDomain` law again, so a scale folded
 * over somebody else's column says nothing about an axis this layer never
 * declared. A line asks it whether its x is a band.
 */
export function boundFold(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): Pick<MarkDraw, 'frame'> {
  return frame === undefined ? {} : { frame: Object.fromEntries(Object.entries(frame).filter(([channel]) => f.layer.encodings[channel] !== undefined)) };
}
