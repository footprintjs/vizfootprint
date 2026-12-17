import type { ProseSlot } from 'vizfootprint/prose';
import type { CommitView } from '../../adapter/types.js';
import type { NoteAuthor } from '../../notes/byline.js';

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
