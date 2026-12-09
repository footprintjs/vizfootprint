/**
 * WHAT A ZOOMED CHART SAYS ON SCREEN: that it shows a window, which one, and a
 * visible "reset" control. A person must always be able to tell a zoomed chart
 * from a whole one, and to get back to the whole one.
 *
 * Drawn at the plot's top right, inside the plot, over the marks (with a halo in
 * the surface colour so it reads over them). The reset control is a button in
 * the chart's own markup (`role="button"`, Enter or Space or a click), shown
 * only where the chart can record the reset (`onReset`). It carries the class
 * the brush already leaves alone (`.vzf-axis-group`), so pressing it never
 * starts a drag or clears a selection.
 */
import { keyActivates } from '../../primitives/pointSelect.js';

/** One channel's window as the chart draws it, in the axis's own words. */
export interface ShownWindow {
  readonly channel: 'x' | 'y';
  readonly from: string;
  readonly to: string;
}

export interface WindowNoteProps {
  /** The windows drawn, x first. */
  readonly shown: readonly ShownWindow[];
  /** The channels whose window was given and could not be drawn: the chart shows their whole range. */
  readonly undrawn?: readonly ('x' | 'y')[];
  /** The plot's right edge and top, in the chart's viewBox. */
  readonly right: number;
  readonly top: number;
  /** Show the whole range again. Absent = the chart cannot record it, and no control is drawn. */
  readonly onReset?: () => void;
}

/** The words a zoomed chart says, for the picture and the accessible name alike. */
export function windowNoteWords(shown: readonly ShownWindow[], undrawn: readonly ('x' | 'y')[] = []): string {
  const parts = shown.map((w) => `${w.channel} ${w.from} – ${w.to}`);
  const said = parts.length === 0 ? '' : `zoomed in: showing ${parts.join(' and ')}; nothing is filtered`;
  const unsaid = undrawn.length === 0 ? '' : `a window on ${undrawn.join(' and ')} could not be drawn, so the whole range is shown`;
  return [said, unsaid].filter((s) => s !== '').join('; ');
}

export function WindowNote(props: WindowNoteProps): JSX.Element | null {
  const words = windowNoteWords(props.shown, props.undrawn);
  if (words === '') return null;
  const { right, top, onReset } = props;
  const resetWidth = 44;
  const textRight = onReset === undefined ? right - 4 : right - resetWidth - 8;
  return (
    <g className="vzf-window-note" data-window-note="">
      <text className="vzf-window-words" x={textRight} y={top + 13} textAnchor="end">{words}</text>
      {onReset !== undefined && (
        <g
          className="vzf-axis-group vzf-window-reset"
          role="button"
          tabIndex={0}
          aria-label="Reset the zoom: show the whole range"
          onClick={onReset}
          onKeyDown={keyActivates<SVGGElement>(onReset)}
          style={{ cursor: 'pointer' }}
        >
          <rect className="vzf-axis-affordance" x={right - resetWidth - 2} y={top + 1} width={resetWidth} height={17} rx={5} />
          <rect className="vzf-axis-hit" x={right - resetWidth - 2} y={top + 1} width={resetWidth} height={17} />
          <text className="vzf-axis-label" x={right - resetWidth / 2 - 2} y={top + 13} textAnchor="middle">reset</text>
        </g>
      )}
    </g>
  );
}
