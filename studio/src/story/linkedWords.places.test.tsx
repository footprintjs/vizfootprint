// @vitest-environment jsdom
/**
 * LINKED WORDS, EVERY PLACE: one ref of each kind, drawn in each place linked
 * words appear, driven through each interaction, and compared with an ORACLE
 * written apart from the code — from the laws in the READMEs
 * (`ui/src/linkedPhrases/README.md`, `ui/src/notes/README.md`,
 * `studio/src/story/README.md`), as a plain table.
 *
 * Places: a note (`NoteCell`), a reply added as a note (`NoteCell`, the
 * analyst's words), a story's beat words (`StoryWords`), a note told in a story
 * (`StoryNotes`) and the story's citation strip (`StoryCite`). Ref kinds: a commit, a bookmark, a saved selection, and a
 * BROKEN ref (a bookmark no longer held: in a note the session's check says
 * `not-held`; in a story the post drops it). There is no ref to a range of
 * steps: the record has no such ref.
 *
 * A commit or bookmark ref lights the rows the selection in force at its
 * moment picks (each its own rows here, so a place that lit the wrong target's
 * rows fails); its press stays a seek.
 *
 * Interactions: the element and the look (a phrase is underlined, a strip
 * citation is a bordered chip — never colour alone); keyboard reach and a
 * visible focus; pointer and focus lighting the charts; a press; the words a
 * broken ref is drawn with; the charts pointing back at the phrase.
 *
 * And: every place draws the same element, with the same attributes, for the
 * same kind (`CitedLink`, the one owner).
 */
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { JSX } from 'react';
import type { MomentRowsResult, SavedRowsResult } from 'vizfootprint/session';
import { NoteCell, createDashboardHover, mentionWorldOf, useLinkedPhrases, usePhraseLinking, type DashboardHover, type NoteView, type PhraseLinking, type ProseRefView } from 'vizfootprint-ui';
import { storyDroppedNote, type StoryBookmark, type StoryDroppedRef, type StoryRef, type StoryRefAt, type StorySection } from 'vizfootprint-ui/story';
import { polyfillPointerEvent } from '../../../ui/src/contract/pointerEvent.coverage.helpers.js';
import { StoryCite } from './cite.js';
import { StoryWords } from './StoryWords.js';
import { StoryNotes } from './StoryNotes.js';

polyfillPointerEvent();
afterEach(cleanup);

const KINDS = ['commit', 'bookmark', 'saved', 'broken'] as const;
const PLACES = ['note', 'reply', 'story', 'storyNote', 'strip'] as const;
type Kind = (typeof KINDS)[number];
type Place = (typeof PLACES)[number];

// made-up words and ids
const TEXT = 'the spike, the mark, coastal and the gone mark';
const WORDS: Record<Kind, string> = { commit: 'spike', bookmark: 'the mark', saved: 'coastal', broken: 'the gone mark' };
const at = (w: string): [number, number] => [TEXT.indexOf(w), TEXT.indexOf(w) + w.length];
const ROWS = ['r1', 'r2'];
const SECTION = 'bookmark-1-start';
const LANDED: Record<Exclude<Kind, 'broken'>, StoryRefAt | undefined> = { commit: { section: SECTION, step: 0 }, bookmark: { section: SECTION }, saved: undefined };

/** The note's refs as a session serves them when one link is broken: every ref with its check. */
const NOTE_REFS: Record<Kind, ProseRefView> = {
  commit: { span: at(WORDS.commit), commit: 's2', check: { status: 'cites', at: 's2' } },
  bookmark: { span: at(WORDS.bookmark), bookmark: 'b1', label: 'Start', check: { status: 'cites', at: 's2' } },
  saved: { span: at(WORDS.saved), saved: 'p1', label: 'coastal', check: { status: 'cites' } },
  broken: { span: at(WORDS.broken), bookmark: 'b9', label: 'Gone', check: { status: 'not-held' } },
};
const STORY_REFS: Record<Exclude<Kind, 'broken'>, StoryRef> & { readonly broken: StoryDroppedRef } = {
  commit: { slot: 'caption', span: at(WORDS.commit), commit: 's2', at: LANDED.commit },
  bookmark: { slot: 'caption', span: at(WORDS.bookmark), bookmark: 'b1', label: 'Start', at: LANDED.bookmark },
  saved: { slot: 'caption', span: at(WORDS.saved), saved: 'p1', label: 'coastal' },
  broken: { slot: 'caption', span: at(WORDS.broken), bookmark: 'b9', label: 'Gone', reason: 'not-held' },
};

