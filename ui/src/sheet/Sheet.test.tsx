// @vitest-environment jsdom
/**
 * The grid: it renders the window the engine answered, freezes the key the
 * WINDOW names, reaches its last row at any size, keeps a keyboard move until
 * the row it names arrives, sorts from the header when the engine can, and
 * refuses a row click on a positional table, a cell edit anywhere and a data
 * layer that threw — in words, in the status line, never silently.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { JSX } from 'react';
import { Sheet, canvasMetrics, cellText, findFrom, findWords, narrowedSaid, travelledSaid, nextSort, noSortWords, rowAtScroll, scrollForRow, statusWords, POSITIONAL_REFUSAL, SHEET_BORDERS, SHEET_CANNOT_FIND, SHEET_CANVAS_MAX, SHEET_COLUMN_WIDTH, SHEET_ENGINE_CANNOT_SORT, SHEET_ROW_HEIGHT, SHEET_STATUS_HEIGHT } from './index.js';
import type { SheetProps } from './index.js';
import { placementOf } from '../pointer/index.js';
import { locatePort } from '../contract/locate.js';
import type { SortSpec } from 'vizfootprint/data';
import type { SheetColumn, SheetData, SheetFindAnswer, SheetFindRequest, SheetRefusal, SheetWindow, SheetWindowRequest } from './types.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The key is declared SECOND on purpose: the sheet must bring it to the front and freeze it. */
const FACETS: readonly SheetColumn[] = [
  { name: 'cases', type: 'number', role: 'measure' },
  { name: 'jurisdiction', type: 'string', role: 'identifier' },
];

/** The sheet's own geometry, so a test states the row it expects rather than a magic number. */
const HEIGHT = 200;
const BODY_HEIGHT = HEIGHT - SHEET_BORDERS - SHEET_ROW_HEIGHT - SHEET_STATUS_HEIGHT;
const metricsFor = (count: number, canvasMax = SHEET_CANVAS_MAX): ReturnType<typeof canvasMetrics> => canvasMetrics(count, SHEET_ROW_HEIGHT, BODY_HEIGHT, canvasMax);

interface FakeOptions {
  readonly count?: number;
  readonly facets?: readonly SheetColumn[];
  readonly positional?: boolean;
  readonly key?: string | null;
  readonly sort?: boolean;
  readonly refusal?: string;
  readonly reason?: 'engine' | 'unsupported-sort';
  readonly shortIds?: boolean;
  readonly columns?: readonly string[];
  readonly cursor?: string | null;
  /** False: a port that cannot find — the strip then shows a sentence and no input. */
  readonly find?: boolean;
  readonly findRefusal?: string;
  /** A find door that REFUSES, with this sentence — how a refused search is staged. */
  readonly findRefuses?: string;
}

/**
 * The fake's own FIND: a little honest engine over the same generated rows —
 * positions in the view, the whole view's count, and NO wrapping (that is the
 * grid's decision, and these tests are what pin it).
 */
function fakeFind(count: number, refuses?: string): (ask: SheetFindRequest) => Promise<SheetFindAnswer | SheetRefusal> {
  return (ask: SheetFindRequest) => {
    if (refuses !== undefined) return Promise.resolve({ ok: false as const, reason: 'engine' as const, rejected: refuses });
    const needle = ask.text.toLowerCase();
    const hits = Array.from({ length: count }, (_, i) => i).filter((i) => `area-${String(i)}`.includes(needle));
    const at = ask.direction === 'forward' ? hits.find((i) => i >= ask.from) : [...hits].reverse().find((i) => i <= ask.from);
    if (at === undefined) return Promise.resolve({ ok: true as const, position: null, matches: hits.length, version: 'v1', cursor: 'c1' });
    return Promise.resolve({ ok: true as const, position: at, rowId: `area-${String(at)}`, ordinal: hits.indexOf(at) + 1, matches: hits.length, version: 'v1', cursor: 'c1' });
  };
}

/** A data layer over a table that is generated, not held — the shape a real engine answers. */
function fakeData(options: FakeOptions = {}): { readonly data: SheetData; readonly asked: SheetWindowRequest[]; readonly searched: SheetFindRequest[] } {
  const count = options.count ?? 8;
  const names = options.columns ?? ['cases', 'jurisdiction'];
  const asked: SheetWindowRequest[] = [];
  const searched: SheetFindRequest[] = [];
  const positional = options.positional ?? false;
  const key = options.key === null ? undefined : (options.key ?? 'jurisdiction');
  const canFind = options.find ?? true;
  const answerFind = fakeFind(count, options.findRefuses);
  return {
    asked,
    searched,
    data: {
      capabilities: {
        sort: options.sort ?? true,
        countKnown: true,
        edit: false,
        find: canFind,
        ...(options.sort === false ? { refusal: 'the wasm engine cannot sort' } : {}),
        ...(options.findRefusal !== undefined ? { findRefusal: options.findRefusal } : {}),
      },
      ...(canFind
        ? {
            find: (ask: SheetFindRequest) => {
              searched.push(ask);
              return answerFind(ask);
            },
          }
        : {}),
      columns: () => Promise.resolve(options.facets ?? FACETS),
      rows: (window: SheetWindowRequest) => {
        asked.push(window);
        if (options.refusal !== undefined) return Promise.resolve({ ok: false as const, reason: options.reason ?? ('engine' as const), rejected: options.refusal });
        const size = Math.max(0, Math.min(window.limit, count - window.offset));
        const rows = Array.from({ length: size }, (_, i) => ({ cases: window.offset + i, jurisdiction: `area-${String(window.offset + i)}`, note: (window.offset + i) % 2 === 0 ? null : 'seen' }));
        const rowIds = rows.map((r) => String(r.jurisdiction));
        return Promise.resolve({
          ok: true as const,
          columns: names,
          rows,
          rowIds: options.shortIds === true ? rowIds.slice(0, 1) : rowIds,
          positional,
          ...(positional || key === undefined ? {} : { key }),
          count,
          start: window.offset,
          version: 'v1',
          cursor: options.cursor === undefined ? 'c1' : options.cursor,
        });
      },
    },
  };
}

const cells = (container: HTMLElement): string[] => [...container.querySelectorAll('.vzf-sheet-rows .vzf-sheet-cell')].map((el) => el.textContent ?? '');
const readout = (container: HTMLElement): string => container.querySelector('.vzf-sheet-readout')?.textContent ?? '';
const said = (container: HTMLElement): string => container.querySelector('.vzf-sheet-said')?.textContent ?? '';
const bodyOf = (container: HTMLElement): HTMLElement => container.querySelector<HTMLElement>('.vzf-sheet-body')!;
const rowsIn = (container: HTMLElement): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('.vzf-sheet-rows [role="row"]')];

describe('the pure rules', () => {
  it('the two ranges: what can be scrolled maps onto what can be shown, and BOTH ends are exact', () => {
    const small = canvasMetrics(1000, 28, 560, SHEET_CANVAS_MAX);
    expect(small).toEqual({ canvasHeight: 28_000, scrollMax: 27_440, visibleRows: 20, maxFirst: 980 });
    for (const count of [1_000_000, 5_000_000]) {
      const m = canvasMetrics(count, 28, 560, SHEET_CANVAS_MAX);
      expect(m.canvasHeight).toBe(SHEET_CANVAS_MAX); // both are past what a browser will lay out
      expect(m.maxFirst).toBe(count - 20);
      // the LAST screenful is reachable: the browser's own maximum scroll lands on the last first-row
      expect(rowAtScroll(m.scrollMax, m)).toBe(m.maxFirst);
      expect(rowAtScroll(0, m)).toBe(0);
      expect(scrollForRow(m.maxFirst, m)).toBe(m.scrollMax);
      expect(scrollForRow(0, m)).toBe(0);
      // and the round trip is exact wherever it is taken
      for (const row of [0, 1, 12_345, Math.floor(m.maxFirst / 2), m.maxFirst - 1, m.maxFirst]) expect(rowAtScroll(scrollForRow(row, m), m)).toBe(row);
      // asking past the ends is clamped, never extrapolated
      expect(rowAtScroll(m.scrollMax * 2, m)).toBe(m.maxFirst);
      expect(rowAtScroll(-100, m)).toBe(0);
      expect(scrollForRow(count + 99, m)).toBe(m.scrollMax);
      expect(scrollForRow(-4, m)).toBe(0);
    }
  });

  it('a table that fits its box has nothing to scroll and one first row', () => {
    const m = canvasMetrics(4, 28, 560, SHEET_CANVAS_MAX);
    expect(m).toEqual({ canvasHeight: 112, scrollMax: 0, visibleRows: 20, maxFirst: 0 });
    expect(rowAtScroll(999, m)).toBe(0);
    expect(scrollForRow(3, m)).toBe(0);
    expect(canvasMetrics(0, 28, 10, SHEET_CANVAS_MAX).visibleRows).toBe(1); // a box shorter than a row still shows one
  });

  it('the sort toggle walks none → ascending → descending → none, one column at a time', () => {
    expect(nextSort(undefined, 'cases')).toEqual([{ field: 'cases', dir: 'asc' }]);
    expect(nextSort([{ field: 'cases', dir: 'asc' }], 'cases')).toEqual([{ field: 'cases', dir: 'desc' }]);
    // …turning the DIRECTION only: the absence rule the arrangement carries is not quietly moved with it
    expect(nextSort([{ field: 'cases', dir: 'asc', absent: 'first' }], 'cases')).toEqual([{ field: 'cases', dir: 'desc', absent: 'first' }]);
    expect(nextSort([{ field: 'cases', dir: 'desc' }], 'cases')).toBeUndefined();
    expect(nextSort([{ field: 'cases', dir: 'desc' }], 'jurisdiction')).toEqual([{ field: 'jurisdiction', dir: 'asc' }]);
  });

  it('an absent cell is blank — never the word "null", never a zero', () => {
    expect(cellText(null)).toBe('');
    expect(cellText(undefined)).toBe('');
    expect(cellText(0)).toBe('0');
    expect(cellText('measles')).toBe('measles');
  });

  it('the readout says which rows, of how many, at what version and in what order — and never a range past the count', () => {
    expect(statusWords(null, undefined)).toBe('reading the first window…');
    const win: SheetWindow = { ok: true, columns: ['a'], rows: [{ a: 1 }, { a: 2 }], rowIds: ['1', '2'], positional: false, count: 90_300, start: 100, version: 'v1', cursor: 'c1' };
    expect(statusWords(win, undefined)).toBe('rows 101–102 of 90,300 · version v1');
    expect(statusWords(win, [{ field: 'cases', dir: 'asc' }])).toContain('sorted by cases ↑');
    expect(statusWords(win, [{ field: 'cases', dir: 'desc' }])).toContain('sorted by cases ↓');
    expect(statusWords({ ...win, version: null }, undefined)).toContain('no data version');
    expect(statusWords({ ...win, rows: [], rowIds: [], start: 0 }, undefined)).toBe('rows 0–0 of 90,300 · version v1');
    // a window that overhangs its own count (a table that shrank under it) is clamped, never overstated
    expect(statusWords({ ...win, count: 101 }, undefined)).toBe('rows 101–101 of 101 · version v1');
  });
});

