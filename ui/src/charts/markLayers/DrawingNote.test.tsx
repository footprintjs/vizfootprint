/**
 * The progress line of a draw (`DrawingNote.tsx`).
 *
 * | case                          | the line                                                   | the name          |
 * |-------------------------------|------------------------------------------------------------|-------------------|
 * | drawing                       | `drawing: 2,000 of 12,000 points`, right-aligned, hidden from a screen reader | ` — drawing: …`  |
 * | whole, failed or cancelled    | none                                                       | nothing           |
 * | another noun                  | used                                                       | used              |
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DRAWING_NOTE_CLASS, DrawingNote, drawingName } from './DrawingNote.js';
import type { MarkDraw } from './useMarkDraw.js';

const drawing: MarkDraw = { slices: 2, marks: 2_000, total: 12_000, status: 'drawing' };

describe('DrawingNote', () => {
  it('says how far the draw has come, for as long as it draws', () => {
    expect(renderToStaticMarkup(<DrawingNote draw={drawing} x={500} y={12} />)).toBe(`<text class="${DRAWING_NOTE_CLASS}" x="500" y="12" text-anchor="end" aria-hidden="true">drawing: 2,000 of 12,000 points</text>`);
    expect(drawingName(drawing)).toBe(' — drawing: 2,000 of 12,000 points');
  });

  it.each(['whole', 'failed', 'cancelled'] as const)('draws no line and adds no words when the draw is %s', (status) => {
    expect(renderToStaticMarkup(<DrawingNote draw={{ ...drawing, status }} x={500} y={12} />)).toBe('');
    expect(drawingName({ ...drawing, status })).toBe('');
  });

  it('uses the noun it is given', () => {
    expect(renderToStaticMarkup(<DrawingNote draw={drawing} x={0} y={0} noun={['bar', 'bars']} />)).toContain('drawing: 2,000 of 12,000 bars');
    expect(drawingName(drawing, ['bar', 'bars'])).toBe(' — drawing: 2,000 of 12,000 bars');
  });
});
