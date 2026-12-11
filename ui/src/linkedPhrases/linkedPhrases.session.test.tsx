// @vitest-environment jsdom
/**
 * LINKED PHRASES, BOTH WAYS, THROUGH THE REAL PATH: buildDashboard → session →
 * store → a note saved through `describe` → `NoteCell` (its words) beside the
 * first-party renderers (bars, points, lines) and the `Sheet` (the table), all
 * reading and setting ONE dashboard hover (`createDashboardHover`). The rows
 * are `../contract/hover.coverage.helpers.ts` (r1–r6; East = r1 r2 r3, West =
 * r4 r5, North = r6; series a = r1 r2 r3, b = r4 r5 r6).
 *
 * Saved selections: `east` (region East: r1 r2 r3), `pair` (id r1 or r4) and
 * `west` (region West: r4 r5). The note cites the three, a commit and a
 * bookmark.
 *
 * | case | before | after |
 * |---|---|---|
 * | pointer enters `east` | nothing: words linked by click only | hover = r1 r2 r3: East bar `all`, West/North none; points r1–r3 `all`; series a `all`; sheet rows r1–r3 `all` |
 * | pointer enters `pair` | nothing | hover = r1 r4: East bar `some` (1 of 3), West `some` (1 of 2); dots `all`; series a and b `some`; sheet rows r1, r4 |
 * | pointer leaves | — | hover `null`: no mark, no row, no phrase marked |
 * | keyboard focus on `west`, then blur | nothing | focus = hover r4 r5; blur = `null` |
 * | a touch tap on `east` | the tap applies the selection | it still applies it, once; the hover is never set (enter, focus) |
 * | pointer on the commit phrase, the bookmark phrase | a click seeks; pointing lit nothing | still a click-to-seek link; pointing lights the row the selection in force at that step picks (North: r6) |
 * | a chart points at the East bar | phrases unmarked | `east` `all` ("all 3 rows of this phrase are pointed at"), `pair` `some` ("1 of 2 …"), `west` unmarked |
 * | two phrases citing overlapping selections (`pair` pointed) | — | `east` and `west` are each marked `some`: 1 of 3, 1 of 2 |
 * | a live filter on `hist` removes some of a phrase's rows | the phrase said nothing | said PER VIEW: `east` "lit on 1 of 7 views; on "scatter", … all 3 rows are filtered out" (`hist`, the filtered view, draws them all — its own clause is left off); `pair` "lit on 7 of 7 views; on … 1 of 2 rows …"; `west` nothing; its hover still lights every row it holds |
 * | a hover holding r1 only IN PART (r2 wholly) | — | the sheet: r1 `some`, r2 `all`; `east` `some`, "2 of 3 … , 1 of them only in part"; the contract renderers get r2 on `hover` and r1 on `hoverPartly` (protocol 2.2): r1's dot `some`, r2's `all` |
 * | a hover of the SAME ids on another table (`loans`: r1 r2 r3) | bare ids: East lit on every chart, the sheet and the phrases | nothing lit, no row, no phrase marked — the ids name another table's rows |
 * | hover in and out, pointer and keyboard | — | the log, the commits, the gaps, the fold: unchanged to the byte |
 * | a note with no saved-selection mention | — | its markup with linking is the markup without it, to the byte |
 *
 * Every case runs on untyped inline rows and on rows with declared column types.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { JSX } from 'react';
import { ENCODINGS, RENDERERS, mount, openDashboard, spies, stateOf, viewRows, type Kind } from '../contract/hover.coverage.helpers.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { Sheet } from '../sheet/Sheet.js';
import { sessionSheetData } from '../sheet/sessionSheetData.js';
import { NoteCell, linkablesOf, mentionWorldOf } from '../notes/index.js';
import type { NoteView } from '../adapter/types.js';
import { renderHoverOn } from '../charts/hover/index.js';
import { createDashboardHover, useDashboardHover, usePhraseLinking, type DashboardHover, type SavedRowsSource } from './index.js';

const onD = (ids: string[]) => ({ table: 'd', ids });

polyfillPointerEvent();

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

const TEXT = 'east, pair and west; see step and Start.';
const at = (word: string): [number, number] => [TEXT.indexOf(word), TEXT.indexOf(word) + word.length];
const KINDS: readonly Kind[] = ['bars', 'scatter', 'line'];

/** The dashboard, three saved selections, one note citing them, the charts and the sheet — all on one hover. */
async function desk(typed: boolean) {
  const { session, store } = await openDashboard(typed);
  const east = session.saveSelection('east', { conditions: [{ viewId: 'bars', kind: 'point', field: 'region', value: 'East' }] });
  const pair = session.saveSelection('pair', { conditions: [{ viewId: 'scatter', kind: 'match', field: 'id', value: { values: ['r1', 'r4'] } }] });
  const west = session.saveSelection('west', { conditions: [{ viewId: 'bars', kind: 'point', field: 'region', value: 'West' }] });
  if (!east.ok || !pair.ok || !west.ok) throw new Error('the pictures were not saved');
  const step = await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: 'North', cause: { requestedBy: 'user', computedBy: 'user' } });
  await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: null, cause: { requestedBy: 'user', computedBy: 'user' } });
  const commit = step.ok ? step.commit!.id : 'never';
  const mark = session.bookmark('Start', commit);
  if (!mark.ok) throw new Error('no bookmark');
  const saved = await store.describe('note:n1', 'caption', {
    text: TEXT,
    author: { kind: 'human' },
    refs: [
      { span: at('east'), saved: east.saved.id, label: 'east' },
      { span: at('pair'), saved: pair.saved.id, label: 'pair' },
      { span: at('west'), saved: west.saved.id, label: 'west' },
      { span: at('step'), commit },
      { span: at('Start'), bookmark: mark.bookmark.id, label: 'Start' },
    ],
  });
  if (!saved.ok) throw new Error(saved.sentence);
  await store.refresh();
  const rows = await viewRows(session);

  const hover = createDashboardHover();
  // every view here draws table `d`: each reads the hover's ids on `d` and says its marks as rows of `d`
  const views = KINDS.map((kind) => ({ kind, ...mount(RENDERERS[kind](), kind, { ...spies(), hover: (ids) => hover.set(ids === null ? null : { table: 'd', ids }) }) }));
  // the host's state for a view on `d`: the whole ids on `hover`, the ids hovered in part on `hoverPartly` (protocol 2.2)
  const paint = (): void =>
    views.forEach((v) => {
      const { hover: whole, ...partly } = renderHoverOn(hover.get(), 'd');
      v.mounted.update(stateOf(v.kind, rows[v.kind], ENCODINGS[v.kind], whole, partly));
    });
  hover.subscribe(paint);
  paint();
  const onSaved = vi.fn();
  const onSeek = vi.fn();
  const sheetData = sessionSheetData(session);
  const ids = [east.saved.id, pair.saved.id, west.saved.id];

  function Words({ note, when }: { readonly note: NoteView; readonly when: unknown }): JSX.Element {
    const linking = usePhraseLinking(hover, session as SavedRowsSource, ids, when);
    const keys = useDashboardHover(hover);
    const state = store.getState();
    return (
      <>
        <NoteCell note={note} world={mentionWorldOf(state)} linkables={linkablesOf(state)} onDescribe={() => ({ ok: true })} onSaved={onSaved} onSeek={onSeek} linking={linking} readOnly />
        <Sheet data={sheetData} table="d" columns={['id', 'region']} height={400} hover={keys} />
      </>
    );
  }
  const note = (): NoteView => store.getState().notes!.find((n) => n.id === 'n1')!;
  const screen = render(<Words note={note()} when={store.getState().cursor} />);
  const phrase = (words: string): HTMLElement => [...screen.container.querySelectorAll<HTMLElement>('.vzf-phrase')].find((p) => p.textContent?.startsWith(words))!;
  await waitFor(() => expect(screen.container.querySelectorAll('[data-vzf="sheet-body"] [role="row"]')).toHaveLength(6));
  // each phrase lights its rows once the session's answer is in (an in-process session answers within the turn)
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  const rerender = async (when: unknown): Promise<void> => {
    await store.refresh();
    screen.rerender(<Words note={note()} when={when} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  };
  return { session, store, hover, views, phrase, screen, onSaved, onSeek, rerender, ids };
}

