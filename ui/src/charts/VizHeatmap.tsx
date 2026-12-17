/**
 * `<VizHeatmap>` — a 2-D binned heatmap over HOST-COMPUTED cells, composed
 * entirely from the public primitives tier (the VizHistogram proof-chart
 * discipline): scales + date handling + the shared `rampStep` sequential
 * ramp, `AxisLabel` / `useReencodePicker` / `defaultCompat` (the re-encode
 * seam), `keyActivates`, and the contract's `selfSelectedCell`.
 *
 * TRANSFORM OWNERSHIP: the chart receives READY cells (`{ x0, x1, y, count }`
 * — x edges numeric or ISO-date, `y` a category value) and NEVER bins or
 * counts. The canonical host wiring: `equalWidthBins` over ALL rows fixes the
 * x edges, then one `recountBins` per category over the crossfiltered rows —
 * the edges must stay stable while this chart's own selection is live, or the
 * gesture would move its own target (the VizHistogram rule, one dimension up).
 *
 * v1 SCOPE (numeric/date × category, deliberate): the WIRE beneath already
 * carries any side mix — a cell side is an interval or a point value
 * (src/data `CellSide`), so a future numeric×numeric heatmap needs ZERO wire
 * change; the restriction is pure chart geometry. Category rows are the
 * dashboard's dominant ask (they crossfilter the bar chart's own vocabulary),
 * and category labels double as honest row headers — a second bucketed axis
 * would also need its own edge-stability story, so it waits for a real need.
 *
 * GESTURE (D30 — the compound cell): click a cell → ONE cell emission
 * `{ rawValue: [[x0, { exclusive: x1 }], y], encoding: { kind: 'cell',
 * fields: [xField, yField] } }` — one gesture, ONE commit ("price at least
 * 100, less than 150 AND category Formal"). The x side is the bucket as the
 * bins COUNT it (`binRange`, the library's one owner, d3-array's rule): a
 * column leaves out its top edge, which the next column counts, and the last
 * column keeps it, `[x0, x1]`, so a press selects exactly the rows its cell
 * counts; which column is last is read off the edges. Every cell inside the
 * cell in force is OUTLINED (by position, whatever range was recorded); a
 * cell says "click to clear" and is `aria-pressed` only when its press lands
 * the range in force, and that press emits the CLEARED cell (`rawValue:
 * null`), releasing BOTH constraints — derived honestly from the fold's own
 * clause (`selfSelectedCell`), never local state. Cells are
 * keyboard-focusable; Enter/Space selects.
 *
 * COLOR: the shared quantized five-step sequential ramp (`--vzf-seq-1..5`,
 * the map's magnitude scale — `rampStep` is single-sourced in primitives).
 * Zero-count cells wear the honest neutral (`--vzf-map-empty` + dashed edge,
 * the map precedent) — never step 1, which means "low", not "none".
 *
 * Both axis labels re-encode: x restricted to numeric/date columns
 * (`defaultCompat`), y to category/numeric columns (its own compat — a
 * boolean/unknown column has no honest row vocabulary).
 */
import { heatmapPositions } from './positions/heatmap.js';
import { noValueNote } from '../primitives/scales.js';

import { useRef, type JSX } from 'react';
import type { CellSide } from 'vizfootprint/data';
import type { TitledColumn } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView, ViewEncoding, FitView } from '../adapter/types.js';
import type { RenderSelection } from '../contract/types.js';
import { selfSelectedCell } from '../contract/selection.js';
import { TICK_GAP_PX, TICK_LINE_PX, EMPTY_FILL, epochOf, dayOf, dateOfEpoch, rampStep, SEQ_RAMP_STEPS, domainOr, scaleFor, placeable, excludedNote, type OutsideAsk, type ChartDomain } from '../primitives/scales.js';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { amountText } from '../primitives/amount.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { axisTitleOf } from './axisTitle.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import { keyActivates } from '../primitives/pointSelect.js';
import { slotPress } from '../primitives/slotValues.js';
import { announce } from '../primitives/announce.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { boundField } from './binding.js';
import { defaultCompat, type Compatibility } from '../primitives/compat.js';
import { EncodingPicker } from './EncodingPicker.js';
import { inEdgeOrder, isRangeInForce, pressedRange } from './histogramBins.js';
import { endValue, finiteBound } from '../primitives/rangeInForce.js';
import { edgeLabelsFit, edgeTicks } from './edgeTicks.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
import { boundsIndex, categoryIndex, dateValue, drawnBox, rectBox, usePlotLocator, type MarkAnswer, type SvgBox } from './locate/index.js';
import type { LocatePort, MarkScreen, LocateValue, MarkName, NoPlaceReason } from '../contract/locate.js';
import { useMarkScreen, markOutline } from './markScreen.js';

