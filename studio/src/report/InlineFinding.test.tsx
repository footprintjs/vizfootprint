// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { noteFromMarkers } from 'vizfootprint/agent';
import { buildDashboard, layerAddress } from 'vizfootprint/def';
import { encodeStoryPayload, storyPayloadScript } from 'vizfootprint-ui/story/payload';
import { readNoteCitation, type InteractionSession, type NoteCitationGrant } from 'vizfootprint/session';
import { StoryPage } from '../story/index.js';
import { useLayoutEffect, useState } from 'react';
import { FindingReport, InlineFinding, ReportReader, ReportTemplatePicker, type ReportTemplate, type InlineChart } from './index.js';

const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const ledger = layerAddress('ledger', 'loans');
const open = (defaultTable: 'books' | 'loans' = 'books') => buildDashboard({
  meta: { title: 'Monthly lending' },
  data: {
    books: { rows: [{ id: 'k1', shelf: 'Poetry', total: 83 }, { id: 'k2', shelf: 'Maps', total: 72 }], key: 'id' },
    loans: { rows: [{ id: 'k1', month: 'June', shelf: 'Poetry', total: 83 }, { id: 'k2', month: 'May', shelf: 'Maps', total: 28 }], key: 'id' },
  },
  actors: { shelves: { actor: 'user' }, ledger: { actor: 'user' } },
  encodings: [{ viewId: 'ledger', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'loans', table: 'loans', chartKind: 'bar', channels: ['x'], initial: { x: 'month' } }] }],
  defaultTable,
}).createSession({ recordNoteCitations: true });

function chart(table: string): InlineChart {
  return { table, label: table, rowIds: ['k1', 'k2'], render: ({ highlighted }) => <div data-testid={table}>{highlighted.join(',')}</div> };
}

async function commit(session: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const answer = await session.dispatch(action);
  if (!answer.ok || !answer.commit) throw new Error(JSON.stringify(answer));
  return answer.commit.id;
}

const grant = (session: InteractionSession): NoteCitationGrant => ({
  session, reader: 'user', revision: 'reader-1', allows: () => true, allowsRows: () => true,
});

async function published() {
  const session = open();
  const picked = await commit(session, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'Poetry', cause });
  const first = session.bookmark('Books');
  if (!first.ok) throw new Error(first.rejected);
  await commit(session, { verb: 'select', viewId: 'shelves', field: 'shelf', value: null, cause });
  const second = await commit(session, { verb: 'select', viewId: ledger, field: 'month', value: 'June', cause });
  // Same number, same row id, separate tables. Stored ref order is reversed.
  const noteCommitId = await commit(session, {
    verb: 'describe', viewId: 'note:seven', slot: 'caption', cause,
    record: {
      text: 'Poetry and June both reached 83.', author: { kind: 'human', by: 'Ada' },
      refs: [{ commit: second, span: [11, 15] }, { bookmark: first.bookmark.id, span: [0, 6] }],
    },
  });
  const charts = new Map([['shelves', chart('books')], [ledger, chart('loans')], ['ledger', chart('uncited')]]);
  const held = grant(session);
  const access = { as: 'user', currentGrant: () => held } as const;
  return { session, noteCommitId, charts, access, picked, second };
}

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

function expectNoTargets() {
  const finding = screen.getByRole('article');
  expect(finding.querySelector('[data-ref-commit], [data-ref-bookmark], [data-ref-saved]')).toBeNull();
}

describe('InlineFinding', () => {
  it('keeps a single pointer entry during mount before the passive subscription', async () => {
    const props = await published();
    const enter = vi.fn();
    function FirstChart({ marks }: { marks: readonly string[] }) {
      useLayoutEffect(() => {
        const button = screen.getByRole('button', { name: 'Poetry' });
        enter();
        button.dispatchEvent(new Event('pointerover', { bubbles: true }));
      }, []);
      return <div data-testid="books">{marks.join(',')}</div>;
    }
    props.charts.set('shelves', { ...chart('books'), render: ({ highlighted }) => <FirstChart marks={highlighted} /> });
    render(<InlineFinding {...props} />);
    await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
    expect(enter).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('loans').textContent).toBe('');
    fireEvent.pointerLeave(screen.getByRole('button', { name: 'Poetry' }));
    expect(screen.getByTestId('books').textContent).toBe('');
  });

  it('points at the exact table and layer for each span and never enters the live session', async () => {
    const props = await published();
    const { session } = props;
    const state = async () => [session.cursor(), session.commits('anywhere'), (await session.overview()).activeSelections];
    const before = await state();
    const { unmount } = render(<InlineFinding {...props} />);
    const poetry = await screen.findByRole('button', { name: 'Poetry' });
    const june = screen.getByRole('button', { name: 'June' });
    expect(screen.queryByTestId('uncited')).toBeNull();
    expect(screen.getAllByRole('figure').map(f => f.querySelector('figcaption')!.textContent)).toEqual(['books', 'loans']);
    const marks = () => ['books', 'loans'].map(t => screen.getByTestId(t).textContent);
    expect(marks()).toEqual(['', '']);
    fireEvent.pointerEnter(poetry);
    // Finding the freshly inserted button can precede the store subscription.
    // Observe the first render caused by this event without sending it again.
    await waitFor(() => expect(marks()).toEqual(['k1', '']));
    fireEvent.pointerLeave(poetry);
    expect(marks()).toEqual(['', '']);
    fireEvent.click(june);
    expect(marks()).toEqual(['', 'k1']);
    fireEvent.pointerEnter(poetry);
    expect(marks()).toEqual(['k1', '']);
    fireEvent.pointerCancel(poetry);
    expect(marks()).toEqual(['', 'k1']);
    fireEvent.keyDown(june, { key: 'ArrowRight' });
    fireEvent.keyDown(june, { key: 'Escape' });
    expect(marks()).toEqual(['', '']);
    fireEvent.focus(poetry);
    fireEvent.blur(poetry);
    expect(marks()).toEqual(['', '']);
    fireEvent.pointerEnter(june);
    unmount();
    expect(await state()).toEqual(before);
  });
});

