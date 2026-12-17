/**
 * THE PLOT'S KEYBOARD CONTROL FOR ITS WINDOW: one tab stop over the plot, so a
 * person without a pointer zooms, moves and resets the window as a wheel, a pan
 * and the reset control do (`./useWindowGestures.ts` · `onKeyDown`).
 *
 * The keys are a web map's (Leaflet's keyboard handler): `+` or `=`
 * zooms in and `-` zooms out, each by half or double the span about the middle
 * of the plot; an arrow key moves the window a tenth of its span along its
 * axis; `0` shows the whole range again. The control says them
 * (`aria-describedby`), and says the window it shows in its name.
 *
 * Its role is `application`: these keys must reach the chart, and a screen
 * reader hands the arrow keys through only to a widget. No listed widget role
 * is a pan-and-zoom surface, which is what the role is for.
 *
 * NO POINTER TARGET, as the brush's keyboard controls are not: it covers the
 * whole plot, so it carries `pointer-events: none` inline and a mark beneath is
 * always the one pressed.
 *
 * IT IS THE PLOT'S BOX, so it carries the plot's one marker of a window that
 * waits for its record: `data-vzf="window-waiting"` between a person's act
 * being sent and the host's answer, for a host to style.
 */
import { useId } from 'react';
import type { JSX, KeyboardEvent } from 'react';
import type { WindowChannelName } from './useWindowGestures.js';

/** Never a pointer target: inline, so no stylesheet rule can give the pointer back. */
const INERT = { pointerEvents: 'none' } as const;

/** What the control tells a person about its keys, for the channels the chart zooms. */
export function windowKeysHelp(channels: readonly WindowChannelName[]): string {
  const arrows = channels.length > 1 ? 'The arrow keys move the window' : channels[0] === 'x' ? 'Left and Right move the window' : 'Up and Down move the window';
  return `Plus zooms in and Minus zooms out. ${arrows}. 0 shows the whole range. A zoom filters nothing, and is recorded as one act when the keys rest.`;
}

export interface WindowKeysProps {
  /** The channels the chart zooms, x first, each with its axis title. */
  readonly channels: readonly { readonly channel: WindowChannelName; readonly label: string }[];
  /** What the chart says about its window now (`windowShownWords`); `''` while it shows its whole range. */
  readonly words: string;
  /** The plot box, in the chart's viewBox. */
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  /** A window a person made is sent and its record has not answered (`useWindowGestures` · `waiting`). */
  readonly waiting?: boolean;
  onKeyDown(ev: KeyboardEvent<SVGElement>): void;
}

export function WindowKeys(props: WindowKeysProps): JSX.Element {
  const { channels, words, left, top, right, bottom } = props;
  const helpId = `${useId()}-window-keys`;
  return (
    <g className="vzf-window-keys-group">
      <text id={helpId} className="vzf-window-help" display="none">{windowKeysHelp(channels.map((c) => c.channel))}</text>
      <rect
        className="vzf-window-keys"
        data-vzf={props.waiting === true ? 'window-waiting' : undefined}
        role="application"
        tabIndex={0}
        aria-label={`Window of ${channels.map((c) => c.label).join(' and ')}: ${words === '' ? 'the whole range is shown' : words}`}
        aria-describedby={helpId}
        style={INERT}
        x={left}
        y={top}
        width={Math.max(0, right - left)}
        height={Math.max(0, bottom - top)}
        onKeyDown={props.onKeyDown}
      />
    </g>
  );
}
