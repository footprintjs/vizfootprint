// @vitest-environment jsdom
/**
 * VizTable — ONE TAB STOP and THE SHARED HOVER.
 *
 * The table is one stop in the tab order (the WAI-ARIA grid's roving
 * `tabindex`, `../primitives/rovingFocus.ts`): the rows are one list, a
 * sortable header another beside it, and the stop stays where focus last was.
 * Every row is still drawn. The table takes the charts' hover port and asks
 * the same wholly/partly rule (`./hover`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { ChartEmission } from 'vizfootprint/selection';

import { VizTable, type TableRow } from './VizTable.js';
import { hoverPort } from './hover/index.js';
import { tableRenderer } from '../contract/renderers.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { mount, spies, stateOf } from '../contract/hover.coverage.helpers.js';

polyfillPointerEvent();
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

const ROWS: TableRow[] = [
  { id: 'd01', category: 'Casual', price: 50 },
  { id: 'd02', category: 'Formal', price: 220 },
  { id: 'd03', category: 'Party', price: 90 },
];
const COLUMNS = ['category', 'price'];
/** Twenty-five rows, for the page keys (a page is ten). */
const MANY: TableRow[] = Array.from({ length: 25 }, (_, i) => ({ id: `r${String(i).padStart(2, '0')}`, price: i }));

/** Every element of the table in the tab order. */
const stops = (c: HTMLElement): HTMLElement[] => [...c.querySelectorAll<HTMLElement>('table [tabindex="0"]')];
const row = (c: HTMLElement, id: string): HTMLElement => c.querySelector<HTMLElement>(`tbody tr[aria-label^="row ${id}"]`)!;
const header = (c: HTMLElement, field: string): HTMLElement => c.querySelector<HTMLElement>(`th[aria-label="sort by ${field}"]`)!;
/** Focus as a person would, with React's state settled after it. */
const focusOn = (el: HTMLElement): void => act(() => el.focus());
const press = (key: string, init: Record<string, unknown> = {}): void => {
  fireEvent.keyDown(document.activeElement!, { key, ...init });
};

describe('VizTable — one tab stop', () => {
  it('a sortable table is one stop, on its first row; every row is still drawn', () => {
    const { container } = render(<VizTable data={MANY} columns={['price']} />);
    expect(stops(container)).toEqual([row(container, 'r00')]);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(25);
    expect(header(container, 'price').tabIndex).toBe(-1);
  });

  it('a table whose sort is the host’s, with no listener, has no header controls and one stop', () => {
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} sort={null} />);
    expect(stops(container)).toEqual([row(container, 'd01')]);
    expect(container.querySelector('th[tabindex]')).toBeNull();
  });
});

describe('VizTable — every key', () => {
  it.each([
    ['ArrowDown', 'r00', 'r01'],
    ['ArrowUp', 'r05', 'r04'],
    ['Home', 'r12', 'r00'],
    ['End', 'r03', 'r24'],
    ['PageDown', 'r03', 'r13'],
    ['PageDown', 'r20', 'r24'],
    ['PageUp', 'r13', 'r03'],
    ['PageUp', 'r04', 'r00'],
    ['ArrowDown', 'r24', 'r24'],
  ])('%s from row %s lands on row %s, which takes the stop', (key, from, to) => {
    const { container } = render(<VizTable data={MANY} columns={['price']} sort={null} />);
    focusOn(row(container, from));
    press(key);
    expect(document.activeElement).toBe(row(container, to));
    expect(stops(container)).toEqual([row(container, to)]);
  });

  it('a modified arrow is the browser’s, and Left and Right do not move between rows', () => {
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} />);
    focusOn(row(container, 'd02'));
    for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) press('ArrowDown', init);
    press('ArrowRight');
    press('ArrowLeft');
    expect(document.activeElement).toBe(row(container, 'd02'));
  });

  it('Up from the first row goes to the header; Left and Right move along it; Down goes back to the first row', () => {
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} />);
    focusOn(row(container, 'd01'));
    press('ArrowUp');
    expect(document.activeElement).toBe(header(container, 'category'));
    expect(stops(container)).toEqual([header(container, 'category')]);
    press('ArrowRight');
    expect(document.activeElement).toBe(header(container, 'price'));
    press('ArrowRight');
    expect(document.activeElement).toBe(header(container, 'price'));
    press('Home');
    expect(document.activeElement).toBe(header(container, 'category'));
    press('End');
    expect(document.activeElement).toBe(header(container, 'price'));
    press('ArrowLeft');
    expect(document.activeElement).toBe(header(container, 'category'));
    press('ArrowUp');
    press('ArrowDown', { altKey: true });
    expect(document.activeElement).toBe(header(container, 'category'));
    press('ArrowDown');
    expect(document.activeElement).toBe(row(container, 'd01'));
    expect(stops(container)).toEqual([row(container, 'd01')]);
  });

  it('Up from the first row stays put when the header is not a row of controls, or the arrow is modified', () => {
    const fixed = render(<VizTable data={ROWS} columns={COLUMNS} sort={null} />);
    focusOn(row(fixed.container, 'd01'));
    press('ArrowUp');
    expect(document.activeElement).toBe(row(fixed.container, 'd01'));
    fixed.unmount();
    const sortable = render(<VizTable data={ROWS} columns={COLUMNS} />);
    focusOn(row(sortable.container, 'd01'));
    for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) press('ArrowUp', init);
    expect(document.activeElement).toBe(row(sortable.container, 'd01'));
  });

  it('Enter and Space still sort a header and select a row', () => {
    const onEmit = vi.fn();
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} onEmit={onEmit} />);
    focusOn(header(container, 'price'));
    press('Enter');
    expect(header(container, 'price').getAttribute('aria-sort')).toBe('ascending');
    press(' ');
    expect(header(container, 'price').getAttribute('aria-sort')).toBe('descending');
    focusOn(row(container, 'd03'));
    press(' ');
    expect(onEmit).toHaveBeenCalledTimes(1);
  });
});

