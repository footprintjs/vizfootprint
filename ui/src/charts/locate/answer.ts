/**
 * THE ANSWER IN THE CHART'S OWN UNITS — pure. A chart describes its scales and
 * its marks as they are at the moment of asking (`PlotGeometry`), and this
 * applies them to a question, in SVG user units. `viewport.ts` then carries the
 * answer to the page.
 *
 * Each scale is applied as D3 applies a scale (`x(value)`), and a band as a
 * band scale places a category (`x(category)` at its slot, the slot's middle
 * for a position). Nothing is clamped: a value outside the domain has no place.
 *
 * A question that names its `field` is answered only by a channel that says it
 * shows that field (`field` below); any other channel answers `other-field`,
 * before the value is read, because the value means nothing there.
 */
import { rowIdText } from 'vizfootprint/def';
import type { LocateChannel, LocateQuestion, LocateValue, MarkName, NoPlaceReason } from '../../contract/locate.js';
import { bandStart, bandWidth, placeable, type LinearScale, type ScaleKind } from '../../primitives/scales.js';
import { insidePlot, middleOf, rectHolds, type SvgPoint } from './press.js';

/** A box in SVG user units. */
export interface SvgBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A numeric (or date) scale as the chart drew it. */
export interface NumberChannel {
  readonly type: 'number';
  /** The scale the marks were placed with. Its `domain` is the domain a value must lie in. */
  readonly scale: LinearScale;
  /** Its curve; `log` places only values above zero. */
  readonly kind?: ScaleKind;
  /** How a question's value becomes the scale's number (a date axis reads an ISO string as its epoch); `null` = not a value it holds. Default: numbers only. */
  readonly read?: (value: LocateValue) => number | null;
  /** The field this channel shows now; absent = it shows no field (a count) or does not say. */
  readonly field?: string;
}

/** A band of categories as the chart drew it: equal slots from `from` to `to`, in order. */
export interface BandChannel {
  readonly type: 'band';
  readonly categories: readonly string[];
  readonly from: number;
  readonly to: number;
  /** The field whose values the categories are; absent = the band does not say. */
  readonly field?: string;
}

export type ChannelGeometry = NumberChannel | BandChannel;

/** Where a mark is, or why it has none. */
export type MarkAnswer = SvgBox | { readonly missing: NoPlaceReason };

/**
 * A legend whose entries a press acts on (`../legend`): each entry picks one
 * group of the field the chart shows as colour. Its entries stand outside the
 * plot and never overlap, so a press at an entry's middle lands on it.
 */
export interface LegendGeometry {
  /** The field whose values the entries name. */
  readonly field: string;
  /** An entry's box, by the group it picks; `not-drawn` for a group cut into the last entry. */
  readonly entry: (category: string) => MarkAnswer;
  /** The drawing the legend lies in (the SVG's own box): an entry whose middle lies outside it cannot be pressed. */
  readonly drawing: SvgBox;
}

/** What a chart says about itself at the moment of asking. */
export interface PlotGeometry {
  /** Drawn marks, including ones with the same row id, for non-interactive chart outlines. */
  readonly findingMarks?: (finding: Extract<import('vizfootprint/session').ChartFinding, { kind: 'marks' }>) => Iterable<import('../../annotations/geometry.js').FindingMark>;
  /** The plot area, inside the margins. */
  readonly plot: SvgBox;
  /** The edge the y axis stands on. Default `'left'`. */
  readonly yAxis?: 'left' | 'right';
  readonly x?: ChannelGeometry;
  readonly y?: ChannelGeometry;
  /** A mark's own box; absent = the chart names no marks. */
  readonly mark?: (name: MarkName) => MarkAnswer;
  /** The field whose values name its category marks when no band shows them (a map's regions); absent = only a band says it. */
  readonly categoryField?: string;
  /**
   * Whether a press at this point lands on the named mark: asked at the middle of its box, on a chart whose
   * marks can overlap (a heatmap's buckets, a network's nodes, a map's regions), with `topmostAt`
   * (`./press.ts`). Absent = the chart's marks do not overlap.
   */
  readonly onTop?: (name: MarkName, at: SvgPoint) => boolean;
  /**
   * The chart's pressable legend, absent when it draws none or its entries take no press. A category its
   * marks do not answer (`not-answered`) is answered by the legend entry that picks it.
   */
  readonly legend?: LegendGeometry;
}

