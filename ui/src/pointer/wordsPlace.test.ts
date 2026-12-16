/**
 * THE WORDS STAY INSIDE THE WINDOW: beside the arrow or a ringed place, whole, wherever the place is.
 */
import { describe, expect, it } from 'vitest';
import { wordsPlace } from './wordsPlace.js';

const PHONE = { width: 390, height: 844 };
const words = { width: 160, height: 24 };

describe('wordsPlace', () => {
  it('starts beside the place when there is room', () => {
    expect(wordsPlace(words, PHONE, { left: 40, below: 100, above: 60 })).toEqual({ x: 40, y: 100 });
  });

  it('is pushed in from the right edge, and up from the bottom one', () => {
    expect(wordsPlace(words, PHONE, { left: 330, below: 100, above: 60 })).toEqual({ x: 222, y: 100 });
    expect(wordsPlace(words, PHONE, { left: 40, below: 830, above: 800 })).toEqual({ x: 40, y: 776 });
  });

  it('words wider than the window start at its left edge', () => {
    expect(wordsPlace({ width: 600, height: 24 }, PHONE, { left: 200, below: 100, above: 60 }).x).toBe(8);
  });

  it('a page with no size has no edge to keep inside of', () => {
    expect(wordsPlace(words, { width: 0, height: 0 }, { left: 900, below: 900, above: 0 })).toEqual({ x: 900, y: 900 });
  });

  it('words that fit the window are never cut, wherever the place is', () => {
    const cut: string[] = [];
    for (let x = 0; x <= 390; x += 5) {
      for (let y = 0; y <= 844; y += 4) {
        for (const [width, height] of [[1, 1], [160, 24], [374, 60], [374, 200]] as const) {
          const place = wordsPlace({ width, height }, PHONE, { left: x + 16, below: y + 22, above: y - 6 });
          if (place.x < 8 || place.x + width > 390 - 8 || place.y < 0 || place.y + height > 844) cut.push(`${width} by ${height} at ${x},${y}`);
        }
      }
    }
    expect(cut).toEqual([]);
  });
});