/** Each drawn mark's look, by kind: `data-hovered` or `-`, in document order. */
const DRAWN: Readonly<Record<Kind, string>> = { scatter: 'circle.vzf-dot', line: 'path.vzf-line-path', bars: '.vzf-barrect', hist: '.vzf-histbar' };
function looks(d: Awaited<ReturnType<typeof desk>>): Readonly<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const v of d.views) out[v.kind] = [...v.el.querySelectorAll(DRAWN[v.kind])].map((m) => m.getAttribute('data-hovered') ?? '-');
  out['sheet'] = [...d.screen.container.querySelectorAll('[data-vzf="sheet-body"] [role="row"]')].map((r) => r.getAttribute('data-hovered') ?? '-');
  return out;
}

const NOTHING = { bars: ['-', '-', '-'], scatter: ['-', '-', '-', '-', '-', '-'], line: ['-', '-'], sheet: ['-', '-', '-', '-', '-', '-'] };

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('linked phrases — %s', (_name, typed) => {
  it('text → charts: pointing at `east` lights all of East on every view and the table; leaving clears it', async () => {
    const d = await desk(typed);
    fireEvent.pointerEnter(d.phrase('east'));
    expect(d.hover.get()).toEqual(onD(['r1', 'r2', 'r3']));
    expect(looks(d)).toEqual({ bars: ['all', '-', '-'], scatter: ['all', 'all', 'all', '-', '-', '-'], line: ['all', '-'], sheet: ['all', 'all', 'all', '-', '-', '-'] });
    fireEvent.pointerLeave(d.phrase('east'));
    expect(d.hover.get()).toBeNull();
    expect(looks(d)).toEqual(NOTHING);
  });

  it('text → charts: `pair` lights part of two bars and two series — partial is drawn as partial', async () => {
    const d = await desk(typed);
    fireEvent.pointerEnter(d.phrase('pair'));
    expect(d.hover.get()).toEqual(onD(['r1', 'r4']));
    expect(looks(d)).toEqual({ bars: ['some', 'some', '-'], scatter: ['all', '-', '-', 'all', '-', '-'], line: ['some', 'some'], sheet: ['all', '-', '-', 'all', '-', '-'] });
    expect(d.views[0]!.el.querySelector('.vzf-barrect')!.getAttribute('aria-label')).toMatch(/— 1 of 3 rows hovered$/);
  });

  it('keyboard: focus on `west` hovers like a pointer, and blur clears it', async () => {
    const d = await desk(typed);
    fireEvent.keyDown(d.phrase('west'), { key: 'Tab' });
    fireEvent.focus(d.phrase('west'));
    expect(d.hover.get()).toEqual(onD(['r4', 'r5']));
    fireEvent.blur(d.phrase('west'));
    expect(d.hover.get()).toBeNull();
  });

  it('touch: a tap on `east` applies it once and never hovers — not on enter, not on the focus the tap lands', async () => {
    const d = await desk(typed);
    const said = vi.fn();
    d.hover.subscribe(said);
    const east = d.phrase('east');
    fireEvent.pointerEnter(east, { pointerType: 'touch' });
    fireEvent.pointerDown(east, { pointerType: 'touch' });
    fireEvent.focus(east);
    fireEvent.click(east);
    fireEvent.pointerLeave(east, { pointerType: 'touch' });
    expect(said).not.toHaveBeenCalled();
    expect(d.onSaved).toHaveBeenCalledTimes(1);
    expect(d.onSaved).toHaveBeenCalledWith(d.ids[0]);
  });

  it.each(['step', 'Start'])('the %s phrase (a commit, a bookmark) lights the rows its step selected (North: r6); it stays a click-to-seek link', async (words) => {
    const d = await desk(typed);
    const p = d.phrase(words);
    fireEvent.pointerEnter(p);
    expect(d.hover.get()).toEqual(onD(['r6']));
    expect(looks(d)).toEqual({ bars: ['-', '-', 'all'], scatter: ['-', '-', '-', '-', '-', 'all'], line: ['-', 'some'], sheet: ['-', '-', '-', '-', '-', 'all'] });
    expect(p.hasAttribute('data-vzf-seek')).toBe(true);
    expect(p.getAttribute('aria-description')).toBe('its one row is pointed at'); // every view draws it, so no view's words
    fireEvent.pointerLeave(p);
    expect(d.hover.get()).toBeNull();
    // the press is still the seek, and the hover was never recorded
    const commits = d.session.log.records.length;
    fireEvent.click(p);
    expect(d.session.log.records.length).toBe(commits);
    expect(d.hover.pinned()).toBeNull();
  });

  it('charts → text: a chart pointing at the East bar marks `east` all, `pair` some, `west` not at all — in the look and in words', async () => {
    const d = await desk(typed);
    fireEvent.pointerEnter(d.views[0]!.el.querySelector('.vzf-barrect')!);
    expect(d.hover.get()).toEqual(onD(['r1', 'r2', 'r3']));
    const mark = (w: string) => [d.phrase(w).getAttribute('data-hovered'), d.phrase(w).getAttribute('aria-description')];
    expect(mark('east')).toEqual(['all', 'all 3 rows of this phrase are pointed at']);
    expect(mark('pair')).toEqual(['some', '1 of 2 rows of this phrase are pointed at']);
    expect(mark('west')).toEqual([null, null]);
  });

  it('two phrases citing overlapping selections: pointing at `pair` marks `east` and `west` as partly pointed at', async () => {
    const d = await desk(typed);
    fireEvent.pointerEnter(d.phrase('pair'));
    expect(d.phrase('pair').getAttribute('data-hovered')).toBe('all');
    expect(d.phrase('east').getAttribute('aria-description')).toBe('1 of 3 rows of this phrase are pointed at');
    expect(d.phrase('west').getAttribute('aria-description')).toBe('1 of 2 rows of this phrase are pointed at');
  });

  it('rows the live filter removed are SAID per view — the filtered view itself draws them all — and the hover still lights every row the selection holds', async () => {
    // the histogram's own clause is left off its own window, so it draws every row; the six other views draw what the filter keeps
    const SIX = '"scatter", "line", "bars", "stack", "stack~pts" and "stack~trend"';
    const d = await desk(typed);
    await d.session.dispatch({ verb: 'filter', viewId: 'hist', field: 't', range: [3, 7], cause: { requestedBy: 'user', computedBy: 'user' } });
    await d.rerender('filtered');
    await waitFor(() => expect(d.phrase('east').getAttribute('aria-description')).toBe(`lit on 1 of 7 views; on ${SIX} all 3 rows are filtered out`));
    expect([d.phrase('pair').getAttribute('aria-description'), d.phrase('west').getAttribute('aria-description')]).toEqual([`lit on 7 of 7 views; on ${SIX} 1 of 2 rows are filtered out`, null]);
    fireEvent.pointerEnter(d.phrase('pair'));
    expect(d.hover.get()).toEqual(onD(['r1', 'r4']));
    expect(d.phrase('pair').getAttribute('aria-description')).toBe(`lit on 7 of 7 views; on ${SIX} 1 of 2 rows are filtered out; all 2 rows of this phrase are pointed at`);
  });

  it('a hover of the same ids on another table lights nothing anywhere: no mark, no sheet row, no phrase', async () => {
    const d = await desk(typed);
    act(() => d.hover.set({ table: 'loans', ids: ['r1', 'r2', 'r3'] }));
    expect(looks(d)).toEqual(NOTHING);
    expect(['east', 'pair', 'west'].map((w) => d.phrase(w).getAttribute('data-hovered'))).toEqual([null, null, null]);
    act(() => d.hover.set(onD(['r1', 'r2', 'r3'])));
    expect(looks(d).sheet).toEqual(['all', 'all', 'all', '-', '-', '-']);
  });

  it('a hover holding a row only in part (r1): the charts and the sheet draw it `some`, a phrase counts it in part', async () => {
    const d = await desk(typed);
    act(() => d.hover.set({ table: 'd', ids: ['r1', 'r2'], partly: ['r1'] }));
    expect(looks(d)).toEqual({ bars: ['some', '-', '-'], scatter: ['some', 'all', '-', '-', '-', '-'], line: ['some', '-'], sheet: ['some', 'all', '-', '-', '-', '-'] });
    expect([d.phrase('east').getAttribute('data-hovered'), d.phrase('east').getAttribute('aria-description')]).toEqual(['some', '2 of 3 rows of this phrase are pointed at, 1 of them only in part']);
  });

  it('hover in and out, by pointer and keyboard, writes nothing: the log, the commits, the gaps and the fold are unchanged', async () => {
    const d = await desk(typed);
    const record = async (): Promise<string> => {
      await d.store.refresh();
      const st = d.store.getState();
      return JSON.stringify({ log: d.session.log.records, path: d.session.commits('path'), anywhere: d.session.commits('anywhere'), gaps: d.session.gaps(), fold: st.selections });
    };
    const before = await record();
    for (const words of ['east', 'pair', 'west']) {
      fireEvent.pointerEnter(d.phrase(words));
      fireEvent.pointerLeave(d.phrase(words));
      fireEvent.focus(d.phrase(words));
      fireEvent.blur(d.phrase(words));
    }
    expect(await record()).toBe(before);
  });
});

