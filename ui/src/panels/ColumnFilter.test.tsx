// @vitest-environment jsdom
/**
 * `<ColumnFilter>` on its own: only what a column's type allows is offered,
 * every part is labelled, one press of the button is one act and typing is
 * none, and a refusal is said in the status line.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView } from '../adapter/types.js';
import { ColumnFilter } from './ColumnFilter.js';

afterEach(cleanup);

const COLUMNS: readonly ColumnView[] = [
  { field: 'price', type: 'number', label: 'Price', unit: 'USD' },
  { field: 'day', type: 'date' },
  { field: 'kind', type: 'string', label: 'Kind' },
  { field: 'sold', type: 'boolean' },
  { field: 'raw', type: 'unknown' },
  { field: 'constructor', type: 'string' },
];

const options = (name: string | RegExp): string[] => [...screen.getByRole('combobox', { name }).querySelectorAll('option')].map((o) => o.textContent!);
const pick = (name: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
};
const press = async (): Promise<void> => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'set condition' }));
  });
};

describe('what is offered', () => {
  it('only columns of a declared type, each by its declared name', () => {
    render(<ColumnFilter columns={COLUMNS} />);
    expect(options('column')).toEqual(['Price (USD)', 'day', 'Kind', 'sold', 'constructor']);
  });

  it.each([
    ['price', 'comparison for Price (USD)', ['at least', 'at most', 'between']],
    ['day', 'comparison for day', ['at least', 'at most', 'between']],
    ['kind', 'comparison for Kind', ['equal to', 'not equal to', 'one of']],
    ['sold', 'comparison for sold', ['equal to', 'not equal to']],
    ['constructor', 'comparison for constructor', ['equal to', 'not equal to', 'one of']],
  ])('a %s column is offered only what its type allows, never more than or less than', (field, name, ops) => {
    render(<ColumnFilter columns={COLUMNS} />);
    pick('column', field);
    expect(options(name)).toEqual(ops);
  });

  it('a table with no column of a declared type says so', () => {
    render(<ColumnFilter columns={[{ field: 'raw', type: 'unknown' }]} className="mine" />);
    expect(screen.getByRole('note').textContent).toBe('no column of a declared type to set a condition on');
    expect(screen.getByRole('note').className).toBe('vzf vzf-colfilter vzf-soft mine');
    cleanup();
    render(<ColumnFilter columns={[]} />);
    expect(screen.getByRole('note').className).toBe('vzf vzf-colfilter vzf-soft');
  });

  it('a comparison the next column also allows is kept; one it does not falls back to the first', () => {
    render(<ColumnFilter columns={COLUMNS} />);
    pick('column', 'price');
    pick('comparison for Price (USD)', 'at-most');
    pick('column', 'day');
    expect((screen.getByRole('combobox', { name: 'comparison for day' }) as HTMLSelectElement).value).toBe('at-most');
    pick('column', 'kind');
    expect((screen.getByRole('combobox', { name: 'comparison for Kind' }) as HTMLSelectElement).value).toBe('equal');
  });
});

describe('every part labelled', () => {
  it('the form, the column, the comparison, the value(s) and the button', () => {
    render(<ColumnFilter columns={COLUMNS} label="conditions on dresses" />);
    expect(screen.getByRole('form', { name: 'conditions on dresses' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'value for Price (USD)' })).toBeTruthy();
    pick('comparison for Price (USD)', 'between');
    expect(screen.getByRole('textbox', { name: 'low end for Price (USD)' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'high end for Price (USD)' })).toBeTruthy();
    pick('column', 'day');
    expect(screen.getByRole('textbox', { name: 'low end for day' }).getAttribute('placeholder')).toBe('YYYY-MM-DD');
    expect(screen.getByRole('textbox', { name: 'high end for day' }).getAttribute('placeholder')).toBe('YYYY-MM-DD');
    pick('column', 'kind');
    pick('comparison for Kind', 'one-of');
    expect(screen.getByRole('textbox', { name: 'values for Kind, separated by commas' }).hasAttribute('placeholder')).toBe(false);
    pick('column', 'sold');
    expect(options('value for sold')).toEqual(['true', 'false']);
    expect(screen.getByRole('button', { name: 'set condition' })).toBeTruthy();
  });

  it('the default name, and the status line the value box is described by', () => {
    render(<ColumnFilter columns={COLUMNS} />);
    expect(screen.getByRole('form', { name: 'filter by a condition' })).toBeTruthy();
    const box = screen.getByRole('textbox', { name: 'value for Price (USD)' });
    expect(document.getElementById(box.getAttribute('aria-describedby')!)!.getAttribute('role')).toBe('status');
  });
});

describe('one act per press', () => {
  it('typing lands nothing; one press lands one act; Enter submits once', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    const box = screen.getByRole('textbox', { name: 'value for Price (USD)' });
    for (const text of ['1', '15', '150']) fireEvent.change(box, { target: { value: text } });
    expect(onEmit).not.toHaveBeenCalled();
    await press();
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: [150, null], encoding: { kind: 'interval', field: 'price' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('form'));
    });
    expect(onEmit).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('a true/false column lands true until another value is chosen', async () => {
    const onEmit = vi.fn(async (_e: ChartEmission) => ({ ok: true as const }));
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    pick('column', 'sold');
    await press();
    pick('value for sold', 'false');
    await press();
    expect(onEmit.mock.calls.map(([e]) => e.rawValue)).toEqual([true, false]);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('a refused value lands nothing and is said; a later good one clears the sentence', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    await press();
    expect(onEmit).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('type a value for Price (USD)');
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Price (USD)' }), { target: { value: '3' } });
    await press();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('the session’s own refusal is said', async () => {
    render(<ColumnFilter columns={COLUMNS} onEmit={async () => ({ ok: false, sentence: 'no declared view "x"' })} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Price (USD)' }), { target: { value: '3' } });
    await press();
    expect(screen.getByRole('status').textContent).toBe('no declared view "x"');
  });

  it('present mode, and a control with nowhere to land, press nothing', () => {
    render(<ColumnFilter columns={COLUMNS} readOnly onEmit={vi.fn()} className="mine" />);
    expect(screen.getByRole('form').className).toBe('vzf vzf-colfilter mine');
    for (const el of [...screen.getAllByRole('combobox'), screen.getByRole('textbox'), screen.getByRole('button')]) expect((el as HTMLInputElement).disabled).toBe(true);
    cleanup();
    render(<ColumnFilter columns={COLUMNS} />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });
});