const LANDED_REFS = (['commit', 'bookmark', 'saved'] as const).map((k) => STORY_REFS[k]);

/** The rows each target stands for: the saved selection's own, and the rows the selection in force at each step picks (bookmark b1 names step s3). */
const ROWS_OF: Record<Exclude<Kind, 'broken'>, readonly string[]> = { saved: ROWS, commit: ['r3', 'r4'], bookmark: ['r5', 'r6'] };
const STEP_ROWS: Readonly<Record<string, readonly string[]>> = { s2: ROWS_OF.commit, s3: ROWS_OF.bookmark };
const views = [{ viewId: 'bars', table: 'd', reach: 'rows', held: 2, drawn: 2 }] as const;
const SOURCE = {
  savedRows: (id: string): SavedRowsResult => ({ ok: true, savedId: id, name: id, table: 'd', rowIds: ROWS, related: [], views: [...views] }),
  rowsAt: (commitId: string): MomentRowsResult => ({ ok: true, commitId, table: 'd', rowIds: STEP_ROWS[commitId]!, related: [], views: [...views] }),
  bookmarks: () => [{ id: 'b1', commitId: 's3' }],
};

type Press = (id: string) => unknown;
interface Spies {
  readonly onSeek: Mock<Press>;
  readonly onBookmark: Mock<Press>;
  readonly onSaved: Mock<Press>;
  readonly onGoToRef: Mock<(ref: StoryRef, at: StoryRefAt) => void>;
}

/** Each place, drawn as a host draws it, linked through the hook a page uses. */
function Place({ place, hover, spies }: { readonly place: Place; readonly hover: DashboardHover; readonly spies: Spies }): JSX.Element {
  const linking = usePhraseLinking(hover, SOURCE, ['p1'], 'now');
  if (place === 'note' || place === 'reply') {
    const author = place === 'note' ? { kind: 'human' as const } : { kind: 'agent' as const, model: 'a-model' };
    const note: NoteView = { id: 'n1', proposals: [], prose: [{ slot: 'caption', text: TEXT, status: 'current', changed: [], author, levels: [], refs: KINDS.map((k) => NOTE_REFS[k]) }] };
    return <NoteCell note={note} world={mentionWorldOf({ commits: [], saved: [], bookmarks: [] } as never)} linkables={[]} onDescribe={() => ({ ok: true })} onSeek={spies.onSeek} onBookmark={spies.onBookmark} onSaved={spies.onSaved} linking={linking} />;
  }
  if (place === 'story') {
    const bookmark = { index: 0, key: SECTION, label: 'Start', commitId: 's3', at: 's2', steps: [], words: { caption: TEXT } } as unknown as StoryBookmark;
    const section = { key: SECTION, label: 'Bookmark 1', heading: 'Start', slides: [SECTION], refs: LANDED_REFS, dropped: [STORY_REFS.broken] } as unknown as StorySection;
    return <StoryWords bookmark={bookmark} section={section} onGoToRef={spies.onGoToRef} linking={linking} active />;
  }
  if (place === 'storyNote') {
    // a note told in a story: its refs count in its own words, landed by the same rule as the beat's
    const note = { id: 'n1', words: { caption: TEXT }, author: { kind: 'human' as const, by: 'Sam' }, byline: 'by Sam', written: 's2', refs: LANDED_REFS, dropped: [STORY_REFS.broken] };
    return <StoryNotes notes={[note]} onGoToRef={spies.onGoToRef} linking={linking} active />;
  }
  return <StripCites linking={linking} spies={spies} />;
}

/** The strip as the stage draws it: its own voice, each citation a phrase of its section. */
function StripCites({ linking, spies }: { readonly linking: PhraseLinking; readonly spies: Spies }): JSX.Element {
  const linked = useLinkedPhrases(linking);
  return <span className="vzf-story-cites">{LANDED_REFS.map((cite, i) => <StoryCite key={i} n={i + 1} cite={cite} onGoToRef={spies.onGoToRef} linked={linked(`${SECTION}:${String(i)}`, cite)} />)}</span>;
}

