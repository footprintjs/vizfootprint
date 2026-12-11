// @vitest-environment jsdom
/**
 * THE PAGE'S ONE HOVER — handed to both lenses and to the story strip.
 *
 * A real payload: a saved selection (`casual`), the dashboard's caption citing
 * it and a commit, and a bookmark. The page boots it, and the figure lens reads the hover
 * the page hands it.
 *
 * | case | before | after |
 * |---|---|---|
 * | the lens | `view`, `session`, `path` | also `hover` (the page's one) and `savedRows` (the session's read) |
 * | pointing at the strip's `casual` citation | a name only | a button; the figure's hover = the rows `casual` holds, on its table (the session's own answer); leaving clears it |
 * | pointing at the strip's commit citation | an anchor that lit nothing | still an anchor; the figure's hover = the rows the selection in force at that step picks (`rowsAt`, the session's own answer) |
 * | a session that does not read saved rows | — | no `savedRows` on the lens; the citation is a name only |
 * | the lens's source | `savedRows` | also `rowsAt` and `bookmarks`, the session's own, when the session has them |
 * | a session that reads saved rows but no step's rows | — | the source has neither; the commit's anchor lights nothing |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  const formal = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
  const commit = formal.ok ? formal.commit!.id : 'never';
  const refs = [{ span: [0, 6], saved: casual.saved.id, label: 'casual' }, { span: [7, 12], commit }];
  const said = await session.dispatch({ verb: 'describe', viewId: 'dashboard', slot: 'caption', record: { text: 'casual leads', author: { kind: 'human' }, refs }, cause } as never);
  if (!said.ok) throw new Error('the caption was refused');
  session.bookmark('Start');
  const out = await encodeStoryPayload({ log: session.commits('anywhere') as readonly CommitRecord[], bookmarks: session.bookmarks().map((b) => ({ ...b })), saved: session.saved().map((c) => ({ ...c })), meta: { builtAt: '2026-12-06', data: { via: 'inline', label: '40 rows' } }, data: { rows: SAMPLE_ROWS } });
  if (!out.ok) throw new Error(out.sentence);
  document.body.innerHTML = storyPayloadScript(out.text);
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

/** The commit the payload's `Formal` select landed, as the booted session holds it. */
const commitOfFormal = (s: ReturnType<typeof fresh>): string => s.log.records.find((r) => r.viewId === 'bar' && r.value === 'Formal')!.id;

let seen: StoryLens | undefined;
function Figure({ lens }: { readonly lens: StoryLens }): JSX.Element {
  seen = lens;
  return <div data-testid="hovered">{JSON.stringify(useDashboardHover(lens.hover))}</div>;
}

async function page(open: () => StoryPageSession) {
  const view = render(<StoryPage open={open} figure={(lens) => <Figure lens={lens} />} explore={() => null} />);
  await waitFor(() => expect(view.container.querySelector('.vzf-story-cite-nowhere')).not.toBeNull());
  await act(async () => new Promise((r) => setTimeout(r, 0)));
  return view;
}

describe('StoryPage hands one hover to its lenses and its strip', () => {
  it('pointing at the strip\'s citation sets the figure\'s hover to the rows the selection holds', async () => {
    let session: ReturnType<typeof fresh> | undefined;
    const view = await page(() => (session = fresh()) as unknown as StoryPageSession);
    expect(seen?.savedRows).toBeDefined();
    const answer = await session!.savedRows('p1');
    if (!answer.ok) throw new Error(answer.rejected);
    // once its rows are read, the citation becomes a button
    await waitFor(() => expect(view.container.querySelector('button.vzf-story-cite-nowhere')).not.toBeNull());
    const cite = view.container.querySelector<HTMLElement>('button.vzf-story-cite-nowhere')!;
    fireEvent.pointerEnter(cite);
    expect(view.getByTestId('hovered').textContent).toBe(JSON.stringify({ table: answer.table, ids: answer.rowIds }));
    fireEvent.pointerLeave(cite);
    expect(view.getByTestId('hovered').textContent).toBe('null');
    expect(await seen!.savedRows!.savedRows('p1')).toEqual(answer);
    // the commit's citation stays an anchor, and pointing at it lights the rows its step selected (`category = Formal`)
    const step = await session!.rowsAt(commitOfFormal(session!));
    if (!step.ok) throw new Error(step.rejected);
    expect(step.rowIds.length).toBeGreaterThan(0);
    const anchor = view.container.querySelector<HTMLElement>('.vzf-story-anchor')!;
    expect(anchor.getAttribute('data-vzf-link')).toBe('seek');
    fireEvent.pointerEnter(anchor);
    expect(view.getByTestId('hovered').textContent).toBe(JSON.stringify({ table: step.table, ids: step.rowIds }));
    fireEvent.pointerLeave(anchor);
    expect(view.getByTestId('hovered').textContent).toBe('null');
  });

  it('the lens\'s source hands the session\'s own `rowsAt` and `bookmarks`', async () => {
    let session: ReturnType<typeof fresh> | undefined;
    await page(() => (session = fresh()) as unknown as StoryPageSession);
    const source = seen!.savedRows!;
    expect(source.bookmarks!()).toEqual(session!.bookmarks());
    expect(source.bookmarks!().length).toBe(1);
    const commit = commitOfFormal(session!);
    expect(await source.rowsAt!(commit)).toEqual(await session!.rowsAt(commit));
  });

  it('a session that reads saved rows but no step\'s rows: no `rowsAt` nor `bookmarks`, and the commit\'s anchor lights nothing', async () => {
    const open = (): StoryPageSession => {
      const s = fresh();
      return new Proxy(s, {
        get: (target, key) => {
          if (key === 'rowsAt' || key === 'bookmarks') return undefined;
          const value = Reflect.get(target, key) as unknown;
          return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        },
      }) as unknown as StoryPageSession;
    };
    const view = await page(open);
    expect(seen?.savedRows).toBeDefined();
    expect(seen!.savedRows!.rowsAt).toBeUndefined();
    expect(seen!.savedRows!.bookmarks).toBeUndefined();
    const anchor = view.container.querySelector<HTMLElement>('.vzf-story-anchor')!;
    expect(anchor.getAttribute('data-vzf-link')).toBe('seek');
    const spy = vi.fn();
    seen!.hover.subscribe(spy);
    fireEvent.pointerEnter(anchor);
    expect(spy).not.toHaveBeenCalled();
  });

  it('a session that does not read saved rows: no `savedRows` on the lens, and the citation is a name only', async () => {
    const open = (): StoryPageSession => {
      const s = fresh();
      // the same session with its saved-rows read taken away (its methods still answer as themselves)
      return new Proxy(s, {
        get: (target, key) => {
          if (key === 'savedRows') return undefined;
          const value = Reflect.get(target, key) as unknown;
          return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        },
      }) as unknown as StoryPageSession;
    };
    const view = await page(open);
    expect(seen?.savedRows).toBeUndefined();
    const cite = view.container.querySelector<HTMLElement>('.vzf-story-cite-nowhere')!;
    expect(cite.hasAttribute('tabindex')).toBe(false);
    const spy = vi.fn();
    seen!.hover.subscribe(spy);
    fireEvent.pointerEnter(cite);
    expect(spy).not.toHaveBeenCalled();
  });
});
