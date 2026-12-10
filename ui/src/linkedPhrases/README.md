# linkedPhrases — words linked to the charts, both ways

Pointing at a phrase lights the marks it is about on every chart, and pointing at marks marks the phrases about them. This is the linked text of Barry and Card's *Visualizing MBTA Data* (2014), the hover-linked text of Idyll and Distill articles, and Vega-Lite's `point` selection on `pointerover` linking views, applied to the words a note or a story already carries. It adds no capture: the links are the refs the record already holds, and the hover is the one the charts already speak (`../charts/hover`).

| file | owns |
|---|---|
| `dashboardHover.ts` | the dashboard's ONE hover: the rows every view is drawn under, ON A NAMED TABLE (`TableHover`, from `../charts/hover`), one transient hover per actor over a pin, and the one door to set them (`createDashboardHover`, `useDashboardHover`) |
| `viewTable.ts` | the table a view or a layer draws, so its port reads the hover there (`viewTableOf`) |
| `savedRows.ts` | the rows each cited saved selection holds, asked of the session (`useSavedRows`, `usePhraseLinking`) and when to ask again (`savedRowsWhen`) |
| `momentRows.ts` | the rows the selection in force at a cited commit or bookmark picks, asked of the session when a phrase first asks (`useMomentRows`) |
| `phraseRows.ts` | what one phrase lights and what it says (`phraseRows`, `drawnWords`, `filteredWords`, `pointedWords`) |
| `useLinkedPhrases.ts` | one text's hover voice, look and words (`useLinkedPhrases`) |
| `attention.ts` | the hover as an agent port reads it: the reader of `VizToolsOptions.attention` (`attentionOf`) |
| `litRefs.ts` | the charts → words direction as one read: which refs of some words cite what is lit now (`litRefs`) |
| `citedLinkProps.ts` | a citation's ONE element: its tag, its attributes and its press, by what it does (`citedLink`, `citedLinkTag`) |
| `CitedLink.tsx` | that element drawn around a place's words, with its sentence (`CitedLink`) |

## Where the hover is held

Before this folder no first-party host held a hover across a dashboard: each chart took a port (`hoverPort`) from whoever drew it, and nothing shared one, so a chart's hover reached no other view. A host now makes one `DashboardHover` per dashboard and hands it to every chart, each on ITS table (`hoverPortOn(useDashboardHover(hover), table, hover.set)`, or `renderHoverOn(hover.get(), table)` into `RenderState.hover` and `RenderState.hoverPartly` through the renderer contract), to the sheet (`hover`, read on its `table`) and to every text. The studio's desk holds one and puts it on its projection (`desk.hover`, `desk.setHover`, `desk.hoverPortOf(viewId)`); a story page holds one for both of its lenses, its beat words and its strip. There is no second hover state.

