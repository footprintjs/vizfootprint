import type { ResolvedChannel } from 'vizfootprint/def';
import { cellOf } from '../rowValues.js';
import { sharedOn, type SharedChannel } from '../sharedChannel.js';
import { GROUP_CHANNEL, groupFieldOf, groupOrder } from '../../charts/groups/groups.js';
import type { FramedLayer } from './framed.js';
import type { ChartDomain, ScaleKind } from '../../primitives/scales.js';
import { sharedYSpan } from './counts.js';
import { axisChannels, sharedAxis, spanOf, bandsOf } from './channels.js';

/**
 * THE FRAME'S OWN SCALES — the numbers its MERGED GUIDE is drawn from, taken
 * off the channels its layers' axes are bound on. The guide is the frame's
 * claim about the whole stack, so it reads the frame's fold; what each LAYER
 * is scaled by is narrower ({@link layerDomain}), and the two come from the
 * same `RenderState.frame` PLUS the same `categories` union ({@link fullBandOrder}),
 * so a tick can never disagree with a mark.
 */
export function frameChartDomain(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, categories: readonly string[] | undefined): ChartDomain {
  const on = (axis: 'x' | 'y'): SharedChannel | undefined => sharedAxis(framed, frame, axis)?.resolved;
  const x = spanOf(on('x'));
  // the raw fold: the guide widens it by the count's rule itself (`VizFrame.tsx · drawnSpan`). For the
  // layers that bind this y that is the span `sharedYSpan` hands them (a count that binds no y beside
  // them is refused, `countOffAxisRefusal`)
  const rawY = spanOf(on('y'));
  const y = frame?.y?.target === undefined ? rawY : sharedYSpan(framed, frame, rawY);
  const onAxis = (axis: 'x' | 'y'): readonly string[] => axisChannels(framed, axis);
  return { ...(frame?.y?.target === undefined ? {} : { yTarget: frame.y.target }), ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }), ...(categories === undefined ? {} : { categories }), ...transformAsk(frame, onAxis), ...zeroGuideAsk(frame, onAxis) };
}

/**
 * THE ZERO GUIDE ONE AXIS WAS ASKED FOR (law 12), as a `ChartDomain` fragment —
 * read off `RenderState.frame` and PASSED THROUGH, never decided here. Whether
 * zero is actually on the axis is the CHART's answer, against the domain it
 * drew on (`zeroGuideFor`, `../../primitives/zeroGuide.ts`, its one owner); a door
 * that decided it here would be a second owner holding the wrong numbers, since
 * a layer handed no span draws its own extent.
 *
 * It rides on BOTH modes, because an independent channel's per-layer scale is
 * an axis too, and the whole key is ABSENT unless something asked — so a frame
 * that declares none hands out the object it always did.
 */
function zeroGuideAsk(frame: Readonly<Record<string, ResolvedChannel>> | undefined, channelsOf: (axis: 'x' | 'y') => readonly string[]): Pick<ChartDomain, 'zeroGuide'> {
  const asked = (axis: 'x' | 'y'): boolean => channelsOf(axis).some((channel) => frame?.[channel]?.zeroGuide === true);
  const zeroGuide = { ...(asked('x') ? { x: true } : {}), ...(asked('y') ? { y: true } : {}) };
  return Object.keys(zeroGuide).length === 0 ? {} : { zeroGuide };
}

/**
 * WHICH CURVE EACH AXIS IS DRAWN ON (protocol 1.6) — read off `RenderState.frame`
 * and PASSED THROUGH, the twin of {@link zeroGuideAsk} and for the same reason:
 * the curve is the axis's own nature, declared once
 * (`ChannelResolution.transform`) and never folded, so there is nothing for this
 * door to decide.
 *
 * WHY IT EXISTS, recorded because its absence was a defect: the frame handed
 * every mark a span and no curve, so a def declaring a LOGARITHMIC channel got
 * a LINEAR axis through the generic frame renderer — a drawn lie, and the one
 * kind of picture change that is a fix rather than a regression. `VizFrame` was
 * already reading `domain.transform` for its merged guide (`curveOf`); nothing
 * was filling it.
 *
 * It rides on BOTH modes (an independent channel's per-layer scale is an axis
 * too) and the whole key is ABSENT unless something declared one, so a frame
 * that declares none hands out the object it always did. An axis bound on
 * SEVERAL channels takes the first curve declared among them, in
 * {@link axisChannels} order — one resolution per channel is the library's law,
 * so two answers for one axis cannot be declared through the def door.
 */
function transformAsk(frame: Readonly<Record<string, ResolvedChannel>> | undefined, channelsOf: (axis: 'x' | 'y') => readonly string[]): Pick<ChartDomain, 'transform'> {
  const curve = (axis: 'x' | 'y'): ScaleKind | undefined => channelsOf(axis).map((channel) => frame?.[channel]?.transform).find((kind) => kind !== undefined);
  const [x, y] = [curve('x'), curve('y')];
  const transform = { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) };
  return Object.keys(transform).length === 0 ? {} : { transform };
}

