import type { VizScatterProps, ScatterDatum } from './types.js';
import { useViewRoom } from '../refusal/viewRoom.js';
import { useFrameYFormat, withYTarget } from '../../primitives/yTarget.js';
import { boundField } from '../binding.js';
import { axisTitleOf } from '../axisTitle.js';
import { useBrightPredicate } from '../../primitives/useSelection.js';
import { useCallback, useMemo } from 'react';
import { placeable, padOnSide, roomyExtent, domainOr, declaredOn, type OutsideAsk, scaleFor } from '../../primitives/scales.js';
import { missingPosition } from '../positions/missing.js';
import { POINT_PAD as PAD } from '../chartPads.js';
import { windowSpan, zoomable, useWindowGestures } from '../window/index.js';
import { zeroGuideRefusals } from '../../primitives/zeroGuide.js';
import { useDrawEnd } from '../markLayers/index.js';
import { undrawnWords } from '../../contract/marks/words.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { noteRoom } from '../frameWarnings/MarginNotes.js';
import { legendLimit, countGroups, sharedColours, entryRoom, moreName, layoutLegend, LEGEND_ROW } from '../legend/index.js';
import { selectedElsewhere } from '../../contract/selection.js';
import { slotName } from '../../primitives/slotValues.js';

export function useScatterScales(props: VizScatterProps) {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'scatter',
    data,
    colorOf,
    selection,
    regression,
    columns = [],
    fits,
    encoding = {},
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 520,
    height = 340,
  } = props;
  // ONE binding per channel — the session's when it named one, this chart's own
  // field prop otherwise; label, accessible name, tooltip and emit all use these.
  const xField = boundField(encoding, 'x', props.xField ?? 'x');
  const yField = boundField(encoding, 'y', props.yField ?? 'y');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const xTitle = axisTitleOf(xField, columns, props.xLabel, props.fieldLabels);
  const yTitle = axisTitleOf(yField, columns, props.yLabel, props.fieldLabels, props.measurement?.unit);
  const xLabel = xTitle.text;
  const yLabel = yTitle.text;

  // the self-excluded crossfilter fold — recomputed only when the selection changes
  const keep = useBrightPredicate(selection);

  // which curve each axis is drawn on — `scaleFor` is the ONE owner of the answer (../primitives/scales.ts)
  const xKind = props.domain?.transform?.x;
  const yKind = props.domain?.transform?.y;
  // A VALUE THE TRANSFORM CANNOT PLACE HAS NO POSITION, so it is left out of the picture AND out of
  // the extent the axis is folded from (a 0 in a logarithmic column must not drag the low bound to a
  // value the axis cannot label) — and it is COUNTED, never silently dropped, the same law the
  // library's fold keeps with `ResolvedDomain.excluded`.
  // GUARDED ON A LOGARITHM and not on the key's presence: `'linear'` is the axis every chart already
  // drew (`ChartDomain.transform`'s own law), so a def that declares it out loud must filter nothing —
  // and the sentence this count is said in names a logarithm, so nothing else may be counted into it.
  const curved = xKind === 'log' || yKind === 'log';
  // EVERYTHING BELOW THAT WALKS THE DATA IS KEPT PER DATA (`useMemo`): a hover or a selection change
  // re-renders this chart, and a walk of a million points on each would be the redraw the layers exist to avoid.
  // WHAT THIS CHART PAINTS: a point each of whose coordinates its axis can place (`placeable`, the one rule).
  // Under a logarithm the rest leave `drawable`; on a linear axis a non-finite coordinate stays in it and paints
  // nothing, so whatever counts what is drawn (the legend) asks this same rule rather than a second check.
  const paints = useCallback((d: ScatterDatum): boolean => placeable(xKind, d.x) && placeable(yKind, d.y), [xKind, yKind]);
  const drawable = useMemo(() => (curved ? data.filter(paints) : data), [data, curved, paints]);
  // WHAT IT LEAVES UNPAINTED, counted apart in the doors' order: a coordinate with no value (`null` /
  // `undefined`), one that is not a finite number, and (under a logarithm) a finite one at or below zero —
  // only the last is what `excludedNote` says, so a missing cell is never said as a value a logarithm refused
  const unpaintedCounts = useMemo(() => {
    const counts = { noValue: 0, notANumber: 0, refused: 0 };
    for (const d of data) {
      if (paints(d)) continue;
      if (missingPosition(d.x) || missingPosition(d.y)) counts.noValue++;
      else if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) counts.notANumber++;
      else counts.refused++;
    }
    return counts;
  }, [data, paints]);
  const excluded = unpaintedCounts.refused;
  // THE POINTS IT PAINTS, counted once per data: with none, no axis is ticked over a span the chart made up
  // (`ticksOn`), and the chart says why it is empty (`nothingDrawn`). On a linear axis a point with a
  // coordinate that is not a finite number stays in `drawable` and paints nothing, so it is counted here.
  const painted = useMemo(() => drawable.reduce((n, d) => n + (paints(d) ? 1 : 0), 0), [drawable, paints]);
  // the frame's domain when a frame gave one, this chart's own extent otherwise (../primitives/scales.ts)
  // the chart's own room at each end is a SHARE of the data's span (`roomyExtent`), which a LOGARITHMIC
  // axis takes none of; that helper is also log-aware about an empty `drawable`
  // THE MARGIN THIS INSTANCE DRAWS INSIDE: `PAD` with its y-axis room on the side the axis stands
  // on (`padOnSide`, the one owner of that swap). With no side asked it IS `PAD`, so nothing moves.
  const sided = padOnSide(PAD, props.axisSide);
  // …and it is the span of the points it PAINTS: a row it does not draw (a missing or NaN coordinate) sizes no
  // axis, so a null is never read as 0 and an undrawn row never stretches the ticks
  const paintedRows = useMemo(() => (painted === drawable.length ? drawable : drawable.filter(paints)), [drawable, paints, painted]);
  const ownX = useMemo(() => roomyExtent(paintedRows, (d) => d.x, xKind), [paintedRows, xKind]);
  const ownY = useMemo(() => roomyExtent(paintedRows, (d) => d.y, yKind), [paintedRows, yKind]);
  // THE WINDOW, when one is given and this axis can draw it (`./window`): it replaces the span the axis is drawn on
  const recordedX = windowSpan(props.window?.x, 'numbers', xKind);
  const recordedY = windowSpan(props.window?.y, 'numbers', yKind);
  // the whole range each axis draws with no window: what a person's zoom is kept inside
  const wholeX = domainOr(props.domain?.x, ownX, xKind);
  const wholeY = domainOr(props.domain?.y, withYTarget(ownY, props.domain?.yTarget, yKind), yKind);
  // A PERSON'S ZOOM (`./window`, "Gestures"): drawn while the gesture runs, recorded once when it ends
  const zoomed = [...zoomable('x', xKind, wholeX, recordedX), ...zoomable('y', yKind, wholeY, recordedY)];
  const gestures = useWindowGestures({ channels: zoomed, windowed: props.window?.x !== undefined || props.window?.y !== undefined, onWindow: props.onWindow });
  const windowX = gestures.span('x', recordedX);
  const windowY = gestures.span('y', recordedY);
  const [xlo, xhi] = windowX ?? wholeX;
  const [ylo, yhi] = windowY ?? wholeY;
  // THE NOTES THIS CHART MAY DRAW ITSELF, decided before its plot is laid out — by the data and the spans
  // it was given, never by a pixel — so the top margin can make room for them on the first render.
  // A zero guide asked for and refused (`zeroGuideRefusals`, the one owner of its words; the guide itself
  // is placed below, once the scale exists — see "ZERO IS A PLACE ON THE AXIS")
  const zeroAsks = {
    x: { channel: 'x', asked: props.domain?.zeroGuide?.x, domain: [xlo, xhi] as const, ...(xKind === undefined ? {} : { transform: xKind }) },
    y: { channel: 'y', asked: props.domain?.zeroGuide?.y, domain: [ylo, yhi] as const, ...(yKind === undefined ? {} : { transform: yKind }) },
  };
  const zeroNotes = zeroGuideRefusals(zeroAsks.x, zeroAsks.y);
  // …and the words for a value outside the span its axis was given: the sentence about declared bounds where the
  // chart was told they are declared (`declaredOn`), the one that blames nobody otherwise (`outsideNotes`, the one owner)
  // — counted off the marks this chart DREW, so a cell a logarithm already excluded is not said twice
  // (the asks are kept while the data and the spans they are judged against are the same, so the count of
  // what stands outside is taken once per data and not on every hover — `useMarkWarnings` keeps it per ask)
  const [givenX0, givenX1] = props.domain?.x ?? [];
  const [givenY0, givenY1] = props.domain?.y ?? [];
  const declaredX = declaredOn(props.domain, 'x');
  const declaredY = declaredOn(props.domain, 'y');
  const outsideAxes = useMemo((): OutsideAsk[] => [
    { channel: 'x', given: givenX0 === undefined || givenX1 === undefined ? undefined : [givenX0, givenX1], values: paintedRows.map((d) => d.x), ...(xKind === undefined ? {} : { kind: xKind }), ...(declaredX ? {} : { undeclared: true as const }) },
    { channel: 'y', given: givenY0 === undefined || givenY1 === undefined ? undefined : [givenY0, givenY1], values: paintedRows.map((d) => d.y), ...(yKind === undefined ? {} : { kind: yKind }), ...(declaredY ? {} : { undeclared: true as const }) },
  ], [paintedRows, givenX0, givenX1, givenY0, givenY1, xKind, yKind, declaredX, declaredY]);
  // a draw of this chart that stopped short says so with its other notes, and takes its line like them (`./markLayers`)
  const drawEnd = useDrawEnd();
  // the rows whose coordinate has no value or is not a number: ONE sentence, the doors' own, with one noun
  // ("rows"), said in the name whether or not a point is drawn
  const rowWords = undrawnWords({ filtered: 0, noValue: unpaintedCounts.noValue, notANumber: unpaintedCounts.notANumber, outside: 0 }, { takes: 'number' });
  const notes = { excluded, ...(rowWords === undefined ? {} : { undrawn: rowWords }), zero: zeroNotes, draw: drawEnd.words === undefined ? [] : [drawEnd.words] };
  const { excluded: unheld, undrawn: rowsUndrawn, zero, outside, hasOutside, draw: stopped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notes);
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`)
  const room = noteRoom(groups);
  // THE LEGEND (`./legend`, the band the line's key is drawn with too): each colour group, its points, and under a selection made
  // elsewhere the part of them it keeps. Counted off the points this chart PAINTS (`paints`), once per data and
  // selection: a point with no source row cannot be judged, so its group's part is not known (`? of m`).
  const colorField = encoding['color'] ?? props.colorField;
  const limit = legendLimit(props.legendLimit);
  // a part is said only while a selection made ELSEWHERE reaches this chart: its own clause dims nothing
  const live = useMemo(() => selectedElsewhere(selection), [selection]);
  // each point's group, read ONCE per data: the colours, the counts and the press all read this list. Where any
  // point has a group, a point with none is in a group of its own, named as a bar names a missing cell
  // (`slotName`: "undefined", "null"), coloured, counted and pressed as one
  const groupOf = useMemo((): readonly (string | undefined)[] => {
    const read = drawable.map((d) => d.category);
    return read.every((group) => group === undefined) ? read : read.map((group, at) => group ?? slotName(drawable[at]!.categoryValue));
  }, [drawable]);
  const counts = useMemo(() => countGroups(
    groupOf.flatMap((group, at) => {
      const d = drawable[at]!;
      if (group === undefined || !paints(d)) return [];
      const row = d.row;
      return [{ group, kept: !live || keep === null || row === undefined ? undefined : keep(row) }];
    }),
    live, limit), [groupOf, drawable, paints, keep, live, limit]);
  const legendOn = counts.groups.length > 0 && (props.legend ?? ((props.axes ?? true) === true && counts.groups.length >= 2));
  // a group's swatch is the fill its points wear (`fillOf` below asks the same `colorOf`), the scale's ink when unsplit
  const inkOf = (group: string): string => (colorOf ? colorOf(group) : props.scaleHue ?? 'var(--vzf-brand)');
  // a colour two groups share is said, not hidden — drawn under the entries and said in the chart's name
  const sharedInk = legendOn ? sharedColours(counts.groups.map((g) => g.group), inkOf, counts.shown.length) : [];
  // the rows are laid out by each entry's LONGEST count (`entryRoom`), so a selection arriving moves no plot
  const roomTexts = [...counts.shown.map((g) => entryRoom(g.group, g.total)), ...(counts.more === undefined ? [] : [entryRoom(moreName(counts.more), counts.more.total)])];
  const legendAt = (w: number): ReturnType<typeof layoutLegend> => layoutLegend(legendOn ? roomTexts : [], w - sided.l - sided.r);
  const legendRoomAt = (w: number): number => (legendOn ? legendAt(w).height + sharedInk.length * LEGEND_ROW : 0);
  const legendLayout = legendAt(width);
  const legendTop = sided.t + room;
  const legendRoom = legendRoomAt(width);
  const pad = room === 0 && legendRoom === 0 ? sided : { ...sided, t: sided.t + room + legendRoom };
  // Axes, dots, captions and nearby picks share the same projection.
  const [left, right, top, bottom] = [pad.l, width - pad.r, pad.t, height - pad.b];
  const x = useMemo(() => scaleFor(xKind)(xlo, xhi, left, right), [xKind, xlo, xhi, left, right]);
  const y = useMemo(() => scaleFor(yKind)(ylo, yhi, bottom, top), [yKind, ylo, yhi, bottom, top]);
  const axes = props.axes ?? true;
  // WHICH AXES THIS CHART DRAWS: both (`true`), neither (`false` — the frame's merged guide), or its y
  // alone (`'y'` — its own scale on a frame whose x is drawn once by the frame). Two flags, so the
  // x-side markup below reads one word and the y-side another.
  const drawX = axes === true;
  const drawY = axes !== false;
  // WHERE THE Y AXIS STANDS: the plot edge on its side. `Axis` reads away from the plot on either side
  // and wears the hue its scale was handed (`scaleHue`), or nothing at all when no hue was handed.
  const yAxisX = props.axisSide === 'right' ? width - pad.r : pad.l;
  // what an UNSPLIT mark is filled with: the hue its scale was handed, the brand where there is none
  // (a chart coloured by category keeps `colorOf`'s answer — identity is never colour-alone)
  const markInk = props.scaleHue ?? 'var(--vzf-brand)';
  return {
    xField, yField, selection, x, xKind, xLabel, y, yKind, yLabel, columns, onEmit, xlo, xhi,
    width, frameFormat, ylo, yhi, pad, height, gestures, onReencodeRequest, painted, windowX,
    windowY, zeroAsks, drawable, groupOf, colorOf, keep, viewId, colorField, data, paints, left,
    right, top, bottom, markInk, linesAt, notes, sided, legendRoomAt, drawX, drawY, view, drawEnd,
    legendOn, counts, inkOf, legendLayout, legendTop, hasOutside, onReencode, report, recordedX,
    recordedY, unheld, rowsUndrawn, zero, outside, stopped, sharedInk, yAxisX, regression, xTitle,
    yTitle, groups, zoomed, fits, encoding,
  } as const;
}
