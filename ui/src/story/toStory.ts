/**
 * THE STORY BRIDGE — one lineage of a session told as a storydeck post.
 *
 * A story is the bookmarks a person NAMED along one path, in the order the path
 * walked them (lineage order, never arrival order — a bookmark named on an
 * abandoned branch is elsewhere, not earlier). One bookmark = one section; the
 * commits since the previous bookmark = the steps of that section; the words of
 * a bookmark = the dashboard's own prose as it stood AT the bookmark (`describe`
 * with viewId `'dashboard'`, folded along the lineage). Read / Scroll /
 * Watch all come from this ONE export: storydeck's `assemblePost` takes it
 * as-is ({ meta, sections, bodyMd, deckSlides }).
 *
 * THE NOTES ARE TOLD TOO — they are the findings. Each note the lineage holds
 * at its tip (the library's fold, `../adapter/notebook.ts`) is told beside the
 * moment it describes: the LAST moment on the lineage its refs cite, else the
 * moment it was written. At a bookmark's moment it joins that bookmark's
 * section; anywhere else the notes at one moment make a section of their own
 * (`StoryBookmark.kind: 'notes'`), in lineage order. Its refs land by the same
 * rule as the dashboard's words, and its author travels with its words. With no
 * notes, the post is the bookmarks' alone, byte for byte.
 *
 * THE REFS TRAVEL WITH THE WORDS. A caption's `refs` — the spans that cite a
 * commit, a bookmark or a saved picture — ride the same `describe` record the
 * words do, so the fold carries them and every section says what the words it
 * shows point at, LANDED ON THE SPINE: a cited commit as the section and step
 * that tell it, a cited bookmark as its section. Landing is a projection, not a
 * second door — the session judged these refs when the words were described
 * (`src/prose/README.md`) and this re-judges nothing. What the story cannot
 * honour is carried as `dropped` with a reason rather than vanishing.
 *
 * The library renders nothing: the host brings `figure(bookmark)` — the HTML of
 * what the dashboard showed at that bookmark — and every slide carries an audit
 * envelope (`data-vzf-*`: the commit the bookmark names, the path, the data
 * versions it was true of) so a slide can always be traced back to the
 * position it shows. Everything the library writes is escaped — attributes
 * and text in the slides, and storydeck's own `<!--section:…-->` marker in
 * the Markdown body, so no caption can re-split the post; the figure is the
 * host's own markup, inserted verbatim (escape at the seam is the host's
 * duty for its own HTML). A ref is DATA and is never written into the body or
 * a slide, so no ref — label, span or id — can re-split or mark up anything.
 * Pure: the state in, a plain JSON-safe post out.
 */
import { BOOKMARK_VIEW_PREFIX, PROSE_VIEW_PREFIX } from 'vizfootprint/branches';
import { DASHBOARD_PROSE_ID, PROSE_SLOTS } from 'vizfootprint/prose';
import type { ProseSlot } from 'vizfootprint/prose';
import type { BookmarkView, CommitView, NoteWordsView, ProseRefView, SessionViewState } from '../adapter/types.js';
import { NOTE_LANE, NOTE_SLOTS, notesAt, type LineageNote } from '../adapter/notebook.js';
import { mapProseRefs } from '../adapter/proseRefs.js';
import { pathToRoot } from '../adapter/stepNav.js';
import { noteAuthorName, noteByline, sameAuthor, slotsByline, type NoteAuthor } from '../notes/byline.js';
import { bookmarkByRef, bookmarkTarget, orderedBookmarks } from '../history/presentBookmark.js';

/** The dashboard's words at one bookmark — the slots a `describe` on `'dashboard'` may set, as plain text. */
export type StoryWords = Readonly<Partial<Record<ProseSlot, string>>>;

/**
 * THE SLOTS A SECTION SHOWS, in the order it shows them — the one owner of that
 * fact: {@link sectionMd} prints these words, and the refs a section carries are
 * exactly theirs. A slot the story never prints has no span in anything a reader
 * sees, so its refs are not the story's to carry. Exported for a page that draws
 * a section's words itself (`storyBody`'s `drawn`): it draws these, in this order.
 */
export const STORY_SLOTS: readonly ProseSlot[] = ['caption', 'howToRead'];

/** One thing done between two bookmarks, as a sentence: the person's intent when the cause carried one, else what was done, in the ledger's words ("category = Formal"). */
export interface StoryStep {
  readonly commitId: string;
  readonly sentence: string;
  readonly actor: CommitView['actor'];
  readonly viewId: string;
}

/**
 * One beat on the spine, with everything a section needs: a named bookmark, or
 * (`kind: 'notes'`) a moment the notes told there made a beat of on their own.
 */