describe('<Sheet> — the window on screen', () => {
  it('each column header carries the hook a look at the whole column is pointed at (`[data-vzf="column-header"][data-field]`)', async () => {
    const { data } = fakeData({ count: 8 });
    const { container } = render(<div id="sheet-view"><Sheet data={data} table="cells" viewId="sheet" height={HEIGHT} version="v1" cursor="c1" /></div>);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    const view = { locate: locatePort(), element: '#sheet-view', shows: {}, headers: ['jurisdiction', 'cases'] };
    for (const field of ['jurisdiction', 'cases']) {
      const answer = placementOf({ looksAt: { viewId: 'sheet', field } }, () => view);
      if (!answer.placed || answer.placement.target.on !== 'element') throw new Error('expected an element placement');
      const found = container.querySelectorAll(answer.placement.target.selector);
      expect(found).toHaveLength(1);
      expect(found[0]!.getAttribute('role')).toBe('columnheader');
    }
  });

  it('renders the window the engine answered, with the key the WINDOW named brought to the front, and each column\'s type and role', async () => {
    const { data, asked } = fakeData({ count: 8 });
    const { container } = render(<Sheet data={data} table="cells" viewId="sheet" height={HEIGHT} version="v1" cursor="c1" className="x" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    expect(container.querySelector('.vzf-sheet')!.classList.contains('x')).toBe(true);
    const heads = [...container.querySelectorAll('[role="columnheader"]')].map((el) => el.getAttribute('data-column'));
    expect(heads).toEqual(['jurisdiction', 'cases']); // the key is frozen first, whatever order the engine listed
    expect(container.querySelector('[data-column="jurisdiction"] .vzf-sheet-type')!.textContent).toBe('string');
    expect(container.querySelector('[data-column="jurisdiction"] .vzf-sheet-role')!.textContent).toBe('identifier');
    expect(container.querySelector('[data-column="cases"] .vzf-sheet-role')!.textContent).toBe('measure');
    expect(cells(container).slice(0, 4)).toEqual(['area-0', '0', 'area-1', '1']);
    expect(container.querySelector('[data-row="0"] [data-column="cases"]')!.classList.contains('vzf-sheet-num')).toBe(true);
    expect(container.querySelector('[data-row="0"] [data-column="jurisdiction"]')!.classList.contains('vzf-sheet-num')).toBe(false);
    expect(container.querySelector('[role="grid"]')!.getAttribute('aria-rowcount')).toBe('9'); // 8 rows + the header
    expect(readout(container)).toContain('rows 1–8 of 8 · version v1');
    // the readout is not announced (it changes on every scroll); the refusals are
    expect(container.querySelector('.vzf-sheet-readout')!.getAttribute('aria-live')).toBe('off');
    expect(container.querySelector('.vzf-sheet-said')!.getAttribute('role')).toBe('status');
    expect(container.querySelector('.vzf-sheet-said')!.getAttribute('aria-live')).toBe('polite');
    expect(asked).toHaveLength(1); // one question, one window
    expect(asked[0]).toMatchObject({ offset: 0, viewId: 'sheet' });
  });

  it('a plain dimension gets no role badge — a badge is for a role that changes what a column IS', async () => {
    const { data } = fakeData({ count: 2, facets: [{ name: 'cases', type: 'number', role: 'dimension' }, { name: 'jurisdiction', type: 'string' }] });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(container.querySelectorAll('[role="columnheader"]')).toHaveLength(2));
    expect(container.querySelector('.vzf-sheet-role')).toBeNull();
  });

  it('scrolling asks for the next window once, and the same window again is served from the block already held', async () => {
    const { data, asked } = fakeData({ count: 90_300 });
    const { container } = render(<Sheet data={data} table="cells" viewId="sheet" height={HEIGHT} version="v1" cursor="c1" blockRows={100} maxBlocks={4} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0)); // the ask having gone out is not the rows being on screen: a scroll before they are is clamped to a table of no rows
    expect(asked).toHaveLength(1);
    const m = metricsFor(90_300);
    const body = bodyOf(container);
    fireEvent.scroll(body, { target: { scrollTop: scrollForRow(30, m) } });
    await waitFor(() => expect(readout(container)).toContain('rows 31–'));
    expect(asked).toHaveLength(1); // still inside block 0
    fireEvent.scroll(body, { target: { scrollTop: scrollForRow(300, m) } });
    await waitFor(() => expect(readout(container)).toContain('rows 301–'));
    expect(asked).toHaveLength(2);
    fireEvent.scroll(body, { target: { scrollTop: scrollForRow(30, m) } });
    await waitFor(() => expect(readout(container)).toContain('rows 31–'));
    expect(asked).toHaveLength(2); // back where the block still is
    expect(container.querySelector('.vzf-sheet-canvas')!.getAttribute('style')).toContain(`height: ${String(m.canvasHeight)}px`);
  });

  it('a million rows get a CAPPED canvas AND a reachable last row — the bottom of the scroll is the bottom of the table', async () => {
    const { data } = fakeData({ count: 1_000_000 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(readout(container)).toContain('of 1,000,000'));
    const m = metricsFor(1_000_000);
    expect(container.querySelector('.vzf-sheet-canvas')!.getAttribute('style')).toContain(`height: ${String(SHEET_CANVAS_MAX)}px`);
    fireEvent.scroll(bodyOf(container), { target: { scrollTop: m.scrollMax } });
    await waitFor(() => expect(container.querySelector('[data-row="999999"]')).not.toBeNull());
    expect(readout(container)).toContain('rows 999,996–1,000,000 of 1,000,000');
    // the rows layer stops inside the canvas: nothing invents scrollable space below the last row
    const layerTop = m.scrollMax;
    expect(rowsIn(container)).toHaveLength(m.visibleRows);
    expect(layerTop + rowsIn(container).length * SHEET_ROW_HEIGHT).toBeLessThanOrEqual(m.canvasHeight);
  });

  it('a table below the cap reaches its last row too, and the mid-scroll layer may use the room it has', async () => {
    const { data } = fakeData({ count: 400 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(readout(container)).toContain('of 400'));
    const m = metricsFor(400);
    fireEvent.scroll(bodyOf(container), { target: { scrollTop: m.scrollMax } });
    await waitFor(() => expect(container.querySelector('[data-row="399"]')).not.toBeNull());
    expect(rowsIn(container)).toHaveLength(m.visibleRows);
    fireEvent.scroll(bodyOf(container), { target: { scrollTop: scrollForRow(100, m) } });
    await waitFor(() => expect(readout(container)).toContain('rows 101–'));
    expect(rowsIn(container).length).toBeGreaterThan(m.visibleRows); // room to spare: the overscan is drawn
  });

  it('a refused window keeps the rows already on screen — with the version they were read at — and says the sentence', async () => {
    let refusal: string | null = null;
    const base = fakeData({ count: 8 }).data;
    const data: SheetData = { ...base, rows: (w) => (refusal === null ? base.rows(w) : Promise.resolve({ ok: false, reason: 'engine', rejected: refusal })) };
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    refusal = 'the memory engine could not read this window';
    rerender(<Sheet data={data} height={HEIGHT} version="v1" cursor="c2" />);
    await waitFor(() => expect(said(container)).toContain('could not read this window'));
    expect(rowsIn(container)).toHaveLength(8); // the old rows stay, labelled with their version
    expect(readout(container)).toContain('version v1');
  });

  it('a window the scroll already left behind is dropped, never painted over the newer one', async () => {
    let release: ((w: SheetWindow) => void) | null = null;
    let calls = 0;
    const answer = (count: number, id: string): SheetWindow => ({ ok: true, columns: ['cases', 'jurisdiction'], rows: [{ cases: 1, jurisdiction: id }], rowIds: [id], positional: false, key: 'jurisdiction', count, start: 0, version: 'v1', cursor: 'c1' });
    const slow: SheetData = {
      capabilities: { sort: true, countKnown: true, edit: false, find: false },
      columns: () => Promise.resolve(FACETS),
      rows: () => {
        calls += 1;
        return calls === 1 ? new Promise<SheetWindow>((resolve) => { release = resolve; }) : Promise.resolve(answer(500, 'later'));
      },
    };
    const { container, rerender } = render(<Sheet data={slow} height={HEIGHT} viewId="a" />);
    await waitFor(() => expect(release).not.toBeNull());
    rerender(<Sheet data={slow} height={HEIGHT} viewId="b" />); // the question moved on before the first answer came back
    await waitFor(() => expect(readout(container)).toContain('rows 1–1 of 500'));
    release!(answer(5, 'stale'));
    await new Promise((r) => setTimeout(r, 0));
    expect(readout(container)).toContain('of 500'); // the late answer never lands
    expect(said(container)).toBe(''); // and it is not something to tell a person about
  });

  it('a host one poll behind is NOT refused: the answer applies, and the caught-up prop is a cache hit', async () => {
    const { data, asked } = fakeData({ count: 8, cursor: 'c2' }); // the engine is already at c2
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    expect(said(container)).toBe(''); // no refusal for a prop that is one poll behind
    rerender(<Sheet data={data} height={HEIGHT} version="v1" cursor="c2" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    expect(asked).toHaveLength(1); // the blocks already wear c2: nothing to ask
  });

  it('a wire that named fewer rows than it sent still renders every row', async () => {
    const { data } = fakeData({ count: 4, shortIds: true });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
  });

  it('a column the facets never mentioned is shown as an unknown type rather than left out', async () => {
    const { data } = fakeData({ count: 2, key: null, columns: ['cases', 'jurisdiction', 'note'], facets: [{ name: 'cases', type: 'number' }] });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(container.querySelectorAll('[role="columnheader"]')).toHaveLength(3));
    const heads = [...container.querySelectorAll('[role="columnheader"]')].map((el) => `${el.getAttribute('data-column')!}:${el.querySelector('.vzf-sheet-type')!.textContent!}`);
    expect(heads).toEqual(['cases:number', 'jurisdiction:unknown', 'note:unknown']); // no key named → the engine's first column leads
    expect(cells(container)[2]).toBe(''); // a null cell is blank
  });

  it('the header is carried sideways with the rows — a wide table\'s names stay over their own columns', async () => {
    const { data } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.scroll(bodyOf(container), { target: { scrollLeft: 240, scrollTop: 0 } });
    expect(container.querySelector<HTMLElement>('.vzf-sheet-head')!.scrollLeft).toBe(240);
  });

  it('measures the box it was given when the host names no height, and follows it as it changes', async () => {
    const observers: { readonly cb: () => void; disconnected: boolean }[] = [];
    class FakeResizeObserver {
      constructor(private readonly cb: () => void) {
        observers.push({ cb, disconnected: false });
      }
      observe(): void {
        /* the fake calls back by hand */
      }
      disconnect(): void {
        observers[observers.length - 1]!.disconnected = true;
      }
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    let boxHeight = HEIGHT;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ height: boxHeight, width: 600, top: 0, left: 0, right: 600, bottom: boxHeight, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect);
    const { data } = fakeData({ count: 400 });
    const { container, unmount } = render(<Sheet data={data} version="v1" cursor="c1" />);
    await waitFor(() => expect(bodyOf(container).getAttribute('style')).toContain(`height: ${String(BODY_HEIGHT)}px`));
    boxHeight = 400;
    observers[0]!.cb();
    await waitFor(() => expect(bodyOf(container).getAttribute('style')).toContain(`height: ${String(400 - SHEET_BORDERS - SHEET_ROW_HEIGHT - SHEET_STATUS_HEIGHT)}px`));
    unmount();
    expect(observers[0]!.disconnected).toBe(true);
  });

  it('a host without a ResizeObserver keeps the first measurement rather than showing nothing', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: HEIGHT, width: 600, top: 0, left: 0, right: 600, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    const { data } = fakeData({ count: 400 });
    const { container } = render(<Sheet data={data} version="v1" cursor="c1" />);
    await waitFor(() => expect(bodyOf(container).getAttribute('style')).toContain(`height: ${String(BODY_HEIGHT)}px`));
  });
});

