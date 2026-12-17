/**
 * `<VizBoxPlot>` — a responsive SVG box plot over HOST-COMPUTED summary
 * statistics, composed entirely from the public primitives tier (the
 * VizHistogram/VizHeatmap proof-chart discipline): scales + date handling,
 * `AxisLabel`/`useReencodePicker`/`defaultCompat` (the re-encode seam),
 * `togglePointEmission`/`selectedValue`/`keyActivates` (the VizBar/VizMap
 * point-select language) — no forked internals anywhere.
 *
 * STATISTICS AS RENDER DATA (the load-bearing rule): the chart receives READY
 * `BoxPlotDatum[]` — one summary per category; `src/data`'s `boxSummary` is
 * the canonical host helper (type-7 quartiles, Tukey whiskers, listed
 * outliers) — and NEVER computes a quantile, a fence, or an outlier test
 * itself. Under a crossfilter the HOST recomputes each category's summary
 * from its own recomputed value array (the VizBar recount pattern, one tier
 * up: a summary, not a count).
 *
 * GESTURE: click a box → the R3 POINT emission `{ rawValue: category,
 * encoding: { kind: 'point', field: xField } }` (`togglePointEmission` — the
 * VizMap language); clicking the SELECTED category again emits the CLEARED
 * point (`rawValue: undefined`), releasing the filter — the outline and the
 * toggle comparison both derive from the fold's own point clause
 * (`selectedValue`, which reads `selfSelectedValue` when `selected` is
 * omitted), never local state. Boxes are keyboard-focusable; Enter selects.
 *
 * OUTLIERS (honest v1 scope): each outlier renders as its own dot, hoverable
 * via `<title>`/`aria-label` — but it carries NO click handler and NO
 * `tabIndex`. An outlier is evidence about the CATEGORY's distribution, not
 * an addressable row of its own; v1 does not invent a per-outlier selection
 * kind the R3 rail has no vocabulary for. Clicking anywhere in the category's
 * column (box, whiskers, OR an outlier dot) selects the whole category, same
 * as VizBar/VizMap.
 *
 * Axis labels both re-encode: y is restricted to numeric/date columns
 * (`defaultCompat` — the scatter/histogram rule, since y is the encoded
 * VALUE); x accepts string or numeric columns (its own compat, the
 * VizHeatmap `y`-channel precedent — x is the row CATEGORY, not a
 * positional channel).
 *
 * CATEGORY LABELS ARE WIDTH-AWARE (`fitCategoryLabel`): a squeezed cockpit
 * cell truncates each label to what its OWN band fits, honestly, rather than
 * letting neighbours' text collide — the VizHeatmap row-label discipline,
 * applied per-band; the full name always rides the hit column's
 * `aria-label`/`title`.
 */
import { BOXPLOT_PAD as PAD } from './chartPads.js';
import { edgeLabel, edgePos } from './histogramBins.js';
import { missingSlot, missingPosition } from './positions/missing.js';
import { noValueNote } from '../primitives/scales.js';

import type { TitledColumn } from 'vizfootprint/def';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { drawYTarget, useFrameYFormat, withYTarget } from '../primitives/yTarget.js';
import { useMemo, useRef, type JSX } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderSelection } from '../contract/types.js';
import { linearScale, extent, ticks, labelsFit, roundTicksThatFit, ticksThatFit, dateOfEpoch, domainOr, type OutsideAsk, bandWidth, bandCentre, type ChartDomain, type RoundTick } from '../primitives/scales.js';
import { Axis, placeTicks } from '../primitives/Axis.js';
import { amountText } from '../primitives/amount.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { axisTitleOf } from './axisTitle.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import { togglePointEmission, keyActivates } from '../primitives/pointSelect.js';
import { slotPress } from '../primitives/slotValues.js';
import { announce } from '../primitives/announce.js';
import { selectedValue } from '../primitives/useSelection.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { boundField } from './binding.js';
import { defaultCompat, type Compatibility } from '../primitives/compat.js';
import { EncodingPicker } from './EncodingPicker.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
import { dateValue, drawnBox, rectBox, rectHolds, topmostAt, usePlotLocator } from './locate/index.js';
import type { LocatePort, MarkScreen } from '../contract/locate.js';
import { useMarkScreen, markOutline } from './markScreen.js';

