import { withUnit } from '../primitives/amount.js';
import { clipToWidth } from '../primitives/scales.js';
import type { ReferenceLineProps } from './model.js';

/** Keep the numeric part intact. The title and accessible name always retain the whole label. */
export function captionFor(props: ReferenceLineProps, at: number, value: number) {
  const { axis, width, label, unit, caption } = props;
  const left = !caption && axis === 'x' && at <= width / 2;
  const x = caption ? caption.x + caption.width : axis === 'y' ? width - 5 : at + (left ? 10 : -10);
  const y = caption ? caption.y : axis === 'y' ? at + (at < 20 ? 12 : -12) : 10;
  const space = caption ? caption.width : (left ? width - x : x) - 4;
  // a line is a place on its axis, so it is written as the axis writes it: one drawn at a year reads 2008
  const amount = withUnit(String(value), unit);
  const ordinal = label.toLowerCase() === `${unit} ${value}`.trim().toLowerCase();
  const title = ordinal ? label : `${label} · ${amount}`;
  const name = clipToWidth(label, space - 7 * (amount.length + 3), 7).text;
  const text = ordinal ? label : `${name} · ${amount}`;
  const textLength = text.length * 7 > space ? space : undefined;
  return { title, text, x, y, textLength, textAnchor: left ? 'start' as const : 'end' as const };
}
