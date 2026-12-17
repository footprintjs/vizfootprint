# story — the figures are live because they are replayed

`toStory` tells one lineage of a session as a StoryDeck post, and its figures are HTML strings: a
picture of what the dashboard showed. This mounts the dashboard itself in their place. One session,
the host's real charts bound to it, and the reader's scroll moving the session from beat to beat.

```tsx
import { StoryStage } from 'vizfootprint-studio/story';
import { toStory } from 'vizfootprint-ui/story';
import 'storydeck/storydeck.css';

const post = toStory(state, { declared, author: 'the desk', date: today });

<StoryStage post={post} session={view}>
  <MyDashboard />        {/* the same charts, bound to the same session */}
</StoryStage>
```

Import Studio’s story entry in strict NodeNext or bundler projects. The stage reads the initial
snapshot on the server and seeks only after mounting. A direct import from `storydeck` also
loads its own declaration files, which require bundler resolution. See the
[Studio installation table](../../README.md#the-doors) for the peer matching your engine.

## Where StoryDeck and vizfootprint meet — here, and only here

The component library (`vizfootprint-ui`) imports nothing from StoryDeck, and StoryDeck imports
nothing from vizfootprint (`ui/src/storydeckBoundary.test.ts` fails the build if the first ever
changes). They meet in this folder, through StoryDeck's framework-neutral **`StoryFigure`**:

```ts
interface StoryFigure {
  mount(el: HTMLElement): void;                         // draw into this element
  seek(beat: StoryFigureBeat): Promise<string | void>;  // move there; a string is a refusal sentence
  dispose(): void;
}
// StoryFigureBeat = { key, index, sectionKey, step }
```

| file | its one job |
|---|---|
| `sessionAsStoryFigure.ts` | a session as a `StoryFigure` — the stage's clock (replay, jump, citation moves). No React, no StoryDeck |
| `StoryStage.tsx` | the join: StoryDeck's lens + that figure + the charts and the strip, drawn once into the figure's element (a portal, so they keep the host's context) |
| `StoryWords.tsx` | a beat's words in the flow, drawn by the stage when they cite anything: each cited phrase the control its ref is (`CitedWords`, the one way the stage draws cited words) |
| `StoryNotes.tsx` | the notes told at a beat, drawn by the stage when any of them cites anything: each note a quote, its cited phrases drawn by `CitedWords` |
| `cite.tsx` | the strip's numbered citation (`StoryCite`) and the words a citation says; both it and the beat's words draw through the library's one citation element (`vizfootprint-ui` · `CitedLink`, the same one a note's phrase is), so a kind change at one place keeps the element and its focus |
| `StoryPage.tsx` | the one-file page: the stage and the cockpit over one session, with a door between |

```ts
const figure = sessionAsStoryFigure(view, (el) => drawCharts(el), { post, firstBeats, dwellMs: 420 });
await figure.seek({ key: 'bookmark-2-the-spike-0', index: 1, sectionKey: 'bookmark-2-the-spike', step: 0 });
// → undefined when the session moved; 'no commit "17" to seek to' when it refused, and nothing moved
```

A BEAT's answer is the lens's to print (the seek resolves to it). A citation clicked inside the
figure is the figure's own move, so its answer is drawn in the figure's strip (`now().said`).

## Why a transition needs no animation

A beat is a position on the spine. Moving forward one beat seeks through each of that bookmark's
commits **in order**, holding each for a short dwell, so the reader watches the acts land one at a
time: the brush appears, the filter narrows, the encoding changes. Those are the acts that
happened. There is nothing to tween, because the transition *is* the record — and the only thing
that could be tweened (a chart morphing between two states) would be a picture of something nobody
did.

Backwards, or a jump of more than one, is a single seek. A story runs one way; replaying it
backwards would be a story nobody told, and a reader who dragged the scrollbar wants the
destination, not four hundred milliseconds of it per beat.

## The session judges; the stage carries the answer

A post is plain data and can outlive the session it was told from: a replayed log, a reset desk, a
story saved last week. So a beat can name a position this session cannot reach — and when it does,
the reader sees a **refusal, in the session's own sentence, under the figure**, with nothing moved.

The stage does not check that beforehand, and the difference matters. `seek` judges before it moves
and moves nothing when it refuses (`src/session/README.md`, law 1); the adapter carries that answer
out (`SessionView.seek` returns the shared `{ ok } | { ok, sentence }` shape over both sources). A
check performed *here* would be a second implementation of a rule the library already owns, and the
two would drift — which is exactly the scar `ui/src/adapter/README.md`'s law 3 was written on. So
the only judgement here is the one the session made, printed as it was said.

Two sentences are still the stage's own, and both are facts about the **post** rather than the
session: a beat naming a section this story does not tell, and a citation landing in a part of the
story that is not here. Neither is a question the session could answer.

The one thing the stage reads off the snapshot is the **plan** for a replay: a waypoint the session
no longer holds is left out rather than asked for. That is planning, not judging — it produces no
sentence and refuses nothing, and the destination is always the last hop and always the session's
to answer for.

### Why the port is not `SessionLike`

```ts
interface StoryStageSession {
  getState(): { readonly commits: readonly { readonly id: string }[] };
  seek(commitId: string): Promise<DescribeOutcome> | DescribeOutcome;
}
```

Two doors, because the stage drives exactly two. It is deliberately not `SessionLike` and not an
`InteractionSession`: the stage's first real host has neither. Its session lives in a *server*, and
the cockpit holds a **polled** `SessionView`. A `SessionView` satisfies this port by construction
over either source — in-process or polled — and that is the whole argument for its shape: the
adapter has already done the normalizing, so the stage never learns which source it has, and a port
that demanded a live session would have shut out the one consumer that exists.

## Read-only, and why the guard lives here

A reader browsing a story must not author it. Every pointer and activation event on the charts is
swallowed in the **capture phase** — before the chart under it sees one — so a brush cannot start
and a click cannot land. The pinning test drives a real brush and asserts the commit log did not
grow.

**The cockpit's present mode does not give this**, and the guard must not be "simplified" away in
favour of it: present mode is `pointer-events: none` in a stylesheet plus a click/keydown pause, and
a pointer-driven brush can outrun both (a host stylesheet can also override the first). This
guarantee is in the code, which is the only place it can be one.

Hover is left alone on purpose: this library does not record transient state, so a crosshair costs
the trace nothing (`../../contract/README.md`, law 2).

So is a press on a control the library marks as a **disclosure** (`data-vzf-disclosure`): a chart's
warning badge (`warningPlacement: 'badge'`) only shows or hides words the page already holds, so it
records nothing. The guard lets its click, Enter and Space through, and the badge opens on the stage.
What passes is what a control does, as the library marks it, never a class name; every other press
is still swallowed (the integration test opens the badge and asserts the log did not grow).

## The beat's words

The words of a beat are in the flow, beside the pinned charts, and they are where a reader meets a
citation first. The post prints them as Markdown (`bodyMd`), and Markdown text cannot carry a hover
or a seek. So for a section whose words cite anything (a ref it landed, or one it dropped), the stage
takes the words out of the Markdown it hands the lens (`storyBody(post.bookmarks, drawn)`, the body's
one shape) and draws them itself (`StoryWords`), from `bookmarks[i].words` in `STORY_SLOTS` order,
where every span counts. The steps under the words stay Markdown, and a section whose words cite
nothing is printed exactly as before.

Each cited phrase is the control its ref is, the same as in the strip (`cite.tsx`):

- a phrase citing a **saved selection**, linked (`linking`), is a toggle button: pointing at it or
  focusing it lights the rows the selection holds on every chart drawn under the dashboard's hover; a
  press pins them; the charts pointing at any of its rows mark it, solid for all and dashed for some.
  Its tooltip, and its `aria-description`, say what each view draws of its rows — the rows the live
  filter removed included — and how many of them are pointed at. Not linked, or refused, it is words
  with a tooltip saying why;
- a phrase citing a **commit or a bookmark** the story landed is a click-to-seek button
  (`data-vzf-seek`): it moves the stage to that moment and takes the narrative with it; linked, pointing
  at it or focusing it lights the rows the selection in force at that step picked (`rowsAt`, as the rows
  stood at that step), and the charts pointing at any of them mark it. A step with nothing selected lights
  nothing and its tooltip says so. The press stays a seek: it never pins;
- a phrase whose ref the story **dropped** is a broken link: the author's words with the `storyDroppedNote` sentence drawn beside them (`data-vzf-link="broken"`), never a control.

Every one of them is the library's one citation element (`CitedLink`, `ui/src/linkedPhrases/README.md`, "One element for every cited phrase"), the same element and attributes a note's phrase has; `linkedWords.places.test.tsx` drives each ref kind through each place and each interaction against an oracle written from these laws.

The words are one text, so one hover voice, apart from the strip's. `**bold**` and `` `code` `` keep
their marks, cut as `ProseText` cuts them (`marksBetween`). The words are drawn into an element the
section's body carries ahead of its steps (`data-vzf="story-words"`), through a portal, so they keep
the host's context.

## The notes told at a beat

A note's cited phrases are links too, drawn the same way as the beat's words (`CitedWords`, so the
same `CitedLink` and the same behaviour): pointing at a saved selection's phrase lights its rows and
the charts mark it back; a press pins them; a phrase citing a moment the story landed moves the
stage there; a dropped one is a broken link with its reason. When any note of a section cites
anything, the stage takes that section's notes out of the Markdown
(`storyBody(post.bookmarks, drawn, notesDrawn)`) and draws them all, in order, into an element after
the steps (`data-vzf="story-notes"`). Each note is one `blockquote` (`data-vzf="story-note"`,
`data-note`): its title in bold, its words, and `— <byline>`. A note's refs count in its OWN words
(`StoryNote.refs`, by slot). Every word is React text, and the section marker exists only in the
Markdown, so nothing in a note can leave its quote or forge a section. The notes at one beat are one
text, so one hover voice; its moment is its section being the active beat. A section whose notes
cite nothing is printed as Markdown, as before. `StoryPage` links the saved selections the notes cite
as well as the words'.

**A pin is released when its section stops being the active beat.** Until then it stays until it is
pressed again or Escape; scrolling within the same section's beat keeps it, and scrolling to another
section's beat lets it go — the strip's pins and the words' pins alike. "Let go" belongs to the
text whose own moment ENDS: a section's words pass `active` (their section is the active beat), and
when it turns false they let the pin go and forget the pointer and focus their phrases held
(`HoverVoice · forget`) — a mouse click leaves focus on the phrase, and that focus must not light its
rows again on every later beat. The words of the beat being entered forget nothing, so a Tab onto
its phrase, or a pointer resting on one, is lit when its rows arrive. The strip is one text for the
stage's life, showing one section after another, so each citation is keyed as a phrase OF ITS
SECTION (`<section>:<n>`): a new active section draws new phrases, the old ones are no longer drawn,
and the undraw rule lets the pin and the held focus go while the button element (and the focus on
it) stays.

**Every cursor move reads a saved phrase's rows again.** While the session answers (a moment), the
phrase stays the same button: `aria-disabled`, lighting nothing, its tooltip and `aria-description`
saying its rows are being read. So focus never drops to the page and a Tab walk keeps its place. A pin
on it is taken off the charts for that moment rather than showing the rows of the moment the reader
left as current, and `aria-pressed` stays true; the new rows are pinned when they arrive. A phrase
still focused or pointed at when its rows arrive is lit with them (a Tab onto the next beat's phrase,
which moves the beat, lights that phrase's rows once they are read).

**A page whose session reads no saved rows** (no `savedRows`, or no source handed to
`usePhraseLinking`) links by click only: a saved phrase, in the words and in the strip, is words
with its tooltip, never a toggle waiting for rows.

## The citation strip

Under the charts goes a strip of the beat's citations — never the sentence they came from. The
scroll lens's own logic is that the prose lives in the flow and the figure stays pinned, so the
sentence belongs in the flow, once; what belongs under the figure is what that sentence **rests
on**. Each citation is numbered, named by the words the library already names it by (`refName` —
the writer's own label, else the id), and is an anchor: clicking it moves the session to the moment
cited and scrolls the narrative to the beat that tells it, so the words and the figure never
disagree about where the reader is.

A citation the story landed nowhere keeps its name and gets **no anchor** — that is a saved picture,
dashboard-wide logic standing at no moment on the spine, so there is nowhere honest to send anyone.
And what the story could not honour at all joins the same strip as one quiet line
(`storyDroppedNote`, on `vizfootprint-ui/story`), naming what was cited and stopping: no link, no
repair, because this post declined to vouch for that citation and a link would hand it back.

**A citation of a saved selection is linked to the charts, when the page links it** (`linking`, `vizfootprint-ui` · `usePhraseLinking`). It still sends nobody anywhere — a press is not a seek, because a picture stands at no moment — but once linked it is a TOGGLE BUTTON (WAI-ARIA button pattern, `aria-pressed`): pointing at it or focusing it lights the rows the picture holds on the stage's charts, through the same dashboard hover the charts are drawn under; and the charts pointing at any of those rows mark it, solid for all and dashed for some, with the words in its `aria-description`, which reads its visible tooltip first, so the title is never hidden. A PRESS PINS the lighting (`LinkedPhrase.pin`): a tap on touch, where hover cannot happen, or Enter / Space on the keyboard keeps the rows lit, beneath any hover: a chart mark entered over a pin shows its own rows while it lasts, and when it ends the pinned rows return. Pressing again, Escape, another section becoming the active beat, a seek (the citation no longer drawn) or the page unmounting lets go, and `aria-pressed` is read from the dashboard's pin, so it never says pressed with nothing lit. A touch tap never hovers. A citation whose rows the session refused lights nothing, so it stays the name, no button, its tooltip adding the session's sentence. Hover and a pin are not gestures the read-only guard swallows: they record nothing. A citation of a COMMIT or a BOOKMARK in the strip is linked the same way, but its press stays the seek it was: pointing at it lights the rows the selection in force at that step picks (`rowsAt`; a bookmark is read at its commit), and a step with nothing selected says so in its description. `StoryPage` holds the page's one hover, hands it to both lenses on `StoryLens.hover` (with `savedRows`, and `rowsAt` with the session's bookmarks, when its session reads them) and links the strip and the beat's words.

A beat that cites nothing shows nothing under the figure. The strip is the honesty made visible —
what these words rest on, and what they could not — and where there is none to show, it is empty.

## Worked example — five beats, one live desk

```ts
// three bookmarks along the head's lineage; the second one's stretch is three acts
post.bookmarks[1];
// { index: 1, key: 'bookmark-2-the-spike', at: '17',
//   steps: [{ commitId: '15', sentence: 'pick Pertussis' },
//           { commitId: '16', sentence: 'brush weeks 10–20' },
//           { commitId: '17', sentence: 'colour by region' }], … }

replayPath(post.bookmarks[1]);   // ['15', '16', '17']  — the transition, which is the record
```

Scrolling from beat 1 to beat 2 seeks `15`, waits, seeks `16`, waits, seeks `17`. Scrolling back to
beat 1 seeks its position once. Under the charts the reader sees `this beat cites: 1 Oklahoma
2 the spike week`; clicking the first seeks the commit that claim rests on and scrolls the narrative
to the beat that tells it, and that beat's own arrival does not re-seek on top of it (the citation
already settled it).

## The door on a beat

`beatDoor` is the host's own way OUT of the story at the beat the reader is standing on — the
single-file page (`StoryPage`; its payload and boot are `vizfootprint-ui/story/page`'s, see
`ui/src/story/page/README.md`) draws **explore from here** with it, and
forks a path of the reader's own at that moment.

It sits in the strip, beside the citations, and **outside the read-only guard**. The two are not in
tension: the guard swallows gestures on the CHARTS, because a brush there would author the story a
reader came to read. A door is not a gesture on the charts — it is the reader saying they would like
to stop reading, and where that leads is the host's to decide. A beat whose bookmark this story does
not carry gets no door rather than a broken one, the same restraint the strip already keeps for a
citation that landed nowhere.

## Not here, on purpose

No story editing, no bookmark authoring, and no charts. The stage draws the strip and the refusal;
the charts are the host's, through the renderer contract it already uses, because a component
library that guessed what a dashboard looks like would be guessing about the one thing the host
actually knows. And no Read or Watch lens: StoryDeck owns those, and they show the post's HTML
figures — the snapshot of the same beats.

## Read saved findings inline

Pass `inline` to load the [linked report reader](../report/README.md) on
demand. Each saved note in the story becomes a paragraph with its cited
charts. The original `figure` callback stays idle in this mode. The Explore
lens remains available. Omitting `inline` keeps the scrolling player.

```tsx
import { StoryPage } from 'vizfootprint-studio/story';

const page = <StoryPage open={open} figure={figure} explore={explore}
  inline={{ charts, access, signal: stop.signal, columns: 3 }} />;
```

Use `recordNoteCitations: true` when authoring the points and notes. Bind
the grant to the session returned by `open`. See the [report guide](../report/README.md)
for the chart registry, layout, repeated views and unverified evidence.
