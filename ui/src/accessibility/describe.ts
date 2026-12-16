import type { ChartDescription } from '../chartContext/types.js';
import { amountText, numberText } from '../primitives/amount.js';
import {
  available, copyBar, copyDrawnMark, invalidRows, MAX_SCREEN_ROWS, validateElements,
  type MarkFrame, type ScreenBar,
} from '../contract/locate.js';

export function overview(chart: ChartDescription, rows?: readonly ScreenBar[], omitted?: number): string {
  const glyph = chart.details?.glyph;
  const parts = [glyph === 'array' ? 'Icon array' : glyph === 'headline' ? 'Headline' :
    chart.kind === 'custom' ? 'Custom chart' : chart.kind + ' chart'];
  const unit = chart.channels.value?.unit;
  const total = chart.details?.total;
  if (glyph === 'array' && unit && typeof total === 'number' && total > 0 && rows?.length === 1) {
    const value = rows[0]!.measure;
    if (value >= 0 && value <= total) parts.push(numberText(value) + ' of ' + amountText(total, unit));
  }
  for (const [axis, channel] of Object.entries(chart.channels)) {
    const name = channel?.label || channel?.field;
    if (name && name !== channel!.unit) {
      parts.push(axis + ' ' + name + (channel!.unit ? ' in ' + channel!.unit : ''));
    }
  }
  if (chart.marks !== undefined) parts.push(chart.marks === 1 ? '1 mark' : numberText(chart.marks) + ' marks');
  if (chart.omitted) parts.push(numberText(chart.omitted) + ' omitted');
  if (omitted && omitted !== chart.omitted) parts.push(numberText(omitted) + ' omitted from measurements');
  if (chart.partial) parts.push('Partial description');
  for (const selected of chart.selections) {
    parts.push(selected.field + ' selection (' + selected.effect + ')');
  }
  return parts.join('. ') + '.';
}

/** Copy display facts only. Locators, row identifiers and private bin bounds stay local. */
export function visibleRows(frame: MarkFrame | undefined) {
  if (!frame) return;
  const { element, marks, omitted } = frame;
  if (typeof marks === 'string' || marks.length > MAX_SCREEN_ROWS ||
      !Number.isSafeInteger(omitted) || omitted < 0) return;
  // Read each host-provided property once before validation, just as the AI projection does.
  const copy = marks.map(copyDrawnMark);
  if (invalidRows(copy) || !available(element) || validateElements(element, copy)) return;
  // A mounted chart can report omissions even when it drew no measurable marks.
  if (!copy.length) return omitted ? { rows: undefined, omitted } : undefined;
  const rows = Object.freeze(copy.map(mark => Object.freeze(copyBar(mark))));
  return { rows, omitted };
}
