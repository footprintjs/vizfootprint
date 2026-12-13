import { intervalGestureRefusal, zeroGuideKindRefusal, boundsFitACount, countBoundsRefusal as countBoundsSentence, needsANumberRefusal, type ResolvedChannel } from 'vizfootprint/def';
import { sharedOn } from '../sharedChannel.js';
import type { FramedLayer } from './framed.js';
import { targetScaleRefusal } from '../yTarget.js';
import { kindOf, xBinding, SCALE_TYPE_WORDS, AXES } from './channels.js';
import { sharedYReaders } from './counts.js';

/**
 * WHAT ONE LAYER CANNOT BE, JUDGED BY ITSELF: the refusals that need no second
 * layer, in one list. A stack runs it over each of its layers and a view drawn
 * alone runs it over the one layer it is ({@link plainView}), so the two doors
 * cannot drift: a new per-layer refusal is added HERE and reaches both.
 *
 *   - a POINT ON A BAND: `VizScatter` places x on a run of numbers and draws no
 *     band in this version, so the picture would be drawn wrong;
 *   - a LOGARITHM ON A MAGNITUDE ({@link logExtentRefusal});
 *   - BOUNDS A COUNT CANNOT STAND ON ({@link countBoundsRefusal});
 *   - a LOGARITHM, BOUNDS OR `zero` ON AN AXIS THAT IS NOT A NUMBER AXIS
 *     ({@link numberSettingRefusal}), after the two above: a length or a
 *     count refuses its setting whatever the column, and says so first;
 *   - a ZERO LINE the mark does not draw ({@link zeroGuideRefusal});
 *   - a DRAG the x cannot carry ({@link intervalBrushRefusal}).
 *
 * `named` says what is being refused (a layer, or a view), and `apart` is the
 * way out only a layer has: a frame of its own. A view alone already has one.
 */
export function layerRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, targetY: ResolvedChannel | undefined, named: Subject, apart: string): string | null {
  for (const f of framed) {
    // a mark that draws no band, on an x its column makes one: its adapter's own words (a point's)
    const onBand = f.facts.refusals.onBand;
    const x = f.facts.x === 'column' ? xBinding(f, frame) : undefined;
    if (onBand !== undefined && x?.scale === 'categorical') return onBand(named(f), x.column, apart);
  }
  return targetScaleRefusal(targetY, framed.map((f) => ({ layer: f.layer, kind: f.kind, countY: f.facts.countY }))) ?? logExtentRefusal(framed, frame, named) ?? countBoundsRefusal(framed, frame, named) ?? numberSettingRefusal(framed, frame, named) ?? zeroGuideRefusal(framed, frame, named) ?? intervalBrushRefusal(framed, frame, named);
}

/**
 * A LOGARITHM, BOUNDS OR `zero` ON AN AXIS THAT IS NOT A NUMBER AXIS. All
 * three are statements about numbers. Where the axis is a band or a run of
 * dates, the charts read them as nothing: it was drawn as if none had been
 * declared, with no word.
 *
 * The definition door refuses them where the column's type is DECLARED, for
 * the column a mark binds at the start. It cannot where the type is not
 * declared (inline rows with no `columns`: what such a column holds is known
 * only from its cells), nor for a column a view is re-encoded onto later.
 * This is the second fence, on what the fold made of the cells.
 *
 * TWO REASONS AN AXIS IS NOT A NUMBER AXIS, and each has its own true words:
 *   - the MARK makes it a band: a bar's category and a box plot's x are bands
 *     whatever their column holds, so the only way out is to drop the setting;
 *   - the FOLD made it a category or a date. That is said of the axis, not of
 *     this layer's column: in a stack another layer's column may be what
 *     decided the fold. Binding the channel to a number is a way out too.
 *
 * `zero` is seen here because the fold echoes it exactly where it could not
 * apply it (`ResolvedChannel.zero`). NOT SEEN, two cases:
 *   - `zero` on a band mark's x whose column the fold made a NUMBER (a bar's
 *     category bound to a number column of undeclared type). The fold applies
 *     it to a span the band never reads and does not echo it, so it reaches
 *     no picture. A definition that declares the column's type is stopped at
 *     the door, which wants a discrete column there.
 *   - a logarithm on an INDEPENDENT channel over columns that are not numbers,
 *     which the fold gives no scale kind.
 */
function numberSettingRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject): string | null {
  for (const f of framed) {
    for (const axis of AXES) {
      const channel = f.facts.channels[axis];
      const column = f.layer.encodings[channel];
      const shared = sharedOn(frame, channel);
      if (column === undefined || shared === undefined) continue;
      const setting = shared.transform === 'log' ? 'transform "log"' : shared.bounds !== undefined ? 'bounds' : shared.zero !== undefined ? 'zero' : shared.target !== undefined ? 'target' : undefined;
      if (setting === undefined) continue;
      // a band by the mark's nature, whatever the column: nothing to bind instead
      if (axis === 'x' && f.facts.x === 'band') return `${setting} needs a number axis — ${named(f)} binds ${channel} to "${column}", and a ${f.kind}'s ${channel} is a band. Drop it.`;
      if (kindOf(shared) === 'quantitative') continue;
      return `${needsANumberRefusal(setting, named(f), channel, column, `on an axis the frame folded as ${SCALE_TYPE_WORDS[kindOf(shared)]}`)}. Drop it, or bind ${channel} to a number.`;
    }
  }
  return null;
}