export interface StoryBookmark {
  /** 0-based position on the spine (root → tip), counting every beat. */
  readonly index: number;
  /** The section key AND the slide's join key — unique on the spine even when two bookmarks share a label (`bookmark-<n>-<slug>`, or `note-<n>-<slug>` for a notes' beat). */
  readonly key: string;
  /** The bookmark's label; for a notes' beat, their titles — when none has one, who wrote them (`A note by Sam`, `Notes by Sam and the analyst (model m-7)`). */
  readonly label: string;
  /** The bookmark commit (the act of naming), when the wire carried it; null for a notes' beat. */
  readonly commitId: string | null;
  /** The position the bookmark NAMES — the commit whose state the figure shows (every bookmark on the spine names one). */
  readonly at: string;
  /** The commits since the previous beat (or since the root), up to and including the named position; bookmark commits themselves are not steps. */
  readonly steps: readonly StoryStep[];
  /** The dashboard's own words as they stood at the bookmark. */
  readonly words: StoryWords;
  /** The data versions the named position was true of (table → version), when the tables declare sources. */
  readonly data?: Readonly<Record<string, string>>;
  /**
   * `'notes'` on a beat the notes made of their own: no bookmark names its
   * moment, so the notes told there are its reason to be on the spine (its
   * `label` is their titles, its `commitId` is null). Absent on a bookmark's beat.
   */
  readonly kind?: 'notes';
  /** The notes told at this beat, oldest first. Absent when none is. */
  readonly notes?: readonly StoryNote[];
}

/**
 * One note, told beside the moment it describes: its words as they stand at the
 * tip of the lineage told, who wrote them, and its refs landed on the spine by
 * the same rule the dashboard's words are (`StorySection.refs`, `dropped`).
 */
export interface StoryNote {
  readonly id: string;
  /** Its words: `title` and `caption`, as the record holds them. */
  readonly words: StoryWords;
  /** Who wrote the words (the caption's author, else the title's): a person, or the analyst with the model the record names. */
  readonly author: NoteAuthor;
  /** Who wrote the title, present only when it is not `author`: the byline then says each. */
  readonly titleAuthor?: NoteAuthor;
  /**
   * The authors in words — the line the body prints under the note: `noteByline(author)`, or, when the title has
   * another author, each said (`title by Ada; words by the analyst (model m-7)`).
   */
  readonly byline: string;
  /** The commit that wrote the words told. */
  readonly written: string;
  /** Its refs, landed on the spine; a span counts in `words[slot]`. Absent when none landed. */
  readonly refs?: readonly StoryRef[];
  /** Its refs this story could not honour, each with its reason. Absent when there are none. */
  readonly dropped?: readonly StoryDroppedRef[];
}

export interface StoryOptions {
  /** The named path whose lineage is the spine; default = the head's lineage (not the cursor's). An unknown name is refused (TypeError), never guessed at. */
  readonly path?: string;
  /** The figure of one bookmark: the host's HTML of what the dashboard showed at `bookmark.at` (inserted verbatim). Default: no figure. */
  readonly figure?: (bookmark: StoryBookmark) => string;
  /** The words a bookmark falls back to when no `describe` reached it on the lineage — the def's DECLARED dashboard prose, never the live words (those would misdate every earlier bookmark). Words only: the declaration stands at no commit, so it cites none. */
  readonly declared?: StoryWords;
  /** The post's title; default = the tip's dashboard title, else "Untitled story". */
  readonly title?: string;
  /** The post's slug; default = the title slugified. */
  readonly slug?: string;
  /** The post's date as storydeck prints it (`YYYY-MM-DD`; its PostView parses it) — the library keeps no clock, so the host passes it. */
  readonly date?: string;
  /** The byline storydeck's PostView prints. */
  readonly author?: string;
  /** The standfirst storydeck's PostView prints; default = the tip's dashboard caption. */
  readonly description?: string;
  /**
   * Tell the notes the lineage holds at its tip (default `true`). `false` tells
   * the bookmarks alone — for a host that publishes its notebook beside the
   * story, or keeps working notes it does not mean to publish.
   */
  readonly notes?: boolean;
}

/**
 * Where a ref lands on the story's spine — what a page seeks to when a reader
 * clicks the claim. Told in the post's own coordinates (a section key, a step
 * within it), never a raw cursor: the page has the post, not the session.
 */
export interface StoryRefAt {
  /** The section that tells it — a `StorySection.key`, the same key the slides join by. */
  readonly section: string;
  /** Which of that section's `steps` it is. Absent when the ref lands on the section itself: a bookmark, or the act of naming one. */
  readonly step?: number;
}

