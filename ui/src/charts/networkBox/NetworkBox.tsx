/** ONE BOX, DRAWN: SVG only, from its texts, its size and the state of its mark. It reads no session and holds no state. */
import type { JSX } from 'react';
import { dimClass } from '../../primitives/useSelection.js';
import { boxDrawing, type DrawnLine } from './drawing.js';
import { BOX, type BoxSize } from './size.js';
import type { BoxTexts, Tone } from './texts.js';

/** What the chart knows of a mark, as far as it changes how the box looks. */
export interface BoxState {
  /** In the chart's own selection, or left out by it. */
  readonly chosen?: 'selected' | 'excluded' | undefined;
  readonly focused?: boolean;
  /** Left out by another view, by a walk, or by what is pointed at. */
  readonly dimmed?: boolean;
}

export interface NetworkBoxProps extends BoxState {
  readonly texts: BoxTexts;
  readonly size: BoxSize;
  /** The middle of the box. */
  readonly x: number;
  readonly y: number;
}

/** One sign for each tone, 11 px wide around 0, 0. The three outlines differ, and so do the marks in them. */
const SIGNS: Readonly<Record<Tone, { readonly outline: string; readonly mark: string }>> = {
  good: { outline: 'M5.5,0A5.5,5.5 0 1 1 -5.5,0A5.5,5.5 0 1 1 5.5,0Z', mark: 'M-2.6,0.2L-0.8,2L2.6,-1.8' },
  warning: { outline: 'M0,-5.5L5.5,4.5H-5.5Z', mark: 'M0,-2V1M0,2.8V2.9' },
  bad: { outline: 'M-5,-5H5V5H-5Z', mark: 'M-2.2,-2.2L2.2,2.2M2.2,-2.2L-2.2,2.2' },
};

export function NetworkBox({ texts, size, x, y, chosen, focused = false, dimmed = false }: NetworkBoxProps): JSX.Element {
  const { width, height, textScale } = size;
  const { name, subtitle, status, sign, badge } = boxDrawing(texts, size);
  const small = BOX.small.font * textScale;
  const write = (line: DrawnLine, part: string, font: number, key?: number) =>
    <text key={key} className={`vzf-net-box-${part}`} x={line.x} y={line.y} fontSize={font}>{line.text}</text>;
  // The border is drawn inside the box, so a line that ends at the box ends at its border.
  const border = chosen !== undefined || focused ? 2 : 1;
  return (
    // the direction is fixed because every x is counted from the left, also on a right-to-left page
    <g
      className={`vzf-net-box${chosen ? ` vzf-${chosen}` : ''}${focused ? ' vzf-focused' : ''}${dimClass(!dimmed)}`}
      transform={`translate(${x - width / 2},${y - height / 2})`}
      direction="ltr"
    >
      <rect className="vzf-net-box-ground" x={border / 2} y={border / 2} width={width - border} height={height - border} rx={4} strokeWidth={border} />
      {write(name, 'name', BOX.name.font * textScale)}
      {subtitle.map((line, i) => write(line, 'subtitle', small, i))}
      {sign && (
        <g className={`vzf-net-box-sign vzf-tone-${sign.tone}`} transform={`translate(${sign.x},${sign.y}) scale(${textScale})`}>
          <path d={SIGNS[sign.tone].outline} />
          <path className="vzf-net-box-sign-mark" d={SIGNS[sign.tone].mark} />
        </g>
      )}
      {status && write(status, 'status', small)}
      {badge && <rect className="vzf-net-box-pill" {...badge.pill} rx={badge.pill.height / 2} />}
      {badge && write(badge, 'badge', small)}
    </g>
  );
}