describe('VizTable — focus is remembered', () => {
  it('Tab away and back: the row that last held focus holds the stop', () => {
    const { container, getByText } = render(
      <>
        <VizTable data={MANY} columns={['price']} sort={null} />
        <button type="button">after</button>
      </>,
    );
    focusOn(row(container, 'r00'));
    press('End');
    focusOn(getByText('after'));
    expect(stops(container)).toEqual([row(container, 'r24')]);
  });

  it('a click on a row makes it the stop, by its focus', () => {
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} />);
    focusOn(row(container, 'd03'));
    fireEvent.click(row(container, 'd03'));
    expect(stops(container)).toEqual([row(container, 'd03')]);
  });

  it('a header that last held focus keeps the stop, and a re-sort keeps it on the same row', () => {
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} />);
    focusOn(header(container, 'price'));
    expect(stops(container)).toEqual([header(container, 'price')]);
    focusOn(row(container, 'd02'));
    // Formal (220) is the middle row unsorted and the last by price
    act(() => header(container, 'price').click());
    focusOn(row(container, 'd02'));
    act(() => header(container, 'price').click());
    expect([...container.querySelectorAll('tbody tr')].map((r) => r.getAttribute('aria-label'))).toEqual(['row d02', 'row d03', 'row d01']);
    expect(stops(container)).toEqual([row(container, 'd02')]);
  });

  it('when the remembered row leaves the data, the row now at its place takes the stop', () => {
    const { container, rerender } = render(<VizTable data={ROWS} columns={COLUMNS} sort={null} />);
    focusOn(row(container, 'd02'));
    act(() => rerender(<VizTable data={ROWS.filter((r) => r['id'] !== 'd02')} columns={COLUMNS} sort={null} />));
    expect(stops(container)).toEqual([row(container, 'd03')]);
  });

  it('the focused row leaves: focus goes to the row that takes the stop', () => {
    const { container, rerender } = render(<VizTable data={ROWS} columns={COLUMNS} sort={null} />);
    focusOn(row(container, 'd03'));
    act(() => rerender(<VizTable data={ROWS.slice(0, 2)} columns={COLUMNS} sort={null} />));
    expect(document.activeElement).toBe(row(container, 'd02'));
    expect(stops(container)).toEqual([row(container, 'd02')]);
  });

  it('focus outside the table is not taken when the remembered row leaves', () => {
    const { container, rerender, getByText } = render(
      <>
        <VizTable data={ROWS} columns={COLUMNS} sort={null} />
        <button type="button">after</button>
      </>,
    );
    focusOn(row(container, 'd03'));
    focusOn(getByText('after'));
    act(() =>
      rerender(
        <>
          <VizTable data={ROWS.slice(0, 2)} columns={COLUMNS} sort={null} />
          <button type="button">after</button>
        </>,
      ),
    );
    expect(document.activeElement).toBe(getByText('after'));
    expect(stops(container)).toEqual([row(container, 'd02')]);
  });
});

