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
import { conditionEmission, conditionsFor, type ConditionOperator } from './columnCondition.js';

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

  it('each column option names its field, its declared type and the comparisons it is offered: the place a pointer shows a condition at', () => {
    render(<ColumnFilter columns={COLUMNS} onEmit={() => undefined} />);
    const select = screen.getByRole('combobox', { name: 'column' });
    expect(select.getAttribute('data-vzf')).toBe('column-filter-column');
    const hooks = [...select.querySelectorAll('option')].map((o) => [o.dataset['field'], o.dataset['type'], o.dataset['conditions']]);
    expect(hooks).toEqual(
      COLUMNS.filter((c) => conditionsFor(c.type).length > 0).map((c) => [c.field, c.type, conditionsFor(c.type).join(' ')]),
    );
    expect(hooks[1]).toEqual(['day', 'date', 'at-least at-most more-than less-than between equal']);
  });

  it.each([
    ['read-only', { onEmit: () => undefined, readOnly: true }],
    ['with no onEmit', {}],
  ] as const)('%s, it lands nothing, so no option carries the hooks a pointer finds a place by', (_name, props) => {
    render(<ColumnFilter columns={COLUMNS} {...props} />);
    const select = screen.getByRole('combobox', { name: 'column' });
    expect([...select.querySelectorAll('option')].map((o) => [o.dataset['field'], o.dataset['type'], o.dataset['conditions']])).toEqual(COLUMNS.filter((c) => conditionsFor(c.type).length > 0).map(() => [undefined, undefined, undefined]));
  });

  it.each([
    ['price', 'comparison for Price (USD)', ['at least', 'at most', 'more than', 'less than', 'between', 'equal to', 'not equal to', 'one of']],
    ['day', 'comparison for day', ['at least', 'at most', 'after', 'before', 'between', 'on the UTC day']],
    ['kind', 'comparison for Kind', ['equal to', 'not equal to', 'one of']],
    ['sold', 'comparison for sold', ['equal to', 'not equal to']],
    ['constructor', 'comparison for constructor', ['equal to', 'not equal to', 'one of']],
  ])('a %s column is offered only what its type allows, a date\'s strict bounds as after and before', (field, name, ops) => {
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
    expect(screen.queryByRole('checkbox')).toBeNull();
    pick('comparison for Price (USD)', 'between');
    expect(screen.getByRole('textbox', { name: 'low end for Price (USD)' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'high end for Price (USD)' })).toBeTruthy();
    // the two ends a between may leave out: labelled, their visible words the start of their names, unchecked
    for (const end of ['low', 'high']) {
      const box = screen.getByRole('checkbox', { name: `leave out the ${end} end for Price (USD)` }) as HTMLInputElement;
      expect(box.checked).toBe(false);
      expect(box.closest('label')!.textContent!.trim()).toBe(`leave out the ${end} end`);
      expect(document.getElementById(box.getAttribute('aria-describedby')!)!.getAttribute('role')).toBe('status');
    }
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

  it('a door that rejects, or throws: not known whether the condition landed, said in the status line, and the error goes to the host', async () => {
    const reported: unknown[] = [];
    vi.stubGlobal('reportError', (error: unknown) => reported.push(error));
    const lost = new Error('the server went away');
    const onEmit = vi.fn().mockRejectedValueOnce(lost).mockImplementationOnce(() => { throw 'closed'; });
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '5' } });
    await press();
    expect(screen.getByRole('status').textContent).toBe('the session did not answer: the server went away — it is not known whether this was recorded, so check before trying again');
    await press();
    expect(screen.getByRole('status').textContent).toBe('the session did not answer: closed — it is not known whether this was recorded, so check before trying again');
    expect(reported).toEqual([lost, 'closed']);
    vi.unstubAllGlobals();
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
    pick('comparison for Price (USD)', 'between');
    for (const el of screen.getAllByRole('checkbox')) expect((el as HTMLInputElement).disabled).toBe(true);
    cleanup();
    render(<ColumnFilter columns={COLUMNS} />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('more than, less than, and a between that leaves an end out', () => {
  it('more than and less than land the end that leaves its value out', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    pick('comparison for Price (USD)', 'more-than');
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Price (USD)' }), { target: { value: '150' } });
    await press();
    pick('column', 'day');
    pick('comparison for day', 'less-than');
    fireEvent.change(screen.getByRole('textbox', { name: 'value for day' }), { target: { value: '2026-02-01' } });
    await press();
    expect(onEmit.mock.calls.map(([e]) => e.rawValue)).toEqual([[{ exclusive: 150 }, null], [null, { exclusive: '2026-02-01' }]]);
  });

  it('a between lands each end the person left out as left out, and refuses a range with no room in a sentence', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    pick('comparison for Price (USD)', 'between');
    fireEvent.change(screen.getByRole('textbox', { name: 'low end for Price (USD)' }), { target: { value: '20' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'high end for Price (USD)' }), { target: { value: '30' } });
    await press();
    fireEvent.click(screen.getByRole('checkbox', { name: 'leave out the high end for Price (USD)' }));
    await press();
    fireEvent.click(screen.getByRole('checkbox', { name: 'leave out the low end for Price (USD)' }));
    await press();
    fireEvent.click(screen.getByRole('checkbox', { name: 'leave out the high end for Price (USD)' }));
    await press();
    expect(onEmit.mock.calls.map(([e]) => e.rawValue)).toEqual([[20, 30], [20, { exclusive: 30 }], [{ exclusive: 20 }, { exclusive: 30 }], [{ exclusive: 20 }, 30]]);
    fireEvent.change(screen.getByRole('textbox', { name: 'high end for Price (USD)' }), { target: { value: '20' } });
    await press();
    expect(onEmit).toHaveBeenCalledTimes(4);
    expect(screen.getByRole('status').textContent).toBe('the low end 20 is not below the high end 20: a range that leaves out an end must have room between its ends');
  });
});