describe('finding evidence stays with its own record', () => {
  it('keeps the original body when a newer title cites the same chart, without repeating that chart', async () => {
    const props = await published();
    const noteCommitId = await commit(props.session, {
      verb: 'describe', viewId: 'note:seven', slot: 'title', cause,
      record: { text: 'Poetry leads', author: { kind: 'human', by: 'Ed' }, refs: [{ commit: props.picked, span: [0, 6] }] },
    });
    props.session.seek(props.picked);
    render(<InlineFinding {...props} noteCommitId={noteCommitId} />);
    await screen.findByRole('button', { name: 'June' });
    const phrases = screen.getAllByRole('button', { name: 'Poetry' });
    expect(phrases.length).toBe(2);
    expect(screen.getAllByRole('figure')).toHaveLength(2);
    expect(screen.getByText(/title by Ed; words by Ada/)).toBeTruthy();
    expect(props.session.cursor()).toBe(props.picked);
  });

  it('renders a single cited chart beside the paragraph, plain text without citations and no chart after removal', async () => {
    const props = await published();
    const write = (record: { text: string; author: { kind: 'human' } } | null) => commit(props.session, { verb: 'describe', viewId: 'note:two', slot: 'title', cause, record });
    const title = await write({ text: 'Short note', author: { kind: 'human' } });
    const note = await commit(props.session, {
      verb: 'describe', viewId: 'note:two', slot: 'caption', cause,
      record: { text: 'Poetry', author: { kind: 'human' }, refs: [{ commit: props.picked, span: [0, 6] }] },
    });
    await write(null);
    const deleted = await commit(props.session, { verb: 'describe', viewId: 'note:two', slot: 'caption', cause, record: null });
    const { rerender } = render(<InlineFinding {...props} noteCommitId={note} />);
    await screen.findByRole('button', { name: 'Poetry' });
    expect(screen.getByRole('article').querySelector('header')!.style.gridColumn).toBe('auto');
    expect(screen.getAllByRole('figure')).toHaveLength(1);
    rerender(<InlineFinding {...props} noteCommitId={title} />);
    expect(await screen.findByRole('heading', { name: 'Short note' })).toBeTruthy();
    expect(screen.queryAllByRole('figure')).toHaveLength(0);
    rerender(<InlineFinding {...props} noteCommitId={deleted} />);
    expect(await screen.findByText(/has been removed/)).toBeTruthy();
  });

  it.each([
    ['missing', undefined, /chart is unavailable/],
    ['wrong table', chart('loans'), /chart is unavailable/],
    ['wrong extent', { ...chart('books'), extent: 12 }, /different data snapshot/],
    ['wrong version', { ...chart('books'), version: 'another' }, /different data snapshot/],
    ['missing mark', { ...chart('books'), rowIds: ['k2'] }, /no matching individual marks/],
    ['duplicate mark', { ...chart('books'), rowIds: ['k1', 'k1'] }, /no matching individual marks/],
  ] as const)('discloses a %s registration and leaves the verified sibling intact', async (_, override, reason) => {
    const props = await published();
    if (!override) props.charts.delete('shelves');
    else props.charts.set('shelves', override);
    render(<InlineFinding {...props} />);
    expect(await screen.findByText(reason)).toBeTruthy();
    expectNoTargets();
    expect(screen.queryByRole('button', { name: 'Poetry' })).toBeNull();
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'June' }));
    await waitFor(() => expect(screen.getByTestId('loans').textContent).toBe('k1'));
    expect(screen.getAllByRole('figure')).toHaveLength(1);
  });

  it('declines a non-note and a missing note, and reports an unavailable read without disclosing the exception', async () => {
    const props = await published();
    const { rerender } = render(<InlineFinding {...props} noteCommitId="missing" />);
    await screen.findByText(/saved finding is unavailable/);
    rerender(<InlineFinding {...props} noteCommitId={props.picked} />);
    await screen.findByText(/saved finding is unavailable/);
    const spy = vi.spyOn(props.session, 'commits').mockImplementationOnce(() => { throw new Error('private'); });
    rerender(<InlineFinding {...props} />);
    await screen.findByText(/evidence could not be read/);
    expect(screen.queryByText(/private/)).toBeNull();
    spy.mockRestore();
  });

  it('shows a refused phrase and withdraws an active mark when its grant changes', async () => {
    const props = await published();
    let held = { ...grant(props.session), allowsRows: (id: string) => id !== ledger };
    render(<InlineFinding {...props} access={{ as: 'user', currentGrant: () => held }} />);
    await screen.findByText(/grant does not allow/);
    expectNoTargets();
    const poetry = screen.getByRole('button', { name: 'Poetry' });
    fireEvent.pointerEnter(poetry);
    await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
    held = { ...held };
    fireEvent.pointerLeave(poetry);
    expect(screen.queryAllByRole('figure')).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toContain('unavailable for this reader');
  });

  it('shows a saved citation refusal as plain prose without its target', async () => {
    const props = await published();
    const saved = props.session.saveSelection('Recent', { conditions: [{ viewId: 'shelves', kind: 'point', field: 'shelf', value: 'Poetry' }] });
    if (!saved.ok) throw new Error(saved.rejected);
    const noteCommitId = await commit(props.session, {
      verb: 'describe', viewId: 'note:picture', slot: 'caption', cause,
      record: { text: 'Recent', author: { kind: 'human' }, refs: [{ saved: saved.saved.id, span: [0, 6] }] },
    });
    render(<InlineFinding {...props} noteCommitId={noteCommitId} />);
    const reason = await screen.findByText(/no fixed position/);
    expect(reason.parentElement!.textContent).toContain('Recent');
    expect(reason.closest('button, a, [aria-hidden="true"]')).toBeNull();
    expectNoTargets();
  });

  it('withholds a finding under missing, throwing, and foreign grants', async () => {
    const props = await published();
    for (const currentGrant of [() => undefined, () => { throw new Error('offline'); }, () => grant(open())]) {
      const { unmount } = render(<InlineFinding {...props} access={{ as: 'user', currentGrant }} />);
      expect(screen.getByRole('status').textContent).toContain('unavailable for this reader');
      expect(screen.queryByRole('article')).toBeNull();
      unmount();
    }
  });

  it.each([true, false])('retires a note outside the new path, with a host rerender = %s', async (refresh) => {
    const props = await published();
    const { rerender } = render(<InlineFinding {...props} />);
    const poetry = await screen.findByRole('button', { name: 'Poetry' });
    // Exercise the live subscription before changing the path. Retirement itself must be immediate.
    fireEvent.pointerEnter(poetry);
    await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
    fireEvent.pointerLeave(poetry);
    expect(props.session.newPathAt(props.picked).ok).toBe(true);
    if (refresh) rerender(<InlineFinding {...props} />);
    fireEvent.pointerEnter(poetry);
    expect(screen.queryAllByRole('figure')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Poetry' })).toBeNull();
    expect(await screen.findByText(/unavailable/)).toBeTruthy();
    expect(props.session.cursor()).toBe(props.picked);
  });

  it.each(['pending', 'mounted'] as const)('withdraws a %s bookmark after retargeting at the same head', async phase => {
    const props = await published();
    const { session, second, noteCommitId, access } = props;
    const held = session.bookmarks()[0]!;
    const draws = vi.fn(chart('books').render);
    props.charts.set('shelves', { ...chart('books'), render: draws });
    const reading = vi.spyOn(access.currentGrant(), 'allowsRows');
    render(<InlineFinding {...props} />);
    expect(reading).toHaveBeenCalledWith('shelves', 'books', 'id');
    if (phase === 'mounted') {
      const poetry = await screen.findByRole('button', { name: 'Poetry' });
      fireEvent.pointerEnter(poetry);
      await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
      act(() => {
        expect(session.renameBookmark(held.name, 'Shelves').ok).toBe(true);
        expect(session.bookmark('Other', second).ok).toBe(true);
      });
      expect(screen.getByRole('button', { name: 'Poetry' })).toBe(poetry);
      expect(screen.getByTestId('books').textContent).toBe('k1');
    }
    const oldButton = screen.queryByRole('button', { name: 'Poetry' });
    draws.mockClear();
    act(() => {
      session.seek(second);
      expect(session.forgetBookmark(phase === 'mounted' ? 'Shelves' : held.name).ok).toBe(true);
      expect(session.restoreBookmarks([{ ...held, name: 'Moved', commitId: second }]).restored).toEqual(['Moved']);
      session.seek(noteCommitId);
      // A focus update can commit before the lower-priority refresh.
      if (oldButton) fireEvent.click(oldButton);
    });
    expect(session.head).toBe(noteCommitId);
    expect(screen.queryByTestId('books')).toBeNull();
    expect(await readNoteCitation(session, noteCommitId, 1, access)).toMatchObject({ reason: 'unverified-source' });
    await screen.findByText(/bookmark position could not be verified/);
    expectNoTargets();
    expect(draws).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Poetry' })).toBeNull();
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'June' }));
    await waitFor(() => expect(screen.getByTestId('loans').textContent).toBe('k1'));
    expect(session.cursor()).toBe(noteCommitId);
    act(() => {
      session.seek(second);
      session.forgetBookmark('Moved');
      session.seek(noteCommitId);
    });
    await screen.findByText(/absent from the history/);
    act(() => { session.restoreBookmarks([held]); });
    expect(await screen.findByRole('button', { name: 'Poetry' })).toBeTruthy();
    expect(screen.getByTestId('books').textContent).toBe('');
  });

  it('keeps both sources on one phrase and never substitutes a denied reference', async () => {
    const { session, picked, second, charts, access } = await published();
    const { text, refs } = noteFromMarkers('Both reached 83 [1][2].', { 1: picked, 2: second });
    expect(refs.map(ref => ref.span)).toEqual([[0, 16], [0, 16]]);
    const noteCommitId = await commit(session, {
      verb: 'describe', viewId: 'note:both', slot: 'caption', cause,
      record: { text, refs, author: { kind: 'human' } },
    });
    const before = [session.cursor(), session.commits('anywhere'), (await session.overview()).activeSelections];
    const props = { session, noteCommitId, access, charts };
    const { rerender } = render(<InlineFinding {...props} repeat="citation" />);
    const one = await screen.findByRole('button', { name: 'Source [1] for “Both reached 83.”' });
    const two = screen.getByRole('button', { name: 'Source [2] for “Both reached 83.”' });
    expect(one.closest('p')!.textContent).toBe('Both reached 83.[1][2]');
    const marks = () => screen.getAllByRole('figure').map(f => f.lastElementChild!.textContent);
    fireEvent.pointerEnter(one);
    await waitFor(() => expect(marks()).toEqual(['k1', '']));
    fireEvent.pointerLeave(one);
    fireEvent.click(two);
    expect(marks()).toEqual(['', 'k1']);
    const grant = { ...access.currentGrant(), allows: (view: string) => view === ledger };
    rerender(<InlineFinding {...props} access={{ as: 'user', currentGrant: () => grant }} />);
    await screen.findByText(/grant does not allow/);
    expectNoTargets();
    expect(screen.queryByRole('button', { name: one.getAttribute('aria-label')! })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: two.getAttribute('aria-label')! }));
    await waitFor(() => expect(marks()).toEqual(['k1']));
    expect([session.cursor(), session.commits('anywhere'), (await session.overview()).activeSelections]).toEqual(before);
  });

  it('keeps original indices through nested and chained overlaps, including an adjacent independent phrase', async () => {
    const { session, picked, second, charts, access } = await published();
    const noteCommitId = await commit(session, {
      verb: 'describe', viewId: 'note:joined', slot: 'title', cause,
      record: { text: 'In Poetry and June, both reached 83.', author: { kind: 'human' },
        refs: [{ commit: second, span: [10, 18] }, { commit: picked, span: [3, 13] },
          { commit: picked, span: [3, 9] }, { commit: second, span: [18, 36] }] },
    });
    charts.set('shelves', { ...chart('books'), render: ({ citation }) => <span>{citation.refIndex}</span> });
    charts.set(ledger, { ...chart('loans'), render: ({ citation }) => <span>{citation.refIndex}</span> });
    render(<InlineFinding session={session} noteCommitId={noteCommitId} access={access} charts={charts} repeat="citation" />);
    const heading = await screen.findByRole('heading');
    expect(heading.textContent).toBe('In Poetry and June[1][2][3], both reached 83.');
    expect(screen.getByRole('button', { name: 'Source [2] for “Poetry”' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Source [3] for “and June”' })).toBeTruthy();
    expect(screen.getByRole('button', { name: ', both reached 83.' })).toBeTruthy();
    expect(screen.getAllByRole('figure').map(f => f.lastElementChild!.textContent)).toEqual(['1', '2', '0', '3']);
  });

  it('dismisses pointer-only emphasis on Escape and leaves other controls and reports in charge of their own keys', async () => {
    const props = await published();
    const { unmount } = render(<><button>Outside</button><InlineFinding {...props} /><InlineFinding {...props} /></>);
    const [one, two] = await screen.findAllByRole('button', { name: 'Poetry' });
    const marks = () => screen.getAllByTestId('books').map(el => el.textContent);
    fireEvent.pointerEnter(one!);
    await waitFor(() => expect(marks()).toEqual(['k1', '']));
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    document.body.addEventListener('keydown', event => event.preventDefault(), { once: true });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(marks()).toEqual(['k1', '']);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(marks()).toEqual(['', '']);
    const outside = screen.getByRole('button', { name: 'Outside' });
    outside.focus();
    fireEvent.pointerLeave(one!);
    fireEvent.pointerEnter(one!);
    fireEvent.keyDown(outside, { key: 'Escape' });
    expect(document.activeElement).toBe(outside);
    expect(marks()).toEqual(['k1', '']);
    fireEvent.click(two!);
    fireEvent.keyDown(two!, { key: 'Escape' });
    expect(marks()).toEqual(['k1', '']);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(marks()).toEqual(['', '']);
    unmount();
  });

  it('distinguishes two identical references in the title and body', async () => {
    const props = await published();
    const noteCommitId = await commit(props.session, {
      verb: 'describe', viewId: 'note:seven', slot: 'title', cause,
      record: { text: 'Poetry', author: { kind: 'human' }, refs: [{ bookmark: props.session.bookmarks()[0]!.id, span: [0, 6] }] },
    });
    render(<InlineFinding {...props} noteCommitId={noteCommitId} />);
    await screen.findByRole('button', { name: 'June' });
    const [title, body] = screen.getAllByRole('button', { name: 'Poetry' });
    fireEvent.click(title!);
    await waitFor(() => expect(title!.getAttribute('data-hovered')).toBe('all'));
    fireEvent.pointerEnter(body!);
    fireEvent.click(body!);
    expect([title!, body!].map(el => el.getAttribute('data-hovered'))).toEqual([null, 'all']);
    expect(screen.getByTestId('books').textContent).toBe('k1');
    fireEvent.pointerLeave(title!);
    fireEvent.blur(title!);
    expect(body!.getAttribute('data-hovered')).toBe('all');
  });

  it('Escape clears the pointed phrase as well as a different focused phrase', async () => {
    const props = await published();
    render(<InlineFinding {...props} />);
    const june = await screen.findByRole('button', { name: 'June' });
    const poetry = screen.getByRole('button', { name: 'Poetry' });
    fireEvent.click(june);
    fireEvent.pointerEnter(poetry);
    await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
    fireEvent.keyDown(june, { key: 'Escape' });
    expect(screen.getByTestId('books').textContent).toBe('');
    expect(screen.getByTestId('loans').textContent).toBe('');
    fireEvent.focus(june);
    expect(screen.getByTestId('loans').textContent).toBe('k1');
  });

  it.each([
    ['empty revision', '', 'user'],
    ['oversize revision', 'x'.repeat(129), 'user'],
    ['unknown reader', 'reader-1', 'unknown'],
  ])('withholds the note before opening it for an invalid grant (%s)', async (_, revision, actor) => {
    const props = await published();
    const reader = actor as NoteCitationGrant['reader']; // also exercise an untyped caller
    const held = { ...grant(props.session), revision, reader };
    const read = vi.spyOn(props.session, 'commits');
    render(<InlineFinding {...props} access={{ as: reader, currentGrant: () => held }} />);
    expect(read).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('unavailable for this reader');
    read.mockRestore();
  });

  it('never displays a superseded read or a result that arrives after cancellation', async () => {
    const props = await published();
    const stale = vi.fn(chart('books').render);
    const charts = new Map(props.charts).set('shelves', { ...chart('books'), render: stale });
    const stop = new AbortController();
    const { rerender } = render(<InlineFinding {...props} charts={charts} />);
    rerender(<InlineFinding {...props} charts={charts} signal={stop.signal} />);
    act(() => stop.abort());
    expect(await screen.findByText(/unavailable for this reader/)).toBeTruthy();
    rerender(<InlineFinding {...props} />);
    await screen.findByRole('button', { name: 'June' });
    expect(stale).not.toHaveBeenCalled();
  });

  it('unmounts while pending, drops the late read, and clears on abort', async () => {
    const props = await published();
    const late = render(<InlineFinding {...props} />);
    late.unmount();
    const stop = new AbortController();
    const { rerender } = render(<InlineFinding {...props} signal={stop.signal} />);
    const poetry = await screen.findByRole('button', { name: 'Poetry' });
    fireEvent.pointerEnter(poetry);
    act(() => stop.abort());
    expect(screen.queryAllByRole('figure')).toHaveLength(0);
    rerender(<InlineFinding {...props} noteCommitId={props.picked} signal={stop.signal} />);
    expect(screen.getByRole('status').textContent).toContain('unavailable for this reader');
  });
});

describe('inline StoryPage', () => {
  it.each([
    ['same source', 'books', false],
    ['changed default table', 'loans', false],
    ['retargeted bookmark', 'books', true],
  ] as const)('binds a published citation to its recorded point on replay with %s', async (_, table, retarget) => {
    const { session, noteCommitId, charts, second } = await published();
    const bookmarks = session.bookmarks().map(b => retarget ? { ...b, commitId: second } : b);
    const payload = await encodeStoryPayload({
      log: session.commits('anywhere'), bookmarks, saved: [],
      meta: { builtAt: '2026-11-01', data: { via: 'inline', label: 'Four rows' } },
    });
    if (!payload.ok) throw new Error(payload.sentence);
    document.body.innerHTML = storyPayloadScript(payload.text);
    // The host really registers the new default. Both tables contain Poetry
    // with key k1, so checking only the label, displayed value or key would pass.
    charts.set('shelves', chart(table));
    const replay = open(table);
    const held = grant(replay);
    const access = { as: 'user', currentGrant: () => held } as const;
    render(<StoryPage open={() => replay} inline={{ charts, access }} figure={() => null} explore={() => null} />);
    await screen.findByRole('article');
    const answer = await readNoteCitation(replay, noteCommitId, 1, access);
    if (table === 'books' && !retarget) {
      expect(answer).toMatchObject({ ok: true, viewId: 'shelves', table: 'books', rowIds: ['k1'] });
      fireEvent.focus(screen.getByRole('button', { name: 'Poetry' }));
      await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
      expect(screen.getByTestId('loans').textContent).toBe('');
    } else {
      if (answer.ok) throw new Error('Replayed the citation against a different point.');
      if (!retarget) expect(answer.reason).toBe('unverified-source');
      expect(screen.getByRole('article').textContent).toContain(answer.rejected);
      expect(screen.queryByRole('button', { name: 'Poetry' })).toBeNull();
      expectNoTargets();
      if (table !== 'books') {
        // A different definition invalidates the entire original source, including layers.
        expect(screen.queryAllByRole('figure')).toHaveLength(0);
        return;
      }
      expect(screen.getAllByRole('figure')).toHaveLength(1);
      fireEvent.focus(screen.getByRole('button', { name: 'June' }));
      await waitFor(() => expect(screen.getByTestId('loans').textContent).toBe('k1'));
    }
  });

  it('opens the real published payload in the inline layout and respects the author’s note visibility', async () => {
    const { session, charts } = await published();
    const out = await encodeStoryPayload({ log: session.commits('anywhere'), bookmarks: session.bookmarks(), saved: [], meta: { builtAt: '2026-11-01', data: { via: 'inline', label: 'Four rows' } } });
    if (!out.ok) throw new Error(out.sentence);
    const figure = vi.fn(() => null);
    for (const notes of [true, false]) {
      document.body.innerHTML = storyPayloadScript(out.text);
      const replay = open();
      const held = grant(replay);
      const inline = { charts, access: { as: 'user', currentGrant: () => held } } as const;
      const { unmount } = render(<StoryPage open={() => replay} inline={inline} figure={figure} explore={() => <p>Explore desk</p>} story={{ notes }} />);
      if (notes) {
        const june = await screen.findByRole('button', { name: 'June' });
        expect(screen.getAllByRole('figure')).toHaveLength(2);
        const before = [replay.cursor(), replay.commits('anywhere')];
        fireEvent.focus(june);
        await waitFor(() => expect(screen.getByTestId('loans').textContent).toBe('k1'));
        fireEvent.click(screen.getByRole('button', { name: /Explore/ }));
        expect(screen.getByText('Explore desk')).toBeTruthy();
        expect([replay.cursor(), replay.commits('anywhere')]).toEqual(before);
      } else {
        expect(await screen.findByText(/no saved findings/)).toBeTruthy();
      }
      expect(figure).not.toHaveBeenCalled();
      unmount();
    }
  });
});

describe('FindingReport', () => {
  it('lets one report switch templates without reading the source again, changing the story or coupling pickers', async () => {
    const { session, noteCommitId, access, charts } = await published();
    const before = JSON.stringify([session.log.records, session.cursor(), session.head, session.bookmarks()]);
    const grant = access.currentGrant();
    const read = vi.spyOn(grant, 'allowsRows');
    function Pane() {
      const [template, change] = useState<ReportTemplate>('scroll');
      return <>
        <ReportTemplatePicker value={template} onChange={change} />
        <FindingReport session={session} access={access} charts={charts} template={template}
          paragraphs={[{ id: 'one', noteCommitId }, { id: 'two', noteCommitId, layout: 'beside' }]} />
      </>;
    }
    const { container } = render(<><Pane /><ReportTemplatePicker value="scroll" onChange={vi.fn()} /></>);
    await screen.findAllByRole('button', { name: 'June' });
    const groups = screen.getAllByRole('group', { name: 'Story layout' });
    const report = container.querySelector<HTMLElement>('[data-vzf=inline-story]')!;
    const count = read.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    const sections = () => screen.getAllByRole('article');
    expect(sections().map(s => s.dataset.layout)).toEqual(['sticky', undefined]);
    for (const mode of ['compare', 'column', 'scroll']) {
      fireEvent.click(groups[0]!.querySelector('input[value=' + mode + ']')!);
      expect(groups[1]!.querySelector('input:checked')!.getAttribute('value')).toBe('scroll');
      expect(report.dataset.template).toBe(mode);
      expect(sections().map(s => s.id)).toEqual(['one', 'two']);
      expect(screen.getAllByRole('figure')).toHaveLength(4);
      if (mode !== 'scroll') {
        expect(sections().map(s => s.querySelector('header')!.style.gridColumn)).toEqual(['1 / -1', '1 / -1']);
        expect(report.style.maxWidth).toBe(mode === 'column' ? '42rem' : '');
        expect(sections()[0]!.style.gridTemplateColumns).toContain(mode === 'column' ? '/ 1)' : '/ 2)');
      }
    }
    expect(sections().map(s => s.dataset.layout)).toEqual(['sticky', undefined]);
    expect(read).toHaveBeenCalledTimes(count);
    expect(JSON.stringify([session.log.records, session.cursor(), session.head, session.bookmarks()])).toBe(before);
  });

  it('temporarily replaces keyboard emphasis when the pointer enters a different chapter', async () => {
    const { session, noteCommitId, access, charts } = await published();
    const { unmount } = render(<FindingReport session={session} access={access} charts={charts}
      paragraphs={[{ noteCommitId }, { noteCommitId }]} />);
    await screen.findAllByRole('button', { name: 'June' });
    const poetry = screen.getAllByRole('button', { name: 'Poetry' })[0]!;
    const june = screen.getAllByRole('button', { name: 'June' })[1]!;
    const lit = () => screen.getAllByRole('figure').map(el => el.lastElementChild!.textContent);
    fireEvent.focus(poetry);
    fireEvent.pointerEnter(june);
    await waitFor(() => expect(lit()).toEqual(['', '', '', 'k1']));
    fireEvent.pointerLeave(june);
    expect(lit()).toEqual(['k1', '', '', '']);
    unmount();
  });

  it('repeats a view for separate phrases and isolates the same view in another paragraph', async () => {
    const { session, picked, second, noteCommitId, access, charts } = await published();
    await commit(session, { verb: 'select', viewId: ledger, field: 'month', value: null, cause });
    const maps = await commit(session, { verb: 'select', viewId: 'shelves', field: 'shelf', value: 'Maps', cause });
    const next = await commit(session, {
      verb: 'describe', viewId: 'note:contrast', slot: 'caption', cause,
      record: { text: 'Poetry, Maps and June.', author: { kind: 'human' },
        refs: [{ commit: second, span: [17, 21] }, { commit: picked, span: [0, 6] }, { commit: maps, span: [8, 12] }] },
    });
    const before = JSON.stringify([session.log.records, session.cursor(), session.head, session.bookmarks()]);
    const local = new Map(charts).set('shelves', {
      ...chart('books'), label: 'Breakdown',
      render: ({ citation, highlighted }) => <span data-testid="copy">{citation.slot}.{citation.refIndex} {highlighted.join()}</span>,
    });
    const { container } = render(<FindingReport session={session} access={access} charts={charts} paragraphs={[
      { noteCommitId, layout: 'beside', columns: 1 },
      { noteCommitId: next, charts: local, layout: 'below', columns: 3, repeat: 'citation' },
    ]} />);
    const target = await screen.findByRole('button', { name: 'Maps' });
    const notes = screen.getAllByRole('article');
    expect(notes.map(n => n.querySelectorAll('figure').length)).toEqual([2, 3]);
    expect(container.querySelector('[data-vzf="inline-figures"]')).toBeTruthy();
    expect(notes[1]!.querySelector('header')!.style.gridColumn).toBe('1 / -1');
    const copies = () => screen.getAllByTestId('copy').map(el => el.textContent!.trim());
    fireEvent.pointerEnter(target);
    await waitFor(() => expect(copies()).toEqual(['caption.1', 'caption.2 k2']));
    expect(screen.getByTestId('books').textContent).toBe('');
    fireEvent.pointerLeave(target);
    fireEvent.focus(screen.getAllByRole('button', { name: 'Poetry' })[1]!);
    expect(copies()).toEqual(['caption.1 k1', 'caption.2']);
    expect(screen.getAllByTestId('loans').map(el => el.textContent)).toEqual(['', '']);
    fireEvent.keyDown(target, { key: 'Escape' });
    expect(copies()).toEqual(['caption.1', 'caption.2']);
    expect(JSON.stringify([session.log.records, session.cursor(), session.head, session.bookmarks()])).toBe(before);
  });
});

describe('ReportReader', () => {
  it('keeps two cited charts distinct and switches layouts without moving the dashboard', async () => {
    const { session, noteCommitId, access, charts, second } = await published();
    const state = async () => JSON.stringify([session.log.records, session.cursor(), session.head, (await session.overview()).activeSelections]);
    const before = await state();
    const draw = vi.fn(chart('loans').render);
    const local = new Map(charts).set(ledger, { ...chart('loans'), label: 'Monthly loans', render: draw });
    const paragraphs = [{ id: 'overview', noteCommitId }, { id: 'details', noteCommitId, charts: local }];
    const onIndexChange = vi.fn();
    const pane = (mode: 'read' | 'slides', index: number) =>
      <ReportReader session={session} access={access} charts={charts} paragraphs={paragraphs} template="compare"
        mode={mode} index={index} onIndexChange={onIndexChange} actions={<button>Close</button>}
        pageClassName="viewport" toolsClassName="controls" />;
    const { rerender } = render(pane('slides', 0));
    const next = await screen.findByRole('button', { name: 'Next' });
    const page = screen.getByRole('region', { name: 'Story slide' });
    expect(page.className).toBe('viewport');
    expect(screen.getByRole('button', { name: 'Close' }).closest('nav')!.className).toBe('controls');
    const poetry = await screen.findByRole('button', { name: 'Poetry' });
    const lit = () => screen.getAllByRole('figure').map(el => el.lastElementChild!.textContent);
    fireEvent.pointerEnter(poetry);
    await waitFor(() => expect(lit()).toEqual(['k1', '']));
    fireEvent.click(next);
    expect(onIndexChange.mock.calls).toEqual([[1]]);
    expect(screen.getByRole('article').id).toBe('overview');
    expect(draw).not.toHaveBeenCalled();

    rerender(pane('slides', 1));
    await screen.findByText('Monthly loans');
    expect(lit()).toEqual(['', '']);
    fireEvent.focus(screen.getByRole('button', { name: 'June' }));
    await waitFor(() => expect(lit()).toEqual(['', 'k1']));
    expect(draw).toHaveBeenLastCalledWith({ highlighted: ['k1'], citation: {
      noteCommitId, slot: 'caption', refIndex: 0, viewId: ledger, commitId: second,
    } });
    fireEvent.keyDown(page, { key: 'Home' });
    expect(onIndexChange.mock.calls).toEqual([[1], [0]]);

    rerender(pane('read', 1));
    await waitFor(() => expect(lit()).toEqual(['', '', '', '']));
    expect(screen.getAllByRole('article').map(a => a.id)).toEqual(['overview', 'details']);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    expect(await state()).toEqual(before);
  });

  it('retires highlights on repeated slides, withdraws revoked figures and leaves no actions on an empty report', async () => {
    const { session, noteCommitId, access, charts } = await published();
    const stop = new AbortController();
    const shared = { session, charts, access, signal: stop.signal };
    const paragraphs = [{ noteCommitId }, { noteCommitId }];
    const slides = (index: number, steps = paragraphs) =>
      <ReportReader {...shared} mode="slides" paragraphs={steps} index={index} onIndexChange={vi.fn()} actions="Save" />;
    const { rerender } = render(slides(0));
    const first = await screen.findByRole('button', { name: 'June' });
    fireEvent.pointerEnter(first);
    await waitFor(() => expect(screen.getByTestId('loans').textContent).toBe('k1'));
    rerender(slides(1));
    const second = await screen.findByRole('button', { name: 'June' });
    expect(second).not.toBe(first);
    expect(screen.getByTestId('loans').textContent).toBe('');
    act(() => stop.abort());
    expect(screen.queryAllByRole('figure')).toHaveLength(0);
    rerender(<ReportReader {...shared} mode="read" paragraphs={paragraphs} />);
    expect(screen.getAllByText(/unavailable for this reader/)).toHaveLength(2);
    rerender(slides(0, []));
    expect(await screen.findByText(/no saved findings/)).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByText('Save')).toBeNull();
  });
});

