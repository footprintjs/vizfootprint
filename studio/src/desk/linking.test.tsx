// @vitest-environment jsdom
/**
 * THE DESK'S ONE HOVER, AND THE NOTES' PHRASES LINKED TO ITS CHARTS.
 *
 * The host's chart is a real `VizBar` over the session's rows, drawn under the
 * desk's hover (`hoverPort(desk.hover, desk.setHover)`); the note is saved
 * through the session and cites a saved selection (`poetry`: b1 b2) and a
 * commit.
 *
 * | case | before | after |
 * |---|---|---|
 * | the projection | no hover anywhere on the desk | `desk.hover` (`null` at first), `desk.setHover`, and `desk.hoverPortOf(address)` — one hover for every cell, each cell on its own table |
 * | a hover of the same ids on ANOTHER table | bare ids: the bars lit | the bars (table `books`) light nothing |
 * | `hoverPortOf` an address the state does not hold | — | lights nothing and says nothing: no table, no guess |
 * | `savedRows` given · pointer on the `poetry` phrase | nothing | the hover = the poetry rows: the poetry bar `all`, the others not; leaving clears it |
 * | `savedRows` given · the poetry bar pointed at | the phrase unmarked | the phrase `all`, "all 2 rows of this phrase are pointed at" |
 * | `savedRows` given · the commit phrase pointed at | a click seeks; lit nothing | a click still seeks; it lights the rows the selection in force at that step picks (`year = 1971`: b2 on the poetry bar, `some`; b3, the whole atlases bar) |
 * | no `savedRows` | — | the phrase links by click only: pointing lights nothing, the hover marks nothing |
 * | a host's own `hover` | — | the desk reads and sets that one |
 * | `DeskFigure` with a shared `hover` | — | its cells read the same hover |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { VizBar, createDashboardHover, type DashboardHover, type SavedRowsSource } from 'vizfootprint-ui';
import { Desk } from './Desk.js';
import { DeskFigure } from './figure.js';
import { cause, openLibrary, stubObservers } from './desk.fixture.js';
import type { DeskCharts } from './types.js';

stubObservers();
afterEach(cleanup);

const TEXT = 'poetry, at step';

/** A library with a saved selection, a commit, and a note citing both; the bars are the host's, listed by the session's row ids. */
async function library() {
  const { session, view } = openLibrary();
  const poetry = session.saveSelection('poetry', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'poetry' }] });
  if (!poetry.ok) throw new Error(poetry.rejected);
  const step = await session.dispatch({ verb: 'select', viewId: 'years', field: 'year', value: 1971, cause });
  const commit = step.ok ? step.commit!.id : 'never';
  await session.dispatch({ verb: 'select', viewId: 'years', field: 'year', value: null, cause });
  const rows = await session.viewQuery({ columns: ['shelf'] });
  if (!rows.ok) throw new Error(rows.rejected);
  const bars = ['poetry', 'atlases', 'letters'].map((shelf) => {
    const ids = rows.rowIds.filter((_, i) => rows.rows[i]!['shelf'] === shelf);
    return { category: shelf, count: ids.length, rowIds: ids };
  });
  const r = await view.describe('note:n1', 'caption', { text: TEXT, author: { kind: 'human' }, refs: [{ span: [0, 6], saved: poetry.saved.id, label: 'poetry' }, { span: [11, 15], commit }] });
  if (!r.ok) throw new Error(r.sentence);
  await act(async () => {
    await view.refresh();
  });
  const poetryRows = bars[0]!.rowIds;
  return { session, view, bars, poetryRows };
}

const cells =
  (bars: readonly { category: string; count: number; rowIds: string[] }[]): DeskCharts =>
  (desk) => [{ id: 'shelves', render: (): ReactNode => <VizBar field="shelf" data={bars} hover={desk.hoverPortOf('shelves')} /> }];