/** One HOST-computed box-plot summary for a category (`src/data`'s `boxSummary` is the canonical source). */
export interface BoxPlotDatum {
  readonly category: string;
  /**
   * THE CATEGORY CELL AS THE ROW HOLDS IT, when the label is not it — the
   * `BarDatum.cell` law on the band this chart stands on, through the same one
   * owner (`../primitives/slotValues.ts`), so a box and a bar over one slot
   * cannot land two different clauses. Absent = the label IS the value.
   */
  readonly cell?: unknown;
  readonly q1: number | string;
  readonly median: number | string;
  readonly q3: number | string;
  /** The lowest ACTUAL data value inside the Tukey fence (never fabricated). */
  readonly whiskerLo: number | string;
  /** The highest ACTUAL data value inside the Tukey fence. */
  readonly whiskerHi: number | string;
  /** Values outside the fence — individually hoverable, NOT separately selectable (v1 honest scope, see the file header). */
  readonly outliers: readonly (number | string)[];
  /** The rows the summary stands for. `NaN` when the host does not say: the box is drawn and names no count. */
  readonly count: number;
}

export interface VizBoxPlotProps {
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** READY per-category summaries, host-computed (the chart never computes a quantile). */
  readonly data: readonly BoxPlotDatum[];
  /** The categorical field the boxes divide (also the point-emission field). */
  readonly xField?: string;
  /** The numeric/date field the box statistics summarize. */
  readonly yField?: string;
  readonly xLabel?: string;
  readonly yLabel?: string;
  /** The unit word for tooltips (default `'rows'`). */
  readonly countLabel?: string;
  /** The selected category (controlled). Omit it and the outline derives from `selection`'s own point clause. */
  readonly selected?: string | null;
  /** The clause-addressable crossfilter selection (RP-1) — feeds the `selected` derivation. */
  readonly selection?: RenderSelection;
  /** Columns offered by the encoding pickers (from adapter state). */
  readonly columns?: readonly ColumnView[];
  /**
   * The label and unit declared for the fields this chart draws, as a contract renderer is handed them
   * (`RenderState.fieldLabels`, protocol 2.3). Read for the axis titles only, per field: a field's entry
   * here wins over its entry in `columns` (which also feeds the encoding picker), and a field it does not
   * name is still titled from `columns`. A caller's own words win over both. Absent = the titles are read
   * off `columns`, as before.
   */
  readonly fieldLabels?: readonly TitledColumn[];
  /** The encoding plane's verdicts per channel (`views[].fits` on the wire) — the built-in picker greys with the session's own sentences. */
  readonly fits?: Readonly<Record<string, readonly FitView[]>>;
  /**
   * The session's live channel→field map at the cursor. A channel it names
   * WINS over the field props below — see {@link boundField}: one binding,
   * named on the axis and emitted on a gesture alike.
   */
  readonly encoding?: ViewEncoding;
  readonly onEmit?: (emission: ChartEmission) => void;
  readonly onReencode?: (viewId: string, channel: string, field: string) => void;
  /** Contract mode (RP-1 `reencodeRequest`): an axis click asks the HOST instead of opening the built-in picker. */
  readonly onReencodeRequest?: (channel: string) => void;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /**
   * THE FRAME'S SCALES (protocol 1.5): `y` in the value column's own units, so
   * a box and a line stacked on one frame put equal values at equal pixels.
   * This chart has no quantitative x (its x is a band per category), so a
   * `domain.x` has nothing here to scale and is not read. Absent = this chart's
   * own extent plus its 8% outer pad, and every box is byte-identical to the
   * chart before the prop existed.
   *
   * A frame's domain is taken AS the axis: the outer pad is this chart's own
   * breathing room around its own extent, and a shared axis has already been
   * folded to what the whole stack needs.
   *
   * A BOX PLOT HAS NO LOGARITHMIC AXIS, so `transform` (protocol 1.6) is not
   * read on either channel and this chart draws linear boxes whatever it is
   * handed. Its x is a band, which has no curve to traverse; its y is the
   * value column's own extent, read whisker-to-whisker — the same MAGNITUDE
   * shape a bar's height is, and the def door's law 11c refuses the
   * declaration outright for exactly that reason (`zeroAnchorsChannel`, which
   * treats `'boxplot'` identically to `'bar'`). Nothing legitimate is being
   * ignored here; this is only the second fence, the same one {@link VizBar}
   * keeps.
   */
  readonly domain?: ChartDomain;
  /** Draw this chart's own axes (lines, y ticks, category labels and the interactive axis labels). Default `true`; `false` while the FRAME draws one merged guide. */
  readonly axes?: boolean;
  /** The host's locate port (`../contract/locate.ts`): asked where a category, a value, a range or a box (by its category) is on screen, the chart answers from its own scales. */
  readonly locate?: LocatePort;
  /** Read the reported count of each drawn category box from this mount. */
  readonly screen?: MarkScreen;
}

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };

