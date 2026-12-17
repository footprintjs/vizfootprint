import type { JSX } from 'react';
import type { MarkDraw } from './useMarkDraw.js';
import { drawingWords, type MarkNoun } from './words.js';

/** The class the progress line wears. */
export const DRAWING_NOTE_CLASS = 'vzf-drawing-note';

/**
 * The progress line a chart shows for as long as it draws: `drawing: 40,000
 * of 120,000 points`, right-aligned on the first line of its top margin
 * (`x`, `y`). It is there from the first slice to the last and never beside
 * a finished picture. The chart's accessible name carries the same words, so
 * the line is hidden from a screen reader; it takes no room and no press.
 */
export function DrawingNote({ draw, x, y, noun }: { readonly draw: MarkDraw; readonly x: number; readonly y: number; readonly noun?: MarkNoun }): JSX.Element | null {
  if (draw.status !== 'drawing') return null;
  return <text className={DRAWING_NOTE_CLASS} x={x} y={y} textAnchor="end" aria-hidden="true">{drawingWords(draw.marks, draw.total, noun)}</text>;
}

/** The same words for the chart's accessible name, with their separator; nothing when the chart is not drawing. */
export function drawingName(draw: MarkDraw, noun?: MarkNoun): string {
  return draw.status === 'drawing' ? ` — ${drawingWords(draw.marks, draw.total, noun)}` : '';
}
