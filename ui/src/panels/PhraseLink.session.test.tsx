// @vitest-environment jsdom
/**
 * A CITED PHRASE, THROUGH THE REAL PATH: `buildDashboard` → session →
 * `describe` (a note whose refs carry claims) → the cockpit's own view
 * (`createSessionView`, the adapter's one reader) → `NoteCell` → the phrase.
 *
 * Two datasets: the shared typed fixture (40 rows, 8 per category) and
 * untyped inline rows. What the screen says comes from the check the session
 * served; the ui computes nothing.
 *
 * Found while writing this: a note is served AT THE CURSOR, and its words'
 * own commit always comes after every commit they cite, so a seek to the
 * cited commit takes the note off the screen. "Here" can therefore light only
 * where a host keeps the words on screen while the cursor moves (a reply
 * panel, a pinned copy): the last case is that host.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import type { DashboardDef } from 'vizfootprint/def';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { linkablesOf, mentionWorldOf } from '../notes/linkables.js';
import { NoteCell } from '../notes/NoteCell.js';
import { ProseText } from './ProseText.js';

afterEach(cleanup);

const cause = { requestedBy: 'user', computedBy: 'user', intent: 'write' } as const;

/** Six untyped rows written inline: three in the South. */
const INLINE: DashboardDef = {
  meta: { title: 'orders' },
  data: { orders: { rows: [{ region: 'South', units: 1 }, { region: 'South', units: 4 }, { region: 'North', units: 2 }, { region: 'South', units: 9 }, { region: 'East', units: 3 }, { region: 'North', units: 5 }] } },
  actors: { regions: { actor: 'user', label: 'Regions' } },
  encodings: [{ viewId: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'region' } }],
} as unknown as DashboardDef;

/** Open a world, make one selection, and write one note whose refs cite it. */
async function world(def: DashboardDef, pick: { viewId: string; field: string; value: string }, text: string, refs: (at: string) => readonly Record<string, unknown>[]) {
  const session = buildDashboard(def).createSession();
  const picked = await session.dispatch({ verb: 'select', ...pick, cause } as never);
  if (!picked.ok) throw new Error('the pick was refused');
  const at = picked.commit!.id;
  const wrote = await session.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text, author: { kind: 'human', by: 'you' }, refs: refs(at) }, cause } as never);
  if (!wrote.ok) throw new Error(`the note was refused: ${JSON.stringify(wrote)}`);
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  return { session, view, at };
}

describe('a cited phrase, through the real path', () => {
  it('typed rows: a claim the record holds reads "holds at", one it does not reads what the record holds, and a click seeks', async () => {
    const text = 'There are 8 formal dresses, not 9 of them.';
    const { session, view, at } = await world(makeDashboardDef(), { viewId: 'bar', field: 'category', value: 'Formal' }, text, (c) => [
      { span: [10, 11], commit: c, claim: { measure: 'rows', value: 8 } },
      { span: [32, 33], commit: c, claim: { measure: 'rows', value: 9 } },
    ]);
    const state = view.getState();
    const onSeek = vi.fn((id: string) => void view.seek(id));
    render(<NoteCell note={state.notes![0]!} world={mentionWorldOf(state)} linkables={linkablesOf(state)} onDescribe={vi.fn()} onSeek={onSeek} cursor={state.cursor} />);
    expect(screen.getByRole('button', { name: `8 (holds at #${at})` })).toBeTruthy();
    const differs = screen.getByRole('button', { name: `9 (record holds 8 at #${at})` });
    expect(differs.classList.contains('vzf-phrase-differs')).toBe(true);
    expect(document.querySelector('.vzf-note-body')!.textContent).toBe(`There are 8 (holds at #${at}) formal dresses, not 9 (record holds 8 at #${at}) of them.`);

    // pointing reads nothing and moves nothing: the cursor and the log are where they were
    const before = { cursor: session.cursor(), log: session.commits('anywhere').length };
    fireEvent.pointerEnter(differs);
    fireEvent.focus(differs);
    fireEvent.blur(differs);
    fireEvent.pointerLeave(differs);
    await view.refresh();
    expect({ cursor: session.cursor(), log: session.commits('anywhere').length }).toEqual(before);
    expect(onSeek).not.toHaveBeenCalled();

    // a click is the act: the shared cursor goes to the cited commit
    await act(async () => {
      fireEvent.click(differs);
      await view.refresh();
    });
    expect(onSeek).toHaveBeenCalledWith(at);
    expect(session.cursor()).toBe(at);
    expect(view.getState().notes ?? [], 'the note was written after the commit it cites, so the cursor there does not show it').toEqual([]);
    view.dispose();
  });

  it('untyped inline rows: a claim reads the same way, and a record with no claim says nothing about the record', async () => {
    const text = 'Three orders came from the South, and 3 is the count.';
    const { view, at } = await world(INLINE, { viewId: 'regions', field: 'region', value: 'South' }, text, (c) => [{ span: [38, 39], commit: c, claim: { measure: 'rows', value: 3 } }, { span: [0, 12], commit: c }]);
    const state = view.getState();
    render(<NoteCell note={state.notes![0]!} world={mentionWorldOf(state)} linkables={linkablesOf(state)} onDescribe={vi.fn()} cursor={state.cursor} />);
    expect(screen.getByRole('button', { name: `3 (holds at #${at})` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Three orders (cites #${at})` })).toBeTruthy(); // a ref with no claim, in a record that carries one
    cleanup();
    view.dispose();

    const plain = await world(INLINE, { viewId: 'regions', field: 'region', value: 'South' }, text, (c) => [{ span: [0, 12], commit: c }]);
    const quiet = plain.view.getState();
    render(<NoteCell note={quiet.notes![0]!} world={mentionWorldOf(quiet)} linkables={linkablesOf(quiet)} onDescribe={vi.fn()} cursor={quiet.cursor} />);
    const button = screen.getByRole('button', { name: 'Three orders' }); // no check served: nothing is said, never "holds"
    expect(button.querySelector('.vzf-phrase-status')).toBeNull();
    plain.view.dispose();
  });

  it('a host that keeps the words on screen while the cursor moves (a reply panel): after the click the phrase is marked "here"', async () => {
    const text = 'There are 8 formal dresses.';
    const { view, at } = await world(makeDashboardDef(), { viewId: 'bar', field: 'category', value: 'Formal' }, text, (c) => [{ span: [10, 11], commit: c, claim: { measure: 'rows', value: 8 } }]);
    const kept = view.getState().notes![0]!.prose.find((p) => p.slot === 'caption')!; // the words as the host keeps them
    const draw = () => <ProseText text={kept.text} refs={kept.refs} cursor={view.getState().cursor} onSeek={(id) => void view.seek(id)} />;
    const { rerender } = render(draw());
    const phrase = screen.getByRole('button', { name: `8 (holds at #${at})` });
    expect(phrase.hasAttribute('aria-current')).toBe(false);
    await act(async () => {
      fireEvent.click(phrase);
      await view.refresh();
    });
    rerender(draw());
    expect(view.getState().cursor).toBe(at);
    expect(screen.getByRole('button', { name: `8 (holds at #${at})` }).getAttribute('aria-current')).toBe('true');
    view.dispose();
  });
});