describe('<Sheet> — when the data layer breaks', () => {
  it('a schema that throws is said in words, not swallowed', async () => {
    const { data } = fakeData({ count: 4 });
    const broken: SheetData = { ...data, columns: () => Promise.reject(new Error('no schema here')) };
    const { container } = render(<Sheet data={broken} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(container)).toContain('the columns could not be read: no schema here'));
  });

  it('a schema that throws something that is not an Error still says what it was', async () => {
    const { data } = fakeData({ count: 4 });
    const odd: SheetData = { ...data, columns: () => Promise.reject('the worker went away') }; // eslint-disable-line prefer-promise-reject-errors -- a data layer may reject with anything
    const { container } = render(<Sheet data={odd} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(container)).toContain('the columns could not be read: the worker went away'));
  });

  it('a break that lands after the sheet is gone is dropped — neither door writes to a component nobody is looking at', async () => {
    let breakSchema: ((why: unknown) => void) | null = null;
    let breakRows: ((why: unknown) => void) | null = null;
    const { data } = fakeData({ count: 4 });
    const slow: SheetData = {
      ...data,
      columns: () => new Promise((_resolve, reject) => { breakSchema = reject; }),
      rows: () => new Promise((_resolve, reject) => { breakRows = reject; }),
    };
    const { unmount } = render(<Sheet data={slow} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(breakRows).not.toBeNull());
    unmount();
    breakSchema!(new Error('too late'));
    breakRows!(new Error('too late'));
    await new Promise((r) => setTimeout(r, 0)); // no warning, no state on an unmounted sheet
  });

  it('a window layer that THROWS is said in words — the grid never freezes on a rejected promise', async () => {
    const { data } = fakeData({ count: 4 });
    const broken: SheetData = {
      ...data,
      rows: () => {
        throw new Error('kaboom');
      },
    };
    const { container } = render(<Sheet data={broken} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(container)).toContain('the data layer threw: kaboom'));
    const odd: SheetData = { ...data, rows: () => Promise.reject('gone') }; // eslint-disable-line prefer-promise-reject-errors -- a data layer may reject with anything
    const second = render(<Sheet data={odd} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(second.container)).toContain('the data layer threw: gone'));
  });
});

/**
 * A HOST standing in for the trace: it takes what the sheet asks for, keeps
 * it (as a landed layout commit would), and hands it back through `sort`. The
 * sheet itself remembers no order, so every one of these tests is also a test
 * that the arrangement made the round trip through somebody else.
 */
function Hosted({ data, landed, ...rest }: { readonly data: SheetData; readonly landed: (readonly SortSpec[] | undefined)[] } & Partial<SheetProps>): JSX.Element {
  const [sort, setSort] = useState<readonly SortSpec[] | undefined>(undefined);
  return (
    <Sheet
      data={data}
      height={HEIGHT}
      version="v1"
      cursor="c1"
      sort={sort}
      onSort={(next) => {
        landed.push(next);
        setSort(next);
      }}
      {...rest}
    />
  );
}

describe('<Sheet> — sorting is an ACT the host lands', () => {
  it('the header toggle walks none → ↑ → ↓ → none, and every turn is asked of the host, never kept here', async () => {
    const { data, asked } = fakeData({ count: 8 });
    const landed: (readonly SortSpec[] | undefined)[] = [];
    const { container } = render(<Hosted data={data} landed={landed} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0)); // the header paints with the window, not with the ask for it
    expect(asked).toHaveLength(1);
    const button = container.querySelector('[data-column="cases"] button')!;
    expect(button.getAttribute('aria-label')).toBe('sort by cases');
    fireEvent.click(button);
    await waitFor(() => expect(readout(container)).toContain('sorted by cases ↑'));
    expect(container.querySelector('[data-column="cases"]')!.getAttribute('aria-sort')).toBe('ascending');
    expect(asked[1]!.sort).toEqual([{ field: 'cases', dir: 'asc' }]);
    fireEvent.click(container.querySelector('[data-column="cases"] button')!);
    await waitFor(() => expect(readout(container)).toContain('sorted by cases ↓'));
    expect(container.querySelector('[data-column="cases"]')!.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(container.querySelector('[data-column="cases"] button')!);
    await waitFor(() => expect(readout(container)).not.toContain('sorted by'));
    expect(container.querySelector('[data-column="cases"]')!.getAttribute('aria-sort')).toBe('none');
    // the three turns are three acts, and the clear is one of them — never a silent local undo
    expect(landed).toEqual([[{ field: 'cases', dir: 'asc' }], [{ field: 'cases', dir: 'desc' }], undefined]);
  });

  it('the order the host holds is the order the first window is asked in — nothing waits for a click', async () => {
    const { data, asked } = fakeData({ count: 8 });
    render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" sort={[{ field: 'cases', dir: 'desc' }]} onSort={() => undefined} />);
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.sort).toEqual([{ field: 'cases', dir: 'desc' }]);
  });

  it('an engine that REFUSES a sort hands it BACK to the host — the trace never claims an order the rows are not in', async () => {
    const base = fakeData({ count: 8 });
    // this door serves unsorted windows happily and refuses every sorted one
    const data: SheetData = { ...base.data, rows: (w) => (w.sort === undefined ? base.data.rows(w) : Promise.resolve({ ok: false, reason: 'unsupported-sort', rejected: 'the wasm engine cannot sort. Ask for this window without a sort' })) };
    const landed: (readonly SortSpec[] | undefined)[] = [];
    const { container } = render(<Hosted data={data} landed={landed} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    fireEvent.click(container.querySelector('[data-column="cases"] button')!);
    await waitFor(() => expect(said(container)).toContain('cannot sort'));
    // the clear is handed back, so the next window is a good one — and the sentence survives it
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    expect(landed).toEqual([[{ field: 'cases', dir: 'asc' }], undefined]);
    expect(said(container)).toContain('the wasm engine cannot sort');
    expect(readout(container)).not.toContain('sorted by');
    expect(container.querySelector('[data-column="cases"]')!.getAttribute('aria-sort')).toBe('none');
    // and from now on there is no toggle at all: the header carries the reason instead
    expect(container.querySelector('[role="columnheader"] button')).toBeNull();
    expect(container.querySelector('.vzf-sheet-cannot')!.textContent).toBe('the wasm engine cannot sort. Ask for this window without a sort');
  });

  it('an engine refusing a sort a sheet has no door for still SAYS so — there is simply nobody to hand it back to', async () => {
    const base = fakeData({ count: 8 });
    const data: SheetData = { ...base.data, rows: () => Promise.resolve({ ok: false, reason: 'unsupported-sort', rejected: 'the wasm engine cannot sort. Ask for this window without a sort' }) };
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" sort={[{ field: 'cases', dir: 'asc' }]} />);
    await waitFor(() => expect(said(container)).toContain('the wasm engine cannot sort'));
    // there is no door, so the order stays where the host put it and every window is refused: the
    // sheet shows the sentence and NOTHING it cannot vouch for — never rows in an order nobody got
    expect(rowsIn(container)).toHaveLength(0);
    expect(said(container)).toContain('Ask for this window without a sort');
  });

  it('a sheet given no door has no toggle and says NOTHING — it claims no order, so there is nothing to explain', async () => {
    const { data, asked } = fakeData({ count: 4 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(container.querySelector('[role="columnheader"] button')).toBeNull();
    // no sentence: the engine can sort, so "this engine cannot sort" would be a lie
    expect(container.querySelector('.vzf-sheet-cannot')).toBeNull();
    expect(readout(container)).not.toContain('sorted by');
    // and no second header line: only the ENGINE's sentence is paid for out of the rows
    expect(bodyOf(container).getAttribute('style')).toContain(`height: ${String(BODY_HEIGHT)}px`);
  });

  it('present mode reads the order the trace holds: the rows come sorted and no toggle offers to change it', async () => {
    const { data, asked } = fakeData({ count: 4 });
    // the door is wired, and present mode closes it anyway: reading never rearranges
    const { container } = render(<Sheet data={data} height={HEIGHT} readOnly sort={[{ field: 'cases', dir: 'desc' }]} onSort={() => undefined} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0)); // the readout names the order once the window is painted, not once it is asked for
    expect(asked).toHaveLength(1);
    expect(asked[0]!.sort).toEqual([{ field: 'cases', dir: 'desc' }]);
    expect(readout(container)).toContain('sorted by cases ↓');
    expect(container.querySelector('[role="columnheader"] button')).toBeNull();
    expect(container.querySelector('.vzf-sheet-cannot')).toBeNull();
    // the arrow follows the ORDER, not the door: a reader with no toggle still sees which column the rows are in
    expect(container.querySelector('[data-column="cases"] .vzf-sheet-arrow')!.textContent).toBe(' ↓');
  });

  it('an engine that cannot sort at all gets no toggle — the header carries its refusal as readable text', async () => {
    const { data, asked } = fakeData({ count: 4, sort: false });
    const { container } = render(<Sheet data={data} height={HEIGHT} onSort={() => undefined} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0)); // the refusal is printed with the painted window, not with the ask for it
    expect(asked).toHaveLength(1);
    expect(container.querySelector('[role="columnheader"] button')).toBeNull();
    expect(container.querySelector('.vzf-sheet-cannot')!.textContent).toBe('the wasm engine cannot sort');
  });

  it('a port that says it cannot sort without saying why still says something', async () => {
    const { data } = fakeData({ count: 2 });
    const mute: SheetData = { ...data, capabilities: { sort: false, countKnown: true, edit: false, find: false } };
    const { container } = render(<Sheet data={mute} height={HEIGHT} onSort={() => undefined} />);
    await waitFor(() => expect(container.querySelectorAll('[role="columnheader"]')).toHaveLength(2));
    expect(container.querySelector('.vzf-sheet-cannot')!.textContent).toBe(SHEET_ENGINE_CANNOT_SORT);
  });

  it('noSortWords speaks only for the engine, and only when the engine is the reason', () => {
    expect(noSortWords(false, 'the wasm engine cannot sort')).toBe('the wasm engine cannot sort');
    expect(noSortWords(false, undefined)).toBe(SHEET_ENGINE_CANNOT_SORT);
    expect(noSortWords(false, null)).toBe(SHEET_ENGINE_CANNOT_SORT);
    // an engine that CAN sort has nothing to say, whatever else is missing
    expect(noSortWords(true, null)).toBeUndefined();
    expect(noSortWords(true, undefined)).toBeUndefined();
  });

  it('the readout names EVERY key of a multi-key arrangement — never one and a count', () => {
    const win: SheetWindow = { ok: true, columns: ['cases'], rows: [{ cases: 1 }], rowIds: ['a'], positional: false, count: 1, start: 0, version: 'v1', cursor: 'c1' };
    expect(statusWords(win, [{ field: 'region', dir: 'asc' }, { field: 'cases', dir: 'desc' }])).toContain('sorted by region ↑, cases ↓');
  });

  it('PRESENT MODE lands nothing: an engine that refuses the arrangement the trace holds writes no act back', async () => {
    const base = fakeData({ count: 8 });
    const data: SheetData = { ...base.data, rows: (w) => (w.sort === undefined ? base.data.rows(w) : Promise.resolve({ ok: false, reason: 'unsupported-sort', rejected: 'the wasm engine cannot sort' })) };
    const landed: (readonly SortSpec[] | undefined)[] = [];
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} readOnly onSort={(next) => landed.push(next)} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    // the cursor steps onto a landed arrangement this engine cannot serve
    rerender(<Sheet data={data} height={HEIGHT} readOnly sort={[{ field: 'cases', dir: 'desc' }]} onSort={(next) => landed.push(next)} />);
    await waitFor(() => expect(said(container)).toContain('cannot sort'));
    // reading never rearranges, and it never CLEARS either: a person who only opened the story
    // has written nothing to the trace they are presenting
    expect(landed).toEqual([]);
    // …and the sheet stops claiming the order the engine refused: the rows are still the ones it served
    expect(readout(container)).not.toContain('sorted by');
    expect(container.querySelector('[data-column="cases"]')!.getAttribute('aria-sort')).toBe('none');
  });

  it('a refused order is handed back ONCE, even when the host lands the clear asynchronously', async () => {
    const base = fakeData({ count: 8 });
    const data: SheetData = { ...base.data, rows: (w) => (w.sort === undefined ? base.data.rows(w) : Promise.resolve({ ok: false, reason: 'unsupported-sort', rejected: 'the wasm engine cannot sort' })) };
    const landed: (readonly SortSpec[] | undefined)[] = [];
    /** The README's own wiring: `onSort` awaits a dispatch, so the cleared prop arrives LATER, not in this render. */
    function AsyncHosted(): JSX.Element {
      const [sort, setSort] = useState<readonly SortSpec[] | undefined>([{ field: 'cases', dir: 'asc' }]);
      return (
        <Sheet
          data={data}
          height={HEIGHT}
          sort={sort}
          onSort={(next) => {
            landed.push(next);
            void Promise.resolve().then(() => Promise.resolve().then(() => { setSort(next); }));
          }}
        />
      );
    }
    const { container } = render(<AsyncHosted />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8)); // the cleared order came back and served a window
    // the refusal shortens the body by a row, which re-asks — the clear must still be ONE act
    expect(landed).toEqual([undefined]);
  });

  it('the same order landed AGAIN is handed back again — "already asked" only holds while the refusal does', async () => {
    const base = fakeData({ count: 8 });
    const data: SheetData = { ...base.data, rows: (w) => (w.sort === undefined ? base.data.rows(w) : Promise.resolve({ ok: false, reason: 'unsupported-sort', rejected: 'the wasm engine cannot sort' })) };
    const landed: (readonly SortSpec[] | undefined)[] = [];
    const asc: readonly SortSpec[] = [{ field: 'cases', dir: 'asc' }];
    const view = (sort: readonly SortSpec[] | undefined): JSX.Element => <Sheet data={data} height={HEIGHT} sort={sort} onSort={(next) => landed.push(next)} />;
    const { container, rerender } = render(view(asc));
    await waitFor(() => expect(landed).toEqual([undefined]));
    rerender(view(undefined)); // the host landed the clear
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    rerender(view(asc)); // …and a seek lands on that arrangement once more
    await waitFor(() => expect(landed).toEqual([undefined, undefined]));
  });

  it('a refusal is a fact about ONE engine: a new port is not born already refused', async () => {
    const base = fakeData({ count: 8 });
    const refuses: SheetData = { ...base.data, rows: (w) => (w.sort === undefined ? base.data.rows(w) : Promise.resolve({ ok: false, reason: 'unsupported-sort', rejected: 'the wasm engine cannot sort' })) };
    const { container, rerender } = render(<Sheet data={refuses} height={HEIGHT} onSort={() => undefined} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    rerender(<Sheet data={refuses} height={HEIGHT} sort={[{ field: 'cases', dir: 'asc' }]} onSort={() => undefined} />);
    await waitFor(() => expect(container.querySelector('.vzf-sheet-cannot')).not.toBeNull());
    // a host swaps the port (the README tells it to rebuild one when the facts behind it move)
    const fresh = fakeData({ count: 8 });
    rerender(<Sheet data={fresh.data} height={HEIGHT} sort={[{ field: 'cases', dir: 'asc' }]} onSort={() => undefined} />);
    // the sentence belonged to the port that said it — the new one has answered nothing yet
    await waitFor(() => expect(container.querySelector('.vzf-sheet-cannot')).toBeNull());
    expect(container.querySelector('[data-column="cases"] button')).not.toBeNull();
    expect(readout(container)).toContain('sorted by cases ↑');
  });
});

