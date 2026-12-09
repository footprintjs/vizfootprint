// @vitest-environment jsdom
/**
 * A BAR OVER MIXED CELLS FOLLOWS THE SLOT LAW. A column holding `7` and `'7'`
 * draws one bar under the slot `"7"`. The door keeps both cells behind it, so a
 * press is refused out loud by the slot law (`../../primitives/slotValues.ts`),
 * as it is for any slot naming two values, and nothing lands.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VizBar } from '../../charts/index.js';
import { ambiguousSlotNote } from '../../primitives/slotValues.js';
import { barMarks } from './index.js';

afterEach(cleanup);

const ROWS = [
  { id: 'a', c: 7 },
  { id: 'b', c: '7' },
  { id: 'c', c: 8 },
];

describe('a bar over 7 and "7"', () => {
  it('the door keeps both cells behind the one bar; a bar of one cell lists none', () => {
    const { marks } = barMarks({ rows: ROWS, encodings: { category: 'c' } });
    expect(marks).toEqual([
      { category: '7', cell: 7, cells: [7, '7'], count: 2, rowIds: ['a', 'b'] },
      { category: '8', cell: 8, count: 1, rowIds: ['c'] },
    ]);
  });

  it('the chart refuses the press with the slot law’s sentence, and lands nothing; the other bar still lands its value', () => {
    const onEmit = vi.fn();
    render(<VizBar viewId="bar" data={barMarks({ rows: ROWS, encodings: { category: 'c' } }).marks} field="c" onEmit={onEmit} width={360} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^select 7/ })[0]!);
    expect(onEmit).not.toHaveBeenCalled();
    expect(document.querySelector('.vzf-live-region')!.textContent!.trim()).toBe(ambiguousSlotNote('7', [7, '7']));
    fireEvent.click(screen.getAllByRole('button', { name: /^select 8/ })[0]!);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: 8, encoding: { kind: 'point', field: 'c' } });
  });
});