/** The answer before it reaches the page. */
export type SvgPlace =
  | { readonly found: true; readonly kind: 'position'; readonly x: number; readonly y: number }
  | { readonly found: true; readonly kind: 'box'; readonly box: SvgBox }
  | { readonly found: false; readonly reason: NoPlaceReason };

type Span = { readonly from: number; readonly to: number } | { readonly missing: NoPlaceReason };

const numberOf = (value: LocateValue): number | null => (typeof value === 'number' ? value : null);

/** Where one value lies along a channel: a pixel span (a band's slot, or one pixel wide for a number), or why it has none. */
function spanOf(channel: ChannelGeometry | undefined, value: LocateValue, field?: string): Span {
  if (channel === undefined) return { missing: 'no-scale' };
  if (field !== undefined && channel.field !== field) return { missing: 'other-field' };
  if (channel.type === 'band') {
    if (typeof value !== 'string') return { missing: 'not-placeable' };
    const at = channel.categories.indexOf(value);
    if (at < 0) return { missing: 'outside-domain' };
    const width = bandWidth(channel.from, channel.to, channel.categories.length);
    const start = bandStart(channel.from, width, at);
    return { from: start, to: start + width };
  }
  const v = (channel.read ?? numberOf)(value);
  if (v === null || !Number.isFinite(v) || !placeable(channel.kind, v)) return { missing: 'not-placeable' };
  const [d0, d1] = channel.scale.domain;
  if (v < Math.min(d0, d1) || v > Math.max(d0, d1)) return { missing: 'outside-domain' };
  const px = channel.scale(v);
  return { from: px, to: px };
}

const middle = (span: { readonly from: number; readonly to: number }): number => (span.from + span.to) / 2;

/** The pixel span from one value to another along a channel, in either order. */
function rangeOf(channel: ChannelGeometry | undefined, from: LocateValue, to: LocateValue, field?: string): Span {
  const a = spanOf(channel, from, field);
  if ('missing' in a) return a;
  const b = spanOf(channel, to, field);
  if ('missing' in b) return b;
  return { from: Math.min(a.from, a.to, b.from, b.to), to: Math.max(a.from, a.to, b.from, b.to) };
}

/**
 * Whether a channel shows the field a question names; a question that names none is asked of any channel. A
 * channel the chart draws no scale on (a heatmap with no row yet) shows no other field: what it lacks is a
 * mark, and the chart says so.
 */
const shows = (channel: ChannelGeometry | undefined, field: string | undefined): boolean => field === undefined || channel === undefined || channel.field === field;

const channelOf = (geometry: PlotGeometry, channel: LocateChannel): ChannelGeometry | undefined => (channel === 'x' ? geometry.x : geometry.y);

/** Two spans, one per channel, as a box. */
const boxOf = (x: { readonly from: number; readonly to: number }, y: { readonly from: number; readonly to: number }): SvgBox => ({ left: x.from, right: x.to, top: y.from, bottom: y.to });

