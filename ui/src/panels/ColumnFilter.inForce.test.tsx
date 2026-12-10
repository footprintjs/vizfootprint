// @vitest-environment jsdom
/**
 * `<ColumnFilter>` says what is in force and offers to clear it, in the words
 * the commit log and the history reader say for the same selection; and a
 * number or a date column lands equal, not equal and one of (a date: its UTC
 * day) from the form.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ColumnView, SelectionView } from '../adapter/types.js';
import { ColumnFilter } from './ColumnFilter.js';
import { commitWords } from './format.js';

afterEach(cleanup);

const COLUMNS: readonly ColumnView[] = [
  { field: 'price', type: 'number', label: 'Price', unit: 'USD' },
  { field: 'day', type: 'date' },
  { field: 'kind', type: 'string', label: 'Kind' },
];

const pick = (name: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
};
const type = (name: string, value: string): void => {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
};
const press = async (): Promise<void> => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'set condition' }));
  });
};
const inForce = (): string | null => document.querySelector('[data-vzf="column-filter-in-force"]')?.textContent ?? null;

describe('a number and a date land equal, not equal and one of from the form', () => {
  it('each lands the emission the core rule gives', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    pick('comparison for Price (USD)', 'equal');
    type('value for Price (USD)', '1.0');
    await press();
    pick('comparison for Price (USD)', 'not-equal');
    type('value for Price (USD)', '-0');
    await press();
    pick('comparison for Price (USD)', 'one-of');
    type('values for Price (USD), separated by commas', '1, 2.5');
    await press();
    pick('column', 'day');
    pick('comparison for day', 'equal');
    const box = screen.getByRole('textbox', { name: 'value for day' });
    expect(box.getAttribute('placeholder')).toBe('YYYY-MM-DD');
    type('value for day', '2026-01-31');
    await press();
    expect(onEmit.mock.calls.map(([e]) => e)).toEqual([
      { rawValue: 1, encoding: { kind: 'point', field: 'price' } },
      { rawValue: { values: [0], exclude: true }, encoding: { kind: 'match', field: 'price' } },
      { rawValue: { values: [1, 2.5] }, encoding: { kind: 'match', field: 'price' } },
      { rawValue: ['2026-01-31', { exclusive: '2026-02-01' }], encoding: { kind: 'interval', field: 'day' } },
    ]);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('one unreadable value in a list refuses the whole condition, naming it, and nothing lands', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    pick('comparison for Price (USD)', 'one-of');
    type('values for Price (USD), separated by commas', '1, ten, 3');
    await press();
    expect(onEmit).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('"ten" is not a number, so it cannot be compared with Price (USD) (one of takes values separated by commas)');
  });
});

describe('what is in force is said, and can be cleared', () => {
  const held: SelectionView = { viewId: 'conditions', kind: 'interval', field: 'price', value: [150, null] };

  it('nothing in force: nothing said, no clear button', () => {
    render(<ColumnFilter columns={COLUMNS} onEmit={vi.fn()} onClear={vi.fn()} />);
    expect(inForce()).toBeNull();
    expect(screen.queryByRole('button', { name: /^clear/ })).toBeNull();
    cleanup();
    // a cleared clause is no condition
    render(<ColumnFilter columns={COLUMNS} selection={{ ...held, value: null }} onClear={vi.fn()} />);
    expect(inForce()).toBeNull();
  });

  it('null at the top of a selection is the wire\'s one spelling of cleared, for a point too: nothing in force', () => {
    for (const kind of ['point', 'interval', 'match'] as const) {
      render(<ColumnFilter columns={COLUMNS} selection={{ viewId: 'conditions', kind, field: 'price', value: null }} onClear={vi.fn()} />);
      expect(inForce()).toBeNull();
      cleanup();
    }
    // a null INSIDE a value is a value: a match keeping the missing cells is in force
    render(<ColumnFilter columns={COLUMNS} selection={{ viewId: 'conditions', kind: 'match', field: 'price', value: { values: [null] } }} />);
    expect(inForce()).toBe(`in force: ${commitWords({ viewId: 'conditions', kind: 'match', field: 'price', value: { values: [null] } })}`);
  });

  it.each([
    [held, 'price = at least 150'],
    [{ viewId: 'conditions', kind: 'point', field: 'price', value: 1 }, 'price = 1'],
    [{ viewId: 'conditions', kind: 'match', field: 'price', value: { values: [1, 2.5], exclude: true } }, 'price not in {1, 2.5}'],
    [{ viewId: 'conditions', kind: 'interval', field: 'day', value: ['2026-01-05', { exclusive: '2026-01-06' }] }, 'day = from 2026-01-05, before 2026-01-06'],
  ] as const)('%j is said as the log says it: %s', (selection, words) => {
    expect(commitWords(selection)).toBe(words);
    render(<ColumnFilter columns={COLUMNS} selection={selection as SelectionView} />);
    expect(inForce()).toBe(`in force: ${words}`);
    // no way to clear given: none offered
    expect(screen.queryByRole('button', { name: /^clear/ })).toBeNull();
  });

  it('the clear button is named by the words, clears once, and lands nothing else', () => {
    const onClear = vi.fn();
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} selection={held} onClear={onClear} />);
    const clear = screen.getByRole('button', { name: 'clear the condition price = at least 150' });
    expect(clear.textContent).toBe('clear');
    expect(clear.getAttribute('type')).toBe('button');
    fireEvent.click(clear);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onEmit).not.toHaveBeenCalled();
    // the control's one status line is still the sentence of a press
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('present mode says it and clears nothing', () => {
    render(<ColumnFilter columns={COLUMNS} selection={held} onClear={vi.fn()} readOnly />);
    expect(inForce()).toBe('in force: price = at least 150');
    expect((screen.getByRole('button', { name: 'clear the condition price = at least 150' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('with the host\'s labels the condition names the view it holds on; the clear button repeats it', () => {
    render(<ColumnFilter columns={COLUMNS} selection={held} labels={{ conditions: 'Sales by month', other: 'x' }} onClear={vi.fn()} />);
    expect(inForce()).toBe('in force: price = at least 150 on "Sales by month"');
    expect(screen.getByRole('button', { name: 'clear the condition price = at least 150 on "Sales by month"' })).not.toBeNull();
    cleanup();
    // labels that name another view: the line reads as without them
    render(<ColumnFilter columns={COLUMNS} selection={held} labels={{ other: 'x' }} />);
    expect(inForce()).toBe('in force: price = at least 150');
  });

  it('a table with no column to set a condition on still says what is in force', () => {
    const onClear = vi.fn();
    render(<ColumnFilter columns={[{ field: 'raw', type: 'unknown' }]} selection={held} onClear={onClear} />);
    expect(screen.getByRole('note').textContent).toBe('no column of a declared type to set a condition on · in force: price = at least 150 clear');
    expect(screen.getByRole('note').firstElementChild!.textContent).toBe('no column of a declared type to set a condition on');
    fireEvent.click(screen.getByRole('button', { name: 'clear the condition price = at least 150' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