/** One HOST-computed cell: x bucket edges (numeric or ISO-date), the category row, its count. */
export interface HeatmapCellDatum {
  /** Inclusive lower x edge. */
  readonly x0: number | string;
  /** Upper x edge (host counting is right-open except the last bucket). */
  readonly x1: number | string;
  /** The category row this cell belongs to. */
  readonly y: string;
  readonly count: number;
  /**
   * THE ROW'S CELL AS THE DATA HOLDS IT, when the label is not it — `true`
   * under the row `"true"`, `63` under the row `"63"`. The y side of this
   * chart's cell clause is a BAND exactly as a bar's axis is, so it takes the
   * `BarDatum.cell` law through the same one owner
   * (`../primitives/slotValues.ts`); the x side never needed one, because
   * bucket EDGES already ride here as the numbers or ISO strings they are.
   * Absent = the label IS the value.
   */
  readonly yCell?: number | string | boolean;
}

export interface VizHeatmapProps {
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** READY cells, host-computed (the chart never bins or counts). */
  readonly data: readonly HeatmapCellDatum[];
  /** The bucketed x field (the cell emission's first side). */
  readonly xField?: string;
  /** The category y field (the cell emission's second side). */
  readonly yField?: string;
  /** The unit word for tooltips/legend (default `'rows'`). */
  readonly countLabel?: string;
  /** The clause-addressable crossfilter selection (RP-1) — the selected-cell outline + click-again-clear derive from it. */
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
   * THE FRAME'S SCALES (protocol 1.5): `x` in EPOCH MILLISECONDS (the bucket
   * axis this chart positions dates on), so a heatmap and a line over the same
   * weeks agree about where a week is. Its ROWS are categories and its colour
   * is the magnitude, so `domain.y` has no quantitative axis here and is not
   * read — a heatmap really owns most of its own frame, which is why the frame
   * renderer refuses one as a layer. Absent = the buckets' own span, and every
   * cell is byte-identical to the chart before the prop existed.
   */
  readonly domain?: ChartDomain;
  /** Draw this chart's own baseline, edge ticks, row headers and axis labels. Default `true`; `false` while the FRAME draws one merged guide. */
  readonly axes?: boolean;
  /**
   * The host's locate port (`../contract/locate.ts`): asked where an x value or range, a row, a box or a CELL is
   * on screen, the chart answers from its own scales. A cell is named by its bucket on x (`[x0, x1]`, as the
   * chart was given it) and its row on y; its box is the rect drawn for it.
   */
  readonly locate?: LocatePort;
  /** Read supplied cell counts, excluding unknown and unsupplied grid positions from this mount. */
  readonly screen?: MarkScreen;
}

const PAD = { r: 16, t: 16, b: 64 };

/**
 * The row-label gutter ADAPTS to the measured cell: a roomy cockpit cell
 * shows full category names; a squeezed one (the 8-cell flow band) keeps the
 * plot usable by tightening the gutter and TRUNCATING the labels — honestly,
 * since every cell's tooltip and aria-label still carry the full name.
 */
function labelGutter(width: number): { padL: number; maxChars: number } {
  return width >= 300 ? { padL: 74, maxChars: 12 } : { padL: 40, maxChars: 4 };
}

/** A row label fitted to the gutter — full when it fits, `…`-truncated when not. */
function fitLabel(label: string, maxChars: number): string {
  return label.length > maxChars ? `${label.slice(0, maxChars)}…` : label;
}

/** An x edge's position on the linear axis — numbers as-is, ISO dates by epoch. */
function edgePos(edge: number | string): number | null {
  return typeof edge === 'number' ? edge : epochOf(edge);
}

/** An x edge's short label — numbers to ≤2 decimals, dates to their day. */
function edgeLabel(edge: number | string): string {
  return typeof edge === 'number' ? String(Math.round(edge * 100) / 100) : dayOf(edge);
}

