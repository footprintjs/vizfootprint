/**
 * THE KEYBOARD PATH TO A BRUSH — the two-thumb slider (WAI-ARIA APG, "Slider (Multi-Thumb)") on each axis a
 * brush holds, so a person without a pointer makes the same act a drag makes.
 *
 * - Each edge of the range is a `role="slider"` that says its axis's declared title, which end it is
 *   ("from" / "to"), its value (`aria-valuenow`, `aria-valuetext`) and the axis's limits
 *   (`aria-valuemin`, `aria-valuemax`).
 * - ONE TAB STOP for the whole brush (a roving `tabIndex`): Tab enters at the first edge (the low end of the
 *   first axis) and the next Tab leaves the chart's brush; Space moves to the next edge (Shift+Space to the one
 *   before). Leaving the brush puts the tab stop back on the first edge, so what is drawn is a function of
 *   the record and the chart's state, never of where a reader's focus once was.
 * - The arrow keys move an edge one step, Page Up / Page Down (or Shift with an arrow) ten, Home / End to
 *   the axis's ends; an edge never passes the other end of its range. A step is the chart's own: the
 *   values its completion snaps to (`stops` — a histogram's bucket edges, a line's dates), else one
 *   hundredth of the drawn axis, the same share of what is drawn on a linear, a logarithmic or a date axis.
 * - Moving an edge is a PREVIEW and records nothing. Enter lands the previewed range as ONE act, through
 *   the chart's own completion (the one a release runs), so a key and a drag over the same positions emit
 *   the same bytes. Escape, or leaving the brush, puts the range in force back.
 * - With no range in force the edges stand at the axis's two ends; moving one starts a range.
 */