describe('VizTable — one stop whatever the rows', () => {
  it('two rows with one id: the first holds the one stop, and focus on either keeps it there', () => {
    const twins: TableRow[] = [
      { id: 'a', price: 1 },
      { id: 'a', price: 2 },
      { id: 'b', price: 3 },
    ];
    // React warns of the shared key: unique ids stay the caller's duty
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(<VizTable data={twins} columns={['price']} sort={null} />);
    const [first, second, third] = [...container.querySelectorAll<HTMLElement>('tbody tr')];
    expect(stops(container)).toEqual([first]);
    focusOn(third!);
    expect(stops(container)).toEqual([third]);
    focusOn(second!);
    expect(stops(container)).toEqual([first]);
    press('ArrowDown');
    expect(document.activeElement).toBe(third);
    press('ArrowUp');
    expect(document.activeElement).toBe(first);
    warn.mockRestore();
  });
});

describe('VizTable — a row is named by the one reading of a row id', () => {
  it('rows 1, 1n and "1" are one name: the first holds the one stop, the arrows pass the others', () => {
    const named: TableRow[] = [
      { id: 1, price: 1 },
      { id: 1n, price: 2 },
      { id: '1', price: 3 },
      { id: -7, price: 4 },
    ];
    // React warns of the shared key: unique ids stay the caller's duty
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(<VizTable data={named} columns={['price']} sort={null} />);
    const drawn = [...container.querySelectorAll<HTMLElement>('tbody tr')];
    expect(drawn.map((tr) => tr.getAttribute('aria-label'))).toEqual(['row 1', 'row 1', 'row 1', 'row -7']);
    expect(stops(container)).toEqual([drawn[0]]);
    focusOn(drawn[2]!);
    expect(stops(container)).toEqual([drawn[0]]);
    press('ArrowDown');
    expect(document.activeElement).toBe(drawn[3]);
    warn.mockRestore();
  });

  it('a row with no name (true, null, NaN, a number past 2^53 - 1) is still a stop and a press selects its cell, but no hover lights it', () => {
    const say = vi.fn();
    const emitted: ChartEmission[] = [];
    const unnamed: TableRow[] = [
      { id: 'a', price: 1 },
      { id: true, price: 2 },
      { id: null, price: 3 },
      { id: Number.NaN, price: 4 },
      { id: 9007199254740992, price: 5 },
    ];
    const { container } = render(
      <VizTable data={unnamed} columns={['price']} sort={null} hover={hoverPort(['true', 'null', 'NaN', '9007199254740992'], say)} onEmit={(e) => emitted.push(e)} />,
    );
    const drawn = [...container.querySelectorAll<HTMLElement>('tbody tr')];
    // each keeps its own spelling as its name on the table, so the keyboard reaches every one
    expect(drawn.map((tr) => tr.getAttribute('aria-label'))).toEqual(['row a', 'row true', 'row null', 'row NaN', 'row 9007199254740992']);
    focusOn(drawn[0]!);
    for (const next of drawn.slice(1)) {
      press('ArrowDown');
      expect(document.activeElement).toBe(next);
    }
    // the host names them, yet none is hovered, and none says its name
    expect(drawn.slice(1).every((tr) => !tr.hasAttribute('data-hovered'))).toBe(true);
    const unnamedNames = ['true', 'null', 'NaN', '9007199254740992'];
    expect(say.mock.calls.flat().some((ids) => Array.isArray(ids) && ids.some((id) => unnamedNames.includes(id as string)))).toBe(false);
    expect(say.mock.calls.flat()).toContainEqual(['a']);
    // a press selects the row by its cell, as the column holds it
    fireEvent.click(drawn[4]!);
    expect(emitted.at(-1)).toMatchObject({ rawValue: 9007199254740992 });
  });
});

