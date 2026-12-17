/**
 * THE KEYBOARD PATH TO A BRUSH — the WAI-ARIA multi-thumb slider ("Slider (Multi-Thumb)" in the APG) on each
 * axis a brush holds, so a person without a pointer makes the same act a drag makes.
 *
 * - WITH A RANGE IN FORCE each end is a `role="slider"` thumb, in the tab order (two for a range, four for
 *   a box, always x "from", x "to", then y "from", y "to"). A thumb is named by its axis's title and its end
 *   ("from" / "to") and says the BOUND THE RECORD HOLDS (`aria-valuenow`, `aria-valuetext`), even where that
 *   bound lies past the drawn axis — then its words say so ("beyond the drawn axis", or, for a range wholly
 *   past one end, "the selected range lies outside the drawn axis", job 1's words). Its limits follow the
 *   other thumb, as the pattern has them: "from" runs from the axis's low end to "to", "to" from "from" to
 *   the axis's high end, so an end never passes the other.
 * - WITH NOTHING IN FORCE there is no slider, since a slider at each end of the axis would sound like a
 *   selection of the whole axis: there is ONE control, a button named for the column ("Select a range of
 *   …"). Enter or Space on it starts a preview at the axis's ends and moves to the first thumb.
 * - The arrow keys move a thumb one step, Page Up / Page Down (or Shift with an arrow) ten, Home and End to
 *   its limits. A step is the chart's own: the values its completion snaps to (`stops` — a histogram's
 *   bucket edges, a line's dates, a band's slots), else one hundredth of the drawn axis.
 * - AN END PAST THE DRAWN AXIS (the axis is a window, or the data changed) is still a thumb and a tab stop.
 *   Its handle stands at the plot's edge, the marker that the range goes on past it, and it says its bound
 *   and "beyond the drawn axis". The arrow keys move it from WHERE IT IS, by the same step rule, in data
 *   units: a hundredth of the drawn axis's span either way, or to the next stop in that direction (none lies
 *   past the plot, so outwards it then stays). It is never cut to the plot: an end moved but still past it
 *   lands the value its thumb says. Only an end with no place at all (an open end, or one a logarithm cannot
 *   place) comes in at the plot's edge on its first move inwards. Once on the plot, an end stays on it, as a
 *   drag does.
 * - Delete or Backspace on a thumb clears the range in force: the act a tap on the plot lands, through the
 *   chart's own clear. It needs a chart that says how it clears (`clear`); a preview of nothing in force has
 *   nothing to clear.
 * - Moving a thumb is a PREVIEW and records nothing; the group says so in its name. Enter lands the preview
 *   as ONE act through the chart's own completion (the one a release runs), and an end the person did not
 *   move keeps the bound the record holds, exactly. A preview equal to the range in force lands nothing,
 *   so does a preview just started where no end has been moved (Enter, Enter shapes no range, on one axis or
 *   a box), and so does a range of no width (a drag that short is a tap, which clears; a key never clears). A
 *   range the completion makes nothing of (one that covers no value or no bucket) lands nothing and the preview
 *   stays; the chart says why in the live region. Escape, or leaving the brush, puts the range in force back.
 * - The instructions are hidden text the thumbs point at (`aria-describedby`); its id is React's `useId`,
 *   so it is unique among everything one copy of React draws on a page (two charts over one field, or two
 *   layers of one frame, never share it). Two copies of React on one page each count from the start and can
 *   repeat one: a known limit.
 * - NO POINTER TARGET. Every control here is a keyboard control: the start button covers the whole plot
 *   and a thumb a column of it, so each carries `pointer-events: none` as an INLINE style (`INERT`). A
 *   stylesheet rule of any order or specificity cannot give the pointer back (a frame's upper layer gives
 *   its shapes `pointer-events: auto`), so a mark beneath is always the one pressed. A drag is the chart's
 *   own brush, on its svg; no thumb is dragged.
 */