import { useRef, useState } from 'react';
import type { FocusEvent as ReactFocusEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { BrushAxis, BrushRange } from './brushAxis.js';
import { pointerValue, roundToAxis, type LinearScale, type ScaleKind } from './scales.js';

/** What a chart tells the keyboard edges of one axis. */
export interface BrushKeyOptions {
  /** The axis's title — the field's declared label when there is one (the axis title's own owner). */
  readonly label: string;
  /** What an edge at this svg position says: a number for `aria-valuenow` and its words for `aria-valuetext`. */
  valueAt(px: number): { readonly now: number; readonly text: string };
  /** The svg positions an edge rests on, ascending — what the chart's completion snaps to. Absent: a hundredth of the axis. */
  readonly stops?: readonly number[];
  /** Where an edge's handle is drawn across the plot: its start and length along the other axis. */
  readonly crossStart: number;
  readonly crossSpan: number;
}

/** One axis of the brush, as the keys see it. */
export interface KeyAxis extends BrushKeyOptions {
  readonly axis: BrushAxis;
  /** The plot's two bounds on this axis, in svg units, `min < max`. */
  readonly min: number;
  readonly max: number;
  /** The range in force on this axis (svg units), or null. */
  readonly held: BrushRange | null;
}

export interface BrushKeys {
  /** The ranges the keys preview, one per axis, or null when they preview nothing. */
  readonly preview: readonly BrushRange[] | null;
  /** The edges to draw inside the chart's svg; null when the chart gave no keyboard options. */
  readonly edges: JSX.Element | null;
  /** Drop the preview (a pointer took over). */
  drop(): void;
}

/** Steps across the whole drawn axis when the chart names no stops of its own. */
export const STEPS_ACROSS = 100;
/** How many steps Page Up, Page Down and a shifted arrow take. */
export const BIG_STEP = 10;
/** The width of an edge's focus handle, in svg units. */
const HANDLE = 6;
const NEAR = 1e-9;

type Span = readonly [number, number];
interface Edge { readonly at: number; readonly side: 0 | 1; readonly end: 'from' | 'to' }

/** Does the data rise with the svg position on this axis (an x axis does; a y axis is drawn bottom-up)? */
function rising(axis: KeyAxis): boolean {
  return axis.valueAt(axis.max).now >= axis.valueAt(axis.min).now;
}

/** The edges in the order Space visits them: each axis's "from" then its "to". */
function edgesOf(axes: readonly KeyAxis[]): readonly Edge[] {
  return axes.flatMap((axis, at): Edge[] => rising(axis)
    ? [{ at, side: 0, end: 'from' }, { at, side: 1, end: 'to' }]
    : [{ at, side: 1, end: 'from' }, { at, side: 0, end: 'to' }]);
}

/** `count` steps from `px` towards `toward` (+1 = larger svg position), by the axis's stops or its hundredths. */
function stepped(axis: KeyAxis, px: number, toward: number, count: number): number {
  const stops = axis.stops;
  if (stops !== undefined && stops.length > 0) {
    const ahead = toward > 0 ? stops.filter((s) => s > px + NEAR) : stops.filter((s) => s < px - NEAR).reverse();
    return ahead.length === 0 ? px : ahead[Math.min(count, ahead.length) - 1]!;
  }
  return px + toward * count * ((axis.max - axis.min) / STEPS_ACROSS);
}

/** The axis's end in svg units: its lowest value's position, or its highest. */
function endOf(axis: KeyAxis, value: 'min' | 'max'): number {
  const stops = axis.stops !== undefined && axis.stops.length > 0 ? axis.stops : [axis.min, axis.max];
  const atLow = (value === 'min') === rising(axis);
  return atLow ? stops[0]! : stops[stops.length - 1]!;
}

/**
 * What an edge says on a number axis: the value under it as the brush records it (`pointerValue` — the
 * axis's own end at the plot's edge), shown rounded to what the axis can tell apart (`roundToAxis`).
 */
export function valueOnScale(scale: LinearScale, kind?: ScaleKind): BrushKeyOptions['valueAt'] {
  return (px) => {
    const now = pointerValue(scale, px);
    const pixel = Math.abs(scale.invert(px + 1) - scale.invert(px));
    return { now, text: String(roundToAxis(now, Math.abs(scale.domain[1] - scale.domain[0]), kind, pixel)) };
  };
}

const INSTRUCTIONS = 'Arrow keys move this end one step; Page Up and Page Down, or Shift with an arrow, move it ten; Home and End move it to the ends of the axis. Space moves to the next end. Enter selects the range; Escape puts back the range in force.';

export function useBrushKeys(axes: readonly KeyAxis[] | null, land: (spans: readonly Span[]) => void): BrushKeys {
  // a preview belongs to the axes it was made on: when the brushed axes change, it is gone
  const [made, setMade] = useState<{ readonly on: string; readonly spans: readonly Span[] } | null>(null);
  const [active, setActive] = useState(0);
  const thumbs = useRef<(SVGRectElement | null)[]>([]);
  const group = useRef<SVGGElement | null>(null);
  const drop = (): void => setMade(null);
  if (axes === null) return { preview: null, edges: null, drop };
  const on = axes.map((axis) => axis.axis).join();
  const draft = made !== null && made.on === on ? made.spans : null;
  const setDraft = (spans: readonly Span[] | null): void => setMade(spans === null ? null : { on, spans });

  const clampTo = (axis: KeyAxis, px: number): number => Math.min(axis.max, Math.max(axis.min, px));
  // where each axis's two ends stand now: the preview, else the range in force, else the axis's own two ends
  const current: readonly Span[] = draft ?? axes.map((axis) => (axis.held === null ? [axis.min, axis.max] : [clampTo(axis, axis.held.start), clampTo(axis, axis.held.start + axis.held.span)]));
  const edges = edgesOf(axes);
  const focused = Math.min(active, edges.length - 1);

  const moveTo = (edge: Edge, px: number): void => {
    const axis = axes[edge.at]!;
    const [lo, hi] = current[edge.at]!;
    // an edge never passes the other end of its range (the multi-thumb slider's own rule)
    const next = edge.side === 0 ? Math.min(clampTo(axis, px), hi) : Math.max(clampTo(axis, px), lo);
    setDraft(current.map((span, at): Span => (at !== edge.at ? span : edge.side === 0 ? [next, hi] : [lo, next])));
  };
  const visit = (to: number): void => {
    const next = (to + edges.length) % edges.length;
    setActive(next);
    thumbs.current[next]?.focus();
  };
  const onKeyDown = (edge: Edge, at: number) => (ev: ReactKeyboardEvent<SVGRectElement>): void => {
    const axis = axes[edge.at]!;
    const px = current[edge.at]![edge.side];
    // +1 raises the value; on a y axis that is a smaller svg position
    const up = rising(axis) ? 1 : -1;
    const big = ev.shiftKey ? BIG_STEP : 1;
    switch (ev.key) {
      case 'ArrowRight': case 'ArrowUp': moveTo(edge, stepped(axis, px, up, big)); break;
      case 'ArrowLeft': case 'ArrowDown': moveTo(edge, stepped(axis, px, -up, big)); break;
      case 'PageUp': moveTo(edge, stepped(axis, px, up, BIG_STEP)); break;
      case 'PageDown': moveTo(edge, stepped(axis, px, -up, BIG_STEP)); break;
      case 'Home': moveTo(edge, endOf(axis, 'min')); break;
      case 'End': moveTo(edge, endOf(axis, 'max')); break;
      case ' ': visit(at + (ev.shiftKey ? -1 : 1)); break;
      case 'Escape':
        if (draft === null) return; // nothing previewed: the key is the host's
        setDraft(null);
        break;
      case 'Enter':
        if (draft === null) return;
        setDraft(null);
        // a range of no length on any axis selects nothing a drag could make: nothing is landed
        if (draft.every(([lo, hi]) => hi > lo)) land(draft);
        break;
      default: return;
    }
    ev.preventDefault();
  };
  const onBlur = (ev: ReactFocusEvent<SVGGElement>): void => {
    // leaving the brush puts the range in force back; moving between its own edges does not
    const to = ev.relatedTarget as Node | null;
    if (to === null || !group.current?.contains(to)) {
      setDraft(null);
      setActive(0);
    }
  };

  const element = (
    <g className="vzf-brush-keys" ref={group} onBlur={onBlur}>
      {edges.map((edge, at) => {
        const axis = axes[edge.at]!;
        const px = current[edge.at]![edge.side];
        const vertical = axis.axis === 'y';
        const said = axis.valueAt(px);
        return (
          <rect
            key={at}
            ref={(el) => { thumbs.current[at] = el; }}
            className="vzf-brush-edge"
            role="slider"
            tabIndex={at === focused ? 0 : -1}
            aria-label={`${axis.label}, ${edge.end}`}
            aria-orientation={vertical ? 'vertical' : 'horizontal'}
            aria-valuemin={axis.valueAt(endOf(axis, 'min')).now}
            aria-valuemax={axis.valueAt(endOf(axis, 'max')).now}
            aria-valuenow={said.now}
            aria-valuetext={said.text}
            aria-description={INSTRUCTIONS}
            data-edge={`${axis.axis}-${edge.end}`}
            x={vertical ? axis.crossStart : px - HANDLE / 2}
            y={vertical ? px - HANDLE / 2 : axis.crossStart}
            width={vertical ? axis.crossSpan : HANDLE}
            height={vertical ? HANDLE : axis.crossSpan}
            onFocus={() => setActive(at)}
            onKeyDown={onKeyDown(edge, at)}
          />
        );
      })}
    </g>
  );
  const preview = draft === null ? null : draft.map(([lo, hi]) => ({ start: lo, span: hi - lo }));
  return { preview, edges: element, drop };
}