**One transient hover per actor.** A person points with the pointer or the keyboard, and an agent's look can light rows on the same store (`vizfootprint-ui/pointer` · `OnScreenOptions.hover`). They are two voices, so `set(next, actor?)` takes the actor in the session's own words (`vizfootprint/cause` · `Actor`; absent is `'user'`, and so is a second argument that is not an actor's name) and each actor holds its own transient hover. An actor's `set(null)` ends only its own: the agent clearing its lit rows never wipes the hover of a person whose pointer still rests on a mark. What every view is drawn under (`get()`) is the transient hover set last that still stands, else another that still stands, else the pinned rows. `of(actor)` reads one actor's own hover whoever is drawn on top: the user's is their transient hover, else the pin (a pin is a person's press); an agent's is the rows it lit, never the pin. The same rows set again by one actor is no change: no listener is told and that hover does not go on top, so a pointer moving inside one mark does not cover an agent's lit rows. With one voice the store reads and tells as it did when it held one transient hover (`dashboardHover.actors.test.ts` runs both side by side).

**The hover names its table.** A row id names a row only within its table: two tables keyed `1..N` share every id and none of the rows, so a hover of bare ids would light loan 2 for book 2. The hover is `{ table, ids, related? }`, and a view reads only the ids on its own table. `related` is the same rows on another table, and only the session fills it, from a relation it holds (`savedRows` · `related`); a chart's own hover names its own table alone, so it lights nothing on another table.

## The laws

- **What a phrase lights.** A phrase citing a SAVED SELECTION lights the rows the selection holds: the session's read `savedRows(id)` (`src/session/savedRows.ts`), every condition ANDed over the default table, by the ids a window names rows by — on that table, and on each other table ONE relation the session holds carries them to (declared, or minted by an aggregate), by that table's own ids. A phrase citing a COMMIT lights the rows the selection IN FORCE AT THAT STEP picks: the session's read `rowsAt(commitId)` (`src/session/momentRows.ts`), the same read as `savedRows` over the conditions the record folds to at that commit, so the same tables, relations, per-view words and refusals. A BOOKMARK names a commit, so its phrase lights the rows of its commit. The record holds what was selected at each step and which data it stood on (the data version, and a growing source's extent), not the rows themselves, so the rows are read again AS THEY STOOD AT THAT COMMIT, by the session's one rule for reading a position again: a row a growing source received after the step is never lit as one of its rows, and a table whose data was replaced since the step lights nothing and says `pointing lights nothing: the rows of "…" were replaced since this step, so the rows it picked are not known` (a table refreshed while they were read is refused `version-moved`, as for a saved selection). Each view's words say what it draws now of those rows. A step with nothing selected lights nothing and says `pointing lights nothing: no selection was in force at this step`; a commit the session does not hold says `no commit "…" is held`. A commit on another path is read: what was selected there is in the record as surely as on this path, and the phrase still seeks it. Only the LIGHTING changed: the press is still a seek (a button marked `data-vzf-seek`, its tooltip naming the commit), pointing never records anything, and a commit a claim judges off-branch is still drawn broken and lights nothing. A DROPPED ref (the record says the selection is not held) stays plain words with its sentence, as before, and lights nothing.
- **Never fewer rows, silently — and said per view.** The hover holds every row the selection holds, even the rows the live selections removed: each chart draws what it draws. What each view draws of them is SAID, in the phrase's description, from that view's OWN window (`savedRows` · `views`): crossfilter leaves a view's own clause off, so the view a selection was made on still draws rows a single global count would have called filtered out. `lit on 2 of 3 views; on "loans by month" 3 of 5 rows are filtered out`; views that say the same thing are named together (`on "scatter", "line" and "bars" all 3 rows are filtered out`); a view left dark says WHY, per view: `not lit on "loans": no relation to "books"`, `…: more than one relation to "books", so its rows are ambiguous`, `…: its table "acts" is not a table at this moment`, `…: no row of "loans" is joined to them`; a row that stands for more rows than the selection holds (an aggregate's group of which it holds some) is counted by the hover owner's partial rule, drawn `some` and said `on "by shelf" 1 of 2 rows is only partly in it`; `it holds no rows`; a window that could not judge says `read over today's rows of "books": <why>`. Nothing is said when every view draws every row. A read the session refused (a selection it no longer holds, a step with nothing selected, a walk, more than `SAVED_ROWS_LIMIT` rows) lights nothing and says `pointing lights nothing: <the session's sentence>`.
- **Marked by the one rule.** A phrase is marked when the hover holds any of its rows ON THE HOVER'S TABLE (its own rows, or the rows a relation carried there), by `markHover` (rows counted once per row, string ids, SameValueZero, so `1` is never `'1'`): `data-hovered="all"` only when every row is pointed at, else `some`. The look is the charts' outline, solid for all and dashed for some, and the words say it: `2 of 4 rows of this phrase are pointed at`, `all 4 rows of this phrase are pointed at`, `its one row is pointed at`.
- **One voice per text.** A text is one voice (`useHoverVoice`), exactly as a chart is: its phrases are its marks. The pointer entering a phrase, or keyboard focus landing on it (the WAI-ARIA rule: what the pointer reveals, focus reveals), sets the hover; leaving or blurring says what still has the pointer or focus in that text, else `null`; a phrase that stops being drawn, or a text that unmounts, takes back the hover it left standing.
- **Touch.** A touch pointer sets nothing, and nor does the focus its tap lands (the hover owner's rule): on a touch screen the tap is the click, so a tap on a phrase seeks or applies, once, and never also hovers.
- **A press pins, where the press does nothing else.** `LinkedPhrase.pin` is a toggle button's half (WAI-ARIA button pattern, `aria-pressed`) for a phrase whose press has no other meaning — a story's cited selection. Hover cannot happen on touch, and a keyboard user may want the lighting to stay while they look: pressing (a tap, a click, Enter or Space on the native button) PINS the phrase's rows on the dashboard's hover. The pin and the transient hover have ONE owner (`DashboardHover`: `pin`/`pinned` under `set`/`get`): a chart's or a phrase's hover shows over the pin while it lasts, and when it ends the pinned rows return. Only the pinning text lets it go: pressing again, Escape on it, the phrase no longer drawn (a seek), or the text unmounting; one whose rows change keeps the new rows lit. `aria-pressed` is read from the dashboard's pin, so it is true exactly while this phrase's rows are pinned — another text pinning turns it false. A host whose texts stand for a moment (a story's section while it is the active beat) passes `useLinkedPhrases(linking, { active })`: when `active` goes from true to false, the text's moment has ended and it lets its pin go. Becoming active, or staying so, does nothing; absent, the text is always active. A host whose one text shows one moment after another (the story strip) can instead key each phrase by its moment, so the old moment's phrases are no longer drawn: the undraw rule then lets go. A note's phrase already presses to apply, so `PhraseLink` takes no pin.
- **A phrase whose rows are read again stays drawn.** `useSavedRows` drops its answers when its `when` changes (the cursor moved), so for a moment the rows are not known. The phrase then answers `reading`: handlers that keep the pointer and focus it holds while saying nothing (`HoverVoice · pending`), so a phrase still focused or pointed at when its rows arrive is lit with them; no look, a pin whose press does nothing, and `aria-pressed` still true when the phrase holds this text's pin. A host keeps the same element mounted (focus does not drop), says so in words, and marks it `aria-disabled`. Within one moment the held focus or pointer is kept for the rows; when the text's moment ends (`active` true → false), the text lets its pin go and its voice forgets the pointer and focus it holds (`HoverVoice · forget`), so a phrase that kept focus after its moment ended (a mouse click leaves focus on it) is not lit again when later rows arrive; only a fresh pointer or focus lights it. The text whose moment begins forgets nothing: a focus a Tab put on its phrase, or a pointer resting on one, is lit when its rows arrive. The forget takes back a hover only while it is still the text's own (the dashboard's hover is what the text said): a chart that took the hover since keeps it. Its other take-backs (a leave, a blur, an undrawn phrase, an unmount) say `null` as every voice does, so a text lit by focus whose hover a chart replaced clears the chart's hover when that focus leaves — the hover owner's rule for any two voices, not a text's own. The rows of the moment left are never shown as current: a pin on the phrase is taken off the charts for the read and pinned again with the new rows when they arrive, unless another text pinned meanwhile. `PhraseLink` draws exactly what it drew before (`reading` adds no attribute).
- **A page that reads no rows says so.** `usePhraseLinking` with no source hands `rowsOf: undefined`: nothing is read, so a saved phrase is never `reading`; `useLinkedPhrases` answers `undefined` for it and it is the words it always was. `rowsOf` is the one owner of that fact: a function reads (and answers `undefined` only while a read is pending), absent reads nothing. `momentRowsOf` is the same for commit and bookmark phrases: present only when the source has `rowsAt`, so a source with `savedRows` alone (a polled source, an older host) leaves step phrases the seek links they were. A bookmark is read only when the source also lists its bookmarks (`bookmarks()`); one with `rowsAt` and no list says `this page reads no bookmarks, …`.
- **A moment is read once, not per pointer move.** A step phrase's rows are asked the first time a drawn phrase asks for them, once per commit, and kept until the host's `when` changes (the same `when` as the saved rows: the per-view words read the windows at the cursor, which move with it and with the live selections). Pointing reads the kept answer. Which commit a bookmark names is looked up again on every ask, from the source's list: a bookmark made, restored or forgotten moves no `when`.
- **Hover is never recorded.** No commit, no act, no cursor move: the hover reaches the charts and the words and nothing else.

## One element for every cited phrase

A citation is drawn in four places: a note, a reply added as a note (`NoteCell` → `ProseText` → `PhraseLink`), a story's beat words (`StoryWords`) and its citation strip (`StoryCite`). Each place hands its own look (its classes) and words; `citedLink` decides the rest, so the places cannot drift. What a citation does is one word, `data-vzf-link`, that a stylesheet, a test and a host read:

| `data-vzf-link` | cites | element | a press | pointing |
|---|---|---|---|---|
| `seek` | a commit or a bookmark | `<button>`, `data-vzf-seek` | moves the dashboard to the moment | lights the rows the selection in force at that moment picks, when linked; a step with none lights nothing and says so |
| `apply` | a saved selection, where a press may act (a note) | `<button>` | applies the selection | lights its rows, when linked |
| `pin` | a saved selection, where the page is read only (a story) | toggle `<button>`, `aria-pressed` | keeps its rows lit; again or Escape lets go | lights its rows |
| `broken` | a target the session no longer holds, or a commit on another path | `<span>`, the sentence beside the words | none | nothing |
| `words` | a saved selection on a page that links nothing | `<span>`, a tooltip | none | nothing |

Every control is a native `<button>` (WAI-ARIA: a button is reached by Tab and pressed by Enter or Space), with a visible focus. A phrase is underlined and a strip citation is a bordered chip, so the look is never colour alone. Each names its target as `data-ref-commit`, `data-ref-bookmark` or `data-ref-saved`. One component draws every kind, so a citation whose kind changes in place (the strip at the next beat) stays the same element and keeps its focus.

**A broken link is never a silent dead button.** In a note, a view's caption or the dashboard's own words, the session serves a check on every ref of a record that names something it no longer holds (`../../../src/session/claims/README.md`): `not-held`, a bookmark, a saved selection or a commit let go. The phrase is then its words and the sentence, `cited bookmark "Gone", not held`, and once one ref of the record is broken its held neighbours say what they cite (`cites #s12`). A COMMIT `off-branch` (served only in a record with a claim) is broken the same way, `cites #s5, on another path`. A BOOKMARK on another path is not broken: a bookmark is a named position on any path, so it stays a live seek, and pressing it moves to that path; the sentence beside it says so, `bookmark "Later" is on another path`. A bookmark or saved selection is named in these sentences by the name the session holds for it now (`ProseRefView.named`, joined from the same read), else the name its ref carried, else its kind beside its id (`bookmark b9`), never the bare id. In a story, a ref the post dropped is drawn the same way, with `storyDroppedNote`'s sentence.

**A press that cannot move says why.** `ProseText` reads what the host's door answers. `{ ok: false, sentence }` (what `view.seek` and `view.applySaved` answer on a refusal) is shown beside the words as the session said it, until the next press. A door that throws or rejects is shown as `the press failed`, no more, and the error is reported the platform's way (`reportError`, else `console.error`), never swallowed. The refusal region (`role="status"`) is drawn, empty, whenever the text has a ref, so a screen reader announces the words put in it. The story stage prints its own refusals under the figure.

## Which refs cite what is lit now

The built-in texts draw the reverse direction as `data-hovered`. A host that draws its own words (a page built from `toStory`'s data, a reply panel, an export) asks the same question as data:

```ts
import { litRefs } from 'vizfootprint-ui';

const lit = litRefs(section.refs ?? [], linking); // `linking` from `usePhraseLinking`, or { hover: hover.get(), rowsOf }
// pointing at a bar that holds 2 of the 4 rows of "coastal" → [{ ref, index: 0, lit: 'some', hovered: 2, rows: 4 }]
```

It reads the dashboard's hover (the transient hover, else the pin) and the rows each cited saved selection holds, or the selection in force at each cited commit or bookmark picks (`momentRowsOf`), by the rule a drawn phrase is marked with (`phraseRows.ts` · `phraseMark`). Nothing is read from the screen. A ref whose rows are not read yet, or were refused, is not lit.

## The hover, read by an agent

A host whose agent shares the screen can let it read what the person points at now. `attentionOf(hover)` turns the dashboard's hover into the reader the agent port asks at each `viz.whats_here` (`VizToolsOptions.attention`, `src/agent/attention/README.md`):

```ts
import { vizAsTools } from 'vizfootprint/agent';
import { attentionOf, createDashboardHover } from 'vizfootprint-ui';

const hover = createDashboardHover(); // the one the charts and the texts already share
const port = vizAsTools(session, { attention: attentionOf(hover) });
// pointing at a bar that holds 3 books: (await port.call('viz.whats_here')).attention
// → { hover: { table: 'books', rows: 3, ids: ['b2', 'b5', 'b9'], more: 0 } }; pointing at nothing → { hover: null }
```

- **What it reads.** The person's own hover (`DashboardHover · of('user')`): the mark or phrase under the person's pointer or keyboard focus, else the rows a press pinned (the pin is how a person points on touch, where no hover exists). Nothing hovered and nothing pinned answers `hover: null`.
- **Which rows.** Every row the hover touches on its own table (`ids`), with those of them hovered only in part named in `partly` (a row that stands for more than the mark covers). The agent's part counts them all under `rows` and says how many are in part, so a mark whose rows are all hovered in part reads as rows under the pointer, never as none. The rows a relation carries to other tables (`related`) are not answered: the agent's part names one table.
- **It only reads.** The store is asked at each call of the reader. Nothing is set, pinned, kept or recorded, and no listener is told.
- **The other direction is not this.** `attentionOf` is the person's pointer read by the agent; `viz.hover` and `OnScreenOptions.hover` (`vizfootprint-ui/pointer`) are the agent pointing and the host lighting what it points at.
- **The agent's own look is never handed back as the person's.** `onScreen` calls the host's `hover` with the actor, `hover(state, 'agent')`. A host that passes the store's `set` itself (`onScreen(port, { hover: hover.set, … })`) is right with no change: the lit rows are the agent's hover, the views are drawn under them while they last, `attentionOf` keeps answering the person's own hover, and when the look ends the person's hover shows again. A host that wraps `set` must pass the actor on, `(state, actor) => hover.set(state, actor)`: a wrapper that drops it lights the rows in the person's voice, and the agent then reads its own look as the person's pointer.

## The accessible pattern

The words go in the phrase's `aria-description` (WAI-ARIA 1.3; `aria-details` would point at a separate element, and there is none worth a reader's detour). A screen reader reads the description when the reader reaches the phrase, after its name. Nothing is announced on a pointer move, there is no live region, and focus never moves: a description that changed while the reader was elsewhere is read when they arrive. A phrase with nothing to say has no description at all.

## Example

```tsx
import { NoteCell, createDashboardHover, hoverPortOn, savedRowsWhen, useDashboardHover, usePhraseLinking, VizBar } from 'vizfootprint-ui';

const hover = createDashboardHover(); // one per dashboard

function Dashboard({ session, state, note, bars }) {
  const keys = useDashboardHover(hover);
  const cited = note.prose.flatMap((p) => (p.refs ?? []).flatMap((r) => (r.saved ? [r.saved] : [])));
  const linking = usePhraseLinking(hover, session, cited, savedRowsWhen(state)); // an in-process session is the source
  return (
    <>
      <VizBar field="region" data={bars} hover={hoverPortOn(keys, 'books', hover.set)} /> {/* the bars draw table `books` */}
      <NoteCell note={note} world={world} linkables={linkables} onDescribe={describe} linking={linking} />
    </>
  );
}
// pointing at "@[coastal]" in the note: the bars holding coastal rows wear the outline, solid or dashed;
// pointing at a bar: "coastal" wears it too, described "2 of 4 rows of this phrase are pointed at"
```

## Known limits

- The store knows whose hover it holds only by what each `set` says. A caller that sets an agent's rows without naming the actor speaks as the person (see "The hover, read by an agent").
- The rows are read from an in-process session (`InteractionSession · savedRows`, `rowsAt`). A polled source has no endpoint for them yet, so a host on one passes no source and its words link by click only.
- A saved selection, or the selection in force at a step, on a layer that reads another table, or holding a walk, lights nothing and says so; a saved walk is asked again only when applied, a step's walk never on a pointer move.
- A step's rows are read again from the data, as they stood at its commit: the record does not keep the rows of each step. A growing source is read at the extent the commit recorded; a table whose data was replaced since the step lights nothing and says so.
- A CHART's hover lights only its own table: carrying rows across a relation is the session's read, asked for a saved selection, not on every pointer move. Only a direct relation carries; a table joined by two relations, or reached only through a third table, lights nothing.
- The dashboard's own words beside a chart (`desk.words`) are not linked yet; the notes, a reply added as a note, a story's beat words and its strip are.
- There is no ref to a range of steps: a phrase cites one commit, one bookmark or one saved selection.