/**
 * The x-channel compat: a box-plot category wants a string OR numeric column
 * (the VizHeatmap `y`-channel precedent, one chart over) — boolean/date have
 * no honest category vocabulary here (a date belongs on the value axis).
 */
function categoryCompat(channel: string, column: ColumnView): Compatibility {
  if (column.type === 'string' || column.type === 'number') return { ok: true };
  return { ok: false, reason: `${channel} needs a category (string) or numeric column — "${column.field}" is ${column.type}` };
}

/**
 * A category tick label fitted to its OWN band width — truncated (with an
 * ellipsis) when the full name would not fit, and left BLANK (never a
 * colliding fragment) when the band is too tight for even one character plus
 * the ellipsis. WIDTH-AWARE, the VizHeatmap row-label discipline (`fitLabel`
 * + its adaptive gutter) applied per-band instead of to one shared gutter: a
 * box-plot label can't be THINNED the way VizHistogram skips crowded edge
 * ticks (every visible box IS its own category, so there is no redundant
 * neighbour tick to drop instead) — but an HONESTLY EMPTY label plays the
 * same role histogram's dropped tick does: nothing shown beats two labels
 * bleeding into each other. The full name is never lost regardless of how
 * tight the truncation gets: it rides the hit column's own `aria-label`/
 * `title` (below), the same "truncate on screen, keep the whole name in the
 * accessible name" split VizHeatmap uses.
 */
function fitCategoryLabel(label: string, band: number): string {
  // .vzf-tick rides a 10px monospace font; ~6px/character is a safe (slightly
  // generous) estimate, with a small margin so a label never crowds its
  // neighbour's own band
  const CHAR_W = 6;
  const MARGIN = 4;
  const maxWhole = Math.floor((band - MARGIN) / CHAR_W);
  if (label.length <= maxWhole) return label; // fits as-is — no ellipsis needed
  const maxTruncated = maxWhole - 1; // one glyph of the budget is the ellipsis itself
  if (maxTruncated < 1) return ''; // too tight for even one character — honest silence, never a collision
  return `${label.slice(0, maxTruncated)}…`;
}

/** One outlier, paired with its placed position (kept together so a skipped-unplaceable outlier never shifts another's index). */
interface OutlierGeom {
  readonly value: number | string;
  readonly p: number;
}

interface BoxGeom extends BoxPlotDatum {
  readonly q1p: number;
  readonly medianP: number;
  readonly q3p: number;
  readonly loP: number;
  readonly hiP: number;
  readonly outlierGeoms: readonly OutlierGeom[];
}

/** Positionable boxes — a category whose core statistics cannot be placed is skipped entirely, never guessed. */
function toGeoms(data: readonly BoxPlotDatum[]): BoxGeom[] {
  const geoms: BoxGeom[] = [];
  for (const d of data) {
    const q1p = edgePos(d.q1);
    const medianP = edgePos(d.median);
    const q3p = edgePos(d.q3);
    const loP = edgePos(d.whiskerLo);
    const hiP = edgePos(d.whiskerHi);
    if (q1p === null || medianP === null || q3p === null || loP === null || hiP === null) continue;
    const outlierGeoms: OutlierGeom[] = [];
    for (const value of d.outliers) {
      const p = edgePos(value);
      if (p !== null) outlierGeoms.push({ value, p }); // an unplaceable outlier is skipped individually, never guessed
    }
    geoms.push({ ...d, q1p, medianP, q3p, loP, hiP, outlierGeoms });
  }
  return geoms;
}

