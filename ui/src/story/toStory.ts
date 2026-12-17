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
import type { SessionViewState, CommitView, BookmarkView } from '../adapter/types.js';
import { type StoryOptions, type StoryPost, type StoryBookmark, type StoryRefAt, STORY_SLOTS } from './toStory/types.js';
import { spineTip, tellable, type SlotRefs, type FoldedProse, foldProse, type Spine, storyNote } from './toStory/spine.js';
import { pathToRoot } from '../adapter/stepNav.js';
import { orderedBookmarks } from '../history/presentBookmark.js';
import { notesAt, NOTE_LANE } from '../adapter/notebook.js';
import { beatsOf, notesHeading } from './toStory/beats.js';
import { BOOKMARK_VIEW_PREFIX } from 'vizfootprint/branches';
import { sectionKey, slugify, storyBody, slideHtml } from './toStory/markup.js';
import { landAll } from './toStory/references.js';
export {
  type StoryWords, STORY_SLOTS, type StoryStep, type StoryBookmark, type StoryNote,
  type StoryOptions, type StoryRefAt, type StoryRef, type StoryDroppedReason,
  type StoryDroppedRef, type StorySection, type StorySlide, type StoryMeta, type StoryPost,
} from './toStory/types.js';
export { storyBody } from './toStory/markup.js';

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