describe('what is shown is what lands', () => {
  it('5 typed for a number, then a true/false column chosen: it shows true and lands true', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Price (USD)' }), { target: { value: '5' } });
    pick('column', 'sold');
    expect((screen.getByRole('combobox', { name: 'value for sold' }) as HTMLSelectElement).value).toBe('true');
    await press();
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: true, encoding: { kind: 'point', field: 'sold' } });
  });

  it('false chosen lands false; another column and back starts again from true', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    pick('column', 'sold');
    pick('value for sold', 'false');
    await press();
    pick('column', 'kind');
    pick('column', 'sold');
    expect((screen.getByRole('combobox', { name: 'value for sold' }) as HTMLSelectElement).value).toBe('true');
    await press();
    expect(onEmit.mock.calls.map(([e]) => (e as ChartEmission).rawValue)).toEqual([false, true]);
  });

  it('a column the host drops takes its typed text with it', async () => {
    const onEmit = vi.fn();
    const sold: ColumnView = { field: 'sold', type: 'boolean' };
    const price: ColumnView = { field: 'price', type: 'number' };
    const mounted = render(<ColumnFilter columns={[sold, price]} onEmit={onEmit} />);
    pick('column', 'price');
    fireEvent.change(screen.getByRole('textbox', { name: 'value for price' }), { target: { value: '5' } });
    mounted.rerender(<ColumnFilter columns={[sold]} onEmit={onEmit} />);
    expect((screen.getByRole('combobox', { name: 'value for sold' }) as HTMLSelectElement).value).toBe('true');
    await press();
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: true, encoding: { kind: 'point', field: 'sold' } });
  });

  describe('a column the host drops is forgotten, with its text', () => {
    const price: ColumnView = { field: 'price', type: 'number' };
    const kindText: ColumnView = { field: 'kind', type: 'string' };
    const columnShown = (): string => (screen.getByRole('combobox', { name: 'column' }) as HTMLSelectElement).value;

    it.each([
      ['a true/false column', { field: 'kind', type: 'boolean' } as ColumnView, 'combobox', 'true'],
      ['a number column', { field: 'kind', type: 'number' } as ColumnView, 'textbox', ''],
    ] as const)('kind is chosen and false typed, dropped, then sent back as %s: the control stays put, and kind starts from its default', async (_, back, role, value) => {
      const onEmit = vi.fn();
      const mounted = render(<ColumnFilter columns={[price, kindText]} onEmit={onEmit} />);
      pick('column', 'kind');
      fireEvent.change(screen.getByRole('textbox', { name: 'value for kind' }), { target: { value: 'false' } });
      mounted.rerender(<ColumnFilter columns={[price]} onEmit={onEmit} />);
      expect(columnShown()).toBe('price');
      expect((screen.getByRole('textbox', { name: 'value for price' }) as HTMLInputElement).value).toBe('');
      mounted.rerender(<ColumnFilter columns={[price, back]} onEmit={onEmit} />);
      // not taken back on its own
      expect(columnShown()).toBe('price');
      expect((screen.getByRole('textbox', { name: 'value for price' }) as HTMLInputElement).value).toBe('');
      pick('column', 'kind');
      expect((screen.getByRole(role, { name: 'value for kind' }) as HTMLInputElement | HTMLSelectElement).value).toBe(value);
      await press();
      const expected = conditionEmission({ column: back, is: conditionsFor(back.type)[0]!, text: value });
      if (expected.ok) expect(onEmit).toHaveBeenLastCalledWith(expected.emission);
      else expect(screen.getByRole('status').textContent).toBe(expected.sentence);
    });

    it('a dropped column sent back first in the list does not take the control back', () => {
      const back: ColumnView = { field: 'kind', type: 'boolean' };
      const mounted = render(<ColumnFilter columns={[price, kindText]} />);
      pick('column', 'kind');
      fireEvent.change(screen.getByRole('textbox', { name: 'value for kind' }), { target: { value: 'false' } });
      mounted.rerender(<ColumnFilter columns={[price]} />);
      mounted.rerender(<ColumnFilter columns={[back, price]} />);
      expect(columnShown()).toBe('price');
    });

    it('text typed into the first column, never chosen, holds the control there, and is forgotten when that column goes', () => {
      const mounted = render(<ColumnFilter columns={[price, kindText]} />);
      fireEvent.change(screen.getByRole('textbox', { name: 'value for price' }), { target: { value: '5' } });
      // the host reorders: the control stays on what the person is setting
      mounted.rerender(<ColumnFilter columns={[kindText, price]} />);
      expect(columnShown()).toBe('price');
      expect((screen.getByRole('textbox', { name: 'value for price' }) as HTMLInputElement).value).toBe('5');
      mounted.rerender(<ColumnFilter columns={[kindText]} />);
      mounted.rerender(<ColumnFilter columns={[price, kindText]} />);
      expect(columnShown()).toBe('kind');
      pick('column', 'price');
      expect((screen.getByRole('textbox', { name: 'value for price' }) as HTMLInputElement).value).toBe('');
    });

    it('a column whose type changes in place starts from its new default', () => {
      const mounted = render(<ColumnFilter columns={[kindText]} />);
      fireEvent.change(screen.getByRole('textbox', { name: 'value for kind' }), { target: { value: 'false' } });
      mounted.rerender(<ColumnFilter columns={[{ field: 'kind', type: 'number' }]} />);
      expect((screen.getByRole('textbox', { name: 'value for kind' }) as HTMLInputElement).value).toBe('');
    });

    it('the comparison set for a dropped column is forgotten too', () => {
      const day: ColumnView = { field: 'day', type: 'date' };
      const mounted = render(<ColumnFilter columns={[price, day]} />);
      pick('column', 'day');
      pick('comparison for day', 'between');
      mounted.rerender(<ColumnFilter columns={[price]} />);
      expect((screen.getByRole('combobox', { name: 'comparison for price' }) as HTMLSelectElement).value).toBe('at-least');
      expect(screen.queryByRole('textbox', { name: /^high end for / })).toBeNull();
    });

    it('every column dropped: the control says so, and a column sent back starts fresh', () => {
      const mounted = render(<ColumnFilter columns={[price]} />);
      fireEvent.change(screen.getByRole('textbox', { name: 'value for price' }), { target: { value: '5' } });
      mounted.rerender(<ColumnFilter columns={[]} />);
      expect(screen.getByRole('note').textContent).toBe('no column of a declared type to set a condition on');
      mounted.rerender(<ColumnFilter columns={[price]} />);
      expect((screen.getByRole('textbox', { name: 'value for price' }) as HTMLInputElement).value).toBe('');
    });
  });

  it('a text value lands exactly as the box shows it, spaces included; a number is read trimmed', async () => {
    const onEmit = vi.fn();
    render(<ColumnFilter columns={COLUMNS} onEmit={onEmit} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Price (USD)' }), { target: { value: ' 5 ' } });
    await press();
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: [5, null], encoding: { kind: 'interval', field: 'price' } });
    pick('column', 'kind');
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Kind' }), { target: { value: '  North  ' } });
    await press();
    expect(onEmit).toHaveBeenLastCalledWith({ rawValue: '  North  ', encoding: { kind: 'point', field: 'kind' } });
  });

  it('a refusal about one column is not left standing beside another', async () => {
    render(<ColumnFilter columns={COLUMNS} onEmit={vi.fn()} />);
    await press();
    expect(screen.getByRole('status').textContent).toBe('type a value for Price (USD)');
    pick('column', 'kind');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('a refusal quotes what was typed through the library: quoted, escaped, cut', async () => {
    const typed = `<b>x</b>\u202Eevil\u200Bend${'z'.repeat(300 - 17)}`;
    render(<ColumnFilter columns={COLUMNS} onEmit={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'value for Price (USD)' }), { target: { value: typed } });
    await press();
    const said = screen.getByRole('status').textContent!;
    expect(said).toBe(`"<b>x</b>\\u202eevil\\u200bend${'z'.repeat(23)}"… (300 characters) is not a number, so it cannot bound Price (USD)`);
    expect(screen.getByRole('status').querySelector('b')).toBeNull();
  });

  // EVERY PAIR OF COLUMN KINDS: a value set on the first (each comparison it is offered, the
  // true/false one set to its non-default `false`), then the second reached — chosen, or left when
  // the host drops the first. What the control then shows is what one press lands, or it refuses
  // in a sentence; and what it shows is the second column's own default, never the first's text.
  const KINDS: Readonly<Record<string, { readonly column: ColumnView; readonly good: string }>> = {
    number: { column: { field: 'price', type: 'number' }, good: '5' },
    date: { column: { field: 'day', type: 'date' }, good: '2026-01-05' },
    string: { column: { field: 'kind', type: 'string' }, good: 'Formal' },
    boolean: { column: { field: 'sold', type: 'boolean' }, good: 'false' },
  };
  const PAIRS = Object.keys(KINDS).flatMap((from) =>
    conditionsFor(from).flatMap((is) =>
      Object.keys(KINDS)
        .filter((to) => to !== from)
        .flatMap((to) => (['chosen', 'dropped'] as const).map((how) => ({ from, is, to, how }))),
    ),
  );
  it.each(PAIRS)('$from $is, then $to $how: the act is what is shown', async ({ from, is, to, how }) => {
    const a = KINDS[from]!;
    const b = KINDS[to]!;
    const onEmit = vi.fn();
    const mounted = render(<ColumnFilter columns={[a.column, b.column]} onEmit={onEmit} />);
    pick(/^comparison for /, is);
    const box = screen.queryByRole('textbox', { name: /^(value|values|low end) for / }) ?? screen.getByRole('combobox', { name: /^value for / });
    fireEvent.change(box, { target: { value: a.good } });
    const high = screen.queryByRole('textbox', { name: /^high end for / });
    if (high !== null) fireEvent.change(high, { target: { value: a.good } });
    // a between's ends left out belong to its column too
    for (const end of screen.queryAllByRole('checkbox')) fireEvent.click(end);
    if (how === 'chosen') pick('column', b.column.field);
    else mounted.rerender(<ColumnFilter columns={[b.column]} onEmit={onEmit} />);
    // what the control shows now
    const shownIs = (screen.getByRole('combobox', { name: /^comparison for / }) as HTMLSelectElement).value as ConditionOperator;
    const shownBox = screen.queryByRole('textbox', { name: /^(value|values|low end) for / }) ?? screen.getByRole('combobox', { name: /^value for / });
    const shownText = (shownBox as HTMLInputElement | HTMLSelectElement).value;
    const shownHigh = screen.queryByRole('textbox', { name: /^high end for / }) as HTMLInputElement | null;
    // the second column's own default, never the first column's text
    expect(shownText).toBe(b.column.type === 'boolean' ? 'true' : '');
    if (shownHigh !== null) expect(shownHigh.value).toBe('');
    for (const end of screen.queryAllByRole('checkbox')) expect((end as HTMLInputElement).checked).toBe(false);
    await press();
    const expected = conditionEmission({ column: b.column, is: shownIs, text: shownText, ...(shownHigh === null ? {} : { to: shownHigh.value }) });
    if (expected.ok) {
      expect(onEmit).toHaveBeenCalledTimes(1);
      expect(onEmit).toHaveBeenLastCalledWith(expected.emission);
    } else {
      expect(onEmit).not.toHaveBeenCalled();
      expect(screen.getByRole('status').textContent).toBe(expected.sentence);
    }
  });
});