export function VizBoxPlot(props: VizBoxPlotProps): JSX.Element {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const {
    viewId = 'boxplot',
    data: input,
    countLabel = 'rows',
    selection,
    columns = [],
    fits,
    encoding = {},
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 420,
    height = 340,
  } = props;
  // ONE binding per channel — the session's when it named one, this chart's own
  // field prop otherwise; both axis labels, the accessible names, the tooltips
  // and the emitted category field all use these.
  const xField = boundField(encoding, 'x', props.xField ?? 'category');
  const yField = boundField(encoding, 'y', props.yField ?? 'value');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const xTitle = axisTitleOf(xField, columns, props.xLabel, props.fieldLabels);
  const yTitle = axisTitleOf(yField, columns, props.yLabel, props.fieldLabels);
  const xLabel = xTitle.text;
  const yLabel = yTitle.text;

  const data = useMemo(() => input.filter((d) => !missingSlot(d.category, d) && ![d.q1, d.median, d.q3, d.whiskerLo, d.whiskerHi].some(missingPosition)), [input]);
  const geoms = useMemo(() => toGeoms(data), [data]);
  // NO LOGARITHMIC AXIS AT ALL (protocol 1.6), on either channel — the same answer `VizBar` gives,
  // and for the same reason: this chart's x is a band per category, and its y is the value column's
  // OWN extent read whisker-to-whisker, which is exactly the shape law 11c refuses a log transform
  // on (`zeroAnchorsChannel('boxplot', 'y')` is true — a box, like a bar, has its MAGNITUDE read as
  // an extent, not placed as an independent point the way a scatter's y is). The def door refuses
  // the declaration outright, so nothing legitimate is being ignored here; this is only the second
  // fence, and `transform` is not read on `props.domain` below.

  // the y domain: every whisker end + every outlier across every box — the
  // RAW extent, with a separate 8%-of-span outer pad that keeps the drawn marks
  // off the plot's own edge (sized relative to THIS chart's own value range
  // rather than a fixed constant). The axis is ticked across the span it DRAWS.
  const allYs = geoms.flatMap((g) => [g.loP, g.hiP, ...g.outlierGeoms.map((o) => o.p)]);
  // the frame's domain when a frame gave one, this chart's own extent otherwise (../primitives/scales.ts)
  const [rawLo, rawHi] = domainOr(props.domain?.y, withYTarget(extent(allYs, (v) => v, 0), props.domain?.yTarget));
  // the outer pad is breathing room around THIS chart's own extent; a frame's axis is taken as it comes
  const outerPad = props.domain?.y === undefined ? (rawHi - rawLo) * 0.08 : 0;
  // date-domain ticks read back through the FULL ISO day (display only — the
  // emitted category never rides this label, so no edge-precision rule applies)
  const isDate = geoms.length > 0 && typeof geoms[0]!.q1 === 'string';
  // …and the words for a box outside the span it was GIVEN (`outsideNotes`, the one owner): one whose
  // whisker or outlier reaches past either end. It is drawn at its true place, which is past the plot's
  // edge, so the count is what says it is there.
  const outsideAxes: OutsideAsk[] = [
    {
      channel: 'y',
      given: props.domain?.y,
      values: geoms.map((g) => { const ends = [g.loP, g.hiP, g.q1p, g.q3p, ...g.outlierGeoms.map((o) => o.p)]; return [Math.min(...ends), Math.max(...ends)] as const; }),
      noun: ['box', 'boxes'],
      undeclared: true,
      ...(isDate ? { format: dateOfEpoch } : {}),
    },
  ];
  const missingOutliers = geoms.reduce((count, box) => count + box.outliers.filter(missingPosition).length, 0);
  const { outside, hasOutside, noValue, groups, report, linesAt } = useMarkWarnings(outsideAxes, { noValue: input.length - data.length + missingOutliers });
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`), decided
  // before the plot is laid out, so the first render is already right
  const top = PAD.t + noteRoom(groups);
  const y = linearScale(rawLo - outerPad, rawHi + outerPad, height - PAD.b, top);
  const axes = props.axes ?? true;

  // the slot geometry is `bandWidth`/`bandCentre` (../primitives/scales.ts), the ONE owner shared with the bar's
  // slot and the band line's point — so a box plot sharing a band with another layer lines up the way both do
  const band = bandWidth(PAD.l, width - PAD.r, geoms.length);
  const boxW = Math.max(0, Math.max(6, Math.min(band * 0.5, 64))); // a pushed-narrow cell never draws a negative width
  const capW = boxW * 0.6;
  const cx = (i: number): number => bandCentre(PAD.l, band, i);
  /** The box a category is drawn as, from its first quartile to its third: the one owner, read by the drawing and the locate port alike. */
  const boxRect = (g: BoxGeom, i: number): { readonly x: number; readonly y: number; readonly width: number; readonly height: number } => {
    const boxTop = y(g.q3p);
    return { x: cx(i) - boxW / 2, y: boxTop, width: boxW, height: Math.max(1, y(g.q1p) - boxTop) };
  };

  // explicit `selected` wins; otherwise the outline derives from the fold's own point clause
  const selected = selectedValue(props.selected, selection);

  const emit = (category: string): void => {
    // WHAT IS LANDED IS THE SLOT'S VALUE, not its label (`slotPress` → `slotValues`, the one owner the
    // bar's click and the band line's tap ask for the same pixel) — a box over a column of numbers
    // selects `63`, and a clause spelled from the label would land on the record and keep nothing. A
    // slot the rows name no value for, and one naming SEVERAL (a point addresses one), land nothing and
    // say why. On a band of strings the label IS the value and nothing moves.
    const pressed = slotPress(category, data.map((d) => ({ name: d.category, cell: d.cell })));
    if ('note' in pressed) {
      announce(pressed.note);
      return;
    }
    // clicking the selected category again CLEARS the point selection — the
    // togglePointEmission primitive (rawValue undefined = the cleared state of
    // src/data's three-way point split; null would mean "match SQL NULL")
    onEmit?.(togglePointEmission(xField, pressed.value, selected));
  };

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);

  // THE VALUE AXIS'S TICKS, worked out only when this chart draws its axis (a frame layer draws none,
  // and a tick it never draws must not be able to fail the chart):
  //  - NUMBERS, chosen the way the scatter and the line choose theirs: round values inside the span
  //    the axis drew, as many (up to four steps) as have room (`roundTicksThatFit`), each written to
  //    the step's precision. They used to be even cuts of the data's extent rounded to two decimals,
  //    which could print one label five times.
  //  - DATES: four even steps across the extent, each read back as its day, as before. Days that
  //    would touch are thinned (`ticksThatFit`). A span shorter than a day still reads as one day
  //    several times: ticks at round days and hours are a date axis's job, which this is not yet.
  const dayTicks = (): RoundTick[] => ticks(rawLo, rawHi, 4).map((value) => ({ value, label: new Date(value).toISOString().slice(0, 10) }));
  const yTicksOn = (sy: typeof y): readonly RoundTick[] => (isDate ? ticksThatFit(dayTicks(), sy, 'height') : roundTicksThatFit(rawLo - outerPad, rawHi + outerPad, 4, sy, 'height'));
  const yTicks = (): readonly RoundTick[] => yTicksOn(y);

  const target = drawYTarget(props.domain?.yTarget, y.domain, y, PAD.l, width - PAD.r, 4, undefined, frameFormat);
  // WHERE IS IT ON SCREEN (`./locate`): the band of categories and the value axis, read only when the host asks.
  // A category's mark is its box (first to third quartile), the rect drawn for it, as visx's and Vega-Lite's box
  // plot draw it; a press in it lands on that category's column. With no box and no frame domain, no scale is drawn.
  const screenMark = useMarkScreen(props.screen, svgRef, ['boxplot', viewId, xField, yField, countLabel], input.length);
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: PAD.l, right: width - PAD.r, top, bottom: height - PAD.b },
    ...(geoms.length > 0 ? { x: { type: 'band' as const, categories: geoms.map((g) => g.category), from: PAD.l, to: width - PAD.r, field: xField } } : {}),
    ...(geoms.length > 0 || props.domain?.y !== undefined ? { y: { type: 'number' as const, scale: y, ...(isDate ? { read: dateValue } : {}), field: yField } } : {}),
    mark: (name) => {
      if (name.by !== 'category') return { missing: 'not-answered' };
      const i = geoms.findIndex((g) => g.category === name.category);
      // a category the chart was given whose statistics it could not place is held, not drawn
      if (i < 0) return data.some((d) => d.category === name.category) ? { missing: 'not-drawn' } : { missing: 'no-mark' };
      const r = boxRect(geoms[i]!, i);
      return drawnBox(rectBox(r.x, r.y, r.width, r.height));
    },
    // in a slot narrower than a box (6 px at the least) the next box is drawn over this one's column: a press
    // lands on the last of each category's box and its hit column that holds the point, in the order drawn
    onTop: (name, at) => {
      const asked = geoms.findIndex((g) => g.category === (name as { readonly category: string }).category);
      const drawn = geoms.flatMap((g, i) => {
        const r = boxRect(g, i);
        return [{ i, box: rectBox(r.x, r.y, r.width, r.height) }, { i, box: rectBox(PAD.l + band * i, top, band, height - top - PAD.b) }];
      });
      return drawn[topmostAt(drawn, at, (d, p) => rectHolds(d.box, p))]?.i === asked;
    },
  }));
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = plotRoomRefusal('box plot', { width, height }, {
    // the margins at a size, the top grown by the notes' lines as above. The category labels shorten to their
    // slots (`fitCategoryLabel`), so no labels are judged along the width
    layoutAt: (at) => { const lines = linesAt({}); return { plot: { width: at.width - PAD.l - PAD.r, height: at.height - PAD.t - lines.room - PAD.b }, entries: lines.entries }; },
    ...(axes ? { labelsFit: { height: (length: number) => { const sy = linearScale(rawLo - outerPad, rawHi + outerPad, top + length, top); return labelsFit(yTicksOn(sy), sy, 'height'); } } } : {}),
  }, view);
  const name = props.ariaLabel ?? `box plot of ${yLabel} by ${xLabel}`;
  useChartDescription(() => ({
    viewId, kind: 'boxplot', title: name, unavailable: cramped, columns, fieldLabels: props.fieldLabels,
    channels: {
      x: { field: xField, label: xLabel, scale: 'band' },
      y: { field: yField, label: yLabel, scale: isDate ? 'date' : 'linear', domain: geoms.length || props.domain?.y ? y.domain : undefined },
    },
    marks: hasOutside ? undefined : geoms.length, omitted: input.length - geoms.length, selection,
    outline: { values: selected === null ? [] : [selected], exclude: false },
    actions: [
      ...(onEmit && geoms.length ? ['select'] : []),
      ...(axes && (onReencodeRequest || onReencode) ? ['reencode'] : []),
    ],
    details: { missingOutliers, outsideAxis: hasOutside },
  }));
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;

  return (
    <>
      <svg
        ref={svgRef}
        className={`vzf-chart vzf-boxplot${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={name + noValueNote(noValue) + outside.map((note) => ` — ${note}`).join('') + target.words}
      >
        {/* axes frame — absent while the FRAME draws one merged guide for the stack */}
        {axes && <line className="vzf-axis" x1={PAD.l} y1={height - PAD.b} x2={width - PAD.r} y2={height - PAD.b} />}
        {/* the value axis (`Axis`, the one part every chart's axis is drawn by): a label wider than the
            margin is squeezed into it, never cut off by the edge of the drawing */}
        {axes && <Axis orient="left" ticks={placeTicks(yTicks(), y)} at={PAD.l} range={[top, height - PAD.b]} labelBounds={[0, width]} />}
        {/* boxes */}
        {geoms.map((g, i) => {
          const sel = selected === g.category;
          const box = boxRect(g, i);
          const boxTop = box.y;
          const boxBottom = y(g.q1p);
          const range = `${edgeLabel(g.q1)} – ${edgeLabel(g.q3)}`;
          const counted = Number.isFinite(g.count) ? ` · ${amountText(g.count, countLabel)}` : '';
          return (
            <g key={g.category}>
              {/* whiskers: vertical stem + caps, from the box edges to the real data extremes */}
              <line className="vzf-box-whisker" x1={cx(i)} y1={y(g.hiP)} x2={cx(i)} y2={boxTop} aria-hidden="true" />
              <line className="vzf-box-whisker" x1={cx(i)} y1={boxBottom} x2={cx(i)} y2={y(g.loP)} aria-hidden="true" />
              <line className="vzf-box-cap" x1={cx(i) - capW / 2} y1={y(g.hiP)} x2={cx(i) + capW / 2} y2={y(g.hiP)} aria-hidden="true" />
              <line className="vzf-box-cap" x1={cx(i) - capW / 2} y1={y(g.loP)} x2={cx(i) + capW / 2} y2={y(g.loP)} aria-hidden="true" />
              {/* the box itself: q1..q3 */}
              <rect
                className={`vzf-box${sel ? ' vzf-selected' : ''}`}
                x={box.x}
                y={box.y}
                width={box.width}
                height={box.height}
                aria-hidden="true"
              />
              <line
                className="vzf-box-median"
                x1={cx(i) - boxW / 2}
                y1={y(g.medianP)}
                x2={cx(i) + boxW / 2}
                y2={y(g.medianP)}
                aria-hidden="true"
              />
              {/* outliers: individually hoverable, NOT separately selectable (v1 honest scope) */}
              {g.outlierGeoms.map((o, oi) => (
                <circle
                  key={oi}
                  className="vzf-box-outlier"
                  cx={cx(i)}
                  cy={y(o.p)}
                  r={3}
                  aria-label={`${xLabel} ${g.category} outlier · ${yLabel} ${edgeLabel(o.value)}`}
                >
                  <title>{`${g.category} outlier · ${yLabel} ${edgeLabel(o.value)}`}</title>
                </circle>
              ))}
              {/* the full-height transparent HIT area: keyboard + tooltip + click for the whole category column */}
              <rect
                className="vzf-box-hit"
                ref={Number.isFinite(g.count) && g.q1p >= rawLo && g.q3p <= rawHi ? screenMark?.({
                  address: [g.category], label: g.category, measure: g.count, outline: markOutline(sel),
                }) : undefined}
                x={PAD.l + band * i}
                y={top}
                width={band}
                height={height - top - PAD.b}
                role="button"
                tabIndex={0}
                aria-pressed={sel}
                aria-label={`${xLabel} ${g.category}${counted} · median ${edgeLabel(g.median)}`}
                data-box={g.category}
                onClick={() => emit(g.category)}
                onKeyDown={keyActivates(() => emit(g.category))}
              >
                <title>{`${g.category}${counted} · box ${range} · median ${edgeLabel(g.median)} · click to ${sel ? 'clear' : 'select'}`}</title>
              </rect>
              {/* category tick label — width-aware truncation (fitCategoryLabel); the full name lives on the hit column's own aria-label/title above */}
              {axes && (
                <text className="vzf-tick vzf-box-catlabel" x={cx(i)} y={height - PAD.b + 16} textAnchor="middle">
                  {fitCategoryLabel(g.category, band)}
                </text>
              )}
            </g>
          );
        })}
        {/* the two interactive axis labels — the re-encode affordance rides the guide, so the frame owns both or neither */}
        {axes && <AxisLabel x={(PAD.l + width - PAD.r) / 2} y={height - 8} text={xLabel} channel="x" field={xField} onOpen={openPicker} {...(xTitle.declared ? { room: width - PAD.l - PAD.r } : {})} />}
        {axes && <AxisLabel x={14} y={(top + height - PAD.b) / 2} text={yLabel} channel="y" field={yField} anchor="middle" rotate={-90} onOpen={openPicker} {...(yTitle.declared ? { room: height - PAD.b - top } : {})} />}
        {/* the notes no warning collection holds: one stack in the top margin, never inside the plot */}
        <MarginNotes groups={groups} x={PAD.l} y={PAD.t - 4} />
        <desc>{`view ${viewId}: click a box to select ${xLabel}; click it again to clear`}</desc>
        {target.mark}
        {report}
      </svg>
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? 'x'}
        columns={columns}
        fits={fits}
        currentField={pickerChannel === 'y' ? yField : xField}
        compatible={(channel, column) => (channel === 'x' ? categoryCompat(channel, column) : defaultCompat(channel, column))}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
}