/**
 * A bucket's edges, typed for the cell rail's homogeneous interval side.
 * Both edges come from ONE host `equalWidthBins` call, which never mixes
 * domains — a pathological mixed pair degrades to the string domain (where
 * the evaluator's no-coercion rule simply matches nothing), never a crash.
 */
function edgesOf(c: { readonly x0: number | string; readonly x1: number | string }): { readonly x0: number | string; readonly x1: number | string } {
  return typeof c.x0 === 'number' && typeof c.x1 === 'number' ? c : { x0: String(c.x0), x1: String(c.x1) };
}

/** One positionable x column (a bucket): its edges + axis positions. */
interface ColumnGeom {
  readonly x0: number | string;
  readonly x1: number | string;
  readonly p0: number;
  readonly p1: number;
}

/**
 * The y-channel compat: category rows want a string column; a numeric column
 * is honest too (its values become discrete rows). boolean/unknown/date have
 * no honest row vocabulary here (a date belongs on the bucketed x axis).
 */
function yCompat(channel: string, column: ColumnView): Compatibility {
  if (column.type === 'string' || column.type === 'number') return { ok: true };
  return { ok: false, reason: `${channel} needs a category (string) or numeric column — "${column.field}" is ${column.type}` };
}

export function VizHeatmap(props: VizHeatmapProps): JSX.Element {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const {
    viewId = 'heatmap',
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
  // field prop otherwise; both axis labels, the accessible names and the CELL
  // emission's field pair all use these.
  const xField = boundField(encoding, 'x', props.xField ?? 'value');
  const yField = boundField(encoding, 'y', props.yField ?? 'category');
  // a declared label and unit title the axes and the words ("Mass (kg)"); with none, the field as always
  const xTitle = axisTitleOf(xField, columns, undefined, props.fieldLabels);
  const yTitle = axisTitleOf(yField, columns, undefined, props.fieldLabels);
  const xName = xTitle.text;
  const yName = yTitle.text;

  // WHICH CURVE THE BUCKET AXIS IS DRAWN ON. Only x: this chart's magnitude is a COLOUR RAMP, not a
  // length, so there is no logarithm to take of it — the law ChartDomain keeps for a channel with no
  // quantitative scale. Numeric bucket edges make a log-spaced x legitimate, as on VizHistogram.
  const xKind = props.domain?.transform?.x;
  // x columns, one per distinct low edge, skipping any whose edge cannot be placed (unparseable date —
  // never guessed); y rows in first-appearance order. The columns are put in EDGE ORDER below.
  const { data, unknown, noValue } = heatmapPositions(input);
  const found: ColumnGeom[] = [];
  // the buckets the TRANSFORM could not place — a separate skip from the unparseable edge above,
  // because that one is an absence the adapter owns and this one is a cell the data speaks plainly
  // about. Counted in CELLS below (the marks a reader is missing), never silently dropped.
  const excludedCols = new Set<string>();
  const seenCols = new Set<string>();
  const rows: string[] = [];
  const seenRows = new Set<string>();
  for (const c of data) {
    const key = `${c.x0}`;
    if (!seenCols.has(key)) {
      const p0 = edgePos(c.x0);
      const p1 = edgePos(c.x1);
      if (p0 !== null && p1 !== null) {
        if (xKind !== undefined && (!placeable(xKind, p0) || !placeable(xKind, p1))) excludedCols.add(key);
        else found.push({ x0: c.x0, x1: c.x1, p0, p1 });
      }
      seenCols.add(key); // an unplaceable bucket is skipped once, not retried per row
    }
    if (!seenRows.has(c.y)) {
      rows.push(c.y);
      seenRows.add(c.y);
    }
  }

  // THE COLUMNS IN EDGE ORDER (`inEdgeOrder`, the histogram's rule): which column is last — the one whose
  // press keeps its top edge — is read off the edges, never off where the host put its cells in its array
  const cols = inEdgeOrder(found);

  // the frame's domain when a frame gave one, the buckets' own span otherwise (../primitives/scales.ts).
  // No buckets at all under a LOGARITHMIC axis falls back to [0, 0] rather than the ordinary [0, 1] —
  // see `VizHistogram`'s identical fallback and `extentFor`'s doc for why [0, 1] would otherwise be
  // misread by `logDomain` as a real positive span instead of "nothing was placeable at all".
  const [d0, d1] = domainOr(props.domain?.x, cols.length > 0 ? [cols[0]!.p0, cols[cols.length - 1]!.p1] : xKind === 'log' ? [0, 0] : [0, 1], xKind);
  // …and the words for a column outside the span it was GIVEN (`outsideNotes`, the one owner): one that
  // starts before the span or ends after it is drawn at its true place, past the plot's edge
  const outsideAxes: OutsideAsk[] = [
    { channel: 'x', given: props.domain?.x, values: cols.map((c) => [c.p0, c.p1] as const), noun: ['column', 'columns'], undeclared: true, ...(xKind === undefined ? {} : { kind: xKind }), ...(cols.length > 0 && typeof cols[0]!.x0 === 'string' ? { format: dateOfEpoch } : {}) },
  ];
  const axes = props.axes ?? true;
  const { padL, maxChars } = labelGutter(width);
  const x = scaleFor(xKind)(d0, d1, padL, width - PAD.r);
  // the input cells whose bucket the transform could not place: the marks not drawn
  const excluded = excludedCols.size === 0 ? 0 : data.filter((c) => excludedCols.has(`${c.x0}`)).length;
  const { excluded: unheld, noValue: missing, outside, hasOutside, groups, report, linesAt } = useMarkWarnings(outsideAxes, { excluded, noValue });
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`), decided
  // before the plot is laid out, so the first render is already right
  const top = PAD.t + noteRoom(groups);
  const plotBottom = height - PAD.b;
  const plotH = plotBottom - top;
  const rowH = rows.length > 0 ? plotH / rows.length : plotH;
  const rowIndex = categoryIndex(rows, row => row);
  const rowY = (label: string): number => top + rowIndex(label) * rowH;
  /** The rect a cell is drawn as: 1 px inside its column and its row, at least 1 px each way. The one owner, read by the drawing and the locate port alike. */
  const cellRect = (c: ColumnGeom, yLabel: string): { readonly x: number; readonly y: number; readonly width: number; readonly height: number } => {
    const px0 = x(c.p0);
    return { x: px0 + 1, y: rowY(yLabel) + 1, width: Math.max(1, x(c.p1) - px0 - 2), height: Math.max(1, rowH - 2) };
  };

  const counts = new Map(data.map((c) => [`${c.x0}|${c.y}`, c.count]));
  const screenMark = useMarkScreen(props.screen, svgRef, ['heatmap', viewId, xField, yField, countLabel], input.length,
    counts.size !== data.length ? 'ambiguous' : undefined);
  const max = Math.max(0, ...data.map((c) => c.count));

  // WHAT EACH ROW LABEL STANDS FOR — the y side of this chart's cell is a BAND, so the value it
  // addresses is the one the ROWS hold under that label and never the label itself (`slotPress` →
  // `slotValues`, the one owner the bar's click and the band line's tap ask). Folded ONCE per row
  // label, because both readers below need it: the outline (a landed cell holds the typed value, so a
  // comparison against the label would never match its own clause) and the gesture. A row a press
  // cannot address — the labels name several values — is answered with the owner's own sentence.
  const ySlotRows = data.map((c) => ({ name: c.y, cell: c.yCell }));
  const pressedY = new Map(rows.map((y) => [y, slotPress(y, ySlotRows)] as const));
  // WHAT A PRESS ON EACH COLUMN SELECTS on the x side: the bucket as the bins count it, through the
  // histogram's own press (`pressedRange` → the library's one owner, `binRange`) over the columns this
  // chart draws, sorted by their edges above — every column leaves out its top edge, the last keeps it
  const bucketEdges = cols.map(edgesOf);
  const xSide = (c: ColumnGeom): readonly [unknown, unknown] => pressedRange(bucketEdges, cols.indexOf(c));
  // the view's OWN live cell, from the addressable fold — the outline and the toggle both read it
  const own = selection ? selfSelectedCell(selection) : null;
  // every row label in `rows` came from `data`, so the fold above has an answer for each one
  const onRow = (y: string): boolean => {
    const press = pressedY.get(y)!;
    return own !== null && !('note' in press) && JSON.stringify(own.values[1]) === JSON.stringify(press.value);
  };
  // WHAT IS DRAWN (the histogram's rule): a cell is outlined when its row is the y value in force and its
  // column lies inside the x range in force, by position — each end placed at its value (`endValue`, so a
  // left-out end is placed where it is), a date by its epoch, a number only when finite. A cell in force is
  // always shown, whatever range a press on it would land: an old closed range, an agent's, a wider one.
  const xSideHeld = own !== null && Array.isArray(own.values[0]) ? (own.values[0] as readonly unknown[]) : null;
  const placeBound = (bound: unknown): number | null => (typeof bound === 'string' ? edgePos(bound) : finiteBound(bound));
  const heldLo = xSideHeld === null ? null : placeBound(endValue(xSideHeld[0]));
  const heldHi = xSideHeld === null ? null : placeBound(endValue(xSideHeld[1]));
  const isDrawnInForce = (c: ColumnGeom, y: string): boolean => heldLo !== null && heldHi !== null && c.p0 >= heldLo && c.p1 <= heldHi && onRow(y);
  // WHAT A PRESS DOES: it clears only when the range it lands IS the range in force — compared end by end
  // (`isRangeInForce` → `sameRange`: a carried copy of the pair is not the recorded object, and a left-out
  // end must match a left-out end). Only then does the cell say "click to clear" and stand `aria-pressed`.
  const isSelected = (c: ColumnGeom, y: string): boolean => onRow(y) && isRangeInForce(own!.values[0], xSide(c));

  const emitCell = (c: ColumnGeom, y: string): void => {
    if (isSelected(c, y)) {
      // clicking the selected cell again CLEARS the whole cell — both constraints release
      onEmit?.({ rawValue: null, encoding: { kind: 'cell', fields: [xField, yField] } });
      return;
    }
    const press = pressedY.get(y)!;
    if ('note' in press) {
      announce(press.note);
      return;
    }
    // `edgesOf` keeps both edges of a column of one kind, so the range is a side the cell rail holds
    onEmit?.({ rawValue: [xSide(c) as CellSide, press.value], encoding: { kind: 'cell', fields: [xField, yField] } });
  };

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);

  // WHERE IS IT ON SCREEN (`./locate`): the bucket axis and the band of rows, read only when the host asks. A
  // cell is the rect drawn for one column and one row, the two bands of D3's and Vega's heatmap; it is found by
  // the bucket a press on it selects, so a range that spans several columns, or part of one, names no cell.
  const isDate = cols.length > 0 && typeof cols[0]!.x0 === 'string';
  const readX = (value: LocateValue): number | null => (isDate ? dateValue(value) : typeof value === 'number' ? value : null);
  type Side = LocateValue | readonly [LocateValue, LocateValue];
  /** The drawn column and row a cell names, or why it names none. */
  type DrawnCell = { readonly col: ColumnGeom; readonly row: string };
  const cellOf = (xSide: Side, ySide: Side): DrawnCell | { readonly missing: NoPlaceReason } => {
    // a heatmap cell is one bucket by one row: one value on x, or a range of rows, is no cell of it
    if (!Array.isArray(xSide) || Array.isArray(ySide)) return { missing: 'no-mark' };
    const ends = xSide as readonly [LocateValue, LocateValue];
    const a = readX(ends[0]);
    const b = readX(ends[1]);
    if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) || typeof ySide !== 'string') return { missing: 'not-placeable' };
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const col = cols.find((c) => c.p0 === lo && c.p1 === hi);
    if (col === undefined) {
      // a bucket the chart was given but could not place on its axis is held, not drawn
      if (data.some((c) => edgePos(c.x0) === lo && edgePos(c.x1) === hi)) return { missing: 'not-drawn' };
      const [low, high] = [Math.min(d0, d1), Math.max(d0, d1)];
      return lo < low || hi > high ? { missing: 'outside-domain' } : { missing: 'no-mark' };
    }
    if (unknown.has(`${col.x0}|${ySide}`)) return { missing: 'not-drawn' };
    return seenRows.has(ySide) ? { col, row: ySide } : { missing: 'no-mark' };
  };
  const boxOfCell = (col: ColumnGeom, row: string): SvgBox => {
    const r = cellRect(col, row);
    return rectBox(r.x, r.y, r.width, r.height);
  };
  const cellAt = boundsIndex<DrawnCell>(
    () => rows.flatMap(row => cols.filter(col => !unknown.has(`${col.x0}|${row}`)).map(col => ({ col, row }))),
    cell => boxOfCell(cell.col, cell.row),
  );
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: padL, right: width - PAD.r, top, bottom: plotBottom },
    // with no column and no domain a frame declared, the chart draws no bucket and no edge: no scale on x
    ...(cols.length > 0 || props.domain?.x !== undefined ? { x: { type: 'number' as const, scale: x, ...(xKind === undefined ? {} : { kind: xKind }), read: readX, field: xField } } : {}),
    ...(rows.length > 0 ? { y: { type: 'band' as const, categories: rows, from: top, to: plotBottom, field: yField } } : {}),
    mark: (name): MarkAnswer => {
      if (name.by !== 'cell') return { missing: 'not-answered' };
      const cell = cellOf(name.x, name.y);
      return 'missing' in cell ? cell : drawnBox(boxOfCell(cell.col, cell.row));
    },
    // buckets may overlap: a press lands on the cell drawn last there, row by row and column by column as drawn below
    onTop: (name, at) => {
      // asked only of a mark `mark` above answered with a box, so a cell this chart draws
      const asked = name as Extract<MarkName, { readonly by: 'cell' }>;
      const cell = cellOf(asked.x, asked.y) as DrawnCell;
      const on = cellAt(at);
      return on !== undefined && on.col === cell.col && on.row === cell.row;
    },
  }));

  // x edge ticks, thinned by available pixels (`./edgeTicks.ts`, shared with the histogram)
  const edges = edgeTicks(cols, x, width - padL - PAD.r);

  const legendW = 18;
  const legendX = (i: number): number => padL + i * (legendW + 2);
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = plotRoomRefusal('heatmap', { width, height }, {
    // the margins at a size: the label gutter the width gives, the top grown by the notes' lines as above
    layoutAt: (at) => { const lines = linesAt({ excluded }); return { plot: { width: at.width - labelGutter(at.width).padL - PAD.r, height: at.height - PAD.t - lines.room - PAD.b }, entries: lines.entries }; },
    ...(axes
      ? {
          labelsFit: {
            // the edge labels under the columns, chosen by the same rule on a plot that long
            width: (length: number) => { const at = scaleFor(xKind)(d0, d1, 0, length); return edgeLabelsFit(cols, edgeTicks(cols, at, length), at); },
            // one row label per row: each row at least a line of tick text and the gap the axes keep
            height: (length: number) => length / Math.max(1, rows.length) >= TICK_LINE_PX + TICK_GAP_PX,
          },
        }
      : {}),
  }, view);
  const name = props.ariaLabel ?? `${countLabel} by ${xName} and ${yName}`;
  // Count cells in the actual drawing pass. A sparse grid paints neutral cells
  // for absent combinations but leaves an explicit missing count blank.
  let cells = 0;
  let supplied = 0;
  const picture = cramped !== undefined ? <>{report}<ChartRefusal sentence={cramped} /></> : (
    <>
      <svg
        ref={svgRef}
        className={`vzf-chart vzf-heatmap${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={name + excludedNote(unheld) + noValueNote(missing) + outside.map((note) => ` — ${note}`).join('')}
      >
        {/* cells: color = count on the shared ramp; 0 = the honest neutral */}
        {rows.map((yLabel) =>
          cols.map((c) => {
            if (unknown.has(`${c.x0}|${yLabel}`)) return null;
            const value = counts.get(`${c.x0}|${yLabel}`);
            cells++;
            if (value !== undefined) supplied++;
            const count = value ?? 0;
            const hasData = count > 0 && max > 0;
            const drawn = isDrawnInForce(c, yLabel);
            const clears = isSelected(c, yLabel);
            const rect = cellRect(c, yLabel);
            const range = `${edgeLabel(c.x0)}–${edgeLabel(c.x1)}`;
            return (
              <rect
                key={`${c.x0}|${yLabel}`}
                ref={value !== undefined && value >= 0 && c.p0 >= d0 && c.p1 <= d1 ? screenMark?.({
                  address: [c.x0, c.x1, yLabel], label: `${range} × ${yLabel}`, measure: value, outline: markOutline(drawn),
                }) : undefined}
                className={`vzf-heatcell${hasData ? '' : ' vzf-heatcell-empty'}${drawn ? ' vzf-selected' : ''}`}
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx={2}
                fill={hasData ? `var(--vzf-seq-${rampStep(count, max)})` : EMPTY_FILL}
                role="button"
                tabIndex={0}
                aria-pressed={clears}
                aria-label={
                  hasData
                    ? `${xName} ${range} and ${yName} ${yLabel} · ${amountText(count, countLabel)}`
                    : `${xName} ${range} and ${yName} ${yLabel} · no ${countLabel}`
                }
                data-cell={`${c.x0}|${yLabel}`}
                onClick={() => emitCell(c, yLabel)}
                onKeyDown={keyActivates(() => emitCell(c, yLabel))}
              >
                <title>
                  {hasData
                    ? `${range} × ${yLabel} · ${amountText(count, countLabel)} · click to ${clears ? 'clear' : 'select'}`
                    : `${range} × ${yLabel} · no ${countLabel} under the current selection`}
                </title>
              </rect>
            );
          }),
        )}
        {/* y category labels (row headers) — absent while the FRAME draws one merged guide for the stack */}
        {axes && rows.map((yLabel) => (
          <text key={yLabel} className="vzf-tick vzf-heat-row" x={padL - 6} y={rowY(yLabel) + rowH / 2 + 3} textAnchor="end">
            {fitLabel(yLabel, maxChars)}
          </text>
        ))}
        {/* x baseline + edge ticks — the emitted intervals name exactly these edges */}
        {axes && <line className="vzf-axis" x1={padL} y1={plotBottom} x2={width - PAD.r} y2={plotBottom} />}
        {axes && edges.map((e, i) => (
          <g key={`e${i}`}>
            <line className="vzf-axis" x1={x(e.pos)} y1={plotBottom} x2={x(e.pos)} y2={plotBottom + 4} />
            <text className="vzf-tick" x={x(e.pos)} y={plotBottom + 16} textAnchor="middle">
              {e.label}
            </text>
          </g>
        ))}
        {/* legend: the shared five-step ramp; honest absence line when empty (the map precedent) */}
        <g className="vzf-heat-legend" aria-hidden="true">
          {Array.from({ length: SEQ_RAMP_STEPS }, (_, i) => (
            <rect key={i} className="vzf-map-swatch" x={legendX(i)} y={height - 30} width={legendW} height={8} rx={2} fill={`var(--vzf-seq-${i + 1})`} />
          ))}
          {max > 0 ? (
            <text className="vzf-map-minmax" x={legendX(SEQ_RAMP_STEPS) + 4} y={height - 22}>
              0 – {amountText(max, countLabel)}
            </text>
          ) : (
            <text className="vzf-map-note" x={legendX(0)} y={height - 22}>
              no {countLabel} under the current selection
            </text>
          )}
        </g>
        {/* the two interactive axis labels — both re-encode affordances */}
        {axes && <AxisLabel x={(padL + width - PAD.r) / 2} y={height - 8} text={xName} channel="x" field={xField} onOpen={openPicker} {...(xTitle.declared ? { room: width - padL - PAD.r } : {})} />}
        {axes && <AxisLabel x={14} y={(top + plotBottom) / 2} text={yName} channel="y" field={yField} rotate={-90} onOpen={openPicker} {...(yTitle.declared ? { room: plotBottom - top } : {})} />}
        {/* what a transform could not place and a column outside its span: one stack in the top margin
            (`MarginNotes`), never inside the plot or over an axis label; the accessible name carries the same */}
        <MarginNotes groups={groups} x={padL} y={PAD.t - 4} />
        {report}
        <desc>{`view ${viewId}: click a cell to select ${xName} and ${yName} together; click it again to clear`}</desc>
      </svg>
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? 'x'}
        columns={columns}
        fits={fits}
        currentField={pickerChannel === 'y' ? yField : xField}
        compatible={(channel, column) => (channel === 'y' ? yCompat(channel, column) : defaultCompat(channel, column))}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
  useChartDescription(() => ({
    viewId, kind: 'heatmap', title: name, unavailable: cramped, columns, fieldLabels: props.fieldLabels,
    channels: {
      x: { field: xField, label: xName, scale: isDate ? 'date' : xKind ?? 'linear', domain: cols.length || props.domain?.x ? x.domain : undefined },
      y: { field: yField, label: yName, scale: 'band', domain: rows },
      color: { label: countLabel, scale: 'quantized', domain: max > 0 ? [0, max] : undefined },
    },
    marks: hasOutside ? undefined : cells, omitted: input.length - supplied, selection,
    actions: [
      ...(onEmit && cells ? ['select'] : []),
      ...(axes && (onReencodeRequest || onReencode) ? ['reencode'] : []),
    ],
    details: { rows: rows.length, columns: cols.length, sparseCells: cells - supplied, outsideAxis: hasOutside },
  }));
  return picture;
}