/** What every ref carries whether or not the story could honour it: the words it marks, and the one thing it names. */
interface StoryRefBase {
  /** The slot whose words the span counts in — `words[slot]` of the bookmark this section was built from. */
  readonly slot: ProseSlot;
  /** Character span `[start, end)` in those words, counted exactly as the writer wrote them (the story never re-judges it; the page draws what it can, as `<ProseText>` does). */
  readonly span: readonly [number, number];
  /** A commit by its id. */
  readonly commit?: string;
  /** A bookmark by its ID (`b1`, …), never its name. */
  readonly bookmark?: string;
  /** A saved picture by its ID (`p1`, …). */
  readonly saved?: string;
  /** The words the anchor shows — the name as it read when the link was made. */
  readonly label?: string;
}

/**
 * One ref of the words a section shows, landed on the spine. The page does the
 * drawing: it has the span, the words (`bookmarks[i].words[slot]`) and the
 * place to go.
 */
export interface StoryRef extends StoryRefBase {
  /**
   * Where it lands. Absent for a saved picture: a picture is dashboard-wide
   * LOGIC and stands at no moment on the spine, so the anchor names it and the
   * story sends a reader nowhere rather than somewhere arbitrary.
   */
  readonly at?: StoryRefAt;
}

/**
 * Why a ref could not be landed. The three are kept APART because they send a
 * reader to different places — the same restraint `CrossTierSlice.dropped`
 * keeps (`src/why/types.ts`).
 *
 * `off-path`: the session holds it, but not on the lineage this story tells —
 * another path (or, for a bookmark from a wire that predates bookmark ids, a
 * bookmark that names no position at all). A story tells ONE lineage; the fix
 * is to tell the other one.
 * `untold`: on this lineage, but past the last bookmark — no section of this
 * story reaches it. Name a bookmark there and it becomes a beat.
 * `not-held`: the session does not hold it at all — a forgotten bookmark, a
 * picture that is gone, an id from a log this post was not built from.
 */
export type StoryDroppedReason = 'off-path' | 'untold' | 'not-held';

/**
 * One ref the story could not honour, carried so a reader learns it was NAMED
 * rather than watching it vanish. It offers no repair and names no position —
 * this post declined to vouch for the citation, and a link would hand it back.
 */
export interface StoryDroppedRef extends StoryRefBase {
  readonly reason: StoryDroppedReason;
}

export interface StorySection {
  readonly key: string;
  /** storydeck's eyebrow above the heading: `Bookmark <n>`. */
  readonly label: string;
  /** The bookmark's label — the heading a reader scans by (the dashboard title heads the post, not every section). */
  readonly heading: string;
  /** The deck slides this section plays — by KEY, storydeck's join key (labels may repeat; keys never do). */
  readonly slides: readonly string[];
  /** The refs of the words this section shows, landed on the spine. Absent when the words cite nothing this story can honour. */
  readonly refs?: readonly StoryRef[];
  /** The refs of those same words that this story could not honour, each with its reason. Absent when there are none. */
  readonly dropped?: readonly StoryDroppedRef[];
}

export interface StorySlide {
  /** The join key (`bookmark.key`), not the human label — two bookmarks may share a label. */
  readonly label: string;
  readonly html: string;
}

export interface StoryMeta {
  readonly title: string;
  readonly slug: string;
  /** Absent when the host passed none — storydeck's PostView prints it, so pass one for a post that will be read there. */
  readonly date?: string;
  readonly author?: string;
  readonly description?: string;
  readonly source: 'vizfootprint';
  /** The named path told, or null for the head's lineage. */
  readonly path: string | null;
  /** The tip of the lineage told, or null when the session has no commits yet. */
  readonly tip: string | null;
  readonly bookmarkCount: number;
  /** How many notes the story tells. Absent when it tells none. */
  readonly noteCount?: number;
}

/** storydeck's `assemblePost` input, plus the structured bookmarks it was built from. */
export interface StoryPost {
  readonly meta: StoryMeta;
  readonly sections: readonly StorySection[];
  readonly bodyMd: string;
  readonly deckSlides: readonly StorySlide[];
  readonly bookmarks: readonly StoryBookmark[];
}

const DASHBOARD_PROSE_VIEW = `${PROSE_VIEW_PREFIX}${DASHBOARD_PROSE_ID}`;

/** The refs the fold carries per slot — the ones declared by the record that set those words. */
type SlotRefs = Readonly<Partial<Record<ProseSlot, readonly ProseRefView[]>>>;

/** The dashboard's prose at one position: the words, and the refs the records that set them carried. */
interface FoldedProse {
  readonly words: StoryWords;
  readonly refs: SlotRefs;
}

