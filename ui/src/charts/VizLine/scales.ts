import type { VizLineProps, DatedLinePoint } from './types.js';
import { useTextScale } from '../../theme/TextScale.js';
import { useViewRoom } from '../refusal/viewRoom.js';
import { useFrameYFormat, withYTarget } from '../../primitives/yTarget.js';
import { boundField } from '../binding.js';
import { axisTitleOf } from '../axisTitle.js';
import { numberText } from '../../primitives/amount.js';
import { instantDetail } from '../line/timeLabels.js';
import { useMemo } from 'react';
import { bandOf, xKindOf, slotRowOf, runPositionOf, runGeometry, bandGeometry, projectSeries } from '../line/geometry.js';
import { lineXMissing } from '../positions/line.js';
import { missingPosition } from '../positions/missing.js';
import { leftOutWords, NOTHING_LEFT_OUT } from '../observations/leftOut.js';
import type { RawLine } from '../observations/line.js';
import {
  epochOf, placeable, padOnSide, bandWidth, roomyExtent, domainOr, declaredOn,
  type OutsideAsk, dateOfEpoch, crowdedMarksNote, extentFor, scaleFor,
} from '../../primitives/scales.js';
import { lineCompat } from '../lineCompat.js';
import { LINE_PAD as PAD } from '../chartPads.js';
import { zeroGuideRefusals } from '../../primitives/zeroGuide.js';
import { useDrawEnd } from '../markLayers/index.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { dateOrderNote, lineDateOrder, dateOrderLayout } from '../../dateOrder/index.js';
import { legendNames } from '../lineLegend/series.js';
import { layoutLegend } from '../legend/index.js';
import { MIN_PLOT, namesMargin } from '../tickFit.js';
import { noteRoom } from '../frameWarnings/MarginNotes.js';
import { windowSpan, zoomable, canZoomDays, canZoomInstants, useWindowGestures } from '../window/index.js';