describe('VizTable — the shared hover, in and out', () => {
  it('a hovered row wears the look and says so in its name; one hovered in part says that', () => {
    const { container, rerender } = render(<VizTable data={ROWS} columns={COLUMNS} hover={hoverPort(['d02'])} />);
    expect(row(container, 'd02').getAttribute('data-hovered')).toBe('all');
    expect(row(container, 'd02').className).toContain('vzf-hovered');
    expect(row(container, 'd02').getAttribute('aria-label')).toBe('row d02 — hovered');
    expect(row(container, 'd01').hasAttribute('data-hovered')).toBe(false);
    expect(row(container, 'd01').getAttribute('aria-label')).toBe('row d01');
    rerender(<VizTable data={ROWS} columns={COLUMNS} hover={hoverPort(['d02'], undefined, ['d02'])} />);
    expect(row(container, 'd02').getAttribute('data-hovered')).toBe('some');
    expect(row(container, 'd02').getAttribute('aria-label')).toBe('row d02 — hovered only in part');
  });

  it('pointing at a row says its id and leaving says none; focusing says it too', () => {
    const say = vi.fn();
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} hover={hoverPort(null, say)} />);
    fireEvent.pointerEnter(row(container, 'd01'), { pointerType: 'mouse' });
    expect(say.mock.calls.at(-1)).toEqual([['d01']]);
    fireEvent.pointerLeave(row(container, 'd01'), { pointerType: 'mouse' });
    expect(say.mock.calls.at(-1)).toEqual([null]);
    focusOn(row(container, 'd03'));
    expect(say.mock.calls.at(-1)).toEqual([['d03']]);
    press('ArrowUp');
    expect(say.mock.calls.at(-1)).toEqual([['d02']]);
    act(() => row(container, 'd02').blur());
    expect(say.mock.calls.at(-1)).toEqual([null]);
  });

  it('a touch press says nothing; a row named by a number is the row its text names, and a row whose id is not text or a number names none', () => {
    const say = vi.fn();
    const touched = render(<VizTable data={ROWS} columns={COLUMNS} hover={hoverPort(null, say)} />);
    fireEvent.pointerDown(row(touched.container, 'd01'), { pointerType: 'touch' });
    focusOn(row(touched.container, 'd01'));
    fireEvent.pointerEnter(row(touched.container, 'd01'), { pointerType: 'touch' });
    expect(say).not.toHaveBeenCalled();
    touched.unmount();
    // one reading of a row id (`rowIdText`): the cell 7 is the row '7', both ways
    const numbered = render(<VizTable data={[{ id: 7, price: 1 }, { id: true, price: 2 }]} columns={['price']} hover={hoverPort(['7', 'true'], say)} />);
    expect(row(numbered.container, '7').getAttribute('data-hovered')).toBe('all');
    fireEvent.pointerEnter(row(numbered.container, '7'), { pointerType: 'mouse' });
    expect(say).toHaveBeenLastCalledWith(['7']);
    say.mockClear();
    expect(row(numbered.container, 'true').hasAttribute('data-hovered')).toBe(false);
    fireEvent.pointerEnter(row(numbered.container, 'true'), { pointerType: 'mouse' });
    expect(say.mock.calls.flat().some((ids) => Array.isArray(ids) && ids.includes('true'))).toBe(false);
  });

  it('without a port the table neither shows nor says a hover', () => {
    const { container } = render(<VizTable data={ROWS} columns={COLUMNS} />);
    fireEvent.pointerEnter(row(container, 'd01'), { pointerType: 'mouse' });
    expect(container.querySelector('[data-hovered]')).toBeNull();
    expect(container.querySelector('.vzf-hovered')).toBeNull();
  });

  it('the table renderer hands the host’s hover in and says the row out', () => {
    const callbacks = spies();
    const { el, mounted } = mount(tableRenderer({ columns: ['category'] }), 'v', callbacks);
    mounted.update(stateOf('v', ROWS, {}, ['d03'], { hoverPartly: ['d03'] }));
    expect(row(el, 'd03').getAttribute('data-hovered')).toBe('some');
    fireEvent.pointerEnter(row(el, 'd01'), { pointerType: 'mouse' });
    expect(callbacks.hover.mock.calls.at(-1)).toEqual([['d01']]);
    mounted.unmount();
  });
});

describe('VizTable — a key press lands the same act as a click', () => {
  it.each([
    ['Enter', {}, {}],
    [' ', {}, {}],
    ['Enter', { shiftKey: true }, { shiftKey: true }],
  ])('%s on a row emits what a click emits', (key, keyInit, clickInit) => {
    const clicked: ChartEmission[] = [];
    const pressed: ChartEmission[] = [];
    const a = render(<VizTable data={ROWS} columns={COLUMNS} onEmit={(e) => clicked.push(e)} />);
    fireEvent.click(row(a.container, 'd02'), clickInit);
    a.unmount();
    const b = render(<VizTable data={ROWS} columns={COLUMNS} onEmit={(e) => pressed.push(e)} />);
    focusOn(row(b.container, 'd02'));
    press(key, keyInit);
    expect(pressed).toEqual(clicked);
    expect(pressed).toHaveLength(1);
  });
});
