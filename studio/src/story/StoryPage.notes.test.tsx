// @vitest-environment jsdom
/**
 * THE PAGE LINKS A NOTE'S CITED PHRASES TO ITS CHARTS.
 *
 * A real payload: a saved selection (`casual`), the bookmark Start, and after it a note that cites
 * `casual` — and nothing else in the story cites it, so only the note's phrase can ask for its rows.
 *
 * | case | before | after |
 * |---|---|---|
 * | the note's `casual` | Markdown text in a quote | a `data-vzf-link` element naming `casual` (`data-ref-saved`), a toggle button once its rows are read |
 * | pointing at it | — | the figure's hover = the rows `casual` holds, on its table; leaving clears it |
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import type { CommitRecord } from 'vizfootprint/log';
import { useDashboardHover } from 'vizfootprint-ui';
import type { StoryPageSession } from 'vizfootprint-ui/story/page';
import { encodeStoryPayload, storyPayloadScript } from 'vizfootprint-ui/story/payload';
import { makeDashboardDef, SAMPLE_ROWS } from '../../../src/session/dashboard.fixture.js';
import { polyfillPointerEvent } from '../../../ui/src/contract/pointerEvent.coverage.helpers.js';
import { StoryPage, type StoryLens } from './StoryPage.js';

polyfillPointerEvent();
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const fresh = () => buildDashboard({ ...makeDashboardDef(), data: { data: { source: { format: 'rows', via: 'inline', at: SAMPLE_ROWS } } } }).createSession();

beforeEach(async () => {
  class Noop {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (globalThis as Record<string, unknown>)['IntersectionObserver'] = Noop;
  (globalThis as Record<string, unknown>)['ResizeObserver'] = Noop;
  const session = fresh();
  const casual = session.saveSelection('casual', { conditions: [{ viewId: 'bar', kind: 'point', field: 'category', value: 'Casual' }] });
  if (!casual.ok) throw new Error(casual.rejected);
  await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
  session.bookmark('Start');
  const noted = await session.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'casual leads', author: { kind: 'human', by: 'Sam' }, refs: [{ span: [0, 6], saved: casual.saved.id, label: 'casual' }] }, cause } as never);
  if (!noted.ok) throw new Error('the note was refused');
  // a note that cites nothing asks for no rows
  const plain = await session.dispatch({ verb: 'describe', viewId: 'note:n2', slot: 'caption', record: { text: 'formal is quiet', author: { kind: 'human', by: 'Sam' } }, cause } as never);
  if (!plain.ok) throw new Error('the note was refused');
  const out = await encodeStoryPayload({ log: session.commits('anywhere') as readonly CommitRecord[], bookmarks: session.bookmarks().map((b) => ({ ...b })), saved: session.saved().map((c) => ({ ...c })), meta: { builtAt: '2026-12-10', data: { via: 'inline', label: '40 rows' } }, data: { rows: SAMPLE_ROWS } });
  if (!out.ok) throw new Error(out.sentence);
  document.body.innerHTML = storyPayloadScript(out.text);
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

let seen: StoryLens | undefined;
function Figure({ lens }: { readonly lens: StoryLens }): JSX.Element {
  seen = lens;
  return <div data-testid="hovered">{JSON.stringify(useDashboardHover(lens.hover))}</div>;
}

const notePhrase = (root: HTMLElement): HTMLElement | null => root.querySelector<HTMLElement>('[data-vzf="story-note"] [data-vzf-link]');

describe('StoryPage links a note’s cited phrase to its charts', () => {
  it('the note’s `casual` names its target, becomes a toggle once its rows are read, and pointing at it lights them', async () => {
    let session: ReturnType<typeof fresh> | undefined;
    const view = render(<StoryPage open={() => (session = fresh()) as unknown as StoryPageSession} figure={(lens) => <Figure lens={lens} />} explore={() => null} />);
    await waitFor(() => expect(notePhrase(view.container)).not.toBeNull());
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(seen?.savedRows).toBeDefined();
    const answer = await session!.savedRows('p1');
    if (!answer.ok) throw new Error(answer.rejected);
    // only the note cites `casual`: its rows are read because the page asks for the notes' citations too
    await waitFor(() => expect(notePhrase(view.container)!.getAttribute('data-vzf-link')).toBe('pin'));
    const phrase = notePhrase(view.container)!;
    expect([phrase.tagName, phrase.getAttribute('data-ref-saved'), phrase.textContent, phrase.closest('blockquote')!.getAttribute('data-note')]).toEqual(['BUTTON', 'p1', 'casual', 'n1']);
    fireEvent.pointerEnter(phrase);
    expect(view.getByTestId('hovered').textContent).toBe(JSON.stringify({ table: answer.table, ids: answer.rowIds }));
    fireEvent.pointerLeave(phrase);
    expect(view.getByTestId('hovered').textContent).toBe('null');
  });
});
