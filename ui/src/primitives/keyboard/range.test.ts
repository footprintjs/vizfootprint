// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { lineOf, type Ends } from './axis.js';
import { keyboardRange } from './range.js';

it('handles named stops on a reversed axis without a DOM and sends only a committed range', () => {
  const axis = lineOf({
    axis: 'y', label: 'Latency', min: 0, max: 100, crossStart: 0, crossSpan: 90,
    held: null, stops: [100, 70, 0], valueAt: px => ({ now: 100 - px, text: String(100 - px) }),
  });
  let draft: readonly Ends[] | null = null;
  const update = (next: readonly Ends[] | null) => { draft = next; };
  const land = vi.fn(() => true);
  const range = () => keyboardRange([axis], draft, update, land);

  update(range().started());
  expect(range().keyAt(0, 0, 'Tab', false)).toBe(false);
  expect(range().keyAt(0, 0, 'ArrowUp', false)).toBe(true);
  expect(draft).toEqual([[30, 100]]);
  expect(land).not.toHaveBeenCalled();
  expect(range().keyAt(0, 0, 'Enter', false)).toBe(true);
  expect(land).toHaveBeenCalledExactlyOnceWith([[0, 70]], [[false, false]]);
  expect(draft).toBeNull();
});