/** Everything a ref is landed against — the story's own spine, and what the session still holds. */
interface Spine {
  /** A commit id → the section (and step) that tells it: every commit of a section's stretch, the act of naming each bookmark and of writing each told note. The rest of the tail past the last beat is told by no section, so it is absent. */
  readonly spot: ReadonlyMap<string, StoryRefAt>;
  /** Every commit id on the lineage told, the tail past the last bookmark included. */
  readonly lineage: ReadonlySet<string>;
  /** Every commit id the session holds, on any path. */
  readonly held: ReadonlySet<string>;
  /** The session's bookmarks, for the one ref→record lookup (`bookmarkByRef`). */
  readonly bookmarks: readonly BookmarkView[];
  /** The bookmark records on this spine → the section key each became. */
  readonly section: ReadonlyMap<BookmarkView, string>;
  /** The ids of the saved pictures the session still holds. */
  readonly saved: ReadonlySet<string>;
}

export function toStory(state: SessionViewState, options: StoryOptions = {}): StoryPost {
  const tip = spineTip(state, options.path);
  const lineage = pathToRoot(state.commits, tip); // root-first
  const position = new Map(lineage.map((c, i) => [c.id, i] as const));
  const bookmarks = tip === null ? [] : orderedBookmarks(state.bookmarks, state.commits, tip);
  const told = options.notes === false ? [] : notesAt(state.commits, tip).flatMap(tellable);
  const beats = beatsOf(bookmarks, told, position, state.bookmarks);
  // naming a bookmark is told by its section and writing a note by the note, so neither is a step as well
  const noteLanes = new Set(told.map((n) => NOTE_LANE + n.id));
  const isStep = (c: CommitView): boolean => !c.viewId.startsWith(BOOKMARK_VIEW_PREFIX) && !noteLanes.has(c.viewId);
  const declared = options.declared ?? {};
  const drafts: StoryBookmark[] = [];
  const eyebrows: string[] = []; // parallel to drafts: storydeck's eyebrow above each section's heading
  const shown: SlotRefs[] = []; // parallel to drafts: the refs of the words each section shows
  const spot = new Map<string, StoryRefAt>();
  const section = new Map<BookmarkView, string>();
  let since = 0; // the first lineage index not yet told
  let prose: FoldedProse = { words: declared, refs: {} }; // the fold carried forward — a beat's prose is the prefix's, never re-walked
  let bookmarkNo = 0;
  let noteNo = 0;
  beats.forEach((beat, index) => {
    const end = beat.at + 1;
    const span = lineage.slice(since, end);
    prose = foldProse(prose, span, declared);
    const named = lineage[end - 1]!;
    const heading = beat.bookmark !== undefined ? beat.bookmark.label : notesHeading(beat.notes);
    const key = beat.bookmark !== undefined ? sectionKey(bookmarkNo, beat.bookmark) : `note-${noteNo + 1}-${slugify(heading) || 'untitled'}`;
    eyebrows.push(beat.bookmark !== undefined ? `Bookmark ${bookmarkNo + 1}` : beat.notes.length === 1 ? 'Note' : 'Notes');
    if (beat.bookmark !== undefined) bookmarkNo += 1;
    else noteNo += 1;
    const steps = span.filter(isStep).map((c) => ({ commitId: c.id, sentence: c.intent ?? c.label, actor: c.actor, viewId: c.viewId }));
    // every commit of the span lands in this section; the ones that are STEPS land on their beat
    for (const c of span) spot.set(c.id, { section: key });
    steps.forEach((s, step) => spot.set(s.commitId, { section: key, step }));
    if (beat.bookmark !== undefined) section.set(beat.bookmark, key);
    drafts.push({
      index,
      key,
      label: heading,
      commitId: beat.bookmark !== undefined ? beat.bookmark.commitId : null,
      at: named.id,
      steps,
      words: prose.words,
      ...(named.data !== undefined ? { data: named.data } : {}),
      ...(beat.bookmark === undefined ? { kind: 'notes' as const } : {}),
    });
    shown.push(prose.refs);
    since = end;
  });
  // The ACT of naming a bookmark belongs to the bookmark it named — a second pass, because the moment named
  // ENDS a section, so the naming commit itself falls in the NEXT section's stretch (or past the last bookmark
  // entirely) and would send a reader who clicked the name somewhere that has nothing to do with it.
  for (const [bookmark, key] of section) if (bookmark.commitId !== null) spot.set(bookmark.commitId, { section: key });
  // The ACT of writing a told note belongs to the note the same way, a correction of it too: the note is told at the
  // moment its words cite, which may be sections before the write, or the write may be past the last beat.
  const noteKey = new Map(beats.flatMap(({ notes }, i) => notes.map(({ id }) => [NOTE_LANE + id, drafts[i]!.key] as const)));
  for (const { id, viewId } of lineage) {
    const key = noteKey.get(viewId);
    if (key !== undefined) spot.set(id, { section: key });
  }
  const spine: Spine = { spot, lineage: new Set(position.keys()), held: new Set(state.commits.map((c) => c.id)), bookmarks: state.bookmarks, section, saved: new Set(state.saved.map((s) => s.id)) };
  // a beat's notes are landed once the whole spine is known: a note may cite a beat that comes after it in this loop's order
  const storyBookmarks = drafts.map((d, i) => (beats[i]!.notes.length === 0 ? d : { ...d, notes: beats[i]!.notes.map((n) => storyNote(n, spine)) }));
  const atTip = foldProse(prose, lineage.slice(since), declared).words;
  const title = options.title ?? atTip.title ?? 'Untitled story';
  const description = options.description ?? atTip.caption;
  const pathName = options.path ?? null;
  return {
    meta: {
      title,
      slug: options.slug ?? (slugify(title) || 'story'),
      ...(options.date !== undefined ? { date: options.date } : {}),
      ...(options.author !== undefined ? { author: options.author } : {}),
      ...(description !== undefined ? { description } : {}),
      source: 'vizfootprint',
      path: pathName,
      tip,
      bookmarkCount: bookmarks.length,
      ...(told.length > 0 ? { noteCount: told.length } : {}),
    },
    // storydeck prints `label` as an eyebrow above `heading` — the bookmark's name heads the section, its number is the eyebrow
    sections: storyBookmarks.map((b) => ({ key: b.key, label: eyebrows[b.index]!, heading: b.label, slides: [b.key], ...landAll(shown[b.index]!, STORY_SLOTS, spine) })),
    bodyMd: storyBody(storyBookmarks),
    deckSlides: storyBookmarks.map((b) => ({ label: b.key, html: slideHtml(b, pathName, options.figure) })),
    bookmarks: storyBookmarks,
  };
}

