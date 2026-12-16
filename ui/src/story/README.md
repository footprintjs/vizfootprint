# story — the story bridge

The sixth layer: a session's named bookmarks and its notes, told as a [storydeck](https://github.com/footprintjs/storydeck) post. One function, pure:

```ts
import { toStory } from 'vizfootprint-ui/story';

const post = toStory(state, {
  figure: (bookmark) => svgOfWhatTheDashboardShowedAt(bookmark.at), // the host's own markup
  declared: { title: 'Weekly desk', caption: 'Reported cases by state.' }, // the def's DECLARED dashboard prose
  date: '2026-09-02', author: 'the desk', // what storydeck's PostView prints
});
// post = { meta, sections, bodyMd, deckSlides, bookmarks } — storydeck's assemblePost takes the first four as-is
```

## The laws

- **The spine is one lineage.** The head's (not the cursor's), or a named path's (`path`); an unknown name is a `TypeError`, never a guess. Bookmarks are ordered along it (root → tip) — a bookmark named on an abandoned branch is elsewhere, not earlier. No commits yet ⇒ an empty story with `meta.tip === null`.
- **One beat = one section, joined by key.** A beat is a bookmark, or a moment the notes made a beat of on their own (below). A section's `key` is unique on the spine (`bookmark-<n>-<slug>`) and is also the slide's join key (`deckSlides[].label`), because bookmark labels may repeat and storydeck joins slides by label. The section's `heading` is the bookmark's label and its `label` (storydeck's eyebrow) is `Bookmark <n>`; the dashboard title heads the post.
- **The steps are the commits since the previous beat** up to and including the position the bookmark names, as sentences (the person's intent when the cause carried one, else what was done in the ledger's words, `category = Formal`). Naming a bookmark is told by its section, and writing a note this story tells by the note, so neither is a step as well.
- **The words of a bookmark are the dashboard's own, at the bookmark.** `describe` with viewId `'dashboard'` folds along the lineage (last wins per slot; `null` = back to `declared`). Pass the def's DECLARED words as `declared`, never the live ones — the live words would misdate every earlier bookmark. The `caption` is the figure's caption and the body's first paragraph; `howToRead` follows it; the words at the tip give `meta.title` and `meta.description`.
- **The library renders nothing.** `figure(bookmark)` is the host's HTML, inserted verbatim; everything the library writes is escaped — attributes and text in the slides, and storydeck's `<!--section:key-->` marker in the body (a caption or an intent that carries `<!--` is kept as words, so no one can re-split the post).
- **Every slide carries its audit envelope.** `data-vzf-bookmark` (index), `data-vzf-commit` (the position named), `data-vzf-bookmark-commit` (the act of naming), `data-vzf-path`, `data-vzf-data` (the data versions the position was true of) — a slide can always be traced to what it shows. The slide holds only the figure and its caption: storydeck renders slides into a fixed, `aria-hidden` canvas, so the words a reader needs live in the body.
- **Captions are Markdown in the Read lens.** storydeck renders the body as Markdown, so a caption's emphasis is kept; only the section marker is neutralised.
- **The refs travel with the words.** A slot's `refs` — the spans that cite a commit, a bookmark or a saved picture — ride the same `describe` record its words do, so the fold carries them and every section says what the words it shows point at. A section carries the refs of the slots it PRINTS (`caption`, `howToRead`); a span counts characters in `bookmarks[i].words[slot]`, exactly as the writer wrote them, and the page does the drawing. **Landing is a projection, not a second door** — the session judged each ref at the describe door (`src/prose/README.md`), and this re-judges nothing, not even a span: it only asks where, in a post that tells one lineage, the thing named now stands. A cited commit lands on the section and the step that tell it (a bookmark commit lands on its section, with no step; the writing of a note the story tells lands on the section that tells the note, with no step either, wherever on the path it was written); a cited bookmark lands on its section; a saved picture lands nowhere at all — a picture is dashboard-wide logic and stands at no moment on the spine, so it is carried with no position rather than sent somewhere arbitrary. The declaration's fallback words carry no refs: a declaration stands at no commit, so it cites none.
- **A ref the story cannot honour is `dropped`, with a reason — never silently omitted.** `off-path`: the session holds it, but not on the lineage this story tells. `untold`: on this lineage, but past the last bookmark — no section reaches it. `not-held`: the session does not hold it at all (a forgotten bookmark, a picture that is gone). Three, kept apart, because they send a reader to different places — the restraint `CrossTierSlice.dropped` keeps. The row names what was cited and stops: no repair is offered and no position is given, because this post declined to vouch for that citation and a link would hand it back.
- **A ref cannot re-split the post.** Refs are DATA — nothing of a ref is ever written into `bodyMd` or a slide, so no label, span or id can forge a section marker or inject markup. The words go on being escaped exactly as before.
- **The notes are told beside the moment they describe.** Every note the lineage holds at its tip — its words as they stand there, read by the library's own fold (`../adapter/notebook.ts`, the same reader as `state.notebook`) — is told once. It is told where its links point, at the LAST of them on the lineage, because by then the record holds everything its words rest on: a cited bookmark told here is that bookmark's beat; a cited commit that is the act of naming a bookmark told here belongs to that bookmark's beat, as its link does; any other cited commit is its moment. The last is the latest by position, and at one position by the order of the bookmarks there. A note that cites no moment on this lineage (no ref, refs off it, or only saved selections, which stand at no moment) is told at the moment it was last written, a slot taken away included. A note taken away before the tip is not told; a blank title is no title, and a note whose only words are a blank title is not told.
- **A note at a bookmark's moment joins that bookmark's beat; anywhere else the notes make a beat of their own.** When two bookmarks name the same moment, a note joins the first, unless its links point at the other. The notes at any other moment share one beat, in lineage order beside the bookmarks: its `StoryBookmark` carries `kind: 'notes'`, `commitId: null`, and their titles as its `label` — when none has one, who wrote them, from the record's author (`A note by Sam`, `A note by the analyst (model m-7)`, `Notes by Sam and the library`; authors who gave no name are counted by nobody: `Notes whose authors gave no name`, `Notes by Sam, and others whose authors gave no name`); its section is `note-<n>-<slug>`, its eyebrow `Note` (or `Notes`). A beat's notes are on `StoryBookmark.notes`, oldest first. Notes alone make a story; `meta.bookmarkCount` stays the count of bookmarks, and `meta.noteCount` counts the notes told (absent when none is).
- **A note carries its refs, landed by the same rule.** `StoryNote.refs` and `dropped` are landed exactly as a section's are (above, below): the same projection, the same three reasons, spans counted in `note.words[slot]`. A section's `refs` stay the dashboard's words' own.
- **Who wrote a note travels with its words.** `StoryNote.author` is the record's author (a person, or the analyst and the model the record names) and `byline` is it in words (`noteByline`, `../notes/byline.ts`, the words `NoteCell` tags a note with): `by Ada`, `by the analyst, model m-7`, `the analyst's words, edited by Ada, model m-7`. When the title and the words have different authors, `titleAuthor` is the title's and the byline says each (`title by Ada; words by the analyst (model m-7)`). `written` is the last commit that wrote one of the note's slots.
- **The body quotes each note under its beat's steps.** Its title in bold, its words (Markdown, as a caption's are) and its byline, every line quoted — a line ends at LF, CR or CRLF, every ending CommonMark accepts — so nothing in a note leaves its quote or forges a section marker (`noteQuote.property.test.ts` in the studio renders it through storydeck's own markdown-it). `storyBody(post.bookmarks, drawn)` keeps the notes for a drawn section too: they are not the section's words. A page that draws a section's notes itself (each note's cited phrases as controls) names it in the third argument, `storyBody(post.bookmarks, drawn, notesDrawn)`, and that section's notes are left out. The slide stays the figure and its caption; a slide that tells notes names them in `data-vzf-notes`, and a notes' beat's slide carries no `data-vzf-bookmark`.
- **A host can turn the notes off, and most should not.** `notes: false` tells the bookmarks alone, byte for byte the post 5.5.0 made of the same log. That is for a host that publishes its notebook beside the story, or keeps working notes it does not mean to publish; the notes are the findings, so the default tells them. A story with no notes is byte for byte the 5.5.0 post (`toStory.withoutNotes.test.ts`).
- **The post is plain data.** JSON-safe, no live references; `bookmarks` keeps the structured form the sections were built from; `meta.bookmarkCount` is the count (storydeck spreads `meta` onto the post, so it never shadows `bookmarks`).

### A caption that cites, worked through

```ts
// the dashboard's caption at bookmark 2, described at commit 7:
//   "Oklahoma leads, as it did in the spike week."
//                  ^^^^ cites commit 4        ^^^^^^^^^^ cites bookmark b1
const post = toStory(state);

post.sections[1];
// {
//   key: 'bookmark-2-formal', label: 'Bookmark 2', heading: 'Formal', slides: ['bookmark-2-formal'],
//   refs: [
//     { slot: 'caption', span: [0, 8], commit: '4', label: 'Oklahoma',
//       at: { section: 'bookmark-2-formal', step: 1 } },   // ← the beat that made it true
//     { slot: 'caption', span: [24, 38], bookmark: 'b1', label: 'the spike week',
//       at: { section: 'bookmark-1-start' } },             // ← that bookmark's own section
//   ],
// }

// the same caption written on a branch this story does not tell:
post.sections[1].dropped;
// [{ slot: 'caption', span: [0, 8], commit: 'x9', label: 'Oklahoma', reason: 'off-path' }]

// the span counts in the words the section shows — the page draws from these two together
post.bookmarks[1].words.caption; // 'Oklahoma leads, as it did in the spike week.'
```

`storyDroppedNote(section.dropped)` is the one quiet line that says it, and it ships here, beside the rows it reads — see `droppedNote.ts`. It was written in a consumer first; the second surface that needed it is what turned a helper into a door.

## Not here, on purpose

No story-editing UI, no auto-segmentation, and no rendering — this module is pure data, and it stays that way so a host can export a post anywhere without paying for a renderer. The studio's stage draws a note's cited phrases as links (`studio/src/story/StoryNotes.tsx`); this module only hands it the note's words and refs.

The rendering is the app's, not this library's: `vizfootprint-studio/story` (`studio/src/story/README.md`) mounts this post as StoryDeck's SCROLL lens over the live session — the two meet there, through StoryDeck's framework-neutral `StoryFigure`, and this library imports no StoryDeck (`../storydeckBoundary.test.ts`). The beat coordinates that lens runs on are here, as data (`spine.ts`: `firstBeatIndexes`, `landRef`, `replayPath`, `refusalOf`, …). The stage shows the post with the real charts in place of the HTML figures and the reader's scroll moving the session from beat to beat. It is where the ref-drawing lives too: the post says where every citation lands, and the page draws it — in the words themselves, each cited phrase a control, and again as a strip under the figure. A page that draws a section's words itself takes them out of the Markdown it hands the lens with `storyBody(post.bookmarks, drawn)` (the body's one shape: `bodyMd` is `storyBody(post.bookmarks)`), and draws the slots `STORY_SLOTS` names, in that order, from `bookmarks[i].words`, where every span counts. Such a page draws each citation with `CitedLink` and asks `litRefs(section.refs, linking)` which of them cite the rows the charts point at now (`../linkedPhrases/README.md`).

And the whole thing as one file has a door of its own again. [`page/`](./page/README.md) — `vizfootprint-ui/story/page` — is a BUILD: a host bundles its definition with the engine, the charts and the stage, and the log, the bookmarks, the pictures and the data ride in a script block the page reads on load. It opens from `file://` with no server, and every beat carries a door that forks a path of the reader's own so their acts never land on the author's.
