import type { BookmarkView } from '../../adapter/types.js';
import { type StoryBookmark, type StoryOptions, STORY_SLOTS, type StoryNote } from './types.js';

export function sectionKey(index: number, bookmark: BookmarkView): string {
  return `bookmark-${index + 1}-${slugify(bookmark.label) || 'unnamed'}`;
}

/** One deck slide: the audit envelope, the host's figure with the bookmark's caption — everything the library writes escaped. */
export function slideHtml(bookmark: StoryBookmark, path: string | null, figure: StoryOptions['figure']): string {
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

export function slugify(text: string): string {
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