/** One moment on the spine that the story tells: a bookmark's (with the notes that joined it), or the notes' own. */
interface Beat {
  /** Its position on the lineage (root = 0). */
  readonly at: number;
  readonly bookmark?: BookmarkView;
  readonly notes: LineageNote[];
}

/**
 * THE BEATS, in lineage order. Every bookmark is a beat, as before. A note is
 * told where its links point, at the LAST of them on the lineage, because by
 * then the record holds everything its words rest on:
 *  - a cited bookmark told here is that bookmark's beat;
 *  - a cited commit that is the ACT of naming a bookmark told here belongs to
 *    that bookmark's beat, as its link does (`spot`);
 *  - any other cited commit on the lineage is its moment: the first bookmark's
 *    beat at that moment, else the notes' own beat there.
 * The last is the latest by position on the lineage, and at one position by the
 * order of the bookmarks there. A note that cites no moment on this lineage (no
 * ref, refs off it, or only saved selections, which stand at no moment) is told
 * at the moment it was last written. The notes at a moment no bookmark names
 * make one beat of their own.
 */
function beatsOf(bookmarks: readonly BookmarkView[], notes: readonly LineageNote[], position: ReadonlyMap<string, number>, held: readonly BookmarkView[]): readonly Beat[] {
  const beats: Beat[] = bookmarks.map((bookmark) => ({ at: position.get(bookmarkTarget(bookmark) as string)!, bookmark, notes: [] }));
  const ofBookmark = new Map(beats.map((beat) => [beat.bookmark!, beat] as const));
  const naming = new Map(beats.flatMap((beat) => (beat.bookmark!.commitId === null ? [] : [[beat.bookmark!.commitId, beat] as const])));
  /** Where a position is told: the first bookmark's beat there, else (undefined) a notes' own beat. */
  const at = (p: number): Beat | number => beats.find((b) => b.bookmark !== undefined && b.at === p) ?? p;
  /** A place's order: its position, then the bookmark's order there (a notes' own beat is alone at its position). */
  const rank = (place: Beat | number): readonly [number, number] => (typeof place === 'number' ? [place, -1] : [place.at, beats.indexOf(place)]);
  const later = (a: Beat | number, b: Beat | number): boolean => rank(a)[0] > rank(b)[0] || (rank(a)[0] === rank(b)[0] && rank(a)[1] > rank(b)[1]);
  for (const note of notes) {
    let place: Beat | number | undefined;
    for (const words of note.words) {
      for (const ref of words.refs ?? []) {
        const cited = placeOf(ref, { position, held, ofBookmark, naming, at });
        if (cited !== undefined && (place === undefined || later(cited, place))) place = cited;
      }
    }
    place ??= at(position.get(note.at)!);
    let beat = typeof place === 'number' ? beats.find((b) => b.bookmark === undefined && b.at === place) : place;
    if (beat === undefined) {
      beat = { at: place as number, notes: [] };
      beats.push(beat);
    }
    beat.notes.push(note);
  }
  return beats.sort((a, b) => a.at - b.at); // stable: bookmarks at one position keep their order, ahead of the notes' own beats
}