describe('a note with no saved-selection mention renders byte-identical', () => {
  it('commit and bookmark phrases only: the markup with linking is the markup without it', async () => {
    const { session, store } = await openDashboard(false);
    const step = await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: 'North', cause: { requestedBy: 'user', computedBy: 'user' } });
    const commit = step.ok ? step.commit!.id : 'never';
    const mark = session.bookmark('Start', commit);
    if (!mark.ok) throw new Error('no bookmark');
    const r = await store.describe('note:n2', 'caption', { text: 'see step and Start.', author: { kind: 'human' }, refs: [{ span: [4, 8], commit }, { span: [13, 18], bookmark: mark.bookmark.id, label: 'Start' }] });
    if (!r.ok) throw new Error(r.sentence);
    await store.refresh();
    const state = store.getState();
    const note = state.notes!.find((n) => n.id === 'n2')!;
    const hover: DashboardHover = createDashboardHover();
    function Linked(): JSX.Element {
      const linking = usePhraseLinking(hover, session as SavedRowsSource, [], 'now');
      return <NoteCell note={note} world={mentionWorldOf(state)} linkables={[]} onDescribe={() => ({ ok: true })} linking={linking} />;
    }
    const plain = render(<NoteCell note={note} world={mentionWorldOf(state)} linkables={[]} onDescribe={() => ({ ok: true })} />).container.innerHTML;
    cleanup();
    const linked = render(<Linked />).container;
    act(() => hover.set(onD(['r1'])));
    expect(linked.innerHTML).toBe(plain);
  });
});
