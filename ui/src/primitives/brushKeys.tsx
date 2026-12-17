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

import {
  useId,
  useRef,
  useState,
  type JSX,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { BandRange } from './brushAxis.js';
import { endSaid, type Continues } from './rangeInForce.js';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect.js';
import {
  saidAs,
  type Said,
  type KeyAxis,
  type KeptEnds,
  NEAR,
  type Span,
  type Ends,
  type Line,
  lineOf,
  clampTo,
  onPlot,
  lowest,
  highest,
} from './keyboard/axis.js';
import { keyboardRange } from './keyboard/range.js';

export {
  type Said,
  type BrushKeyOptions,
  type KeyAxis,
  type LandedEnd,
  type KeptEnds,
  STEPS_ACROSS,
  BIG_STEP,
  valueAtThumb,
  valueOnScale,
} from './keyboard/axis.js';

export interface BrushKeys {
  /** The ranges the keys preview, one per axis (svg units, cut at the plot, with the ends that go on past it), or null when they preview nothing. */
  readonly preview: readonly BandRange[] | null;
  /** The controls to draw inside the chart's svg; null when the chart gave no keyboard options. */
  readonly edges: JSX.Element | null;
  /** Drop the preview (a pointer took over). */
  drop(): void;
}

/** The width of a thumb's focus handle, in svg units. */
const HANDLE = 6;

/** What a thumb past the drawn axis adds to its words. */
const BEYOND = ', beyond the drawn axis';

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
  const { inForce, where, shown, started, keyAt } = keyboardRange(lines, draft, setDraft, land, clear);

  const onThumbKey = (at: number, k: 0 | 1) => (ev: ReactKeyboardEvent<SVGRectElement>): void => {
    if (keyAt(at, k, ev.key, ev.shiftKey)) ev.preventDefault();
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