interface Places {
  readonly position: ReadonlyMap<string, number>;
  readonly held: readonly BookmarkView[];
  readonly ofBookmark: ReadonlyMap<BookmarkView, Beat>;
  readonly naming: ReadonlyMap<string, Beat>;
  readonly at: (p: number) => Beat | number;
}

/** Where ONE ref points on the spine: a bookmark's beat, a position, or nowhere on this lineage. */
function placeOf(ref: ProseRefView, places: Places): Beat | number | undefined {
  if (ref.commit !== undefined) {
    const named = places.naming.get(ref.commit); // the act of naming a bookmark belongs to that bookmark's beat
    if (named !== undefined) return named;
    const p = places.position.get(ref.commit);
    return p === undefined ? undefined : places.at(p);
  }
  if (ref.bookmark === undefined) return undefined; // a saved picture stands at no moment
  const found = bookmarkByRef(places.held, ref.bookmark); // the ONE ref→record lookup, as `land` uses
  return found === undefined ? undefined : places.ofBookmark.get(found);
}

/**
 * A notes' beat's heading: their titles; when none has one, who wrote them, from
 * the record's author (`A note by Sam`, `Notes by Sam and the analyst (model m-7)`).
 */
function notesHeading(notes: readonly LineageNote[]): string {
  const titles = notes.flatMap((n) => n.words.filter((w) => w.slot === 'title').map((w) => w.text));
  if (titles.length > 0) return titles.join(' · ');
  const authors = notes.map(authorOf);
  if (authors.length === 1) return `A note by ${noteAuthorName(authors[0]!)}`;
  // a person who gave no name is not known to be one person, nor two: several such notes are counted by nobody
  const nameless = (a: NoteAuthor): boolean => a.kind === 'human' && a.by === undefined;
  const unnamed = authors.filter(nameless).length > 1;
  const names = [...new Set(authors.filter((a) => !(unnamed && nameless(a))).map(noteAuthorName))];
  if (names.length === 0) return 'Notes whose authors gave no name';
  const by = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
  return unnamed ? `Notes by ${by}, and others whose authors gave no name` : `Notes by ${by}`;
}

/** A note as the story can tell it: a blank title is no title, and a note with no words left is not told. */
function tellable(note: LineageNote): LineageNote[] {
  const words = note.words.filter((w) => !(w.slot === 'title' && w.text.trim() === ''));
  return words.length === 0 ? [] : [words.length === note.words.length ? note : { ...note, words }];
}

/** One note as the story tells it: its words, its author in words, and its refs landed on the spine by the one rule. */
function storyNote(note: LineageNote, spine: Spine): StoryNote {
  const words: Partial<Record<ProseSlot, string>> = {};
  const refs: Partial<Record<ProseSlot, readonly ProseRefView[]>> = {};
  for (const w of note.words) {
    words[w.slot] = w.text;
    if (w.refs !== undefined) refs[w.slot] = w.refs;
  }
  const author = authorOf(note);
  // a title someone else wrote is credited to them: each slot's author said, never the words' author for both
  const title = note.words.find((w) => w.slot === 'title');
  const titleAuthor = title === undefined || words.caption === undefined ? undefined : authorFields(title.author);
  const split = titleAuthor !== undefined && !sameAuthor(titleAuthor, author);
  return {
    id: note.id,
    words,
    author,
    ...(split ? { titleAuthor } : {}),
    byline: split ? slotsByline(titleAuthor, author) : noteByline(author),
    written: note.at,
    ...landAll(refs, NOTE_SLOTS, spine),
  };
}

/** Who wrote a note: the caption's author, else the first slot's — the record's own fields, nothing added. */
function authorOf(note: LineageNote): NoteAuthor {
  return authorFields((note.words.find((w) => w.slot === 'caption') ?? note.words[0]!).author);
}

/** The author fields a byline reads, nothing added. */
function authorFields(by: NoteWordsView['author']): NoteAuthor {
  return { kind: by.kind, ...(by.by !== undefined ? { by: by.by } : {}), ...(by.model !== undefined ? { model: by.model } : {}) };
}