const phrase = (words: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.vzf-phrase')].find((p) => p.textContent?.startsWith(words))!;
const barLooks = (): string[] => [...document.querySelectorAll('.vzf-barrect')].map((b) => b.getAttribute('data-hovered') ?? '-');
const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

describe('the desk holds one hover, and its notes link to its charts', () => {
  it('pointing at the `poetry` phrase lights the poetry bar on the host chart; leaving clears it', async () => {
    const { session, view, bars } = await library();
    render(<Desk view={view} charts={cells(bars)} savedRows={session as SavedRowsSource} />);
    await waitFor(() => expect(phrase('poetry')).toBeTruthy());
    await settle();
    fireEvent.pointerEnter(phrase('poetry'));
    expect(barLooks()).toEqual(['all', '-', '-']);
    fireEvent.pointerLeave(phrase('poetry'));
    expect(barLooks()).toEqual(['-', '-', '-']);
  });

  it('the poetry bar pointed at marks the phrase, in the look and in words; the commit phrase lights the rows its step selected', async () => {
    const { session, view, bars } = await library();
    render(<Desk view={view} charts={cells(bars)} savedRows={session as SavedRowsSource} />);
    await waitFor(() => expect(phrase('poetry')).toBeTruthy());
    await settle();
    fireEvent.pointerEnter(document.querySelector('.vzf-barrect')!);
    expect([phrase('poetry').getAttribute('data-hovered'), phrase('poetry').getAttribute('aria-description')]).toEqual(['all', 'all 2 rows of this phrase are pointed at']);
    fireEvent.pointerLeave(document.querySelector('.vzf-barrect')!);
    fireEvent.pointerEnter(phrase('step'));
    expect(barLooks()).toEqual(['some', 'all', '-']);
    fireEvent.pointerLeave(phrase('step'));
    expect(barLooks()).toEqual(['-', '-', '-']);
  });

  it('with no `savedRows` the words link by click only: pointing lights nothing and the hover marks nothing', async () => {
    const { view, bars } = await library();
    render(<Desk view={view} charts={cells(bars)} />);
    await waitFor(() => expect(phrase('poetry')).toBeTruthy());
    await settle();
    fireEvent.pointerEnter(phrase('poetry'));
    expect(barLooks()).toEqual(['-', '-', '-']);
    fireEvent.pointerEnter(document.querySelector('.vzf-barrect')!);
    expect(phrase('poetry').hasAttribute('data-hovered')).toBe(false);
  });

  it('a host that shares its own hover: the desk reads and sets that one', async () => {
    const { session, view, bars, poetryRows } = await library();
    const hover: DashboardHover = createDashboardHover();
    render(<Desk view={view} charts={cells(bars)} savedRows={session as SavedRowsSource} hover={hover} />);
    await waitFor(() => expect(phrase('poetry')).toBeTruthy());
    await settle();
    fireEvent.pointerEnter(phrase('poetry'));
    expect(hover.get()).toEqual({ table: 'books', ids: poetryRows });
    act(() => hover.set(null));
    expect(barLooks()).toEqual(['-', '-', '-']);
  });

  it('a pinned figure handed the same hover draws under it', async () => {
    const { view, bars, poetryRows } = await library();
    const hover = createDashboardHover();
    render(<DeskFigure view={view} charts={cells(bars)} hover={hover} />);
    await waitFor(() => expect(document.querySelectorAll('.vzf-barrect')).toHaveLength(3));
    act(() => hover.set({ table: 'books', ids: poetryRows.slice(0, 1) }));
    expect(barLooks()).toEqual(['some', '-', '-']);
  });

  it('the same ids on another table light nothing: a row id names a row only within its table', async () => {
    const { view, bars, poetryRows } = await library();
    const hover = createDashboardHover();
    render(<DeskFigure view={view} charts={cells(bars)} hover={hover} />);
    await waitFor(() => expect(document.querySelectorAll('.vzf-barrect')).toHaveLength(3));
    act(() => hover.set({ table: 'loans', ids: poetryRows }));
    expect(barLooks()).toEqual(['-', '-', '-']);
    act(() => hover.set({ table: 'books', ids: poetryRows }));
    expect(barLooks()).toEqual(['all', '-', '-']);
  });

  it('a port for an address the state does not hold lights nothing and says nothing', async () => {
    const { view, bars, poetryRows } = await library();
    const hover = createDashboardHover();
    hover.set({ table: 'books', ids: poetryRows });
    const lost: DeskCharts = (desk) => [{ id: 'shelves', render: (): ReactNode => <VizBar field="shelf" data={bars} hover={desk.hoverPortOf('gone')} /> }];
    render(<DeskFigure view={view} charts={lost} hover={hover} />);
    await waitFor(() => expect(document.querySelectorAll('.vzf-barrect')).toHaveLength(3));
    expect(barLooks()).toEqual(['-', '-', '-']);
    fireEvent.pointerEnter(document.querySelector('.vzf-barrect')!);
    expect(hover.get()).toEqual({ table: 'books', ids: poetryRows });
  });
});