/** A place drawn, once the saved selection's rows have been read. */
async function stage(place: Place) {
  const hover = createDashboardHover();
  const spies: Spies = { onSeek: vi.fn<Press>(), onBookmark: vi.fn<Press>(), onSaved: vi.fn<Press>(), onGoToRef: vi.fn<(ref: StoryRef, at: StoryRefAt) => void>() };
  const view = render(<Place place={place} hover={hover} spies={spies} />);
  await act(async () => {});
  return { hover, spies, container: view.container };
}

/** The element a ref is drawn as in a place: found by the target it names, never by its look. */
function elementOf(container: HTMLElement, kind: Kind): HTMLElement | null {
  const by: Record<Kind, string> = { commit: '[data-ref-commit="s2"]', bookmark: '[data-ref-bookmark="b1"]', saved: '[data-ref-saved="p1"]', broken: '[data-ref-bookmark="b9"]' };
  return container.querySelector<HTMLElement>(by[kind]);
}

// ---------------------------------------------------------------------------------------------------------------
// THE ORACLE — written from the laws, apart from the code. What each kind is in each place, and what each
// interaction does. `null`: the place does not draw the ref as a citation (the strip says a dropped ref once, as a line).
// ---------------------------------------------------------------------------------------------------------------
interface Expect {
  readonly tag: 'BUTTON' | 'SPAN';
  /** What a press does (`data-vzf-link`). */
  readonly does: 'seek' | 'apply' | 'pin' | 'broken';
  /** The look's class: a phrase in words, or a chip in the strip. */
  readonly look: 'vzf-phrase' | 'vzf-story-cite';
  /** Pointing or focusing lights its rows on the dashboard's hover. */
  readonly lights: boolean;
  /** What a press reaches. */
  readonly press: 'onSeek' | 'onBookmark' | 'onSaved' | 'onGoToRef' | 'pin' | 'nothing';
  /** The charts pointing at its rows mark it. */
  readonly answers: boolean;
  /** The sentence drawn beside the words: why a broken ref reaches nothing, or the check a note's ref was served. */
  readonly sentence?: string;
}
const READ_ONLY = (p: Place): boolean => p === 'story' || p === 'storyNote' || p === 'strip';
function oracle(kind: Kind, place: Place): Expect | null {
  const look = place === 'strip' ? 'vzf-story-cite' : 'vzf-phrase';
  if (kind === 'broken') {
    if (place === 'strip') return null;
    // a ref that no longer reaches its target: the author's words and the sentence why, never a control
    return { tag: 'SPAN', does: 'broken', look, lights: false, press: 'nothing', answers: false, sentence: READ_ONLY(place) ? storyDroppedNote([STORY_REFS.broken]) : 'cited bookmark "Gone", not held' };
  }
  if (kind === 'saved') {
    // a saved selection is a set of rows: it lights them and is marked by them; a press applies it where a press may
    // act, and pins its rows where the page is read only
    return { tag: 'BUTTON', does: READ_ONLY(place) ? 'pin' : 'apply', look, lights: true, press: READ_ONLY(place) ? 'pin' : 'onSaved', answers: true, ...(READ_ONLY(place) ? {} : { sentence: 'cites saved selection "coastal"' }) };
  }
  // a commit or a bookmark is a moment: a press moves there, and pointing lights the rows the selection in force at
  // that moment picks (a bookmark's, at the step it names), marked back by them. In a note whose other link is
  // broken, the session serves every ref its check, and a held one says what it cites
  return { tag: 'BUTTON', does: 'seek', look, lights: true, press: READ_ONLY(place) ? 'onGoToRef' : kind === 'commit' ? 'onSeek' : 'onBookmark', answers: true, ...(READ_ONLY(place) ? {} : { sentence: 'cites #s2' }) };
}

/** The library's stylesheet, from the studio (the suite's own folder) or from the repository's root. */
const CSS = readFileSync([path.resolve('..', 'ui/src/styles.css'), path.resolve('ui/src/styles.css')].find((f) => existsSync(f))!, 'utf8');
/** The stylesheet's declarations for one selector, as written. */
const rule = (selector: string): string => CSS.split('\n').find((line) => line.startsWith(`:where(.vzf) ${selector} {`)) ?? '';