/** The tip of the lineage told: a named path's, else the head's. */
function spineTip(state: SessionViewState, path: string | undefined): string | null {
  if (path === undefined) return state.head;
  const all = [...state.paths.list, ...state.paths.archivedList];
  const named = all.find((p) => p.name === path);
  if (named === undefined) throw new TypeError(`toStory: no path named "${path}" — the paths are ${all.map((p) => `"${p.name}"`).join(', ') || 'none'}`);
  return named.tip;
}

/**
 * The dashboard's prose after folding a span of `describe` commits on the
 * dashboard subject onto `before`: last wins per slot, null = back to the
 * declared words. The refs move with the words they belong to — a record that
 * sets words sets its refs too (none, when it declared none), and a fold back to
 * the declaration carries none at all, because the declaration stands at no
 * commit and so cites nothing.
 */
function foldProse(before: FoldedProse, span: readonly CommitView[], declared: StoryWords): FoldedProse {
  const words: Partial<Record<ProseSlot, string>> = { ...before.words };
  const refs: Partial<Record<ProseSlot, readonly ProseRefView[]>> = { ...before.refs };
  for (const c of span) {
    if (c.viewId !== DASHBOARD_PROSE_VIEW || !(PROSE_SLOTS as readonly string[]).includes(c.field)) continue; // a proposal-lane field is not a slot
    const slot = c.field as ProseSlot;
    const text = typeof c.value === 'object' && c.value !== null && typeof (c.value as { text?: unknown }).text === 'string' ? (c.value as { text: string }).text : undefined;
    if (c.value === null) {
      if (declared[slot] !== undefined) words[slot] = declared[slot];
      else delete words[slot];
      delete refs[slot];
    } else if (text !== undefined) {
      words[slot] = text;
      const carried = mapProseRefs((c.value as { refs?: unknown }).refs);
      if (carried.length > 0) refs[slot] = carried;
      else delete refs[slot];
    }
  }
  return { words, refs };
}

/** What a ref landed on: a place on the spine (absent for a saved picture, which stands at none), or the reason it could not be landed. */
type Landing = { readonly at?: StoryRefAt } | { readonly reason: StoryDroppedReason };

/**
 * Land ONE ref on the spine. A projection, never a second door: the session
 * judged this ref against the branch the words were written on when they were
 * described, and nothing here re-validates it — this only asks where, in a post
 * that tells one lineage, the thing it names now stands.
 */
function land(ref: ProseRefView, spine: Spine): Landing {
  if (ref.commit !== undefined) {
    const at = spine.spot.get(ref.commit);
    if (at !== undefined) return { at };
    if (spine.lineage.has(ref.commit)) return { reason: 'untold' }; // on the spine, past the last bookmark
    return { reason: spine.held.has(ref.commit) ? 'off-path' : 'not-held' };
  }
  if (ref.bookmark !== undefined) {
    const found = bookmarkByRef(spine.bookmarks, ref.bookmark); // the ONE ref→record lookup (id first, then label)
    if (found === undefined) return { reason: 'not-held' };
    const key = spine.section.get(found);
    return key === undefined ? { reason: 'off-path' } : { at: { section: key } };
  }
  // a saved picture — a ref carries exactly one target, so this one names a picture.
  // It is dashboard-wide LOGIC and stands at no moment on the spine: carried without a position, or dropped once it is gone.
  return spine.saved.has(ref.saved as string) ? {} : { reason: 'not-held' };
}

/** The refs of the words shown in `slots` (a section's, or a note's), landed: the ones the story can honour, and the ones it names as dropped. Both absent when empty. */
function landAll(carried: SlotRefs, slots: readonly ProseSlot[], spine: Spine): { readonly refs?: readonly StoryRef[]; readonly dropped?: readonly StoryDroppedRef[] } {
  const refs: StoryRef[] = [];
  const dropped: StoryDroppedRef[] = [];
  for (const slot of slots) {
    for (const ref of carried[slot] ?? []) {
      const landing = land(ref, spine);
      if ('reason' in landing) dropped.push({ slot, ...ref, reason: landing.reason });
      else refs.push({ slot, ...ref, ...landing });
    }
  }
  return { ...(refs.length > 0 ? { refs } : {}), ...(dropped.length > 0 ? { dropped } : {}) };
}

function sectionKey(index: number, bookmark: BookmarkView): string {
  return `bookmark-${index + 1}-${slugify(bookmark.label) || 'unnamed'}`;
}