/**
 * A LOGARITHMIC y UNDER A MARK WHOSE y IS A LENGTH: a bar, a box, a histogram
 * bin. The charts draw that y linearly whatever was asked, because on a
 * logarithmic axis a bar four times as long is not four times the value.
 * Without this the declared curve was dropped and the chart drew a linear axis
 * with no word.
 *
 * A mark whose y is a length carries its sentence (`LayerRefusals.logY`), each
 * with its owner in the definition door:
 *   - a BAR and a BOX: law 11c. The definition door refuses the declaration
 *     (`zeroAnchorsChannel`, its predicate); this is the second fence, for a
 *     frame folded by hand, in the door's own sentence (`logOnExtentRefusal`).
 *   - a HISTOGRAM: its bin axis (x) is a position and may be logarithmic; a
 *     histogram that binds y is binding its COUNT, which every chart draws as
 *     a length. One sentence, `histogramCountLogRefusal`, said by the
 *     definition door and here.
 */
function logExtentRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject): string | null {
  for (const f of framed) {
    const logY = f.facts.refusals.logY;
    if (logY !== undefined && f.layer.encodings['y'] !== undefined && frame?.['y']?.transform === 'log') return logY(named(f));
  }
  return null;
}

/**
 * BOUNDS A COUNT CANNOT STAND ON: a bar or a histogram that binds a shared y
 * whose declared bounds are not a count's span (they do not start at zero, or
 * end below one). The chart draws a count from zero whatever it is handed, so
 * the declared low end was dropped with no word. A declaration is drawn as
 * declared or refused. (Beside a line the same bounds are refused by
 * {@link countMixRefusal}, in its own sentence; this is the count by itself.)
 *
 * One predicate and one sentence, both from `vizfootprint/def`
 * (`boundsFitACount`, `countBoundsRefusal`): the definition door asks them
 * too, so a definition it passes is not refused here.
 */
function countBoundsRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject): string | null {
  const bounds = sharedOn(frame, 'y')?.bounds;
  const f = framed.find((one) => one.facts.countY && one.layer.encodings['y'] !== undefined);
  if (bounds === undefined || f === undefined || sharedYReaders(framed, frame).position !== undefined) return null;
  return boundsFitACount(bounds) ? null : countBoundsSentence(named(f), f.kind, bounds);
}

/**
 * LAW 13 AS THE FRAME REFUSES IT: a layer whose MARK declares it emits an
 * `interval` and draws no brush on the scale kind the frame folded for its x.
 * The sentence is the DEF DOOR's own (`intervalGestureRefusal`,
 * `vizfootprint/def`) and the predicate is the door's own too
 * (`drawsIntervalBrush`), so a def the door accepts is never a gesture the
 * renderer refuses — the law 9 and 12 arrangement, for the same reason it
 * exists there: `RenderState.frame` is a public shape a host may fold BY HAND,
 * skipping `validateFrame` entirely, and a gesture silently missing is worse
 * than one refused.
 *
 * AND THE FRAME IS THE ONE THAT KNOWS. The def door judges this only where the
 * DECLARATION settles the scale kind (a declared column type); here the fold
 * has already happened, so the scale kind is a FACT and not an inference.
 *
 * WHAT IT REFUSES IS A MARK THE STATE LEAVES MUTE — one whose declared
 * `interval` this x cannot carry and which declares no OTHER kind, so the
 * drag a reader is invited to make lands nothing at all. A LINE is the mark
 * that made law 13 necessary and it is never refused here: it declares the
 * `match` its band brush lands beside the `interval` its run brush does, and
 * is a complete picture on either x. So what this catches is a HISTOGRAM
 * whose bins were folded as CATEGORIES — `interval` and nothing else, over an
 * axis with no between. (A point on a band is refused two sentences earlier,
 * on stronger grounds: it draws no band at all.)
 */
function intervalBrushRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject = layerNamed): string | null {
  for (const f of framed) {
    const kinds = f.facts.emissionKinds;
    if (!kinds.includes('interval')) continue;
    const x = xBinding(f, frame);
    // no column bound to x, or a channel this frame folded nothing for: no scale kind, no evidence
    if (x?.scale === undefined) continue;
    if (f.facts.brushScales.includes(x.scale)) continue;
    // …and a mark with a SECOND kind still has a voice on this x — the line's band brush lands its match
    if (kinds.some((kind) => kind !== 'interval')) continue;
    return intervalGestureRefusal(named(f), f.kind, x.scale, x.column);
  }
  return null;
}

/**
 * LAW 12 AS THE FRAME REFUSES IT: a layer whose MARK draws no zero guide on the
 * channel one was asked for. The sentence is the DEF DOOR's own
 * (`zeroGuideKindRefusal`, `vizfootprint/def`) and the predicate is the door's
 * own too (`drawsZeroGuide`), so a def the door accepts is never a frame the
 * renderer refuses — the law 9 arrangement, for the same reason it exists
 * there: `RenderState.frame` is a public shape a host may fold BY HAND,
 * skipping `validateFrame` entirely, and a declaration silently dropped is
 * worse than one refused.
 *
 * Only a channel the layer BINDS is judged: a guide folded for somebody else's
 * column is no axis of this layer's (`layerDomain`'s law, read the other way
 * round). The key rides on BOTH modes, because an independent channel's
 * per-layer scale is an axis too.
 */
function zeroGuideRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject = layerNamed): string | null {
  for (const f of framed) {
    for (const axis of AXES) {
      const channel = f.facts.channels[axis];
      if (f.layer.encodings[channel] === undefined || frame?.[channel]?.zeroGuide !== true || f.facts.zeroGuideChannels.includes(channel)) continue;
      return zeroGuideKindRefusal(named(f), f.kind, channel);
    }
  }
  return null;
}

/** How a refusal names what it refuses: a layer of a stack, or a view drawn alone ({@link plainView}). */
type Subject = (f: FramedLayer) => string;
export const layerNamed: Subject = (f) => `layer "${f.layer.layerId}"`;