describe('long reports', () => {
  it('keeps paragraph breaks and reference offsets with a plain reading order when sizing is unavailable', async () => {
    const props = await published();
    const noteCommitId = await commit(props.session, {
      verb: 'describe', viewId: 'note:long', slot: 'caption', cause,
      record: { text: 'First.\r\n\r\nPoetry.\n\nLast.\n\n', author: { kind: 'human' }, refs: [{ commit: props.picked, span: [10, 16] }] },
    });
    render(<InlineFinding {...props} id="long" noteCommitId={noteCommitId} layout="sticky" />);
    const target = await screen.findByRole('button', { name: 'Poetry' });
    const section = document.getElementById('long')!;
    expect([...section.querySelectorAll('p:not(.vzf-story-note-by)')].map(p => p.textContent)).toEqual(['First.', 'Poetry.', 'Last.']);
    expect(section.querySelector<HTMLElement>('[data-vzf="inline-figures"]')!.style.position).toBe('');
    fireEvent.focus(target);
    await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('k1'));
  });

  it.each([false, true])('pins within a chapter, releases tall charts and disconnects in a scroll panel (%s)', async panel => {
    const props = await published();
    let measure!: () => void;
    const stop = vi.fn(), observe = vi.fn();
    class Observer {
      constructor(callback: () => void) { measure = callback; }
      observe = observe;
      disconnect = stop;
    }
    vi.stubGlobal('ResizeObserver', Observer);
    try {
      const { unmount } = render(<div style={{ overflowY: panel ? 'auto' : 'visible' }}>
        <InlineFinding {...props} layout="sticky" stickyTop={panel ? 12 : -1} />
      </div>);
      const target = await screen.findByRole('button', { name: 'June' });
      const section = screen.getByRole('article');
      const group = section.querySelector<HTMLElement>('[data-vzf="inline-figures"]')!;
      if (panel) Object.defineProperty(section.parentElement, 'clientHeight', { value: 600 });
      let width = 910, height = 330;
      Object.defineProperty(section, 'clientWidth', { get: () => width });
      Object.defineProperty(group, 'offsetHeight', { get: () => height });
      await waitFor(() => expect(observe).toHaveBeenCalledTimes(panel ? 3 : 2));
      act(() => { measure(); measure(); });
      expect(group.style.position).toBe('sticky');
      expect(group.style.top).toBe(panel ? '12px' : '0px');
      expect(section.style.display).toBe('grid');
      const scroll = vi.fn();
      target.scrollIntoView = scroll;
      fireEvent.focus(target);
      expect(scroll).not.toHaveBeenCalled();
      width = 360;
      height = 500;
      act(measure);
      expect(group.style.position).toBe('');
      expect(section.style.display).toBe('flex');
      height = 180;
      act(measure);
      expect(group.style.position).toBe('sticky');
      expect(section.querySelector('header')!.style.display).toBe('contents');
      fireEvent.focus(target);
      expect(scroll).not.toHaveBeenCalled();
      group.getBoundingClientRect = () => ({ bottom: 180 } as DOMRect);
      fireEvent.focus(target);
      expect(scroll).toHaveBeenCalledWith({ block: 'center' });
      unmount();
      expect(stop).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