describe('<Sheet> — the keyboard', () => {
  it('the arrows, Home/End and the page keys move the focused cell, and the scroll follows it', async () => {
    const { data } = fakeData({ count: 500 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;
    const focused = (): string => {
      const cell = container.querySelector('[data-vzf-focused="true"]');
      return `${cell?.closest('[role="row"]')?.getAttribute('data-row') ?? '?'}:${cell?.getAttribute('data-column') ?? '?'}`;
    };
    expect(focused()).toBe('0:jurisdiction');
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(focused()).toBe('1:jurisdiction');
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    expect(focused()).toBe('1:cases');
    fireEvent.keyDown(grid, { key: 'Home' });
    expect(focused()).toBe('1:jurisdiction');
    fireEvent.keyDown(grid, { key: 'End' });
    expect(focused()).toBe('1:cases');
    expect(document.activeElement!.getAttribute('data-column')).toBe('cases'); // the DOM focus follows the grid's
    fireEvent.keyDown(grid, { key: 'ArrowLeft' });
    fireEvent.keyDown(grid, { key: 'ArrowUp' });
    expect(focused()).toBe('0:jurisdiction');
    fireEvent.keyDown(grid, { key: 'ArrowUp' }); // never before the first row
    expect(focused()).toBe('0:jurisdiction');
    fireEvent.keyDown(grid, { key: 'PageDown' }); // a page down inside the window: the scroll does not move
    expect(focused()).toBe('4:jurisdiction');
    expect(readout(container)).toContain('rows 1–');
    fireEvent.keyDown(grid, { key: 'PageDown' }); // past the last visible row: the scroll follows
    await waitFor(() => expect(readout(container)).toContain('rows 5–'));
    fireEvent.keyDown(grid, { key: 'PageUp' });
    fireEvent.keyDown(grid, { key: 'PageUp' });
    await waitFor(() => expect(readout(container)).toContain('rows 1–'));
    fireEvent.keyDown(grid, { key: 'Escape' }); // a key the grid does not own is left alone
    expect(focused()).toBe('0:jurisdiction');
  });

  it('Ctrl+C and Cmd+C copy the FOCUSED CELL and say which one went — a copy is a read, so Present mode allows it', async () => {
    const written: string[] = [];
    vi.stubGlobal('navigator', { clipboard: { writeText: (text: string) => { written.push(text); return Promise.resolve(); } } });
    const { data } = fakeData({ count: 500 });
    // readOnly: the door a copy rides is not the door an edit rides
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" readOnly />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;

    // `false` = prevented, and prevented ONLY because a cell went to the clipboard
    expect(fireEvent.keyDown(grid, { key: 'c', ctrlKey: true })).toBe(false);
    await waitFor(() => expect(said(container)).toContain('copied jurisdiction of row 1'));
    expect(written).toEqual(['area-0']);

    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    fireEvent.keyDown(grid, { key: 'End' });
    fireEvent.keyDown(grid, { key: 'C', metaKey: true }); // the same key with Shift held, on a Mac
    await waitFor(() => expect(said(container)).toContain('copied cases of row 2'));
    expect(written).toEqual(['area-0', '1']);

    // Ctrl with any other key is not a copy: the arrow still moves the focus
    fireEvent.keyDown(grid, { key: 'ArrowDown', ctrlKey: true });
    expect(container.querySelector('[data-vzf-focused="true"]')?.closest('[role="row"]')?.getAttribute('data-row')).toBe('2');
    expect(written).toHaveLength(2);
  });

  it('what LEAVES is the LIBRARY’s cell text, not the display’s: a date copies as its ISO instant, an object as its JSON', async () => {
    const written: string[] = [];
    vi.stubGlobal('navigator', { clipboard: { writeText: (text: string) => { written.push(text); return Promise.resolve(); } } });
    const at = new Date('2021-05-06T00:00:00.000Z');
    // a window whose cells are the two shapes a display formats one way and an export another
    const odd: SheetData = {
      capabilities: { sort: false, countKnown: true, edit: false, find: false },
      columns: () => Promise.resolve([{ name: 'seen', type: 'string' as const }, { name: 'shape', type: 'string' as const }]),
      rows: () =>
        Promise.resolve({
          ok: true as const,
          columns: ['seen', 'shape'],
          rows: [{ seen: at, shape: { k: 'v' } }],
          rowIds: ['0'],
          positional: true,
          count: 1,
          start: 0,
          version: 'v1',
          cursor: 'c1',
        }),
    };
    const { container } = render(<Sheet data={odd} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;

    // `false` = the browser's own copy WAS prevented, because a cell is going to the clipboard
    expect(fireEvent.keyDown(grid, { key: 'c', ctrlKey: true })).toBe(false);
    await waitFor(() => expect(written).toEqual(['2021-05-06T00:00:00.000Z']));

    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    fireEvent.keyDown(grid, { key: 'c', metaKey: true });
    // never "[object Object]": these are the same bytes the CSV of this cell carries
    await waitFor(() => expect(written).toEqual(['2021-05-06T00:00:00.000Z', '{"k":"v"}']));
  });

  it('a browser that refuses the clipboard says so where every other refusal is said', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('document is not focused')) } });
    const { data } = fakeData({ count: 20 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'c', ctrlKey: true });
    await waitFor(() => expect(said(container)).toContain('the browser refused the clipboard: document is not focused'));

    // and one that refuses with something that is not an Error is still said in words
    // eslint-disable-next-line prefer-promise-reject-errors -- a browser may reject with anything
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject('the permission prompt closed') } });
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'c', ctrlKey: true });
    await waitFor(() => expect(said(container)).toContain('the browser refused the clipboard: the permission prompt closed'));
  });

  it('a cell this window does not hold is not copied — an empty table has a column in focus and no row under it', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
    const empty = fakeData({ count: 0 });
    const { container } = render(<Sheet data={empty.data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(readout(container)).toContain('rows 0–0 of 0'));
    // `true` = the key was NOT prevented: with no cell to copy, the browser's own
    // copy is left alone rather than swallowed for a copy that cannot happen
    expect(fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'c', ctrlKey: true })).toBe(true);
    await waitFor(() => expect(said(container)).toContain('the focused cell is not in this window yet'));

    // and a window that was REFUSED names no columns either, so there is no cell at all
    cleanup();
    const refused = fakeData({ count: 8, refusal: 'the engine gave up' });
    const view = render(<Sheet data={refused.data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(view.container)).toContain('the engine gave up'));
    expect(fireEvent.keyDown(view.container.querySelector('[role="grid"]')!, { key: 'c', ctrlKey: true })).toBe(true);
    await waitFor(() => expect(said(view.container)).toContain('the focused cell is not in this window yet'));
  });

  it('a move onto a row the window does not hold KEEPS the intent until that row arrives, then takes the focus', async () => {
    let release: (() => void) | null = null;
    const base = fakeData({ count: 500 });
    let slow = false;
    const data: SheetData = {
      ...base.data,
      rows: (w) =>
        slow
          ? new Promise((resolve) => {
              release = () => resolve(base.data.rows(w));
            })
          : base.data.rows(w),
    };
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" blockRows={8} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    slow = true;
    const grid = container.querySelector('[role="grid"]')!;
    for (let i = 0; i < 8; i++) fireEvent.keyDown(grid, { key: 'PageDown' });
    await waitFor(() => expect(release).not.toBeNull());
    expect(container.querySelector('[data-vzf-focused="true"]')).toBeNull(); // the target row is not held yet
    release!();
    await waitFor(() => expect(container.querySelector('[data-vzf-focused="true"]')).not.toBeNull());
    const cell = container.querySelector('[data-vzf-focused="true"]')!;
    // the focus is taken by an effect AFTER the commit that paints the row, so it is waited for, not read at once
    await waitFor(() => expect(document.activeElement).toBe(cell)); // the intent was kept, not consumed on the render that could not honour it
    expect(cell.closest('[role="row"]')!.getAttribute('data-row')).toBe('32');
  });
});