/** One deck slide: the audit envelope, the host's figure with the bookmark's caption — everything the library writes escaped. */
function slideHtml(bookmark: StoryBookmark, path: string | null, figure: StoryOptions['figure']): string {
  const attrs = [
    ...(bookmark.kind === undefined ? [`data-vzf-bookmark="${bookmark.index}"`] : []),
    `data-vzf-commit="${escapeHtml(bookmark.at)}"`,
    ...(bookmark.commitId !== null ? [`data-vzf-bookmark-commit="${escapeHtml(bookmark.commitId)}"`] : []),
    ...(path !== null ? [`data-vzf-path="${escapeHtml(path)}"`] : []),
    ...(bookmark.data !== undefined ? [`data-vzf-data="${escapeHtml(JSON.stringify(bookmark.data))}"`] : []),
    ...(bookmark.notes !== undefined ? [`data-vzf-notes="${escapeHtml(bookmark.notes.map((n) => n.id).join(' '))}"`] : []),
  ];
  const caption = bookmark.words.caption ?? bookmark.label;
  return `<section class="vzf-slide" ${attrs.join(' ')}>\n<figure class="vzf-figure">${figure?.(bookmark) ?? ''}<figcaption class="vzf-caption">${escapeHtml(caption)}</figcaption></figure>\n</section>`;
}

/**
 * THE POST'S BODY — every section's Markdown, in spine order: `toStory`'s
 * `bodyMd` is `storyBody(post.bookmarks)`, and this is the one place its shape
 * is written.
 *
 * `drawn` names the sections (by key) whose WORDS a page draws itself — a scroll
 * lens that draws a section's cited phrases as controls, from
 * `bookmarks[i].words` and the section's refs, rather than as Markdown text. Their
 * words are left out here, so they are never printed twice; their steps stay.
 * `notesDrawn` does the same for the NOTES a section tells: a page that draws
 * them itself (each note's phrases as controls, from `bookmarks[i].notes[j].words`
 * and that note's refs, whose spans count in its own words) has them left out.
 *
 * ```ts
 * storyBody(post.bookmarks) === post.bodyMd;                          // true
 * storyBody(post.bookmarks, new Set([post.sections[0].key]));         // the first section's steps and notes, without its words
 * storyBody(post.bookmarks, new Set(), new Set([post.sections[0].key])); // the first section's words and steps, without its notes
 * ```
 */
export function storyBody(bookmarks: readonly StoryBookmark[], drawn: ReadonlySet<string> = new Set(), notesDrawn: ReadonlySet<string> = new Set()): string {
  return bookmarks.map((b, i) => sectionMd(b, !drawn.has(b.key), !notesDrawn.has(b.key), bookmarks[i - 1])).join('\n');
}

/**
 * One section's Markdown: the words it shows (unless a page draws them), then the steps since the previous beat, then
 * the notes told there (unless a page draws them), each as a quote with its byline — under storydeck's
 * `<!--section:key-->` marker, which no words may forge.
 */
function sectionMd(bookmark: StoryBookmark, withWords: boolean, withNotes: boolean, previous: StoryBookmark | undefined): string {
  const lines = [`<!--section:${bookmark.key}-->`];
  for (const slot of withWords ? STORY_SLOTS : []) {
    const words = bookmark.words[slot];
    if (words !== undefined) lines.push(noMarkers(words), '');
  }
  if (bookmark.steps.length > 0) {
    lines.push(bookmark.index === 0 ? 'How we got here:' : previous?.kind === 'notes' ? 'Since the previous note:' : 'Since the previous bookmark:', '');
    for (const s of bookmark.steps) lines.push(`- ${noMarkers(s.sentence)}${s.actor === 'user' ? '' : ` (${noMarkers(s.actor)})`}`);
    lines.push('');
  }
  for (const note of withNotes ? (bookmark.notes ?? []) : []) lines.push(...noteMd(note), '');
  return lines.join('\n');
}

/**
 * One note as a Markdown quote: its title in bold, its words (Markdown, as a caption's are), and its byline — every
 * line quoted, so nothing in it leaves the quote. A line ends wherever the renderer ends one: CommonMark's line
 * endings are LF, CR and CRLF (markdown-it's `normalize`), so a lone CR is a line break here too.
 */
function noteMd(note: StoryNote): string[] {
  const body: string[] = [];
  if (note.words.title !== undefined) body.push(`**${note.words.title}**`, '');
  if (note.words.caption !== undefined) body.push(note.words.caption, '');
  body.push(`— ${note.byline}`);
  return body
    .join('\n')
    .split(LINE_ENDING)
    .map((line) => (line.length === 0 ? '>' : `> ${noMarkers(line)}`));
}

/** Every line ending CommonMark accepts (markdown-it normalizes exactly these to LF before it parses). */
const LINE_ENDING = /\r\n?|\n/;

/** storydeck splits the body on `<!--section:key-->` BEFORE rendering — words that carry the opener are kept as words. */
function noMarkers(text: string): string {
  return text.replace(/<!--/g, '<\\!--');
}

function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // the accents NFKD split off
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
}
