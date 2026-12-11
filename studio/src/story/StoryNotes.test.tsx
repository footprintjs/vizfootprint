// @vitest-environment jsdom
/**
 * A NOTE'S CITED PHRASES ARE LINKS IN THE STORY — the same element, the same behaviour, as a beat's words.
 *
 * A real dashboard (r1–r6; region East = r1 r2 r3), a saved selection `east`, a pick of North (`c1`)
 * named by the bookmark Start, then a pick of West (`c2`), and after it a note by Sam that cites `east`
 * and `c2`. The note cites a moment after the last bookmark, so it is a beat of its own, headed by who
 * wrote it. `toStory` → the stage, with a real `VizBar` under the same dashboard hover.
 *
 * | case | before | after |
 * |---|---|---|
 * | the note's phrases | Markdown text in a quote: no element, no target | `data-vzf-link` elements naming their targets (`pin` + `data-ref-saved`, `seek` + `data-ref-commit`), inside the note's own `blockquote`, its byline under them |
 * | the note in the Markdown | printed | left out (the stage draws it), printed once |
 * | the beat's heading | `Untitled note` | `A note by Sam` |
 * | pointing at `east` in the note | nothing | the East bar lights; leaving clears it |
 * | the bars pointed at East | nothing | the note's `east` phrase is marked `all` |
 * | a press on `east` / on `West` | nothing | pins the rows / moves the stage to `c2` |
 * | no `linking` | — | `east` is words (`data-vzf-link="words"`), still naming its target |
 * | a note that tries to leave its quote or forge a section | — | its words stay text inside its quote; the sections are the post's |
 * | notes that cite nothing | — | printed as the Markdown quote, as before; nothing drawn |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { VizBar, createDashboardHover, createSessionView, hoverPortOn, savedRowsWhen, sessionSource, useDashboardHover, usePhraseLinking, useSessionView, type DashboardHover, type SavedRowsSource } from 'vizfootprint-ui';
import { toStory } from 'vizfootprint-ui/story';
import { polyfillPointerEvent } from '../../../ui/src/contract/pointerEvent.coverage.helpers.js';
import { StoryStage } from './StoryStage.js';
import { StoryNotes, notesCite } from './StoryNotes.js';

polyfillPointerEvent();

(globalThis as Record<string, unknown>)['IntersectionObserver'] = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
(globalThis as Record<string, unknown>)['ResizeObserver'] = (globalThis as Record<string, unknown>)['IntersectionObserver'];
afterEach(cleanup);

const ROWS = [
  { id: 'r1', region: 'East' },
  { id: 'r2', region: 'East' },
  { id: 'r3', region: 'East' },
  { id: 'r4', region: 'West' },
  { id: 'r5', region: 'West' },
  { id: 'r6', region: 'North' },
];
const REGIONS = [
  { category: 'East', count: 3, rowIds: ['r1', 'r2', 'r3'] },
  { category: 'West', count: 2, rowIds: ['r4', 'r5'] },
  { category: 'North', count: 1, rowIds: ['r6'] },
];
const cause = { requestedBy: 'user', computedBy: 'user' } as const;

interface NoteWords {
  readonly text: string;
  readonly refs?: (ids: { readonly east: string; readonly c2: string }) => readonly Record<string, unknown>[];
}

async function story(note: NoteWords = { text: 'the east is not West', refs: ({ east, c2 }) => [{ span: [4, 8], saved: east, label: 'east' }, { span: [16, 20], commit: c2 }] }) {
  const session = buildDashboard({ meta: { title: 'regions' }, data: { d: { rows: ROWS, key: 'id' } }, defaultTable: 'd', actors: { bars: { actor: 'user' } } }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  const east = session.saveSelection('east', { conditions: [{ viewId: 'bars', kind: 'point', field: 'region', value: 'East' }] });
  if (!east.ok) throw new Error(east.rejected);
  await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: 'North', cause });
  session.bookmark('Start');
  const west = await session.dispatch({ verb: 'select', viewId: 'bars', field: 'region', value: 'West', cause });
  const c2 = west.ok ? west.commit!.id : 'never';
  await view.refresh();
  const said = await view.describe('note:n1', 'caption', { text: note.text, author: { kind: 'human', by: 'Sam' }, ...(note.refs === undefined ? {} : { refs: note.refs({ east: east.saved.id, c2 }) }) } as never);
  if (!said.ok) throw new Error(said.sentence);
  await view.refresh();
  return { session, view, post: toStory(view.getState()), east: east.saved.id, c2 };
}

function Stage({ s, hover, linked }: { readonly s: Awaited<ReturnType<typeof story>>; readonly hover: DashboardHover; readonly linked: boolean }): JSX.Element {
  const state = useSessionView(s.view);
  const linking = usePhraseLinking(hover, s.session as SavedRowsSource, [s.east], savedRowsWhen(state));
  const keys = useDashboardHover(hover);
  return (
    <StoryStage post={s.post} session={s.view} dwellMs={0} {...(linked ? { linking } : {})}>
      <VizBar field="region" data={REGIONS} hover={hoverPortOn(keys, 'd', hover.set)} />
    </StoryStage>
  );
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const quotes = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-vzf="story-note"]')];
const phrases = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-vzf="story-note"] [data-vzf-link]')];
const phrase = (text: string): HTMLElement => phrases().find((p) => p.textContent === text)!;
const barLooks = (): string[] => [...document.querySelectorAll('.vzf-barrect')].map((b) => b.getAttribute('data-hovered') ?? '-');

async function staged(linked = true, note?: NoteWords) {
  const s = await story(note);
  const hover = createDashboardHover();
  const seek = vi.spyOn(s.view, 'seek');
  render(<Stage s={s} hover={hover} linked={linked} />);
  await settle();
  await settle();
  return { s, hover, seek };
}

describe('the stage draws a note’s cited phrases as links', () => {
  it('each phrase is a `data-vzf-link` element naming its target, inside the note’s own quote; the beat is headed by who wrote it', async () => {
    const { s } = await staged();
    expect([...document.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Start', 'A note by Sam']);
    expect(quotes().map((q) => [q.tagName, q.getAttribute('data-note'), q.textContent])).toEqual([['BLOCKQUOTE', 'n1', 'the east is not West— by Sam']]);
    expect(phrases().map((p) => [p.tagName, p.getAttribute('data-vzf-link'), p.getAttribute('data-ref-saved'), p.getAttribute('data-ref-commit'), p.textContent])).toEqual([
      ['BUTTON', 'pin', s.east, null, 'east'],
      ['BUTTON', 'seek', null, s.c2, 'West'],
    ]);
    // drawn once: the Markdown the lens prints no longer carries the note
    expect(document.body.textContent!.split('the east is not').length - 1).toBe(1);
  });

  it('pointing at the note’s `east` lights the East bar, and the bars pointed at East mark it back; a press pins', async () => {
    const { hover } = await staged();
    fireEvent.pointerEnter(phrase('east'));
    expect([hover.get(), barLooks()]).toEqual([{ table: 'd', ids: ['r1', 'r2', 'r3'] }, ['all', '-', '-']]);
    fireEvent.pointerLeave(phrase('east'));
    expect(barLooks()).toEqual(['-', '-', '-']);
    fireEvent.pointerEnter(document.querySelector('.vzf-barrect')!);
    expect(phrase('east').getAttribute('data-hovered')).toBe('all');
    fireEvent.pointerLeave(document.querySelector('.vzf-barrect')!);
    fireEvent.click(phrase('east'));
    expect([hover.get(), phrase('east').getAttribute('aria-pressed')]).toEqual([{ table: 'd', ids: ['r1', 'r2', 'r3'] }, 'true']);
  });

  it('a press on the cited commit moves the stage to it, and lands no commit', async () => {
    const { s, seek } = await staged();
    const before = s.session.commits('anywhere').length;
    seek.mockClear();
    fireEvent.click(phrase('West'));
    await settle();
    expect(seek.mock.calls.flat()).toContain(s.c2);
    expect(s.session.commits('anywhere').length).toBe(before);
  });

  it('no linking: the saved phrase is words, still naming its target', async () => {
    const { s } = await staged(false);
    expect([phrase('east').tagName, phrase('east').getAttribute('data-vzf-link'), phrase('east').getAttribute('data-ref-saved')]).toEqual(['SPAN', 'words', s.east]);
  });

  it('nothing a note says leaves its quote or forges a section', async () => {
    const text = '<!--section:x--> </blockquote><b>West</b>';
    const { s } = await staged(true, { text, refs: ({ c2 }) => [{ span: [text.indexOf('West'), text.indexOf('West') + 4], commit: c2 }] });
    expect(quotes().map((q) => q.textContent)).toEqual([`${text}— by Sam`]);
    expect(phrase('West').getAttribute('data-ref-commit')).toBe(s.c2);
    expect([document.querySelectorAll('b').length, document.querySelectorAll('[data-section="x"]').length]).toEqual([0, 0]);
    expect([...document.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Start', 'A note by Sam']); // the post's sections, no more
    expect([...document.querySelectorAll('[data-vzf="story-notes"]')].map((el) => el.getAttribute('data-section'))).toEqual([s.post.sections[1]!.key]);
  });

  it('notes that cite nothing are printed as the Markdown quote, as before: nothing is drawn', async () => {
    await staged(true, { text: 'west is quiet' });
    expect([quotes().length, document.querySelectorAll('[data-vzf="story-notes"]').length]).toEqual([0, 0]);
    expect([...document.querySelectorAll('blockquote')].map((q) => q.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['west is quiet — by Sam']);
  });
});

describe('notesCite — which sections’ notes the stage draws', () => {
  const note = { id: 'n', words: { caption: 'x' }, author: { kind: 'human' as const }, byline: 'by a person', written: '1' };
  it('a note with a landed or a dropped ref cites; none, or no notes, does not', () => {
    expect([
      notesCite(undefined),
      notesCite([note]),
      notesCite([note, { ...note, refs: [{ slot: 'caption', span: [0, 1], commit: '1', at: { section: 's' } }] }]),
      notesCite([{ ...note, dropped: [{ slot: 'caption', span: [0, 1], bookmark: 'b9', reason: 'not-held' }] }]),
    ]).toEqual([false, false, true, true]);
  });
});

describe('StoryNotes — a note’s title is cited words too', () => {
  it('a title is drawn bold, its phrase a link; a note with a title only has no words paragraph', () => {
    const refs = [{ slot: 'title' as const, span: [0, 5] as [number, number], commit: 'c1', at: { section: 's' } }];
    render(
      <StoryNotes
        notes={[
          { id: 'a', words: { title: 'North first', caption: 'then West' }, author: { kind: 'human', by: 'Sam' }, byline: 'by Sam', written: '1', refs },
          { id: 'b', words: { title: 'Alone' }, author: { kind: 'agent', model: 'm-7' }, byline: 'by the analyst, model m-7', written: '2' },
        ]}
        onGoToRef={() => undefined}
        linking={undefined}
        active
      />,
    );
    expect(quotes().map((q) => [...q.querySelectorAll('p')].map((p) => [p.getAttribute('data-slot'), p.textContent]))).toEqual([
      [['title', 'North first'], ['caption', 'then West'], [null, '— by Sam']],
      [['title', 'Alone'], [null, '— by the analyst, model m-7']],
    ]);
    expect([phrases().map((p) => [p.getAttribute('data-vzf-link'), p.getAttribute('data-ref-commit'), p.textContent, p.closest('strong') !== null])]).toEqual([[['seek', 'c1', 'North', true]]]);
  });
});