import { useId, useRef, useState } from 'react';
import type { JSX, FocusEvent as ReactFocusEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { BandRange, BrushAxis } from './brushAxis.js';
import { endSaid, type Continues, type HeldRange } from './rangeInForce.js';
import { pointerValue, roundToAxis, type LinearScale, type ScaleKind } from './scales.js';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect.js';

/** A thumb's words, put in the words of the end it stands on. */
const saidAs = (said: Said, words: (text: string) => string): Said => ({ now: said.now, text: words(said.text) });

/** What a thumb says: a number for `aria-valuenow` and its words for `aria-valuetext`. */
export interface Said {
  readonly now: number;
  readonly text: string;
  /**
   * The bound the record would hold for this position, in the record's own type: the data's own key at a stop
   * (a date as the data writes it, a bucket's edge as its bin holds it). Landed for an end moved past the drawn
   * axis, where the chart's completion cannot read it. Absent: `now`, a number, is the bound.
   */
  readonly bound?: unknown;
}

/** What a chart tells the keyboard path of one axis. */
export interface BrushKeyOptions {
  /** The axis's title — the field's declared label when there is one (the axis title's own owner). */
  readonly label: string;
  /** What a thumb at this svg position says, in the axis's own format. */
  valueAt(px: number): Said;
  /**
   * What a thumb on a bound the record holds says, in the axis's own format; absent or `null`: what its position
   * says. It is asked only of a bound the chart's own reading placed on this axis (the `held` range it handed in).
   */
  say?(bound: unknown): Said | null;
  /** The svg positions a thumb rests on, ascending — what the chart's completion snaps to. Absent: a hundredth of the axis. */
  readonly stops?: readonly number[];
  /** Where a thumb's handle is drawn across the plot: its start and length along the other axis. */
  readonly crossStart: number;
  readonly crossSpan: number;
}

/** One axis of the brush, as the keys see it. */
export interface KeyAxis extends BrushKeyOptions {
  readonly axis: BrushAxis;
  /** The plot's two bounds on this axis, in svg units, `min < max`. */
  readonly min: number;
  readonly max: number;
  /** The range in force on this axis, or null. */
  readonly held: HeldRange | null;
}

/**
 * How each end of a landed range is landed, low value first: `true`, not moved, keeps the record's bound;
 * `false` takes the value the chart's completion reads at its position; `{ value }` is an end moved but
 * still past the drawn axis, landed at the bound its thumb says (`Said.bound`, else its number), since the
 * completion reads only the plot.
 */
export type LandedEnd = boolean | { readonly value: unknown };
/** How the ends of each axis's landed range are landed, one pair per axis. */
export type KeptEnds = readonly (readonly [LandedEnd, LandedEnd])[];

export interface BrushKeys {
  /** The ranges the keys preview, one per axis (svg units, cut at the plot, with the ends that go on past it), or null when they preview nothing. */
  readonly preview: readonly BandRange[] | null;
  /** The controls to draw inside the chart's svg; null when the chart gave no keyboard options. */
  readonly edges: JSX.Element | null;
  /** Drop the preview (a pointer took over). */
  drop(): void;
}

/** Steps across the whole drawn axis when the chart names no stops of its own. */
export const STEPS_ACROSS = 100;
/** How many steps Page Up, Page Down and a shifted arrow take. */
export const BIG_STEP = 10;
/** The width of a thumb's focus handle, in svg units. */
const HANDLE = 6;
const NEAR = 1e-9;
/** What a thumb past the drawn axis adds to its words. */
const BEYOND = ', beyond the drawn axis';

type Span = readonly [number, number];
/** An end of a preview: a position moved to (measured from the axis's low-value end), or the record's own bound. */
type End = number | 'kept';
type Ends = readonly [End, End];

/** One axis measured from its low-value end: a y axis is drawn bottom-up, so its positions run backwards. */
interface Line {
  readonly axis: KeyAxis;
  readonly length: number;
  /** The positions a thumb rests on, ascending, or none. */
  readonly stops: readonly number[];
  px(t: number): number;
  /**
   * The range in force, by data end: where each bound stands along the axis's line, past the plot too
   * (below 0 or above `length`), or ±Infinity for an end with no place on it (an open end). Null: none.
   */
  readonly held: Span | null;
}

function lineOf(axis: KeyAxis): Line {
  const length = axis.max - axis.min;
  const rising = axis.valueAt(axis.max).now >= axis.valueAt(axis.min).now;
  const along = (px: number): number => (rising ? px - axis.min : axis.max - px);
  const stops = (axis.stops ?? []).map(along).sort((a, b) => a - b);
  const h = axis.held;
  let held: Span | null = null;
  if (h?.ends !== undefined) {
    // where each bound stands, past the plot too: a key moves it from there in data units (an open end has no place)
    held = [h.ends[0] === null ? -Infinity : along(h.ends[0]), h.ends[1] === null ? Infinity : along(h.ends[1])].sort((p, q) => p - q) as unknown as Span;
  } else if (h !== null) {
    // a range a host placed without its bounds' positions: an end past the plot has no place but its side
    const [a, b] = [along(h.start), along(h.start + h.span)].sort((p, q) => p - q) as [number, number];
    const low = h.outside === true || h.continues === 'low' || h.continues === 'both';
    const high = h.outside === true || h.continues === 'high' || h.continues === 'both';
    // a range wholly past one end has both its ends there
    held = h.outside === true
      ? (h.continues === 'low' ? [-Infinity, -Infinity] : [Infinity, Infinity])
      : [low ? -Infinity : a, high ? Infinity : b];
  }
  return { axis, length, stops, held, px: (t) => (rising ? axis.min + t : axis.max - t) };
}

const clampTo = (line: Line, t: number): number => Math.min(line.length, Math.max(0, t));
/** Does this position stand on the drawn axis? */
const onPlot = (line: Line, t: number): boolean => t >= -NEAR && t <= line.length + NEAR;
/** The lowest and highest place a thumb rests on: the first and last stop, or the axis's two ends. */
const lowest = (line: Line): number => line.stops[0] ?? 0;
const highest = (line: Line): number => line.stops[line.stops.length - 1] ?? line.length;

/** `count` steps from `t` towards `toward` (+1 = a larger value), by the axis's stops or its hundredths. */
function stepped(line: Line, t: number, toward: number, count: number): number {
  if (line.stops.length > 0) {
    const ahead = toward > 0 ? line.stops.filter((s) => s > t + NEAR) : line.stops.filter((s) => s < t - NEAR).reverse();
    return ahead.length === 0 ? t : ahead[Math.min(count, ahead.length) - 1]!;
  }
  return t + toward * count * (line.length / STEPS_ACROSS);
}

/**
 * THE VALUE AT A THUMB'S POSITION on a number scale: on the plot, the value a pointer there records
 * (`pointerValue` — the axis's own end at its edge); past the plot (an end of a range in force past the drawn
 * axis), the scale's own inverse there, never the axis's end.
 */
export function valueAtThumb(scale: LinearScale, px: number): number {
  const [r0, r1] = scale.range;
  return px < Math.min(r0, r1) || px > Math.max(r0, r1) ? scale.invert(px) : pointerValue(scale, px);
}

/**
 * What a thumb on a number axis says: the value under it ({@link valueAtThumb}), shown to the precision of ONE KEY STEP (a hundredth of the drawn
 * axis), so the words never hide a move: on a linear axis rounded to the step's own decimal place (d3-format's
 * `precisionFixed(step)`: the place of the step's leading digit), on a logarithmic one to the significant
 * digits that tell this step from the next (`roundToAxis`); and written by the axis's own format (`format`,
 * the one its ticks are written by, with its unit; default `String`), which keeps every digit it is handed.
 */
export function valueOnScale(scale: LinearScale, kind?: ScaleKind, format: (value: number) => string = String): BrushKeyOptions['valueAt'] {
  const [r0, r1] = scale.range;
  const stepPx = Math.abs(r1 - r0) / STEPS_ACROSS;
  return (px) => {
    const value = valueAtThumb(scale, px);
    const step = Math.abs(scale.invert(px + stepPx) - scale.invert(px));
    const now = kind === 'log'
      ? roundToAxis(value, 0, 'log', step)
      : step > 0 && Number.isFinite(step) ? toPlace(value, Math.floor(Math.log10(step))) : value;
    return { now, text: format(now) };
  };
}

/** `value` rounded to the decimal place `10^place` (a negative place is a decimal digit), without binary dust. */
function toPlace(value: number, place: number): number {
  if (place < 0) return Number(value.toFixed(Math.min(100, -place)));
  const grain = 10 ** place;
  return Math.round(value / grain) * grain;
}

const MOVE_HELP = 'Tab moves between the ends. Arrow keys move an end one step; Page Up and Page Down, or Shift with an arrow, move it ten; Home and End move it to its limits. Moving an end is a preview: Enter applies it, Escape puts back the range in force.';
const CLEAR_HELP = ' Delete clears the range in force.';
const START_HELP = 'Enter or Space starts a preview at the ends of the axis; nothing is applied until Enter.';
/** A keyboard control is never a pointer target: inline, so no stylesheet rule can undo it (see the header). */
const INERT = { pointerEvents: 'none' } as const;

export function useBrushKeys(axes: readonly KeyAxis[] | null, land: (spans: readonly Span[], kept: KeptEnds) => boolean, clear?: () => void): BrushKeys {
  // a preview belongs to the axes it was made on and to whether each held a range: when either changes, it is gone
  const [made, setMade] = useState<{ readonly on: string; readonly ends: readonly Ends[] } | null>(null);
  const id = useId();
  const group = useRef<SVGGElement | null>(null);
  // focus that was inside the brush stays inside it when the control holding it goes (a start becomes thumbs)
  const inside = useRef(false);
  useIsomorphicLayoutEffect(() => {
    const at = group.current;
    if (!inside.current || at === null || at.contains(document.activeElement)) return;
    at.querySelector<SVGElement>('[tabindex="0"]')?.focus();
  });
  const drop = (): void => setMade(null);
  if (axes === null) return { preview: null, edges: null, drop };

  const lines = axes.map(lineOf);
  const on = axes.map((axis) => `${axis.axis}${axis.held === null ? '' : '*'}`).join();
  const draft = made !== null && made.on === on ? made.ends : null;
  const setDraft = (ends: readonly Ends[] | null): void => setMade(ends === null ? null : { on, ends });
  const inForce = lines.every((line) => line.held !== null);
  // where each end stands: a moved end at its position, a kept end on the record's bound (±Infinity past the plot)
  const where = (at: number, ends: Ends): Span => ends.map((end, k) => (end === 'kept' ? lines[at]!.held![k]! : end)) as unknown as Span;
  const shown: readonly Ends[] | null = draft ?? (inForce ? lines.map((): Ends => ['kept', 'kept']) : null);
  // where the start button's preview begins: an axis that holds a range from it, one that holds none at its ends
  const started = (): readonly Ends[] => lines.map((line): Ends => (line.held !== null ? ['kept', 'kept'] : [lowest(line), highest(line)]));
  const sameEnd = (a: End, b: End): boolean => (a === 'kept' || b === 'kept' ? a === b : Math.abs(a - b) < NEAR);

  const move = (at: number, k: 0 | 1, to: (t: number) => number): void => {
    const line = lines[at]!;
    const ends = shown![at]!;
    const [t0, t1] = where(at, ends);
    const from = k === 0 ? t0 : t1;
    let next = to(from);
    // an end on the plot stays on it, as a drag does; an end past it moves in data units and is never cut to it
    if (Number.isFinite(next) && onPlot(line, from)) next = clampTo(line, next);
    // an end never passes the other (its limits follow the other thumb): it stops at the other on the plot, and
    // where the other lies past the plot it stays where it is, since a value past the axis is no place to stop at
    const other = k === 0 ? t1 : t0;
    if (k === 0 ? next > other : next < other) next = onPlot(line, other) ? other : from;
    // an end that stays past the plot (only a kept one can), or comes back onto its own bound, is the record's bound again
    const back = line.held !== null && Math.abs(next - line.held[k]!) < NEAR;
    const end: End = !Number.isFinite(next) || back ? 'kept' : next;
    const all = shown!.map((e, i): Ends => (i !== at ? e : k === 0 ? [end, e[1]] : [e[0], end]));
    // a preview that is the range in force again is no preview
    setDraft(inForce && all.every((e) => e[0] === 'kept' && e[1] === 'kept') ? null : all);
  };
  const towards = (line: Line, up: 1 | -1, count: number) => (t: number): number =>
    t === -Infinity ? (up > 0 ? lowest(line) : t) : t === Infinity ? (up < 0 ? highest(line) : t) : stepped(line, t, up, count);

  const onThumbKey = (at: number, k: 0 | 1) => (ev: ReactKeyboardEvent<SVGRectElement>): void => {
    const line = lines[at]!;
    const big = ev.shiftKey ? BIG_STEP : 1;
    switch (ev.key) {
      case 'ArrowRight': case 'ArrowUp': move(at, k, towards(line, 1, big)); break;
      case 'ArrowLeft': case 'ArrowDown': move(at, k, towards(line, -1, big)); break;
      case 'PageUp': move(at, k, towards(line, 1, BIG_STEP)); break;
      case 'PageDown': move(at, k, towards(line, -1, BIG_STEP)); break;
      case 'Home': move(at, k, () => lowest(line)); break;
      case 'End': move(at, k, () => highest(line)); break;
      case 'Escape':
        if (draft === null) return; // nothing previewed: the key is the host's
        setDraft(null);
        break;
      case 'Delete': case 'Backspace':
        // the range in force is cleared by the chart's own clear, the act a tap lands; a preview of nothing in force has nothing to clear
        if (clear === undefined || !inForce) return;
        setDraft(null);
        clear();
        break;
      case 'Enter': {
        if (draft === null) return;
        // a preview where no end has moved from where the start button put it is no range the person shaped: nothing lands, the preview stays
        if (!inForce && started().every((ends, i) => sameEnd(ends[0], draft[i]![0]) && sameEnd(ends[1], draft[i]![1]))) break;
        const spans = draft.map((ends, i) => where(i, ends));
        // a range of no width selects nothing a drag could make: nothing is landed, and the preview stays to be widened
        if (spans.some(([t0, t1]) => Number.isFinite(t0) && Number.isFinite(t1) && t1 - t0 < NEAR)) break;
        // the chart's completion decides; when it lands nothing (a range that covers no value, no bucket), it
        // says why in the live region, and the preview stays to be moved
        const landed = land(
          spans.map(([t0, t1], i): Span => {
            const line = lines[i]!;
            const [a, b] = [line.px(clampTo(line, t0)), line.px(clampTo(line, t1))];
            return [Math.min(a, b), Math.max(a, b)];
          }),
          draft.map((ends, i) => ends.map((end): LandedEnd => {
            if (end === 'kept') return true;
            const line = lines[i]!;
            // an end moved but still past the plot lands the bound its thumb says, in the record's own type (the
            // data's key at a stop, never a number read back from a pixel): the completion reads only the plot
            if (onPlot(line, end)) return false;
            const said = line.axis.valueAt(line.px(end));
            return { value: 'bound' in said ? said.bound : said.now };
          }) as unknown as readonly [LandedEnd, LandedEnd]),
        );
        if (landed) setDraft(null);
        break;
      }
      default: return;
    }
    ev.preventDefault();
  };
  const onStartKey = (ev: ReactKeyboardEvent<SVGRectElement>): void => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    setDraft(started());
  };
  const onFocus = (): void => { inside.current = true; };
  const onBlur = (ev: ReactFocusEvent<SVGGElement>): void => {
    // leaving the brush puts the range in force back; moving between its own controls does not, and nor
    // does a control that went away under the focus (a start becoming thumbs)
    const to = ev.relatedTarget as Node | null;
    if (to !== null ? !group.current?.contains(to) : (ev.target as Element).isConnected) {
      inside.current = false;
      setDraft(null);
    }
  };

  const first = axes[0]!;
  const name = axes.length === 1 ? `range of ${first.label}` : `box of ${axes.map((axis) => axis.label).join(' and ')}`;
  const state = shown === null ? 'none in force' : draft !== null ? 'a preview, not applied until Enter' : 'in force';
  const helpId = `${id}-brush-${shown === null ? 'start' : 'keys'}`;
  const bound = (line: Line, k: 0 | 1, t: number): Said => {
    const px = line.px(clampTo(line, t));
    const h = line.axis.held;
    if (h === null || h.bounds === undefined) return line.axis.valueAt(px);
    // an end that leaves its value out is said at its value, in its own words ("less than 30", `endSaid`)
    const end = endSaid(h.bounds, k);
    const said = end === null
      ? { now: line.axis.valueAt(px).now, text: k === 0 ? 'no lower limit' : 'no upper limit' }
      : saidAs(line.axis.say?.(end.value) ?? line.axis.valueAt(px), end.words);
    const where = h.outside === true ? '; the selected range lies outside the drawn axis' : onPlot(line, t) ? '' : BEYOND;
    return { now: said.now, text: said.text + where };
  };

  const controls = shown === null
    ? (
      <rect
        className="vzf-brush-start"
        role="button"
        tabIndex={0}
        aria-label={`Select a ${name}`}
        aria-describedby={helpId}
        style={INERT}
        x={lines.find((l) => l.axis.axis === 'x')?.axis.min ?? first.crossStart}
        y={lines.find((l) => l.axis.axis === 'y')?.axis.min ?? first.crossStart}
        width={(() => { const x = lines.find((l) => l.axis.axis === 'x'); return x === undefined ? first.crossSpan : x.length; })()}
        height={(() => { const y = lines.find((l) => l.axis.axis === 'y'); return y === undefined ? first.crossSpan : y.length; })()}
        onKeyDown={onStartKey}
      />
    )
    : lines.flatMap((line, at) => {
      const ends = shown[at]!;
      const span = where(at, ends);
      // an end moved and still past the plot says the value it stands at, and that it lies beyond the drawn axis
      const moved = (t: number): Said => { const at = line.axis.valueAt(line.px(t)); return onPlot(line, t) ? at : { now: at.now, text: at.text + BEYOND }; };
      const said = ([0, 1] as const).map((k) => (ends[k] === 'kept' ? bound(line, k, span[k]) : moved(span[k])));
      const low = line.axis.valueAt(line.px(lowest(line))).now;
      const high = line.axis.valueAt(line.px(highest(line))).now;
      const vertical = line.axis.axis === 'y';
      return ([0, 1] as const).map((k) => {
        const px = line.px(clampTo(line, span[k]));
        const end = k === 0 ? 'from' : 'to';
        return (
          <rect
            key={`${line.axis.axis}-${end}`}
            className="vzf-brush-edge"
            role="slider"
            tabIndex={0}
            aria-label={`${line.axis.label}, ${end}`}
            aria-orientation={vertical ? 'vertical' : 'horizontal'}
            aria-valuemin={k === 0 ? Math.min(low, said[0]!.now) : said[0]!.now}
            aria-valuemax={k === 0 ? said[1]!.now : Math.max(high, said[1]!.now)}
            aria-valuenow={said[k]!.now}
            aria-valuetext={said[k]!.text}
            aria-describedby={helpId}
            data-edge={`${line.axis.axis}-${end}`}
            style={INERT}
            x={vertical ? line.axis.crossStart : px - HANDLE / 2}
            y={vertical ? px - HANDLE / 2 : line.axis.crossStart}
            width={vertical ? line.axis.crossSpan : HANDLE}
            height={vertical ? HANDLE : line.axis.crossSpan}
            onKeyDown={onThumbKey(at, k)}
          />
        );
      });
    });

  const element = (
    <g className="vzf-brush-keys" role="group" aria-label={`${name}: ${state}`} ref={group} onFocus={onFocus} onBlur={onBlur}>
      <text id={helpId} className="vzf-brush-help" display="none">{shown === null ? START_HELP : inForce && clear !== undefined ? MOVE_HELP + CLEAR_HELP : MOVE_HELP}</text>
      {controls}
    </g>
  );
  const preview = draft === null ? null : draft.map((ends, i) => {
    const line = lines[i]!;
    const [t0, t1] = where(i, ends);
    const [a, b] = [line.px(clampTo(line, t0)), line.px(clampTo(line, t1))];
    // an end past the plot is drawn as going on past it, and a range wholly past one end as the marker at that end
    const low = t0 < -NEAR;
    const high = t1 > line.length + NEAR;
    const continues: Continues | undefined = low && high ? 'both' : low ? 'low' : high ? 'high' : undefined;
    const outside = t1 < -NEAR || t0 > line.length + NEAR;
    return { start: Math.min(a, b), span: Math.abs(b - a), ...(continues === undefined ? {} : { continues }), ...(outside ? { outside: true as const } : {}) };
  });
  return { preview, edges: element, drop };
}