const CASES = KINDS.flatMap((kind) => PLACES.map((place) => [kind, place] as const));

describe('linked words: every ref kind × every place × every interaction, against the oracle', () => {
  it.each(CASES)('%s in the %s', async (kind, place) => {
    const want = oracle(kind, place);
    const { hover, spies, container } = await stage(place);
    const el = elementOf(container, kind);
    if (want === null) {
      expect(el).toBeNull();
      return;
    }
    // the element and its look
    expect([el!.tagName, el!.getAttribute('data-vzf-link'), el!.classList.contains(want.look)]).toEqual([want.tag, want.does, true]);
    if (want.tag === 'BUTTON') {
      expect(want.look === 'vzf-phrase' ? rule('.vzf-phrase') : rule('.vzf-story-cite')).toMatch(want.look === 'vzf-phrase' ? /text-decoration: underline/ : /border: 1px solid/);
      // the keyboard reaches it, and the focus is drawn
      el!.focus();
      expect(document.activeElement).toBe(el);
      expect(CSS).toMatch(want.look === 'vzf-phrase' ? /button\.vzf-phrase:focus-visible \{[^}]*box-shadow: var\(--vzf-focus\)/ : el!.classList.contains('vzf-story-anchor') ? /\.vzf-story-anchor:focus-visible \{[^}]*box-shadow/ : /button\.vzf-story-cite-nowhere:focus-visible \{[^}]*box-shadow/);
      fireEvent.blur(el!);
    }
    // pointing (and focus) lights its rows, or nothing
    const rows = kind === 'broken' ? ROWS : ROWS_OF[kind];
    fireEvent.pointerEnter(el!, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(want.lights ? { table: 'd', ids: rows } : null);
    fireEvent.pointerLeave(el!, { pointerType: 'mouse' });
    fireEvent.focus(el!);
    expect(hover.get()).toEqual(want.lights ? { table: 'd', ids: rows } : null);
    fireEvent.blur(el!);
    expect(hover.get()).toBeNull();
    // the charts point back: one of its two rows, then both
    act(() => hover.set({ table: 'd', ids: [rows[0]!] }));
    expect(el!.getAttribute('data-hovered')).toBe(want.answers ? 'some' : null);
    act(() => hover.set({ table: 'd', ids: rows }));
    expect(el!.getAttribute('data-hovered')).toBe(want.answers ? 'all' : null);
    act(() => hover.set(null));
    // a press
    fireEvent.click(el!);
    const called = Object.entries(spies).filter(([, f]) => f.mock.calls.length > 0).map(([name]) => name);
    if (want.press === 'pin') expect([called, hover.pinned()?.rows]).toEqual([[], { table: 'd', ids: ROWS }]);
    else expect([called, hover.pinned()]).toEqual([want.press === 'nothing' ? [] : [want.press], null]);
    if (want.press === 'onSeek') expect(spies.onSeek).toHaveBeenCalledWith('s2');
    if (want.press === 'onBookmark') expect(spies.onBookmark).toHaveBeenCalledWith('b1');
    if (want.press === 'onSaved') expect(spies.onSaved).toHaveBeenCalledWith('p1');
    if (want.press === 'onGoToRef') expect(spies.onGoToRef).toHaveBeenCalledWith(STORY_REFS[kind], LANDED[kind as 'commit' | 'bookmark']);
    // the sentence drawn beside the words (a broken ref's why; a note's check), or none
    expect(el!.querySelector('.vzf-phrase-status:not(.vzf-sr-only)')?.textContent ?? null).toBe(want.sentence === undefined ? null : ` (${want.sentence})`);
  });
});

/** The attributes that make a citation what it is, wherever it is drawn: its element, its press and its target. */
const CONTRACT = ['type', 'data-vzf-link', 'data-vzf-seek', 'data-ref-commit', 'data-ref-bookmark', 'data-ref-saved', 'aria-pressed'] as const;
const contract = (el: HTMLElement) => [el.tagName, ...CONTRACT.map((a) => el.getAttribute(a))];

describe('one element, every place', () => {
  it.each(KINDS)('a %s ref is the same element with the same attributes in every place that draws it', async (kind) => {
    const drawn: { readonly place: Place; readonly contract: (string | null)[] }[] = [];
    for (const place of PLACES) {
      const el = elementOf((await stage(place)).container, kind);
      if (el !== null) drawn.push({ place, contract: contract(el) });
      cleanup();
    }
    expect(drawn.length).toBeGreaterThanOrEqual(3);
    // a saved selection's press differs by law (apply where a press may act, pin where the page is read only): the
    // element and its target do not; within each law every place is the same
    const groups = kind === 'saved' ? [drawn.filter((d) => !READ_ONLY(d.place)), drawn.filter((d) => READ_ONLY(d.place))] : [drawn];
    for (const group of groups) for (const d of group) expect(d.contract).toEqual(group[0]!.contract);
    if (kind === 'saved') expect(drawn.map((d) => d.contract.filter((_, i) => i !== 2 && i !== 7))).toEqual(drawn.map(() => drawn[0]!.contract.filter((_, i) => i !== 2 && i !== 7)));
  });
});

describe('a stale ref is drawn broken, with its sentence', () => {
  it.each([
    ['a note', 'note', 'cited bookmark "Gone", not held'],
    ['a reply added as a note', 'reply', 'cited bookmark "Gone", not held'],
    ['a story’s words', 'story', storyDroppedNote([STORY_REFS.broken])!],
    ['a note told in a story', 'storyNote', storyDroppedNote([STORY_REFS.broken])!],
  ] as const)('in %s: the words stay, the sentence is beside them, and nothing presses', async (_name, place, sentence) => {
    const { container, spies } = await stage(place);
    const el = elementOf(container, 'broken')!;
    expect([el.tagName, el.getAttribute('data-vzf-link'), el.textContent]).toEqual(['SPAN', 'broken', `the gone mark (${sentence})`]);
    expect(el.closest('button')).toBeNull();
    fireEvent.click(el);
    expect(Object.values(spies).every((f) => f.mock.calls.length === 0)).toBe(true);
  });
});

describe('a step, cited in a note and in a story strip on one page, lights the same rows, and each lights the other back', () => {
  /** A note and the strip on one page, one hover between them. */
  function Page({ hover, spies }: { readonly hover: DashboardHover; readonly spies: Spies }): JSX.Element {
    return (
      <>
        <div data-testid="note">
          <Place place="note" hover={hover} spies={spies} />
        </div>
        <div data-testid="strip">
          <Place place="strip" hover={hover} spies={spies} />
        </div>
      </>
    );
  }

  it.each(['commit', 'bookmark'] as const)('a %s', async (kind) => {
    const hover = createDashboardHover();
    const spies: Spies = { onSeek: vi.fn<Press>(), onBookmark: vi.fn<Press>(), onSaved: vi.fn<Press>(), onGoToRef: vi.fn<(ref: StoryRef, at: StoryRefAt) => void>() };
    const view = render(<Page hover={hover} spies={spies} />);
    await act(async () => {});
    const note = elementOf(view.getByTestId('note'), kind)!;
    const chip = elementOf(view.getByTestId('strip'), kind)!;
    expect([note.getAttribute('data-vzf-link'), chip.getAttribute('data-vzf-link')]).toEqual(['seek', 'seek']);
    // the note's phrase pointed at: the hover is its step's rows, and the strip's chip for the same step is marked all
    fireEvent.pointerEnter(note, { pointerType: 'mouse' });
    const fromNote = hover.get();
    expect(fromNote).toEqual({ table: 'd', ids: ROWS_OF[kind] });
    expect(chip.getAttribute('data-hovered')).toBe('all');
    fireEvent.pointerLeave(note, { pointerType: 'mouse' });
    // and the other way: the chip pointed at sets the same hover, and the note's phrase is marked all
    fireEvent.pointerEnter(chip, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(fromNote);
    expect(note.getAttribute('data-hovered')).toBe('all');
    fireEvent.pointerLeave(chip, { pointerType: 'mouse' });
    expect([hover.get(), note.getAttribute('data-hovered'), chip.getAttribute('data-hovered')]).toEqual([null, null, null]);
    // the saved selection's phrase, whose rows are others, is never marked by the step's rows
    fireEvent.pointerEnter(note, { pointerType: 'mouse' });
    expect(elementOf(view.getByTestId('strip'), 'saved')!.hasAttribute('data-hovered')).toBe(false);
  });
});