/**
 * The frame's scales AS ONE LAYER RECEIVES THEM — and only for the channels
 * THAT layer binds. The frame never puts a number on an axis a layer never
 * declared: a bar that binds no y keeps its own count ceiling, because a value
 * span folded over somebody else's column is not this bar's height. `categories`
 * is the SAME union {@link frameChartDomain} drew its ticks from ({@link fullBandOrder}) —
 * never this layer's own narrower fold — so this layer's band count can never
 * outrun the guide's tick count.
 */
export function layerDomain(f: FramedLayer, framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, categories: readonly string[] | undefined, frameDraws: Readonly<Record<'x' | 'y', boolean>>): ChartDomain {
  const channels = f.facts.channels;
  const bound = (channel: string): SharedChannel | undefined => {
    if (f.layer.encodings[channel] === undefined) return undefined; // this layer never declared that axis
    const resolved = frame?.[channel];
    return resolved !== undefined && resolved.mode === 'shared' ? resolved : undefined;
  };
  const x = spanOf(bound(channels.x));
  // the span every reader of this y draws on: the count's, where a count reads it (`sharedYSpan`)
  const y = sharedYSpan(framed, frame, spanOf(bound(channels.y)));
  const boundCategories = bound(channels.x) === undefined ? undefined : categories;
  // the groups' one order, for a layer bound on `group` only (`groupDomain`)
  const groups = groupFieldOf(f.layer.encodings) === undefined ? undefined : groupDomain(framed, frame);
  // WHICH PAIR IS A DECLARATION (`ChartDomain.declared`): the one read off `bounds`. Only this door knows;
  // a chart told nothing says only that a mark stands outside the span it was given, and blames nobody
  const declares = (span: readonly [number, number] | undefined, channel: SharedChannel | undefined): boolean => span !== undefined && channel?.bounds !== undefined;
  const [declaredX, declaredY] = [declares(x, bound(channels.x)), declares(y, bound(channels.y))];
  const declared = declaredX || declaredY ? { declared: { ...(declaredX ? { x: true } : {}), ...(declaredY ? { y: true } : {}) } } : {};
  // the curve reaches a layer for the channels it BINDS — the same law as the spans above, and on both
  // modes, because an independent channel's per-layer scale is an axis too and still has to be the one the
  // def asked for
  const onBound = (axis: 'x' | 'y'): readonly string[] => (f.layer.encodings[channels[axis]] === undefined ? [] : [channels[axis]]);
  // WHO IS ASKED FOR THE ZERO GUIDE, and this is the ONE place it is decided. The guide is an axis's own
  // furniture, so it belongs to whoever draws that axis: where the frame draws the merged one it draws the
  // zero line for the stack too (`frameZeroes`, `../charts/VizFrame.tsx`), and asking the layers as well
  // would stack N identical lines — and N copies of the refusal sentence — on one pixel.
  //
  // WHY HERE AND NOT IN THE CHART'S `axes` FLAG, which is what used to carry it: `axes: false` is a
  // DENSITY decision at the chart's door (no room for tick labels) as often as it is "the frame draws
  // this one", and a chart cannot tell those apart. This door can: it is the one that decided which axes
  // the frame draws. So the chart now draws the guide it was asked for whatever `axes` says, and the ask
  // stops here for an axis that is not this layer's to draw.
  const zero = zeroGuideAsk(frame, (axis) => (frameDraws[axis] ? [] : onBound(axis)));
  return { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }), ...declared, ...(boundCategories === undefined ? {} : { categories: boundCategories }), ...(groups === undefined ? {} : { groups }), ...transformAsk(frame, onBound), ...zero };
}

/**
 * THE GROUPS' ONE ORDER ON THIS FRAME (`ChartDomain.groups`): the frame's fold of
 * the `group` channel — a list whatever the column's type, over the table its
 * basis names (unfiltered by default) — then every group the grouped layers hold
 * that it does not name, sorted (`groupOrder`, the one owner). One list for
 * every grouped layer, so one group is one sub-slot and one hue on every layer
 * and under every filter. With no fold (a host that passed no frame) the
 * layers' own groups, sorted: they agree across layers and row orders, but a
 * group filtered away gives up its place.
 */
export function groupDomain(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): readonly string[] {
  const cells = framed.flatMap((f) => {
    const field = groupFieldOf(f.layer.encodings);
    return field === undefined ? [] : f.layer.rows.map((r) => cellOf(r, field));
  });
  return groupOrder(bandsOf(sharedOn(frame, GROUP_CHANNEL)), cells);
}