/** Apply the chart's geometry to one question. */
export function answerIn(geometry: PlotGeometry, question: LocateQuestion): SvgPlace {
  const { plot } = geometry;
  const across = { x: { from: plot.left, to: plot.right }, y: { from: plot.top, to: plot.bottom } };
  switch (question.kind) {
    case 'value': {
      const span = spanOf(channelOf(geometry, question.channel), question.value, question.field);
      if ('missing' in span) return { found: false, reason: span.missing };
      // across its channel a value stands on the edge its axis is drawn on
      return question.channel === 'x'
        ? { found: true, kind: 'position', x: middle(span), y: plot.bottom }
        : { found: true, kind: 'position', x: geometry.yAxis === 'right' ? plot.right : plot.left, y: middle(span) };
    }
    case 'range': {
      const span = rangeOf(channelOf(geometry, question.channel), question.from, question.to, question.field);
      if ('missing' in span) return { found: false, reason: span.missing };
      return { found: true, kind: 'box', box: question.channel === 'x' ? boxOf(span, across.y) : boxOf(across.x, span) };
    }
    case 'box': {
      const x = rangeOf(geometry.x, question.x[0], question.x[1], question.xField);
      if ('missing' in x) return { found: false, reason: x.missing };
      const y = rangeOf(geometry.y, question.y[0], question.y[1], question.yField);
      if ('missing' in y) return { found: false, reason: y.missing };
      return { found: true, kind: 'box', box: boxOf(x, y) };
    }
    case 'mark': {
      const { mark } = question;
      const answer = geometry.mark?.(mark) ?? { missing: 'not-answered' as const };
      if ('missing' in answer && answer.missing === 'not-answered') return mark.by === 'category' && geometry.legend !== undefined ? legendAnswer(geometry.legend, mark) : { found: false, reason: 'not-answered' };
      // a category named with its field is a category of that field only: a band that shows another (or does not say) holds no such bar
      if (mark.by === 'category' && mark.field !== undefined && geometry.categoryField !== mark.field && ![geometry.x, geometry.y].some((c) => c?.type === 'band' && c.field === mark.field)) return { found: false, reason: 'other-field' };
      // a cell named with its fields is a cell of those fields only, each on its own channel
      if (mark.by === 'cell' && (!shows(geometry.x, mark.xField) || !shows(geometry.y, mark.yField))) return { found: false, reason: 'other-field' };
      if ('missing' in answer) return { found: false, reason: answer.missing };
      // A PRESS AT THE MIDDLE MUST ACT ON THE MARK (`./press.ts`): one drawn outside the plot (past a frame's domain)
      // is outside it, and one another mark covers there is not answered
      const at = middleOf(answer);
      if (!insidePlot(plot, at)) return { found: false, reason: 'outside-domain' };
      if (geometry.onTop?.(mark, at) === false) return { found: false, reason: 'not-answered' };
      return { found: true, kind: 'box', box: answer };
    }
  }
}

/**
 * A category as its legend entry: `other-field` when the question names a field the legend does not show,
 * else the entry's box, kept only where a press at its middle lands inside the drawing (`./press.ts`).
 */
function legendAnswer(legend: LegendGeometry, mark: Extract<MarkName, { readonly by: 'category' }>): SvgPlace {
  if (mark.field !== undefined && mark.field !== legend.field) return { found: false, reason: 'other-field' };
  const box = legend.entry(mark.category);
  if ('missing' in box) return { found: false, reason: box.missing };
  if (!rectHolds(legend.drawing, middleOf(box))) return { found: false, reason: 'not-drawn' };
  return { found: true, kind: 'box', box };
}

/**
 * A mark's box, or `not-drawn` when a side is not a finite number: a datum
 * whose value is NaN or infinite is drawn at no place (`cx="NaN"` paints
 * nothing), so it has no box.
 */
export const drawnBox = (box: SvgBox): MarkAnswer => ([box.left, box.top, box.right, box.bottom].every(Number.isFinite) ? box : { missing: 'not-drawn' });

/**
 * The usual mark lookup over a chart's drawn marks: the first mark the name
 * finds among those drawn; `not-drawn-yet` when it lies past the slices drawn;
 * `not-drawn` when the chart was given it but did not draw it, or drew it at
 * no place; `no-mark` when the chart holds no such mark at all.
 */
export function findMark<M>(marks: readonly M[], drawn: number, matches: (mark: M) => boolean, boxOfMark: (mark: M, at: number) => SvgBox, given?: () => boolean): MarkAnswer {
  const at = marks.findIndex(matches);
  if (at >= 0) return at < drawn ? drawnBox(boxOfMark(marks[at]!, at)) : { missing: 'not-drawn-yet' };
  return given?.() === true ? { missing: 'not-drawn' } : { missing: 'no-mark' };
}

/**
 * Whether a mark's row ids name this row. The asked id is read by the one reading of a row id (`rowIdText`), as the
 * mark's own ids were, so a host that asks for the number `7` (plain JavaScript, past the type) finds the row the
 * hover names `'7'`; an id that names no row (`NaN`, `true`, a number past 2^53 - 1 from zero) finds none.
 */
export const namesRow = (rowIds: readonly (string | undefined)[] | undefined, id: unknown): boolean => {
  const asked = rowIdText(id);
  return asked !== undefined && rowIds !== undefined && rowIds.includes(asked);
};

/** A circle's box. */
export const circleBox = (cx: number, cy: number, r: number): SvgBox => ({ left: cx - r, top: cy - r, right: cx + r, bottom: cy + r });

/** A rect's box. */
export const rectBox = (x: number, y: number, width: number, height: number): SvgBox => ({ left: x, top: y, right: x + width, bottom: y + height });
