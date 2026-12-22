/**
 * WHAT A CHART WITH A WINDOW SAYS ON SCREEN: the range it shows, that nothing
 * is filtered, when no mark falls inside, what it could not draw, and the
 * view's `windowNote` — and a visible "reset" control. A person must always be
 * able to tell a windowed chart from a whole one, and to get back to the whole
 * one.
 *
 * The words are the core's (`vizfootprint/session` · `windowShownWords`, the
 * one owner of a window's words): never "zoomed in", because a window wider
 * than the data is not a zoom; two bounds are never said as one number; a date
 * is said as written, time and all. While a window a person made waits for its
 * record the words end "not recorded yet" (`./chartWindow.ts` ·
 * `windowWordsNow`): the picture is ahead of the record, and says so.
 *
 * Drawn at the plot's top right, inside the plot, over the marks (with a halo in
 * the surface colour so it reads over them). The reset control is a button in
 * the chart's own markup (`role="button"`, Enter or Space or a click), shown
 * only while a window is drawn and the chart can record the reset (`onReset`).
 * It carries the class the brush already leaves alone (`.vzf-axis-group`), so
 * pressing it never starts a drag or clears a selection, and a hook the
 * pointer finds it by (`data-vzf="window-reset"`).
 */
import type { JSX } from 'react';
import { windowWordsNow, type WindowShown } from './chartWindow.js';
import { wrapWords } from '../../primitives/nothingDrawn.js';
import { squeezedLength } from '../../primitives/scales.js';
import { keyActivates } from '../../primitives/pointSelect.js';

export interface WindowNoteProps extends WindowShown {
  /** The plot's right edge and top, in the chart's viewBox. */
  readonly right: number;
  readonly top: number;
  /** Show the whole range again. Absent = the chart cannot record it, and no control is drawn. */
  readonly onReset?: () => void;
  /** A window a person made is sent and its record has not answered: the words say it is not recorded yet. */
  readonly waiting?: boolean;
}

export function WindowNote(props: WindowNoteProps): JSX.Element | null {
  const words = windowWordsNow(props, props.waiting === true);
  if (words === '') return null;
  const { right, top } = props;
  const onReset = props.shown.length > 0 ? props.onReset : undefined;
  const resetWidth = 44;
  const textRight = onReset === undefined ? right - 4 : right - resetWidth - 8;
  // The words of a date window can exceed a narrow chart, whichever way its days
  // are written. Wrap at spaces and fit an individual timestamp even when the
  // reset takes room.
  const room = textRight - 6;
  const lines = props.shown.some(s => typeof s.lo === 'string')
    ? wrapWords(words, room) : [words];
  return (
    <g className="vzf-window-note" data-window-note="">
      <text className="vzf-window-words" x={textRight} y={top + 13} textAnchor="end">
        {lines.length === 1 ? words : lines.map((line, i) =>
          <tspan key={i} x={textRight} dy={i ? 13 : 0} textLength={squeezedLength(line, room)} lengthAdjust="spacingAndGlyphs">
            {i ? ' ' : ''}{line}
          </tspan>)}
      </text>
      {onReset !== undefined && (
        <g
          className="vzf-axis-group vzf-window-reset"
          data-vzf="window-reset"
          role="button"
          tabIndex={0}
          aria-label="Reset the window: show the whole range"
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
