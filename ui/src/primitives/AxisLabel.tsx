/**
 * An interactive axis label (SVG): hovering/focusing shows a dashed affordance
 * ring, and click / Enter / Space opens the encoding picker for its channel.
 * Honest affordance — the label LOOKS actionable because it is.
 *
 * With a `hue` it wears its SCALE's ink (one edge of a two-scale frame,
 * `scaleHueStyle`); the ring and the hover cue stay the brand's either way,
 * because they are about the click and not about the scale.
 */
import type { JSX } from 'react';
import { keyActivates } from './pointSelect.js';
import { AXIS_LABEL_CHAR_PX, clipToWidth } from './scales.js';
import { scaleHueStyle } from './scaleHue.js';

export interface AxisLabelProps {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly channel: string;
  readonly anchor?: 'start' | 'middle' | 'end';
  /** Approx label box (viewBox units) for the affordance ring + hit area. */
  readonly boxWidth?: number;
  readonly boxHeight?: number;
  /** Rotate the whole affordance around (x, y) — e.g. -90 for a vertical y-axis label. */
  readonly rotate?: number;
  /** The hue of the SCALE this label names, when a two-scale frame handed its layer one (`FrameLayerDraw.scaleHue`). Absent = the ink token it always wore. */
  readonly hue?: string;
  /**
   * The pixels the title may take along its axis. Given, a title wider than
   * that is cut the way a slanted tick is (`clipToWidth`: its head and an
   * ellipsis) and the whole title is kept in a `<title>` and in the button's
   * name. Absent = drawn as written, which is how every title was drawn before.
   */
  readonly room?: number;
  /**
   * The column this title names. Given, the label carries it as a hook a host finds it by
   * (`[data-vzf="axis-title"][data-field="<field>"]`): where a pointer shows a look at the whole column. Absent =
   * the title names no one column (a count axis), and carries `data-vzf="axis-title"` alone.
   */
  readonly field?: string;
  readonly onOpen?: ((channel: string) => void) | undefined;
}

export function AxisLabel(props: AxisLabelProps): JSX.Element {
  const whole = props.text;
  const cut = props.room === undefined ? undefined : clipToWidth(whole, props.room, AXIS_LABEL_CHAR_PX);
  const text = cut === undefined ? whole : cut.text;
  const { x, y, channel, anchor = 'middle', boxWidth = Math.max(60, text.length * AXIS_LABEL_CHAR_PX + 24), boxHeight = 18, rotate, onOpen } = props;
  if (!onOpen) return (
    <text data-vzf="axis-title" data-field={props.field} className="vzf-axis-label" x={x} y={y}
      textAnchor={anchor} transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
      style={{ ...scaleHueStyle(props.hue), cursor: 'default' }}>
      {cut?.clipped === true ? <title>{whole}</title> : null}
      {text}
    </text>
  );
  const bx = anchor === 'middle' ? x - boxWidth / 2 : anchor === 'end' ? x - boxWidth : x;
  const onKey = keyActivates<SVGGElement>(() => onOpen(channel));
  return (
    <g
      className="vzf-axis-group"
      role="button"
      tabIndex={0}
      aria-label={`Encode the ${channel} axis (currently ${whole})`}
      data-axis-channel={channel}
      data-vzf="axis-title"
      data-field={props.field}
      transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
      onClick={() => onOpen(channel)}
      onKeyDown={onKey}
      style={{ cursor: 'pointer', ...scaleHueStyle(props.hue) }}
    >
      <rect className="vzf-axis-affordance" x={bx} y={y - boxHeight + 3} width={boxWidth} height={boxHeight} rx={5} />
      <rect className="vzf-axis-hit" x={bx} y={y - boxHeight + 3} width={boxWidth} height={boxHeight} />
      <text className="vzf-axis-label" x={x} y={y} textAnchor={anchor}>
        {cut?.clipped === true ? <title>{whole}</title> : null}
        {text}
        <tspan className="vzf-axis-caret" dx="6" aria-hidden="true">
          ⤢
        </tspan>
      </text>
    </g>
  );
}
