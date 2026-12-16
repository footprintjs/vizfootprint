import { numberText } from '../primitives/amount.js';
import { clipToWidth, squeezedLength } from '../primitives/scales.js';

interface Label {
  readonly y: number;
  readonly width: number;
  readonly category: string;
  readonly series?: string;
}

/** Keep the category readable even when the series alone would fill the column. */
export function RowLabel({ category, series, width, y }: Label) {
  const name = series ? series + ' · ' + category : category;
  const line = clipToWidth(name, width, 7);
  if (!series || !line.clipped) {
    return <text x={4} y={y + 4} fontSize={12} fill="currentColor">{line.text}</text>;
  }
  return <g fill="currentColor">
    <title>{name}</title>
    <text x={4} y={y - 2} fontSize={11}>{clipToWidth(category, width, 6.5).text}</text>
    <text x={4} y={y + 9} fontSize={10}>{clipToWidth(series, width, 6).text}</text>
  </g>;
}

/**
 * A number beside or under the plot. One too long for its room is squeezed into it and never cut short:
 * `123,4…` is another number (`squeezedLength`, the rule of every axis).
 */
export function NumberLabel({ children, x, y, fontSize, textAnchor }: {
  readonly children: string;
  readonly x: number;
  readonly y: number;
  readonly fontSize: number;
  readonly textAnchor: 'middle' | 'end';
}) {
  return <text x={x} y={y} fontSize={fontSize} textAnchor={textAnchor} fill="currentColor" textLength={squeezedLength(children, 48)} lengthAdjust="spacingAndGlyphs">{children}</text>;
}

/** A real empty state has visible bounds but contributes no measurable mark. */
export function EmptyLayer({ title, omitted, width, y }: {
  title: string; omitted: number; width: number; y: number;
}) {
  const message = 'No values · ' + numberText(omitted) + ' omitted · ' + title;
  return <text x={4} y={y + 4} fontSize={12} fill="currentColor" aria-label={message}>
    {clipToWidth(message, width - 8, 7).text}
  </text>;
}
