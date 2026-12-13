import { axisTitleOf, type AxisTitle } from '../../charts/axisTitle.js';
import type { ResolvedChannel } from 'vizfootprint/def';
import { cellOf } from '../rowValues.js';
import type { FramedLayer } from './framed.js';
import type { ExtentAxis } from './extent.js';
import { valueAxis } from './placeable.js';
import { bandOrder } from '../../primitives/scales.js';
import { slotName } from '../../primitives/slotValues.js';
import type { FrameAxis } from '../../charts/VizFrame.js';
import { kindOf, bandX, AXES, axisChannels, sharedAxis, bandsOf } from './channels.js';

/**
 * THE FULL BAND ORDER a merged categorical x actually needs: the frame's own
 * fold, then every band layer's OWN categories not already in it, layer by
 * layer in declaration order — `bandOrder` applied progressively over the
 * whole stack, ONCE, before any chart sees a domain.
 *
 * WHY here, rather than leaving each chart's own `bandOrder` call to append
 * what its rows carry: a chart's band WIDTH is `plotWidth / bandCount`, so a
 * layer whose rows reach past the frame's fold would draw MORE bands, at a
 * NARROWER width, than the merged guide has ticks for — and every band, not
 * only the appended one, would drift off the axis it is meant to share (the
 * guide has no rows of its own to widen its ticks by; it only ever reads
 * `domain.categories`). Folding the union once and handing the SAME list to
 * the guide and to every layer turns each chart's own `bandOrder` call into a
 * no-op agreement instead of a second, narrower count.
 */
export function fullBandOrder(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): readonly string[] | undefined {
  const given = bandsOf(sharedAxis(framed, frame, 'x')?.resolved);
  if (given === undefined) return undefined; // nothing merged on x — no union to keep, each layer keeps its own order
  // every layer here is a BAND by construction (`bandX` — a band mark, or a line whose x column is
  // categorical): `stackRefusal`'s band-over-run check already refused any stack that mixed a run
  // in, before this function is ever called. The filter is the same predicate, so it cannot drift.
  return framed
    .filter((f) => bandX(f, frame))
    .reduce<readonly string[]>((union, f) => {
      const field = f.layer.encodings[f.facts.channels.x];
      return field === undefined ? union : bandOrder(union, f.layer.rows.map((r) => slotName(cellOf(r, field)))); // "this layer never declared that axis" — the same silence `layerDomain` keeps
    }, given);
}

/**
 * One axis of the merged guide, or nothing when that axis was not shared with a
 * MERGED guide — the frame draws only the axes that are its own. A shared y
 * whose guide is per-layer is the layers' to draw (each on its own edge of a
 * two-axis frame), so handing it to the frame too would draw one scale three
 * times.
 */
export function frameAxisOf(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, axis: 'x' | 'y', label: string | undefined): FrameAxis | undefined {
  const shared = sharedAxis(framed, frame, axis);
  if (shared === undefined || shared.resolved.guide !== 'merged') return undefined;
  // the caller's own words win, as on a chart mounted directly (`xLabel`), and are never cut
  const title = label === undefined ? channelTitle(framed, shared.channels) : { text: label, declared: false };
  const field = oneField(framed, shared.channels);
  return { scale: kindOf(shared.resolved), ...(title === undefined ? {} : { label: title.text, ...(title.declared ? { declared: true } : {}) }), ...(field === undefined ? {} : { field }) };
}

/** The one field every layer binding any of the axis's channels agrees on; none when they bind two, or none at all. */
function oneField(framed: readonly FramedLayer[], channels: readonly string[]): string | undefined {
  const fields = new Set(framed.flatMap((f) => channels.map((channel) => f.layer.encodings[channel])).filter((field): field is string => field !== undefined));
  return fields.size === 1 ? [...fields][0] : undefined;
}

/**
 * The title a merged axis carries: the one field every layer binding any of the axis's channels agrees on
 * (an axis of two fields has no single name), titled by the built-in charts' one owner (`axisTitleOf`) with
 * what each of those layers was handed for its own table (`RenderLayer.fieldLabels`, 2.3). Two layers whose
 * tables declare different words for that field have no single title either: the field's name stands.
 */
function channelTitle(framed: readonly FramedLayer[], channels: readonly string[]): AxisTitle | undefined {
  const field = oneField(framed, channels);
  if (field === undefined) return undefined;
  const titles = framed.filter((f) => channels.some((channel) => f.layer.encodings[channel] === field)).map((f) => axisTitleOf(field, f.layer.fieldLabels));
  return titles.every((t) => t.text === titles[0]!.text) ? titles[0]! : { text: field, declared: false };
}

/**
 * EACH AXIS AS LAW 4 READS IT (`./extent.ts` · `widenedFrame`): the
 * channels it is bound on, and the axis a value placed by its data value
 * stands on — the stack's shared resolution of it, the band's one order, and
 * a count's floor at zero (`countSpan`, which the frame draws a count's y
 * from) — judged by the one owner the notes layer draws by
 * (`./placeable.ts` · `valueAxis`).
 */
export function frameAxes(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, categories: readonly string[] | undefined): Readonly<Record<'x' | 'y', ExtentAxis>> {
  const shared = sharedAxes(framed, frame);
  const counts = framed.some((f) => f.facts.countY);
  return {
    x: { channels: axisChannels(framed, 'x'), on: valueAxis(shared.x, 'x', categories) },
    y: { channels: axisChannels(framed, 'y'), on: valueAxis(shared.y, 'y', categories, counts) },
  };
}

/** The stack's shared resolution of each axis, under the axis's own name — what the notes layer places on (`./axisPlacement.ts`). */
export function sharedAxes(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): Readonly<Record<string, ResolvedChannel>> {
  return Object.fromEntries(AXES.flatMap((axis) => {
    const shared = sharedAxis(framed, frame, axis);
    return shared === undefined ? [] : [[axis, shared.resolved]];
  }));
}
