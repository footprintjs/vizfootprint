import { epochOf, dayOf, placeable, domainOr, type OutsideAsk, dateOfEpoch, scaleFor } from '../../primitives/scales.js';
import type { ColumnView } from '../../adapter/types.js';
import type { Compatibility } from '../../primitives/compat.js';
import type { VizHeatmapProps } from './types.js';
import { useViewRoom } from '../refusal/viewRoom.js';
import { useRef } from 'react';
import { boundField } from '../binding.js';
import { axisTitleOf } from '../axisTitle.js';
import { heatmapPositions } from '../positions/heatmap.js';
import { inEdgeOrder } from '../histogramBins.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { noteRoom } from '../frameWarnings/MarginNotes.js';
import { categoryIndex } from '../locate/index.js';
import { useMarkScreen } from '../markScreen.js';

export const PAD = { r: 16, t: 16, b: 64 };

/**
 * The row-label gutter ADAPTS to the measured cell: a roomy cockpit cell
 * shows full category names; a squeezed one (the 8-cell flow band) keeps the
 * plot usable by tightening the gutter and TRUNCATING the labels — honestly,
 * since every cell's tooltip and aria-label still carry the full name.
 */
export function labelGutter(width: number): { padL: number; maxChars: number } {
  return width >= 300 ? { padL: 74, maxChars: 12 } : { padL: 40, maxChars: 4 };
}

/** A row label fitted to the gutter — full when it fits, `…`-truncated when not. */
export function fitLabel(label: string, maxChars: number): string {
  return label.length > maxChars ? `${label.slice(0, maxChars)}…` : label;
}

/** An x edge's position on the linear axis — numbers as-is, ISO dates by epoch. */
export function edgePos(edge: number | string): number | null {
  return typeof edge === 'number' ? edge : epochOf(edge);
}

/** An x edge's short label — numbers to ≤2 decimals, dates to their day. */
export function edgeLabel(edge: number | string): string {
  return typeof edge === 'number' ? String(Math.round(edge * 100) / 100) : dayOf(edge);
}

/**
 * A bucket's edges, typed for the cell rail's homogeneous interval side.
 * Both edges come from ONE host `equalWidthBins` call, which never mixes
 * domains — a pathological mixed pair degrades to the string domain (where
 * the evaluator's no-coercion rule simply matches nothing), never a crash.
 */
export function edgesOf(c: { readonly x0: number | string; readonly x1: number | string }): { readonly x0: number | string; readonly x1: number | string } {
  return typeof c.x0 === 'number' && typeof c.x1 === 'number' ? c : { x0: String(c.x0), x1: String(c.x1) };
}

/** One positionable x column (a bucket): its edges + axis positions. */
export interface ColumnGeom {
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
export function yCompat(channel: string, column: ColumnView): Compatibility {
  if (column.type === 'string' || column.type === 'number') return { ok: true };
  return { ok: false, reason: `${channel} needs a category (string) or numeric column — "${column.field}" is ${column.type}` };
}

export function useCellLayout(props: VizHeatmapProps) {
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
  return {
    data, rows, cols, selection, onEmit, xField, yField, onReencodeRequest, d0, d1, unknown,
    seenRows, cellRect, svgRef, padL, width, top, plotBottom, x, xKind, height, linesAt, excluded,
    axes, view, countLabel, xName, yName, report, unheld, missing, outside, counts, max,
    screenMark, rowY, rowH, maxChars, xTitle, yTitle, groups, viewId, columns, fits, onReencode,
    hasOutside, input,
  } as const;
}