describe('<Sheet> — a keyboard move never outlives its own ask', () => {
  it('a refused window ends the move: a later window holding that row does NOT steal the focus', async () => {
    const base = fakeData({ count: 500 });
    let mode: 'ok' | 'refuse' = 'ok';
    const data: SheetData = { ...base.data, rows: (w) => (mode === 'ok' ? base.data.rows(w) : Promise.resolve({ ok: false, reason: 'engine', rejected: 'the door is down' })) };
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" blockRows={8} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    mode = 'refuse';
    const grid = container.querySelector('[role="grid"]')!;
    for (let i = 0; i < 8; i++) fireEvent.keyDown(grid, { key: 'PageDown' });
    await waitFor(() => expect(said(container)).toContain('the door is down'));
    outside.focus();
    expect(document.activeElement).toBe(outside);
    mode = 'ok'; // the door comes back and a later poll brings the very rows the move named
    rerender(<Sheet data={data} height={HEIGHT} version="v1" cursor="c2" blockRows={8} />);
    await waitFor(() => expect(container.querySelector('[data-row="32"]')).not.toBeNull());
    expect(document.activeElement).toBe(outside); // the move died with its own ask
    outside.remove();
  });

  it('a pointer press elsewhere ends the move: the box a person clicked into keeps the focus', async () => {
    let release: (() => void) | null = null;
    const base = fakeData({ count: 500 });
    let slow = false;
    const data: SheetData = { ...base.data, rows: (w) => (slow ? new Promise((resolve) => { release = () => resolve(base.data.rows(w)); }) : base.data.rows(w)) };
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" blockRows={8} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    slow = true;
    const grid = container.querySelector('[role="grid"]')!;
    for (let i = 0; i < 8; i++) fireEvent.keyDown(grid, { key: 'PageDown' });
    await waitFor(() => expect(release).not.toBeNull());
    fireEvent.pointerDown(outside); // the person goes to type somewhere else
    outside.focus();
    release!();
    await waitFor(() => expect(container.querySelector('[data-row="32"]')).not.toBeNull());
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('focus LEAVING the grid ends the move; focus moving inside it does not', async () => {
    let release: (() => void) | null = null;
    const base = fakeData({ count: 500 });
    let slow = false;
    const data: SheetData = { ...base.data, rows: (w) => (slow ? new Promise((resolve) => { release = () => resolve(base.data.rows(w)); }) : base.data.rows(w)) };
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" blockRows={8} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;
    slow = true;
    for (let i = 0; i < 8; i++) fireEvent.keyDown(grid, { key: 'PageDown' });
    await waitFor(() => expect(release).not.toBeNull());
    // a focusout that names nothing (a row scrolled out of the DOM) and one that names a cell INSIDE keep the move
    fireEvent.focusOut(grid, { relatedTarget: null });
    fireEvent.focusOut(grid, { relatedTarget: container.querySelector('[role="gridcell"]') });
    release!();
    await waitFor(() => expect(container.querySelector('[data-row="32"]')).not.toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('[data-vzf-focused="true"]'))); // an effect takes the focus AFTER the commit that paints the row
    // now leave the grid for real while another move waits
    slow = true;
    release = null;
    for (let i = 0; i < 4; i++) fireEvent.keyDown(grid, { key: 'PageDown' });
    await waitFor(() => expect(release).not.toBeNull());
    fireEvent.focusOut(grid, { relatedTarget: outside });
    outside.focus();
    release!();
    await waitFor(() => expect(container.querySelector('[data-row="48"]')).not.toBeNull());
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('a newer ask supersedes a move that has not landed yet', async () => {
    let release: (() => void) | null = null;
    const base = fakeData({ count: 500 });
    let slow = false;
    const data: SheetData = { ...base.data, rows: (w) => (slow ? new Promise((resolve) => { release = () => resolve(base.data.rows(w)); }) : base.data.rows(w)) };
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" blockRows={8} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    slow = true;
    const grid = container.querySelector('[role="grid"]')!;
    for (let i = 0; i < 8; i++) fireEvent.keyDown(grid, { key: 'PageDown' });
    await waitFor(() => expect(release).not.toBeNull());
    rerender(<Sheet data={data} height={HEIGHT} version="v1" cursor="c2" blockRows={8} />); // a poll moves the cursor: a NEW ask
    release!();
    await waitFor(() => expect(container.querySelector('[data-row="32"]')).not.toBeNull());
    const target = container.querySelector('[data-vzf-focused="true"]');
    expect(target).not.toBeNull(); // the cell is on screen…
    expect(document.activeElement).not.toBe(target); // …but the move belonged to the ask that was superseded
  });
});

describe('<Sheet> — the doors and the refusals', () => {
  it('a row click emits a point on the declared key column, and the second click of a double-click does not', async () => {
    const onSelect = vi.fn();
    const { data } = fakeData({ count: 8 });
    const { container } = render(<Sheet data={data} height={HEIGHT} onSelect={onSelect} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    const row = container.querySelector('[data-row="2"]')!;
    fireEvent.click(row, { detail: 1 });
    expect(onSelect).toHaveBeenCalledWith('jurisdiction', 'area-2');
    expect(onSelect).toHaveBeenCalledTimes(1);
    fireEvent.click(row, { detail: 2 }); // the second click of a double-click: the first one already selected
    expect(onSelect).toHaveBeenCalledTimes(1);
    fireEvent.doubleClick(container.querySelector('[data-row="2"] [data-column="cases"]')!);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(said(container)).toContain('cases is a source column — the sheet is read-only in this version; annotate the row instead');
  });

  it('marks the row the session\'s own clause holds', async () => {
    const { data } = fakeData({ count: 8 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" selectedRowId="area-3" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(8));
    expect(container.querySelector('[data-row="3"]')!.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('[data-row="3"]')!.classList.contains('vzf-sheet-picked')).toBe(true);
    expect(container.querySelector('[data-row="2"]')!.getAttribute('aria-selected')).toBe('false');
  });

  it('a POSITIONAL table refuses the click in words — never silently', async () => {
    const onSelect = vi.fn();
    const { data } = fakeData({ count: 4, positional: true, facets: [{ name: 'cases', type: 'number' }, { name: 'jurisdiction', type: 'string' }] });
    const { container } = render(<Sheet data={data} height={HEIGHT} onSelect={onSelect} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    fireEvent.click(container.querySelector('[data-row="1"]')!);
    expect(onSelect).not.toHaveBeenCalled();
    expect(said(container)).toContain(POSITIONAL_REFUSAL);
  });

  it('a data layer that says a table is keyed but names no key says so rather than guessing a column', async () => {
    const onSelect = vi.fn();
    const { data } = fakeData({ count: 4, key: null, facets: [{ name: 'cases', type: 'number' }] });
    const { container } = render(<Sheet data={data} height={HEIGHT} onSelect={onSelect} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    fireEvent.click(container.querySelector('[data-row="0"]')!);
    expect(onSelect).not.toHaveBeenCalled();
    expect(said(container)).toContain('the key column was not stated to the sheet');
  });

  it('Present mode and a host with no select door both close it — the rows stay', async () => {
    const onSelect = vi.fn();
    const { data } = fakeData({ count: 4 });
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} onSelect={onSelect} readOnly />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    expect(container.querySelector('.vzf-sheet-pickable')).toBeNull();
    fireEvent.click(container.querySelector('[data-row="0"]')!);
    expect(onSelect).not.toHaveBeenCalled();
    rerender(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(container.querySelector('.vzf-sheet-pickable')).toBeNull());
  });

  it('a host that names the columns asks for those, and nothing else', async () => {
    const { data, asked } = fakeData({ count: 4, columns: ['cases'], key: null });
    const { container } = render(<Sheet data={data} height={HEIGHT} columns={['cases']} version="v1" cursor="c1" />);
    await waitFor(() => expect(container.querySelectorAll('[role="columnheader"]')).toHaveLength(1));
    expect(asked[0]!.columns).toEqual(['cases']);
  });

  it('a schema that lands after the sheet is gone is dropped, not set on a component nobody is looking at', async () => {
    let release: ((cols: readonly SheetColumn[]) => void) | null = null;
    const { data } = fakeData({ count: 2 });
    const slowSchema: SheetData = { ...data, columns: () => new Promise((resolve) => { release = resolve; }) };
    const { unmount } = render(<Sheet data={slowSchema} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(release).not.toBeNull());
    unmount();
    release!(FACETS);
    await new Promise((r) => setTimeout(r, 0)); // no warning, no state on an unmounted sheet
  });

  it('a window that lands after the sheet is gone is dropped too', async () => {
    let release: ((w: SheetWindow) => void) | null = null;
    const { data } = fakeData({ count: 2 });
    const slow: SheetData = { ...data, rows: () => new Promise((resolve) => { release = resolve; }) };
    const { unmount } = render(<Sheet data={slow} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(release).not.toBeNull());
    unmount();
    release!({ ok: true, columns: ['cases'], rows: [], rowIds: [], positional: true, count: 0, start: 0, version: 'v1', cursor: 'c1' });
    await new Promise((r) => setTimeout(r, 0));
  });

  it('a sheet given almost no height still keeps one row and its readout', async () => {
    const { data } = fakeData({ count: 4, facets: [] });
    const { container } = render(<Sheet data={data} height={10} rowHeight={SHEET_ROW_HEIGHT} canvasMax={5000} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    expect(bodyOf(container).getAttribute('style')).toContain('height: 28px');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// FIND (Ctrl+F) — a READ that moves where you stand.
// ─────────────────────────────────────────────────────────────────────────────
//
// The strip asks the port where the next match is and then STANDS there: the
// focused cell moves to the found row and the scroll follows it. Nothing is
// filtered, nothing lands, and every end of the walk is said out loud.

const strip = (container: HTMLElement): HTMLElement | null => container.querySelector<HTMLElement>('[data-vzf="sheet-find"]');
const findInput = (container: HTMLElement): HTMLInputElement => container.querySelector<HTMLInputElement>('.vzf-sheet-findinput')!;
const focusedRow = (container: HTMLElement): string | null => container.querySelector('[data-vzf-focused="true"]')?.closest('[role="row"]')?.getAttribute('data-row') ?? null;

describe('<Sheet> — find', () => {
  it('Ctrl+F opens the strip and takes the browser\'s own find out of the way; Enter stands on the next match and says which it is', async () => {
    const { data, searched } = fakeData({ count: 500 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;
    expect(strip(container)).toBeNull(); // closed until it is asked for
    expect(fireEvent.keyDown(grid, { key: 'f', ctrlKey: true })).toBe(false); // prevented: this searches the TABLE, not the page
    await waitFor(() => expect(strip(container)).not.toBeNull());
    expect(document.activeElement).toBe(findInput(container)); // the input is where the typing goes

    fireEvent.change(findInput(container), { target: { value: 'area-7' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    // 'area-7' is in area-7 and area-70…79, and 7 is the first at or after row 1
    await waitFor(() => expect(said(container)).toContain('match 1 of 11 · row 8'));
    expect(focusedRow(container)).toBe('7'); // the sheet STANDS on the found row
    expect(document.activeElement).toBe(findInput(container)); // …and the typing still goes to the input
    expect(searched[0]).toEqual({ text: 'area-7', from: 1, direction: 'forward' }); // "next" starts AFTER the row you are on
    // pressing next again walks on, and never lands on the same row twice
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(said(container)).toContain('match 2 of 11 · row 71'));
    expect(searched[1]!.from).toBe(8);
  });

  it('a copy of a found cell numbers its row as the find did: row 1,204', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
    const { data } = fakeData({ count: 2000 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;
    fireEvent.keyDown(grid, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-1203' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(said(container)).toContain('match 1 of 1 · row 1,204'));
    await waitFor(() => expect(focusedRow(container)).toBe('1203'));
    fireEvent.keyDown(grid, { key: 'c', ctrlKey: true });
    await waitFor(() => expect(said(container)).toContain('copied jurisdiction of row 1,204'));
  });

  it('the find rides in the SAME order and eyes the window was read with — or a position would not be its offset', async () => {
    const { data, searched } = fakeData({ count: 40 });
    const sort: readonly SortSpec[] = [{ field: 'cases', dir: 'desc' }];
    const { container } = render(<Sheet data={data} height={HEIGHT} viewId="sheet" sort={sort} onSort={() => undefined} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-3' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(searched).toHaveLength(1));
    expect(searched[0]).toEqual({ text: 'area-3', from: 1, direction: 'forward', sort, viewId: 'sheet' });
  });

  it('Shift+Enter walks BACKWARD, and the buttons do the same two things', async () => {
    const { data, searched } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-1' } });
    // stand on a later match first, then walk back to the one before it
    fireEvent.click(container.querySelector('.vzf-sheet-findnext')!);
    await waitFor(() => expect(focusedRow(container)).toBe('1'));
    fireEvent.click(container.querySelector('.vzf-sheet-findnext')!);
    await waitFor(() => expect(focusedRow(container)).toBe('10'));
    fireEvent.keyDown(findInput(container), { key: 'Enter', shiftKey: true });
    await waitFor(() => expect(focusedRow(container)).toBe('1'));
    expect(searched.at(-1)).toEqual({ text: 'area-1', from: 9, direction: 'backward' });
    fireEvent.click(container.querySelector('.vzf-sheet-findprev')!);
    await waitFor(() => expect(said(container)).toContain('wrapped to the bottom')); // nothing before row 1: round to the end
    await waitFor(() => expect(focusedRow(container)).toBe('19')); // the note is said at once; the row is painted when the window that holds it lands
  });

  it('a walk that runs out asks ONCE more from the other end, and SAYS it wrapped', async () => {
    const { data, searched } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-2' } });
    // stand on the LAST match (area-29), then ask for the next one
    for (const at of [2, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]) {
      fireEvent.keyDown(findInput(container), { key: 'Enter' });
      await waitFor(() => expect(focusedRow(container)).toBe(String(at)));
    }
    const asks = searched.length;
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(said(container)).toContain('wrapped to the top'));
    expect(said(container)).toContain('match 1 of 11 · row 3');
    await waitFor(() => expect(focusedRow(container)).toBe('2')); // the note is said at once; the row is painted when the window that holds it lands
    expect(searched.length - asks).toBe(2); // the miss, then ONE ask from the top — never a loop
    expect(searched.at(-1)!.from).toBe(0);
  });

  it('a refusal on the WRAP ask is said too — the second read is as honest as the first', async () => {
    const { data } = fakeData({ count: 40 });
    let asks = 0;
    // the view holds matches but none ahead; the ask that comes back round is refused
    const flaky: SheetData = {
      ...data,
      find: () => {
        asks += 1;
        return Promise.resolve(asks === 1 ? { ok: true as const, position: null, matches: 3, version: 'v1', cursor: 'c1' } : { ok: false as const, reason: 'version-moved' as const, rejected: 'the table was refreshed while the find was answered — ask again' });
      },
    };
    const { container } = render(<Sheet data={flaky} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-1' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(said(container)).toContain('the table was refreshed while the find was answered'));
    expect(asks).toBe(2); // the miss, then the wrap — and no third try
    expect(focusedRow(container)).toBe('0'); // a refusal never moves where a person stands
  });

  it('pressing previous on the FIRST row rounds to the bottom in ONE ask — `from: -1` is never asked of a door', async () => {
    const { data, searched } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-1' } });
    fireEvent.click(container.querySelector('.vzf-sheet-findprev')!);
    await waitFor(() => expect(said(container)).toContain('wrapped to the bottom'));
    expect(searched).toEqual([{ text: 'area-1', from: 39, direction: 'backward' }]); // one ask, and never a negative `from`
    await waitFor(() => expect(focusedRow(container)).toBe('19'));
  });

  it('an answer a newer press has overtaken is DROPPED — both the first read and the wrap', async () => {
    const { data } = fakeData({ count: 40 });
    // every held ask keeps its OWN resolver, so a late answer is released as the
    // press that asked it — which is the whole point of the guard being tested
    const pending: ((answer: SheetFindAnswer) => void)[] = [];
    const asks: SheetFindRequest[] = [];
    const held: SheetData = {
      ...data,
      find: (ask: SheetFindRequest) => {
        asks.push(ask);
        // ask 1 (press 1) and ask 3 (press 2's WRAP) are held; the others answer at once
        if (asks.length === 1 || asks.length === 3) return new Promise<SheetFindAnswer>((resolve) => pending.push(resolve));
        if (asks.length === 2) return Promise.resolve({ ok: true as const, position: null, matches: 3, version: 'v1', cursor: 'c1' });
        return Promise.resolve({ ok: true as const, position: 7, rowId: 'area-7', ordinal: 1, matches: 3, version: 'v1', cursor: 'c1' });
      },
    };
    const { container } = render(<Sheet data={held} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' }); // press 1: held
    await waitFor(() => expect(asks).toHaveLength(1));
    fireEvent.keyDown(findInput(container), { key: 'Enter' }); // press 2: a miss with matches, so it wraps — and that ask is held too
    await waitFor(() => expect(asks).toHaveLength(3));
    // press 1's answer arrives late, naming a row nobody is walking to any more
    pending[0]!({ ok: true, position: 31, rowId: 'area-31', ordinal: 3, matches: 3, version: 'v1', cursor: 'c1' });
    await waitFor(() => expect(asks).toHaveLength(3));
    expect(focusedRow(container)).toBe('0'); // dropped: the stale answer moved nothing
    fireEvent.keyDown(findInput(container), { key: 'Enter' }); // press 3 supersedes the held WRAP
    await waitFor(() => expect(focusedRow(container)).toBe('7'));
    pending[1]!({ ok: true, position: 39, rowId: 'area-39', ordinal: 3, matches: 3, version: 'v1', cursor: 'c1' }); // press 2's wrap, late
    await waitFor(() => expect(focusedRow(container)).toBe('7')); // still where press 3 put it
  });

  it('nothing in the view holding the text is a sentence with the text in it, and the focus does not move', async () => {
    const { data } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'zebra' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(said(container)).toContain('no cell contains “zebra”'));
    expect(focusedRow(container)).toBe('0');
  });

  it('a REFUSED find is the port\'s own sentence, never a jump — and a refusal does not move the focus', async () => {
    const { data } = fakeData({ count: 40, findRefuses: 'a find needs something to look for — the text was empty' });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    // the empty ask is NOT judged in the grid: one library says that once, at the port
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(said(container)).toContain('a find needs something to look for'));
    expect(focusedRow(container)).toBe('0');
  });

  it('Esc closes the strip and hands the focus to the row the find landed on', async () => {
    const { data } = fakeData({ count: 500 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-4' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(focusedRow(container)).toBe('4'));
    fireEvent.keyDown(findInput(container), { key: 'Escape' });
    await waitFor(() => expect(strip(container)).toBeNull());
    expect(document.activeElement!.closest('[role="row"]')!.getAttribute('data-row')).toBe('4');
  });

  it('Ctrl+F with the strip already open selects the text to type over, and never opens the browser\'s find', async () => {
    const { data } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-1' } });
    expect(fireEvent.keyDown(findInput(container), { key: 'F', metaKey: true })).toBe(false);
    expect(findInput(container).selectionStart).toBe(0);
    expect(findInput(container).selectionEnd).toBe('area-1'.length);
    // a key the strip does not own is left to the input
    expect(fireEvent.keyDown(findInput(container), { key: 'a' })).toBe(true);
  });

  it('Ctrl+F from the GRID with the strip already open puts the caret back in the input — a swallowed key always does something', async () => {
    const { data } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    const grid = container.querySelector('[role="grid"]')!;
    fireEvent.keyDown(grid, { key: 'f', ctrlKey: true });
    await waitFor(() => expect(document.activeElement).toBe(findInput(container)));
    fireEvent.change(findInput(container), { target: { value: 'area-2' } });
    // the person goes back to the rows — the strip stays open, and the focus is theirs
    container.querySelector<HTMLElement>('[data-vzf-focused="true"]')!.focus();
    expect(document.activeElement).not.toBe(findInput(container));
    fireEvent.keyDown(grid, { key: 'f', ctrlKey: true });
    await waitFor(() => expect(document.activeElement).toBe(findInput(container)));
    expect(findInput(container).selectionEnd).toBe('area-2'.length); // …with the text selected to type over
  });

  it('a data layer that cannot find shows the sentence and offers no input at all', async () => {
    const mute = fakeData({ count: 40, find: false, findRefusal: 'the server engine cannot find — filter instead' });
    const { container } = render(<Sheet data={mute.data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    // NOT prevented: a strip that can only refuse must not also cost a person the
    // find their BROWSER already gave them — the key is taken out of the way only
    // when this port can answer instead
    expect(fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true })).toBe(true);
    await waitFor(() => expect(strip(container)).not.toBeNull());
    expect(container.querySelector('.vzf-sheet-findinput')).toBeNull(); // an input that cannot answer is worse than none
    expect(strip(container)!.textContent).toBe('the server engine cannot find — filter instead');
    // …and a port that says nothing still says something
    cleanup();
    const bare = fakeData({ count: 40, find: false });
    const second = render(<Sheet data={bare.data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(second.container).length).toBeGreaterThan(0));
    fireEvent.keyDown(second.container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    await waitFor(() => expect(strip(second.container)!.textContent).toBe(SHEET_CANNOT_FIND));
  });

  it('the strip works in PRESENT mode — reading is what a find is', async () => {
    const { data } = fakeData({ count: 40 });
    const { container } = render(<Sheet data={data} height={HEIGHT} readOnly />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-5' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    await waitFor(() => expect(focusedRow(container)).toBe('5'));
  });

  it('the found row is stood on even when the window has to be read first — the mark is kept until it arrives', async () => {
    const { data } = fakeData({ count: 500 });
    const { container } = render(<Sheet data={data} height={HEIGHT} />);
    await waitFor(() => expect(rowsIn(container).length).toBeGreaterThan(0));
    fireEvent.keyDown(container.querySelector('[role="grid"]')!, { key: 'f', ctrlKey: true });
    fireEvent.change(findInput(container), { target: { value: 'area-300' } });
    fireEvent.keyDown(findInput(container), { key: 'Enter' });
    // row 300 is nowhere near the first window: the scroll follows, and the row is
    // marked when the window that holds it lands
    await waitFor(() => expect(focusedRow(container)).toBe('300'));
    expect(readout(container)).not.toContain('rows 1–');
    expect(said(container)).toContain('row 301');
  });
});

describe('findFrom — where a find starts, and which ends are wraps', () => {
  it('next is the row after, previous the row before — and both ends round, so neither becomes a malformed ask', () => {
    expect(findFrom(3, 'forward', 40)).toEqual({ from: 4, wrapped: false });
    expect(findFrom(3, 'backward', 40)).toEqual({ from: 2, wrapped: false });
    expect(findFrom(39, 'forward', 40)).toEqual({ from: 0, wrapped: true });
    expect(findFrom(0, 'backward', 40)).toEqual({ from: 39, wrapped: true });
    // an empty table has no row to start from either way, and `from: -1` is never asked
    expect(findFrom(0, 'forward', 0)).toEqual({ from: 0, wrapped: true });
    expect(findFrom(0, 'backward', 0)).toEqual({ from: 0, wrapped: true });
  });
});

describe('findWords — the three sentences a find can say', () => {
  const hit = { ok: true as const, position: 1203, ordinal: 3, matches: 12, rowId: 'r', version: null, cursor: null };
  it('names the match, its place among them and the row it is on — 1-based, the way the readout counts', () => {
    expect(findWords('lyme', hit, null)).toBe('match 3 of 12 · row 1,204');
    expect(findWords('lyme', hit, 'top')).toBe('match 3 of 12 · row 1,204 · wrapped to the top');
    expect(findWords('lyme', hit, 'bottom')).toContain('wrapped to the bottom');
  });
  it('is honestly vague when a door named a match but not which one', () => {
    expect(findWords('lyme', { ok: true, position: 3, matches: 12, version: null, cursor: null }, null)).toBe('a match of 12 · row 4');
  });
  it('says the text back when nothing holds it, and stays honest when a walk ran out anyway', () => {
    expect(findWords('zebra', { ok: true, position: null, matches: 0, version: null, cursor: null }, null)).toBe('no cell contains “zebra”');
    expect(findWords('lyme', { ok: true, position: null, matches: 12, version: null, cursor: null }, null)).toBe('no match from here · 12 in this view');
  });
});

/**
 * A HOST that holds the whole arrangement, the way a real one does: the acts
 * are recorded (`landed`) AND handed back through the props, so a menu gesture
 * is followed by the render it causes — which is the only way to see that the
 * sheet remembers nothing of its own.
 */
function Arranged({ data, landed, ...rest }: { readonly data: SheetData; readonly landed: [string, unknown][] } & Partial<SheetProps>): JSX.Element {
  const [held, setHeld] = useState<{ hidden?: readonly string[]; order?: readonly string[]; frozen?: number }>({});
  return (
    <Sheet
      data={data}
      height={HEIGHT}
      version="v1"
      cursor="c1"
      hidden={held.hidden}
      order={held.order}
      frozen={held.frozen}
      onArrange={(prop, value) => {
        landed.push([prop, value]);
        setHeld((was) => ({ ...was, [prop]: value }));
      }}
      {...rest}
    />
  );
}

/** Three columns, so a movable one has somewhere to move — with two, one of them is the key. */
const THREE: FakeOptions = { count: 4, facets: [...FACETS, { name: 'note', type: 'string' }], columns: ['cases', 'jurisdiction', 'note'] };

const menuButton = (container: HTMLElement, column: string): HTMLElement => container.querySelector<HTMLElement>(`[data-column="${column}"] .vzf-sheet-menubtn`)!;
const items = (container: HTMLElement): string[] => [...container.querySelectorAll('.vzf-sheet-arrange [role="menuitem"]')].map((el) => el.textContent ?? '');
const clickItem = (container: HTMLElement, label: string): void => {
  const item = [...container.querySelectorAll<HTMLElement>('.vzf-sheet-arrange [role="menuitem"]')].find((el) => el.textContent === label)!;
  fireEvent.click(item);
};

describe('<Sheet> — the REST of the arrangement is the host’s too', () => {
  it('the width the frozen columns are measured in is the stylesheet’s own — a copy that drifted would overlap them', async () => {
    const { readFileSync } = await import('node:fs');
    // jsdom's `import.meta.url` is not a file URL, and this suite is run from the
    // repo root AND from `ui/` — so the sheet's own stylesheet is found from either
    const css = readFileSync(process.cwd().endsWith('/ui') ? 'src/styles.css' : 'ui/src/styles.css', 'utf8');
    const rule = /\.vzf-sheet-cell \{[^}]*width: (\d+)px/.exec(css);
    expect(rule).not.toBeNull();
    expect(Number(rule![1])).toBe(SHEET_COLUMN_WIDTH);
  });

  it('every header carries a menu, and each item lands ONE (prop, value) act through the door', async () => {
    const { data } = fakeData(THREE);
    const landed: [string, unknown][] = [];
    const { container } = render(<Arranged data={data} landed={landed} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));

    const button = menuButton(container, 'note');
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('arrange note');
    fireEvent.click(button);
    // 'jurisdiction' is the key and stays first; 'note' is drawn last, so it cannot move right
    expect(items(container)).toEqual(['hide', 'move left', 'move first', 'freeze up to here', 'close']);
    expect(container.querySelector('.vzf-sheet-arrange')!.getAttribute('aria-label')).toBe('arrange note');
    clickItem(container, 'freeze up to here');
    await waitFor(() => expect(landed).toEqual([['frozen', 3]]));

    fireEvent.click(menuButton(container, 'note'));
    clickItem(container, 'move first');
    await waitFor(() => expect(landed.at(-1)).toEqual(['order', ['note']]));
    // the LEADING order is what makes the rail read "moved note first" — and the key still leads
    await waitFor(() => expect([...container.querySelectorAll('[role="columnheader"]')].map((el) => el.getAttribute('data-column'))).toEqual(['jurisdiction', 'note', 'cases']));

    fireEvent.click(menuButton(container, 'note'));
    clickItem(container, 'hide');
    await waitFor(() => expect(landed.at(-1)).toEqual(['hidden', ['note']]));
    // …and the sheet renders what the HOST handed back, having remembered nothing
    await waitFor(() => expect([...container.querySelectorAll('[role="columnheader"]')].map((el) => el.getAttribute('data-column'))).toEqual(['jurisdiction', 'cases']));
  });

  it('THE KEY offers nothing to hide or move — and a trace that hides it anyway is refused in words, with the column still there', async () => {
    const { data } = fakeData({ count: 4 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" hidden={['jurisdiction']} onArrange={() => undefined} />);
    await waitFor(() => expect(said(container)).toContain("the key column jurisdiction is the row's identity — it cannot be hidden"));
    expect([...container.querySelectorAll('[role="columnheader"]')].map((el) => el.getAttribute('data-column'))).toEqual(['jurisdiction', 'cases']);
    // the key's own header has no menu at all here: nothing to hide, nothing to move, nothing frozen to undo
    expect(container.querySelector('[data-column="jurisdiction"] .vzf-sheet-menubtn')).toBeNull();
    expect(readout(container)).not.toContain('hidden'); // and it is not COUNTED as hidden either
  });

  it('R6: a name this table does not have is said once — the grid is never broken and the trace is never rewritten', async () => {
    const { data } = fakeData({ count: 4 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" hidden={['note']} order={['rate']} onArrange={() => undefined} />);
    await waitFor(() => expect(said(container)).toContain('the arrangement names rate, note, which this table does not have'));
    expect([...container.querySelectorAll('[role="columnheader"]')].map((el) => el.getAttribute('data-column'))).toEqual(['jurisdiction', 'cases']);
  });

  it('A HIDDEN COLUMN IS NOT READ: the window request carries the arranged VISIBLE projection', async () => {
    const { data, asked } = fakeData({ count: 4 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" hidden={['cases']} order={['jurisdiction']} onArrange={() => undefined} />);
    await waitFor(() => expect(asked.at(-1)!.columns).toEqual(['jurisdiction']));
    // the first ask goes out before the schema has landed (nothing is known to hide yet); the
    // one that matters is the one the arrangement is applied to, and no later ask ships `cases`
    expect(asked.every((ask) => !(ask.columns ?? []).includes('cases'))).toBe(true);
    expect(cells(container)).not.toContain('0');
  });

  it('counts what is off the screen and offers the way back — an ACT, so Present mode has neither', async () => {
    const { data } = fakeData({ count: 4 });
    const landed: [string, unknown][] = [];
    const { container, rerender } = render(<Arranged data={data} landed={landed} hidden={['cases']} />);
    await waitFor(() => expect(readout(container)).toContain('1 hidden'));
    fireEvent.click(container.querySelector('.vzf-sheet-showall')!);
    expect(landed).toEqual([['hidden', undefined]]);
    rerender(<Arranged data={data} landed={landed} hidden={['cases']} readOnly />);
    await waitFor(() => expect(container.querySelector('.vzf-sheet-showall')).toBeNull());
    // the COUNT is not a door, so a reader still learns that a column is off the screen
    expect(readout(container)).toContain('1 hidden');
  });

  it('the hidden COUNT is a fact about the TABLE, not about the window — an engine that ships only the visible columns still says “1 hidden”', async () => {
    // the fake answers exactly the visible projection here, the way a real engine does:
    // counting off the ANSWER would always say zero, because a hidden column is not in it
    const { data } = fakeData({ count: 4, columns: ['jurisdiction'] });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" hidden={['cases']} onArrange={() => undefined} />);
    await waitFor(() => expect(readout(container)).toContain('1 hidden'));
    expect(container.querySelector('.vzf-sheet-showall')).not.toBeNull();
  });

  it('the frozen columns stay put at their CUMULATIVE offsets — the key is simply the first of them', async () => {
    const { data } = fakeData({ count: 4 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" frozen={2} onArrange={() => undefined} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    const stuck = [...container.querySelectorAll<HTMLElement>('[data-row="0"] .vzf-sheet-frozen')];
    expect(stuck.map((el) => [el.dataset.column, el.style.left])).toEqual([
      ['jurisdiction', '0px'],
      ['cases', `${String(SHEET_COLUMN_WIDTH)}px`],
    ]);
    const heads = [...container.querySelectorAll<HTMLElement>('.vzf-sheet-header .vzf-sheet-frozen')];
    expect(heads.map((el) => el.style.left)).toEqual(['0px', `${String(SHEET_COLUMN_WIDTH)}px`]);
  });

  it('the frozen count is clamped to what is actually DRAWN — hiding a frozen column pulls the freeze in behind it', async () => {
    const { data } = fakeData(THREE);
    // `frozen: 5` outruns the three columns even before anything is hidden; hiding
    // `note` then leaves two drawn (`jurisdiction`, `cases`) — the clamp is read off
    // the VISIBLE list, so both of the two remaining stay frozen, never a third that
    // does not exist and never a stale offset for a column that scrolled out of the count
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" frozen={5} hidden={['note']} onArrange={() => undefined} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    const stuck = [...container.querySelectorAll<HTMLElement>('[data-row="0"] .vzf-sheet-frozen')];
    expect(stuck.map((el) => el.dataset.column)).toEqual(['jurisdiction', 'cases']);
    expect(stuck.map((el) => el.style.left)).toEqual(['0px', `${String(SHEET_COLUMN_WIDTH)}px`]);
  });

  it('with no arrangement at all, ONE column stays put — the grid’s own law, unchanged', async () => {
    const { data } = fakeData({ count: 4 });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    expect([...container.querySelectorAll('[data-row="0"] .vzf-sheet-frozen')].map((el) => el.getAttribute('data-column'))).toEqual(['jurisdiction']);
  });

  it('the keyboard: the arrows walk the items, Esc closes and the focus goes back to the header it came from', async () => {
    const { data } = fakeData(THREE);
    const landed: [string, unknown][] = [];
    const { container } = render(<Arranged data={data} landed={landed} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    const button = menuButton(container, 'cases');
    fireEvent.click(button); // a button is a button: Enter and Space open it the same way
    const strip = container.querySelector<HTMLElement>('.vzf-sheet-arrange')!;
    await waitFor(() => expect(document.activeElement!.textContent).toBe('hide'));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(document.activeElement!.textContent).toBe('move right');
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(document.activeElement!.textContent).toBe('hide');
    fireEvent.keyDown(strip, { key: 'ArrowUp' }); // wraps rather than falling off the end
    expect(document.activeElement!.textContent).toBe('close');
    fireEvent.keyDown(strip, { key: 'ArrowDown' });
    expect(document.activeElement!.textContent).toBe('hide');
    fireEvent.keyDown(strip, { key: 'Tab' }); // a key the menu does not own is left alone
    expect(document.activeElement!.textContent).toBe('hide');
    fireEvent.keyDown(strip, { key: 'Escape' });
    await waitFor(() => expect(container.querySelector('.vzf-sheet-arrange')).toBeNull());
    expect(document.activeElement).toBe(button);
    expect(landed).toEqual([]); // walking a menu lands nothing
  });

  it('the menu button closes its own menu, and “close” closes it too', async () => {
    const { data } = fakeData({ count: 4 });
    const landed: [string, unknown][] = [];
    const { container } = render(<Arranged data={data} landed={landed} />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    fireEvent.click(menuButton(container, 'cases'));
    await waitFor(() => expect(container.querySelector('.vzf-sheet-arrange')).not.toBeNull());
    fireEvent.click(menuButton(container, 'cases'));
    expect(container.querySelector('.vzf-sheet-arrange')).toBeNull();
    fireEvent.click(menuButton(container, 'cases'));
    clickItem(container, 'close');
    expect(container.querySelector('.vzf-sheet-arrange')).toBeNull();
    expect(landed).toEqual([]);
  });

  it('PRESENT MODE and a host with no door have no menus and say nothing about them', async () => {
    const { data } = fakeData({ count: 4 });
    const { container, rerender } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" frozen={2} onArrange={() => undefined} readOnly />);
    await waitFor(() => expect(rowsIn(container)).toHaveLength(4));
    expect(container.querySelectorAll('.vzf-sheet-menubtn')).toHaveLength(0);
    // …and the arrangement it was GIVEN is still honoured: reading a story page shows the sheet a person left
    expect([...container.querySelectorAll('[data-row="0"] .vzf-sheet-frozen')]).toHaveLength(2);
    rerender(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" frozen={2} />);
    await waitFor(() => expect(container.querySelectorAll('.vzf-sheet-menubtn')).toHaveLength(0));
    expect(said(container)).toBe('');
  });

  it('an arrangement that hides EVERY column says so, rather than showing the whole table back', async () => {
    const { data, asked } = fakeData({ count: 4, key: null, positional: true });
    const { container } = render(<Sheet data={data} height={HEIGHT} version="v1" cursor="c1" hidden={['cases', 'jurisdiction']} onArrange={() => undefined} />);
    await waitFor(() => expect(said(container)).toContain('the arrangement hides every column — show one to read the rows'));
    expect(container.querySelectorAll('[role="columnheader"]')).toHaveLength(0);
    // nothing is asked for: an empty projection would come back as the whole table
    expect(asked.every((ask) => (ask.columns ?? ['cases']).length > 0)).toBe(true);
  });

  it('the readout counts the hidden columns beside the rows, the version and the order', () => {
    const win = { ok: true as const, columns: ['a'], rows: [{ a: 1 }], rowIds: ['1'], positional: false, count: 1, start: 0, version: 'v1', cursor: 'c1' };
    expect(statusWords(win, [{ field: 'a', dir: 'asc' }], 3)).toBe('rows 1–1 of 1 · version v1 · sorted by a ↑ · 3 hidden');
    expect(statusWords(win, undefined, 0)).toBe('rows 1–1 of 1 · version v1');
  });
});

describe('a clause that filtered nothing — the one sentence that says so', () => {
  /** The engine's own reason, quoted by the grid and never re-worded (`src/session/clausesReaching.ts` · `unjudgeableWords`). */
  const REASON = 'table "cells" has no column "radii" — a sentence about a column these rows do not have is not a claim about these rows';
  const WIN: SheetWindow = { ok: true, columns: ['cases'], rows: [{ cases: 1 }], rowIds: ['a'], positional: false, count: 1, start: 0, version: 'v1', cursor: 'c1' };
  const NARROWED = { from: 'hist', response: 'filter' as const, clause: { kind: 'point' as const, field: 'radii', value: 4.5 }, narrowed: { column: 'radii', reason: REASON } };

  it('the pure rule: which view reached, and the library\'s reason verbatim — nothing when nothing was narrowed', () => {
    expect(narrowedSaid(null)).toEqual([]); // no window yet
    expect(narrowedSaid(WIN)).toEqual([]); // a window that did not tell us its clauses claims nothing
    expect(narrowedSaid({ ...WIN, clauses: [] })).toEqual([]);
    expect(narrowedSaid({ ...WIN, clauses: [{ from: 'bar', response: 'filter', clause: { kind: 'point', field: 'cases', value: 1 } }] })).toEqual([]); // judged: no sentence
    expect(narrowedSaid({ ...WIN, clauses: [NARROWED] })).toEqual([`the selection from hist filtered nothing here \u00b7 ${REASON}`]); // no declared label: the ADDRESS, exactly as before
    // …and the DECLARED name when the session resolved one (`ReachingClause.fromLabel`) — pinned both ways, because
    // `hist~agg` is what a reader met on the page before and is never what they should have met
    expect(narrowedSaid({ ...WIN, clauses: [{ ...NARROWED, from: 'hist~agg', fromLabel: 'The histogram' }] })).toEqual([
      `the selection from The histogram filtered nothing here \u00b7 ${REASON}`,
    ]);
    expect(narrowedSaid({ ...WIN, clauses: [{ ...NARROWED, from: 'hist~agg' }] })).toEqual([`the selection from hist~agg filtered nothing here \u00b7 ${REASON}`]);
    // two silent brushes on two columns are two sentences: collapsing them would hide one of them
    const other = { from: 'net', response: 'filter' as const, clause: { kind: 'point' as const, field: 'weight', value: 3 }, narrowed: { column: 'weight', reason: 'table "cells" has no column "weight" — …' } };
    expect(narrowedSaid({ ...WIN, clauses: [NARROWED, other] })).toHaveLength(2);
  });

  it('the grid says it, in the polite region it already refuses in — and says nothing when every clause was judged', async () => {
    const { data: base } = fakeData({ count: 2 });
    const withNarrowed: SheetData = { ...base, rows: async (w) => { const r = await base.rows(w); return r.ok ? { ...r, clauses: [NARROWED] } : r; } };
    const { container } = render(<Sheet data={withNarrowed} table="cells" viewId="sheet" height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(container)).toContain('filtered nothing here'));
    expect(said(container)).toContain('the selection from hist filtered nothing here');
    expect(said(container)).toContain(REASON); // quoted, not paraphrased
    // it lives in the region a screen reader is already listening to
    const region = container.querySelector('.vzf-sheet-said')!;
    expect(region.getAttribute('role')).toBe('status');
    expect(region.getAttribute('aria-live')).toBe('polite');

    // the same sheet whose clauses were all judged says nothing at all
    const judged: SheetData = { ...base, rows: async (w) => { const r = await base.rows(w); return r.ok ? { ...r, clauses: [{ from: 'bar', response: 'filter' as const, clause: { kind: 'point' as const, field: 'cases', value: 1 } }] } : r; } };
    const quiet = render(<Sheet data={judged} table="cells" viewId="sheet" height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(rowsIn(quiet.container)).toHaveLength(2));
    expect(said(quiet.container)).toBe('');
  });
});

describe('a clause that TRAVELLED a relation — the twin sentence (`travelledSaid`)', () => {
  const WIN: SheetWindow = { ok: true, columns: ['ref'], rows: [{ ref: 'ref-A' }], rowIds: ['a'], positional: false, count: 1, start: 0, version: 'v1', cursor: 'c1' };
  const RADIUS_REF = { from: { table: 'planets', column: 'radius_ref' }, to: { table: 'references', column: 'ref' } };
  const LABEL = 'where the composite took its accepted radius from';
  const MADE = { kind: 'match' as const, field: 'pl_name', values: ['Kepler-22b', 'TRAPPIST-1e', 'HD 209458 b'] };
  const TRAVELLED = { from: 'mass_radius~planets', response: 'filter' as const, clause: { kind: 'match' as const, field: 'ref', values: ['ref-A', 'ref-B'] }, via: { path: [RADIUS_REF], label: LABEL, rows: 3, from: MADE } };

  it('a WALK that travelled by identity quotes no relation — the walk from X reached these rows as its walked set', () => {
    const END = (column: string) => ({ from: { table: 'edges', column }, to: { table: 'nodes', column: 'disease' } });
    const walked = { from: 'net~edges', fromLabel: 'Ties', response: 'mirror' as const, clause: { kind: 'match' as const, field: 'disease', values: ['Mumps', 'Measles', 'Rubella'] },
      via: { path: [END('source'), END('target')], label: 'one end of the tie, the other end', rows: 3, from: { kind: 'neighbourhood' as const, fields: ['source', 'target'] as const, ids: ['Mumps', 'Measles', 'Rubella'] } } };
    expect(travelledSaid({ ...WIN, clauses: [walked] })).toEqual(['the walk from Ties reached these rows as its walked set · 3 disease values']);
    // no declared label on the source: the address, exactly as `narrowedSaid` falls back — never a name invented here
    const { fromLabel: _unnamed, ...bare } = walked; void _unnamed;
    expect(travelledSaid({ ...WIN, clauses: [bare] })).toEqual(['the walk from net~edges reached these rows as its walked set · 3 disease values']);
  });

  it('the pure rule: which view reached, the relation by its declared label or its spelling, and the size of the set — nothing when nothing travelled', () => {
    expect(travelledSaid(null)).toEqual([]);
    expect(travelledSaid(WIN)).toEqual([]);
    expect(travelledSaid({ ...WIN, clauses: [{ from: 'bar', response: 'filter', clause: { kind: 'point', field: 'ref', value: 'ref-A' } }] })).toEqual([]); // arrived as made: no sentence
    expect(travelledSaid({ ...WIN, clauses: [TRAVELLED] })).toEqual([`the selection from mass_radius~planets reached these rows through ${LABEL} \u00b7 2 ref values`]);
    expect(travelledSaid({ ...WIN, clauses: [{ ...TRAVELLED, fromLabel: 'Mass–radius' }] })).toEqual([`the selection from Mass–radius reached these rows through ${LABEL} \u00b7 2 ref values`]);
    // no declared label on the relation: spelled as the def door spells an edge — the chip's `travelledWords` makes the same choice
    expect(travelledSaid({ ...WIN, clauses: [{ ...TRAVELLED, via: { path: [RADIUS_REF], rows: 3, from: MADE } }] })).toEqual(['the selection from mass_radius~planets reached these rows through planets.radius_ref → references.ref \u00b7 2 ref values']);
  });

  it('the grid says it in the polite region, beside a narrowed sentence when both reached', async () => {
    const { data: base } = fakeData({ count: 2 });
    const NARROWED = { from: 'hist', response: 'filter' as const, clause: { kind: 'point' as const, field: 'radii', value: 4.5 }, narrowed: { column: 'radii', reason: 'table "cells" has no column "radii" — …' } };
    const withBoth: SheetData = { ...base, rows: async (w) => { const r = await base.rows(w); return r.ok ? { ...r, clauses: [NARROWED, TRAVELLED] } : r; } };
    const { container } = render(<Sheet data={withBoth} table="cells" viewId="sheet" height={HEIGHT} version="v1" cursor="c1" />);
    await waitFor(() => expect(said(container)).toContain('reached these rows through'));
    expect(said(container)).toContain(`the selection from mass_radius~planets reached these rows through ${LABEL} · 2 ref values`);
    expect(said(container)).toContain('the selection from hist filtered nothing here');
    expect(container.querySelector('.vzf-sheet-said')!.getAttribute('aria-live')).toBe('polite');
  });
});