export function useLineScales(props: VizLineProps, raw?: RawLine) {
  const aggregate = raw?.aggregate;
  const textScale = useTextScale();
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'line',
    data,
    colorOf,
    columns = [],
    fits,
    encoding = {},
    dateFields,
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 520,
    height = 340,
  } = props;
  // ONE binding per channel — the session's when it named one, this chart's own
  // field prop otherwise; label, accessible name, tooltip and emit all use these.
  const dateField = boundField(encoding, 'x', props.dateField ?? 'date');
  // (a line that counts source rows measures no column, so it names none)
  const valueField = boundField(encoding, 'y', raw ? props.valueField : props.valueField ?? 'value');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const xTitle = axisTitleOf(dateField, columns, props.xLabel, props.fieldLabels);
  const yTitle = axisTitleOf(valueField ?? '', columns, props.yLabel, props.fieldLabels, props.measurement?.unit);
  const xLabel = xTitle.text;
  const yLabel = yTitle.text;
  const formatDate = props.formatDate ?? instantDetail;

  // WHICH X THIS CHART DRAWS — a band or a run — read off what it was handed (the frame's band order, or
  // points that carry a category) and never off a prop: the x column's type is a fact the definition and
  // the fold already carry, and a prop would be a second owner that could disagree with them.
  const givenBand = props.domain?.categories;
  const band = useMemo(() => bandOf(givenBand, data), [givenBand, data]);
  // …and WHICH x that makes this: a band, a run of numbers or a run of dates (`xKindOf`, the one owner
  // — every branch below reads this one answer and none of them re-derives it)
  const kind = useMemo(() => xKindOf(band, data), [band, data]);
  // WHAT THIS CHART'S SLOTS STAND FOR — its own rows as the one owner of that question reads them
  // (`slotRowOf` → `slotValues`/`slotPress`), folded once per data change and asked by BOTH band
  // gestures below, so a drag and a tap over one slot can never name two different values.
  const slotRows = useMemo(() => data.map(slotRowOf), [data]);
  const xDomain = props.xDomain;
  // the navigate window: keep only the points inside it — drawn extent follows the window, the data stays whole.
  // A TIME window, so a band (no between to window) keeps every point.
  // A DATE THIS AXIS CANNOT PLACE IS COUNTED AND SAID, never drawn as a guess: a dated point whose text names
  // no moment by the one reader of a date cell (`runPositionOf` → `epochOf`), such as `Jan 5 2020`. Counted
  // off every point the chart was given, window or not, so the picture never loses one quietly. A point whose
  // x cell is MISSING (`null` / `undefined`, handed beside its text as `cell`) is not a date it cannot read: it is
  // counted apart, in the doors' words, "no value to draw".
  // (source rows are counted as they are read: `../observations/line.ts`)
  const { undated, noValue } = useMemo(() => {
    if (raw) return { undated: raw.undated, noValue: 0 };
    const counts = { undated: 0, noValue: 0 };
    for (const p of data) {
      if (lineXMissing(p)) counts.noValue++;
      else if (band === undefined && kind === 'dates' && runPositionOf(p) === null) counts.undated++;
    }
    return counts;
  }, [data, band, kind, raw]);
  // …and a point whose x IS placed but whose VALUE is missing or not a finite number draws nothing either: counted
  // off every point given, as the x's are, and said in ONE sentence in the doors' words with one noun ("rows")
  const leftOut = useMemo(() => {
    if (raw) return raw.leftOut;
    const counts = { ...NOTHING_LEFT_OUT, noValue: 0, notANumber: 0 };
    for (const p of data) {
      if (lineXMissing(p) || (band === undefined && kind === 'dates' && runPositionOf(p) === null)) continue;
      if (missingPosition(p.value)) counts.noValue++;
      else if (!Number.isFinite(p.value)) counts.notANumber++;
    }
    return counts;
  }, [data, band, kind, raw]);
  const scoped = useMemo(() => {
    if (xDomain === undefined || band !== undefined) return data;
    // A BOUND IS READ IN THE AXIS'S OWN QUANTITY — an epoch on a run of dates, the number itself on a
    // run of numbers — and a bound this axis cannot read leaves that side OPEN, which is the date arm's
    // own law (an unparseable ISO string has always answered `null` here) rather than a guess.
    const bound = (b: string | number | null): number | null =>
      kind === 'numbers' ? (Number.isFinite(b) ? (b as number) : null) : b === null ? null : typeof b === 'number' ? b : epochOf(b);
    const lo = bound(xDomain[0]);
    const hi = bound(xDomain[1]);
    return data.filter((p) => {
      const at = runPositionOf(p);
      return lineXMissing(p) || (at !== null && (lo === null || at >= lo) && (hi === null || at <= hi));
    });
  }, [data, xDomain, band, kind]);
  const { series: everySeries, positions: everyPosition } = useMemo(() => (band === undefined ? runGeometry(scoped, aggregate) : bandGeometry(scoped, band, aggregate)), [scoped, band, aggregate]);
  // WHICH CURVE THE X AXIS IS DRAWN ON. Only a run of NUMBERS can take a logarithm: a date has none and
  // a band has no scale at all, so `transform.x` is read for numbers and ignored for the other two —
  // the same law ChartDomain keeps for a channel a chart has no quantitative scale for.
  const xKind = band === undefined && kind === 'numbers' ? props.domain?.transform?.x : undefined;
  // a point whose x the transform cannot place has NO position: it is left out of the picture AND out of
  // the extent, and counted with the means a logarithmic y cannot place (`excludedNote`, below).
  // Guarded on a logarithm, so a linear x filters nothing and keeps the arrays it was given.
  // (EVERYTHING HERE THAT WALKS THE DATA IS KEPT PER DATA, `useMemo`: a hover or a selection change
  // re-renders this chart, and a walk of a million points on each would be the redraw the layers exist to avoid)
  const positions = useMemo(() => (xKind === 'log' ? everyPosition.filter((p) => placeable(xKind, p.at)) : everyPosition), [everyPosition, xKind]);
  const compat = useMemo(() => lineCompat(dateFields ?? [dateField]), [dateFields, dateField]);

  // THE MARGIN THIS INSTANCE DRAWS INSIDE: `PAD` with its y-axis room on the side the axis stands
  // on (`padOnSide`, the one owner of that swap). With no side asked it IS `PAD`, so nothing moves.
  const sided = padOnSide(PAD, props.axisSide);
  // ON A BAND, x is the slot geometry every mark on a band shares (`bandWidth`/`bandCentre`, ../primitives/scales.ts):
  // a bar's slot and this line's point for one category are ONE x by construction. `at` is the slot index there.
  // Only the side margins bound it, so it is known before the top margin is.
  const slot = band === undefined ? 0 : bandWidth(sided.l, width - sided.r, band.length);
  // MARKS CLOSER TOGETHER THAN A POINTER CAN SEPARATE, said out loud. A tap reaches every slot however
  // narrow it is (`tapSlot` below), but WHICH slot a press lands in is the slot's own width: at 185
  // residues in a 940px pane that is under 5px, and a press a few pixels off lands on a NEIGHBOUR. So the
  // chart confesses it (`crowdedMarksNote`, ../primitives/scales.ts — the one owner of the words and of
  // the WCAG floor they name), in its accessible name and in the picture, in the same register it says a
  // value is not drawn. A RUN takes none: its x is a continuum with no slots to crowd, and its own gesture
  // is the interval brush — so a dated line is byte-identical to the chart before this packet (`notesAt`, below).
  // WHICH CURVE THE VALUE AXIS IS DRAWN ON (the x's is `xKind`, above).
  const yKind = props.domain?.transform?.y;
  const banded = band !== undefined;
  const { placed, contributors, excluded, overflow } = useMemo(
    () => projectSeries(everySeries, banded, xKind, yKind), [everySeries, banded, xKind, yKind]);
  const valueWords = leftOutWords({ ...leftOut, overflow },
    !!raw?.noSeries && `${numberText(raw.noSeries)} ${raw.noSeries === 1 ? 'row has' : 'rows have'} no series`) ?? '';
  const allMeans = useMemo(() => placed.flatMap((s) => s.points), [placed]);
  const painted = allMeans.length;
  // the chart's own room at each end is a share of the data's span (`roomyExtent`), which a LOGARITHMIC
  // axis takes none of; that helper is also log-aware about a chart with nothing placeable
  const ownY = useMemo(() => roomyExtent(allMeans, (p) => p.mean, yKind), [allMeans, yKind]);
  const [vlo, vhi] = domainOr(props.domain?.y, withYTarget(ownY, props.domain?.yTarget, yKind), yKind);
  // THE NOTES THIS CHART MAY DRAW ITSELF, decided before its plot is laid out — by the data and the spans
  // it was given, never by a pixel — so the top margin can make room for them on the first render. A zero
  // guide asked for and refused (`zeroGuideRefusals`; the guide itself is placed below, once the scale exists)
  const zeroAsk = { channel: 'y', asked: props.domain?.zeroGuide?.y, domain: [vlo, vhi] as const, ...(yKind === undefined ? {} : { transform: yKind }) };
  const zeroNotes = zeroGuideRefusals(zeroAsk);
  // …and the words for a mean outside the extent the value axis was DECLARED on (`outsideNotes`, the one
  // owner) — counted off the means this chart PLACED, so one a logarithm already excluded is not said twice
  // …and for a position outside the span the x axis was given (a run of numbers or dates; a band has no span)
  // (the asks are kept while the data and the spans they are judged against are the same, so what stands
  // outside is counted once per data and not on every hover — `useMarkWarnings` keeps the count per ask)
  const [givenX0, givenX1] = props.domain?.x ?? [];
  const [givenY0, givenY1] = props.domain?.y ?? [];
  const declaredX = declaredOn(props.domain, 'x');
  const declaredY = declaredOn(props.domain, 'y');
  const outsideAxes = useMemo((): OutsideAsk[] => [
    ...(band === undefined
      ? [{ channel: 'x', given: givenX0 === undefined || givenX1 === undefined ? undefined : [givenX0, givenX1] as const, values: positions.map((p) => p.at), noun: ['position', 'positions'] as const, ...(declaredX ? {} : { undeclared: true as const }), ...(xKind === undefined ? {} : { kind: xKind }), ...(kind === 'numbers' ? {} : { format: dateOfEpoch }) }]
      : []),
    { channel: 'y', given: givenY0 === undefined || givenY1 === undefined ? undefined : [givenY0, givenY1], values: allMeans.map((p) => p.mean), ...(yKind === undefined ? {} : { kind: yKind }), ...(declaredY ? {} : { undeclared: true as const }) },
  ], [band, positions, allMeans, givenX0, givenX1, givenY0, givenY1, declaredX, declaredY, xKind, yKind, kind]);
  // a draw of this chart that stopped short says so with its other notes, and takes its line like them (`./markLayers`)
  const drawEnd = useDrawEnd();
  /** The notices at a slot width: on a band the crowded-marks sentence comes and goes with the slots' width. */
  const notesAt = (slotWidth: number) => ({ excluded, undated, noValue, undrawn: valueWords, zero: zeroNotes, crowded: band === undefined ? '' : crowdedMarksNote(slotWidth), draw: drawEnd.words === undefined ? [] : [drawEnd.words] });
  const { excluded: unheld, undated: unplaced, noValue: missing, undrawn: valuesUndrawn, zero, outside, hasOutside, crowded, draw: stopped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notesAt(slot));
  // kind has already ruled out band/numeric points: read the original cell, never a converted Date string.
  const dateNote = useMemo(() => kind === 'dates' ? dateOrderNote(props.dateOrder ?? lineDateOrder(undefined, scoped.map(p => 'cell' in p ? p.cell : (p as DatedLinePoint).date))) : undefined, [kind, props.dateOrder, scoped, dateField]);
  const dateWords = dateNote?.full ?? '';
  const names = legendNames(placed.map(s => s.name), props.legend);
  const axes = props.axes ?? true;
  // WHICH AXES THIS CHART DRAWS: both (`true`), neither (`false` — the frame's merged guide), or its y
  // alone (`'y'` — its own scale on a frame whose x is drawn once by the frame). Two flags, so the
  // x-side markup below reads one word and the y-side another.
  const drawX = axes === true;
  const drawY = axes !== false;
  // A BAND'S LABELS: a tick at the centre of each slot whose name is written, level while they all fit, else the whole row
  // written the way that keeps more of them (on a slant the plot gives up the room, never below MIN_PLOT) —
  // `VizBar`'s own law, through the same `namesMargin`. No ticks, no tick room: with `axes={false}` the guide is the
  // FRAME's, and giving up plot for labels this chart is not drawing would move its baseline off every other
  // layer's. A run keeps PAD.b exactly, so nothing about a dated line moves.
  // (with no point painted, a band's labels are drawn only where the host gave the categories)
  const bandLabels = drawX && band !== undefined && (painted > 0 || givenBand !== undefined) ? band : [];
  /**
   * THIS CHART'S MARGINS AT A SIZE — one function, so the chart draws by it and the room check finds the
   * size that draws by it (`./refusal/plotRoom.ts`). `room` is its notes' lines (`noteRoom`) and `slotWidth`
   * its band's slots at that width. The top margin grows only when this chart draws more than one note line
   * itself; the legend's rows and the date-order band stand below the notes; the slant takes its room from
   * the bottom, never below MIN_PLOT.
   */
  const layoutAt = (w: number, h: number, room: number, slotWidth: number) => {
    const margin = room === 0 ? sided : { ...sided, t: sided.t + room };
    const legend = layoutLegend(names.map(name => name ?? 'all'), w - margin.l - margin.r);
    const dateLayout = dateOrderLayout(dateNote ? [dateNote] : [], w - margin.l - margin.r, h - margin.t - margin.b - legend.height - MIN_PLOT);
    const pad = dateLayout.height === 0 ? margin : { ...margin, t: margin.t + dateLayout.height };
    // Visible legend entries sit ABOVE the plot: the band's rows are laid out first and the plot starts
    // below them, so a legend of nine regions cannot sit on top of nine spiky lines (identity is never colour-alone).
    const top = pad.t + legend.height;
    const { bottom: padB, slanted, row } = namesMargin(bandLabels, { band: slotWidth, from: pad.l, pad: pad.b, height: h, top }, textScale);
    return { margin, legend, dateLayout, pad, top, padB, slanted, row };
  };
  const { margin, legend, dateLayout, pad, top, padB, slanted, row } = layoutAt(width, height, noteRoom(groups), slot);
  // the frame's domain when a frame gave one, this chart's own extent otherwise (../primitives/scales.ts)
  const ownX = useMemo(() => extentFor(positions, (d) => d.at, 0, xKind), [positions, xKind]);
  // THE WINDOW, when one is given and this run can draw it (`./window`): it replaces the span x is drawn on
  const recordedX = band === undefined ? windowSpan(props.window?.x, kind === 'numbers' ? 'numbers' : 'dates', xKind) : undefined;
  // the whole range x draws with no window: what a person's zoom is kept inside
  const wholeX = domainOr(props.domain?.x, ownX, xKind);
  // Calendar dates sit at UTC midnight. A lone day has only the scale's
  // artificial padding. Preserve the existing timestamp gesture for a single instant.
  const dated = kind === 'dates' && (positions.length > 1 || positions.some(p => p.key.length > 10));
  // (a plain date is its ten characters: every longer spelling carries a clock time)
  const days = positions.every(p => p.key.length === 10);
  const zoomed = kind === 'numbers' ? zoomable('x', xKind, wholeX, recordedX)
    : dated && (days ? canZoomDays : canZoomInstants)(wholeX) ? [{ channel: 'x' as const, kind: undefined, full: wholeX, recorded: recordedX, instants: true, days }] : [];
  const gestures = useWindowGestures({ channels: zoomed, windowed: props.window?.x !== undefined || props.window?.y !== undefined, onWindow: props.onWindow });
  const windowX = gestures.span('x', recordedX);
  const [elo, ehi] = windowX ?? wholeX;
  // a run of numbers is placed on the curve the frame declared (`scaleFor`, the one owner of the
  // logarithmic clamp); dates and an undeclared x are linear, as they always were
  const x = scaleFor(xKind)(elo, ehi, pad.l, width - pad.r);
  // WHERE THE Y AXIS STANDS: the plot edge on its side. `Axis` reads away from the plot on either side
  // and wears the hue its scale was handed (`scaleHue`), or nothing at all when no hue was handed.
  const yAxisX = props.axisSide === 'right' ? width - pad.r : pad.l;
  const bottom = height - padB;
  const y = scaleFor(yKind)(vlo, vhi, bottom, top);
  return {
    encoding, data, aggregate, withoutPoint: raw?.withoutPoint ?? 0, onEmit, names, dateField, kind, band, allMeans, x, xKind, positions, slot,
    slotRows, width, height, top, pad, xLabel, formatDate, columns, gestures, bottom,
    onReencodeRequest, windowX, days, bandLabels, slanted, row, textScale, banded, painted, y, yKind,
    vlo, vhi, zeroAsk, colorOf, placed, elo, ehi, viewId, valueField, yLabel, dateLayout, sided,
    linesAt, notesAt, layoutAt, drawX, drawY, view, drawEnd, hasOutside, scoped, contributors,
    onReencode, dateWords, report, frameFormat, recordedX, unheld, missing, unplaced,
    valuesUndrawn, zero, outside, stopped, crowded, margin, yAxisX, legend, xTitle, yTitle, groups,
    fits, compat,
  } as const;
}
