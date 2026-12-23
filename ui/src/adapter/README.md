# `ui/src/adapter` — the PROJECTION

The MAP says what could happen, the TRACE records what did, and the FOLD derives
what is on screen. **This folder turns that fold into the one shape every
component reads** — `SessionViewState` — from either of two sources: an
in-process `SessionLike` (a live vizfootprint session) or a polled `/api/state`
endpoint. Both normalize into the same object, and the components below never
learn which one they got.

Everything the surrounding library claims rests on one property: *what you see
is derived from a recorded trace, and the library is the one that derived it*.
An adapter that recomputes a fact the library already holds does not break that
loudly — nothing crashes; the cockpit simply starts believing a second version
of the truth. So this folder is written to a single standard, and the three
laws below are why each mapper looks the way it does — the third one reaching
past this folder, to the doors the library owes it.

---

## Where a change belongs

[createSessionView](sessionView.ts) connects one source to one snapshot, subscriber list and timer. It runs in plain JavaScript. React subscribes in [useSessionView](useSessionView.ts).

| Change | Start here |
| --- | --- |
| [Session](session/README.md) | [Sources](session/sources.ts) and [public methods](session/contract.ts) |
| [Snapshot model](model/README.md) | [State](model/state.ts) and its sibling models |
| [Reading a chart](read/README.md) | [Snapshot readers](read/snapshot.ts), then [finalization](read/finalize.ts) |
| [Sending a gesture](actions/README.md) | [Actions](actions/context.ts) and the corresponding method group |
| How failed requests are reported | [Transport](actions/transport.ts) and [outcomes](session/outcomes.ts) |

An action reads the latest snapshot when called. Reusing a callback across a seek must use the new cursor and selection. Regression examples in the repository cover history in `sessionView.coverage.test.ts`, saved cells in `read/projection.test.ts` and adoption in `actions/adopt.test.ts`.

## Connect a view to the session

Call `useViewInteractions(view, address, { hover })` from `vizfootprint/ui` in
each React chart or control. Pass the same session view and, optionally,
the same dashboard hover owner. Use the dashboard's declared links to
assign a response to each receiving view.

- Pass `selection`, `onEmit` and `hover` to a chart that supports them.
  For a custom control, call `select(field, value)` or `clear()` and check
  the returned outcome. When it is not `ok`, display its `sentence`.
- Use `keep` for filtered rows, `bright` for highlights and `domain` for a
  linked range. A mirrored clause in `selection` lets a chart outline the
  choice without reducing its rows. The optional `resolve` setting combines
  multiple clauses with `intersect` (default) or `union`.
- `own` is the current clause for this view. It may be absent after a clear.
  [DataTime](../compose/period/README.md) reads this value on each render.
  The [map replay](../compose/geography/README.md) shows how a seek restores it.
- Share temporary previews within a known table. Use
  [record links](../compose/links/README.md) for an approved mapping across
  tables. Neither preview advances the session cursor.

## Law 1 — PROJECT what the library serves; never RE-DERIVE it from the log

Every field of `SessionViewState` is one of exactly two things:

1. **a projection** — a record the session already computed (`overview.*`,
   `session.bookmarkViews()`, `session.saved()`, `session.gaps()`), copied field
   for field into a view-model; or
2. **a presentation derivation** — something the session has no opinion about,
   because it is about the SCREEN and not about the data: `isCursor`, `isHead`,
   `onBranch`, `commitLabel`, the layout parse.

There is no third kind. If the library knows a fact, the adapter copies it. If
the adapter computes a fact the library also computes, one of the two is going
to drift, and the one on screen will be the one nobody tested.

**And a projection copies the WHOLE fact, not the part today's screen uses.**
`state.layout` is the parsed `dashboard` scope of the layout fold, and for a
while it was the only scope that survived the projection — so a sheet's own
arrangement (`layout:sheet:<viewId>`, landed by `setSheetArrangement`) reached the
state and was dropped one field over, leaving a visible order the trace held
and the UI could not read back. `state.layouts` now carries every scope
verbatim beside it. Same shape as law 3 below: a door that discards its own
answer forces its consumer to re-derive or to invent.

`state.columns` is the same law for a column: each `ColumnView` carries what the
library's facet carries — the field, its type, its declared role, the absence
vocabulary, and the declared `label` and `unit`, verbatim. A built-in chart
handed that list titles its axis "label (unit)" itself (`../charts/README.md`),
so a host never reaches back into the definition to draw the words.

```ts
state.layout;                              // { preset: 'focus', … }  — the cockpit, parsed
sheetSortOf(state.layouts, 'sheet');       // [{ field: 'cases', dir: 'desc' }] — the sheet's own
sheetHiddenOf(state.layouts, 'sheet');     // ['cases'] — and its hidden columns, its order, its frozen count
await view.setSheetSort('sheet', undefined);   // and clearing it is an act, with its own words
await view.setSheetArrangement('sheet', 'hidden', ['cases']);  // one act per prop — see ../sheet/README.md
```

### The scar: saved selections, derived from annotations

This law is written down because the adapter broke it, in the most expensive way
available, and did so silently for a long time.

The library holds saved selections in its own store: `SavedSelection` records
with their own ids (`p1`, `p2`, …), a list of `conditions` — saved LOGIC, one
clause per view — who saved it, when, and the data version it was saved on. The
session serves them through `saved()`, `saveSelection`, `renameSaved` and
`applySaved`, and carries them on `Overview.saved`.

`SessionLike` had no door for any of that. So `finalize` computed the list
itself:

```ts
// the OLD adapter — gone
saved: savedSelectionsOf(commits),

export function savedSelectionsOf(commits: readonly CommitView[]): SavedSelectionView[] {
  // …scan the log backwards for `annotation:` commits whose `field` names a
  // selection commit, and call that pair a saved selection
}
```

Four things were wrong at once, and only the fourth was ever visible:

1. **A picture saved through the library was invisible in the cockpit**, and one
   saved through the cockpit was invisible to the library. Two stores, no
   overlap, no error.
2. **Applying one replayed a commit** (`bringOver`) instead of calling
   `applySaved`, so the replace/layer modes and the judge-first-clear-second law
   were simply not on screen. A picture that could land nothing still cleared
   the live filters to make room for it.
3. **The identity was wrong.** A derived picture was identified by the commit it
   was named from. But a saved selection is logic, not a moment: `from` is
   provenance. Renaming meant re-annotating, so a rename could not be free.
4. **Every note that `@`-mentioned a saved selection was refused at save.**
   `mentionWorldOf` mapped a name to a COMMIT id; `src/prose/validate.ts` judges
   a `saved` ref against the set of ids the STORE holds — which the cockpit never
   wrote to, so the set was always empty and the sentence was always
   *"points at a saved selection that does not exist"*. The feature was dead, and
   the derivation is why.

The fix is the law: `SessionLike` gained the four real doors, `mapSaved`
projects the store, `SavedSelectionView` carries the store's `id`, and
`savedSelectionsOf` was deleted outright — no fallback, no alias. There is one
place a saved selection can come from now, and it is the place that mints them.

```ts
// the adapter today — a projection, and nothing else
saved: mapSaved(session.saved()),   // in-process
saved: mapSaved(raw.saved),         // polled: the same records, off the wire
```

**How to tell you are about to break this law.** You are writing a `…Of(commits)`
function. Stop and ask which library call already answers it. If one does, put
it on `SessionLike` (and on `RawPollState`, and in the server's `/api/state`) and
copy the answer across. If none does, the fact belongs in the library, not here
— describe it and let the library grow the door.

---

## Law 2 — an ACT is a door or a dispatch, and the difference is not cosmetic

Most cockpit actions ride `dispatch({ verb, … })`, and that is the default: one
gesture, one cause-tagged commit. But some library acts are **not** dispatch
verbs, and routing them through one is how the annotation scar started (`save
this picture` became `annotate that commit` because `annotate` was a verb and
`saveSelection` was not reachable).

The test is what lands on the trace:

| the act | lands | how the adapter drives it |
|---|---|---|
| select, filter, describe, link, navigate, … | ONE commit | `dispatch(…)` |
| clear all (`clearAll`) | ONE commit naming each selection the screen shows (`CommitView.clears`); one selection is its ordinary clear | `dispatch(clearAllAction(…))` — the clear form of `select`, one body on the poll wire, no id minted |
| naming / renaming a picture, bookmarking | NOTHING (a store record) | its own door / endpoint |
| applying a picture | SEVERAL commits, one cause | `applySaved` — never a replay |

A door has no verb, so it needs its own poll endpoint (`/api/saved`, the
`seek`/`bookmark`/`paths` pattern) and its own entry in `PollEndpoints`. Both
halves must be added together, or the in-process cockpit works and the demo's
polled one silently no-ops — which has happened here before (the bookmark
composer, found only by dogfooding).

### An answer is projected too — including a refusal

The library's refusals are sentences written for a person. The adapter passes
them through and never rewrites them:

```ts
await view.applySaved('p1');
// { ok: false, sentence: '"coastal" cannot be applied here —
//   table "data" no longer has the column "no_such_column"' }
```

And an `ok: true` may still carry refusals — an apply is honest **per
condition**, so a picture that half-lands says which half did not:

```ts
await view.applySaved('p2');
// { ok: true, name: 'the pair', applied: 1, cleared: 2,
//   refused: [{ viewId: 'heat', rejected: '"heat" is no longer on the dashboard' }] }
```

A surface that renders only the failure arm hides that, which is why `refused`
sits on the success arm where it is hard to miss. When a door answers with no
words at all, the adapter says exactly that (`"the apply was refused and the
session gave no reason"`) rather than inventing a reason it was not given.

A write over HTTP can also lose its answer: the reply never comes, is cut off, or
is a gateway's 504. The act may be on the record by then, so it is not called a
refusal. `status` says so, and a caller that would ask again looks first:

```ts
await view.analyze('correlation');
// { ok: false, status: 'unknown', sentence: 'the session answered 504 — it is not
//   known whether this was recorded, so check before trying again' }
view.getState().commits; // refreshed since: the step is here if it landed
```

---

## Law 3 — when a consumer has written a helper the library should have given it, the fix is the DOOR, not the helper

Law 1 is about a fact the library already holds and the adapter recomputed.
This is its sibling, one step further out: a fact the library holds and gives
**no way to ask for**, so the consumer writes a small helper of its own. That
helper is not the mistake. The mistake is leaving it there, because a helper
outside the library is a second implementation of a library rule — and the
second implementation is the one nobody tests, nobody versions, and nobody
tells when the rule changes.

The tell is the same one Law 1 uses, asked one level up. Law 1: *which library
call already answers this?* Law 3: *if none does, why not?* If the answer is
"the library knows this and simply has no door for it", the fix is the door.
Writing the helper instead is a decision to keep the rule in two places
forever, made silently, by whoever was in a hurry.

### The scar: two bookmark resolvers that had already drifted

A bookmark names a moment. Which commit is that? There are two fields, and for
a legacy `bookmark:` commit from an older log they are **different commits**:
`commitId` is the act of naming and `at` is the moment named.

The UI had the answer, for a record: `bookmarkTarget(c)` = `at ?? commitId`.
What it did not have was a way to go from a REF — the id a note's
`@[bookmark]` link carries — to that moment. So the demo wrote one:

```ts
// the demo's own resolver — gone
export function bookmarkCommitId(bookmarks, ref) {
  const bookmark = bookmarks.find((c) => c.id === ref) ?? bookmarks.find((c) => c.label === ref);
  return bookmark?.commitId ?? null;   //  ← commitId, not `at ?? commitId`
}
```

One character of drift, and the dashboard now seeks **two different commits for
one bookmark**: the slideshow's prev/next went to the moment named, every note
anchor and every prose link went to the act of naming. Both worked. Neither
threw. On this demo's data the two fields happen to be equal, so nothing was
visibly wrong — the bug was already written and was waiting for the first
legacy log to arrive.

Notice what the drift was NOT: nobody re-derived a fact from the log, nobody
recomputed a fold. Law 1 was obeyed. The rule that broke was one the library
knew and had not exported, so the copy that mattered lived somewhere the
library's tests could not see it.

```ts
// The resolver lives in ui/src/history/presentBookmark.ts.
bookmarkRefTarget(state.bookmarks, ref);   // id first, then label; null when nothing matches
```

`bookmarkTarget` — the one owner of `at ?? commitId` — is now called by the
ref resolver rather than restated beside it, and the two are exported from the
same barrel, so the next consumer reaches the door before it reaches for a
`find`.

### The same shape, three more times in one packet

Each is the same story with a different door, and they are listed because the
pattern is what you are meant to recognise, not the individual fix:

| the helper a consumer wrote | why it existed | the door |
|---|---|---|
| the demo's `landedBy` / `actLabel`, walking four result shapes for "what id did this act land" — **twice, and the two disagreed about a refusal** | `VizToolResult` is `Record<string, unknown>`, so there was nothing to read a field off | `whatLanded(result)`, plus real types for the act results (`vizfootprint/agent`) |
| three demo reads of `session.log.records`, and `readonly log: { records }` baked into `SessionLike` itself | the session served the raw trace and no scoped list | `session.commits('path' \| 'anywhere')` — the scope is REQUIRED, so the signature says which question was asked |
| the demo's `filtersHere`, restating which link response NARROWS a view | `keepPredicate` folded by that rule and never exported it | `filtersHere` (`contract/selection.ts`), which `keepPredicate` now calls |
| the demo's `storyDroppedNote`, turning a section's `dropped` rows into the one quiet line a reader sees | `toStory` carried the rows and named no sentence for them, so the first surface to show them wrote one | `storyDroppedNote` (`vizfootprint/ui/story`), beside the rows it reads — moved the day a SECOND surface (the story stage) needed the same words, which is the moment a helper stops being a local convenience |
| the demo's story capture, stamping `by: 'user'` and `new Date()` onto every bookmark it carried — and printing a note on the page saying it vouched for neither | `bookmarkViews()` served the id, the label and the moment and dropped the store's CREATION stamp, which is exactly what `restoreBookmarks` requires | `by` and `madeAt` on `BookmarkView`, at both ends. The consumer stopped stamping, and the page's front matter has nothing to confess — the note was the honest report of a door that had not been finished, not a fix for it |
| a story stage about to ask `state.commits` "does this session hold that commit?" before every seek | `SessionView.seek` returned `Promise<void>`: the session's own `SeekResult` — judged before anything moved, with its sentence — was read and dropped on the floor here | `seek` ANSWERS now, over both sources, with the same `{ ok } \| { ok, sentence }` every other gesture speaks. The consumer stopped judging and started printing what the session said |

| every OTHER door over the same dispatch — `emit`, `clear`, `clearAll`, `link`, `setPolarity`, `reencode`, `reencodeSet`, `propose`, `acceptProposal`, `declineProposal`, `navigate`, `setLayout`, `setSheetArrangement`, `setSheetSort`, `analyze`, and the three cursor steps over `seek` | each returned `Promise<void>` over a dispatch that had ALREADY produced the answer — `seek` and `setLayoutNote` were widened one at a time, which left seventeen more places to word the same answer differently | **one widening, one shape**: all eighteen answer the same `DescribeOutcome`, so a caller reads a refusal identically at every one of them (`doorOutcomes.test.ts` is the table) |

The last row is worth reading as the general shape, because the helper had not
been written yet: the consumer was about to re-derive *reachability* from the
commit list, and the library already knew the answer and was throwing it away.
**A door that discards its own answer is a door that has not been finished** —
the next consumer will compute that answer again, less well, somewhere the
library's tests cannot see it. The fix is never a check on the consumer's side;
it is the door saying what it did.

**And the fix is taken ONCE.** `seek` was widened for one consumer, then
`setLayoutNote` for another, and each time seventeen sibling doors kept
discarding the same answer — so the next consumer wrote the next workaround. A
door-by-door fix is also a chance to word one answer several ways: eighteen
doors each inventing their own success shape is the drift, not the cure. Every
door that lands an act now answers `DescribeOutcome` and nothing else, and the
list of doors that deliberately answer `void` — `refresh`, `bookmark` and the
eight path / trail actions, all of them over endpoints that read nothing back —
is written beside them in [the session contract](session/contract.ts), because *why a door stays silent* is
the part a reader cannot recover from the type.

**How to tell you are about to break this law.** You are in a consumer, about
to write a function whose body encodes a rule the library states in prose — a
fallback order, which field wins, what a response means. Stop and ask whether
the library could hand you the answer. If it could and does not, describe the
door and let the library grow it; the helper you were about to write IS the
door, in the wrong repository.

### The door in the same change: a layer's rows

Layers (protocol 1.2) are the first feature written to this law from the start.
A node-link host has two layers on one frame, each over its own table, and the
rows of each are one `viewQuery` away — but WHICH table an address names is the
session's rule (`tableFor`), not the host's to restate. So the adapter projects
the declaration (`ViewView.layers`, straight off `overview.views[].layers` — the
key is absent where the wire carries none) and ships one door for the rows,
asked by ADDRESS and nothing else:

```ts
import { layerRowsFor, layerAddress } from 'vizfootprint/ui';

const edges = await layerRowsFor(session, layerAddress('net', 'edges'), { limit: 500 });
// { ok: true, columns: ['source', 'target', 'weight'], rows: [...], count: 2, clauses: [] }
// — the session resolved the table from the address; a layer the map does not
//   declare comes back as its own refusal: { ok: false, reason: 'unknown-view', ... }
```

`table` is deliberately not a parameter: passing it would be a second resolver
of the address, and the second one is the copy nobody tests when the rule moves.
The door is in-process, like `sessionSheetData`; a polled host needs its own
endpoint for it (Law 2).

### And a layer's AXES, in the one place axes are read

A layer's bindings are declared on the layer, and the session's encoding fold is
keyed by ADDRESS — so `SessionViewState.encodings['net~edges']` is the layer's
own channel→field map, exactly as `encodings['net']` is the view's. That is the
map `boundField` resolves through, so a host draws a layer through the one
resolution every chart already uses instead of passing the axes it typed itself:

```ts
const address = layerAddress('net', 'edges');
boundField(state.encodings[address] ?? {}, 'size', 'weight'); // 'weight' — from the declaration, not from here
```

`ViewView.layers[i].initial` says the same thing beside the layer, for a host
that holds one layer and not the whole fold, and `ViewView.layers[i].fits` is
the plane's judgement over the LAYER's table (mirroring `ViewView.fits`, so the
built-in picker greys a layer's channel with the session's own sentence). Both
are projected, never derived: `encodingsFromViews` — the fallback for a wire
with no top-level `encodings` — seeds a layer's map under `layerAddress(viewId,
layerId)` so a thin wire folds to the same keys a full one does, and the poll
mapper drops a malformed `initial` or `fits` ALONE, leaving the layer's declared
facts standing.

### Inside a network

**Experimental.** `networkInside(session, view, request)` of `vizfootprint/ui/binding` says where a person is in a network whose node table declares `levels`. Somebody who draws such a network would otherwise keep the open box in a state of their own, and then one step is two acts and one Back lands in the wrong place.

```ts
const inside = networkInside(session, view, { views: { nodes: 'map~places', edges: 'map~asks' } });
inside.subscribe(() => {
  const now = inside.getState();
  if (now.status === 'ready') draw(now.map, now.columns); // now.map.path → ['back', 'bakery']
});
```

| `status` | what it means |
|---|---|
| `loading` | the view or the rows are not there yet. It is never the first map |
| `refused` | `rejected` says why, in the session's own words where the session refused |
| `ready` | `map` is the open map, an ordinary network. `reason` says why a pick shows the first map: `gone` or `no-place` |

1. **The key and the levels are the session's word.** They come from the table in the view's state. The request names only the two layers. The two columns of the edge table and the direction are the ones the relations declare with `end`. A host may give `columns` and `directed` itself, and what it gives wins. When neither says which columns they are, the answer is `refused`.
2. **The rows are read with nobody's clause**, at the step in view, so a filter elsewhere never changes the shape of a map.
3. **The pick is the only thing that says where.** The map is worked out from the node layer's own pick each time and is kept nowhere. A reader made fresh at any step gives the same map.
4. **When rows are read again.** The door writes down what the rows of a step depend on: the two tables, the version and length of their sources, the analyses that landed on the way there, and at an earlier step how far a growing source had come. The same text means the same rows, so a pick or a step back reads nothing. A pick on a column that was not read adds that column, once.
5. **A late answer is dropped** when the step in view depends on other rows by then.
6. **A part is never drawn as the whole.** A table with more rows than one read gives is refused, and `limit` is the way out.
7. **A read the session refused is asked again** when the view next changes. The refusal stays until then.
8. **A listener that throws stops nobody.** Its error goes to the page (`reportError`), and the others are still called. Once one of them calls `dispose()`, no other is.

### The same law, one layer up: a frame's SCALES

The frame (protocol 1.5) needed the same judgement and got the same answer. A
host drawing layers on one frame could fold its own axis from the rows it just
read — and an axis folded beside the marks, by different code, from a different
read, is exactly how a picture comes to contradict itself. So the DECLARATION is
projected (`ViewView.frame`, straight off `overview.views[].frame` — words, never
numbers) and the FOLD is a door:

```ts
import { frameFor } from 'vizfootprint/ui';

const frame = await frameFor(session, { viewId: 'trend', layers, columns: state.columns, frame: view.frame });
// { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 90] }, … }
bound.view.update({ ...state, layers: renderLayers, ...(Object.keys(frame).length > 0 ? { frame } : {}) });
```

Two things the door owns because nobody else can: WHICH ROWS each channel's
`basis` meant — `'rows'` is the layer's own window through `layerRowsFor`,
`'table'` is the table with **nobody's** clause (`viewQuery({ viewId: null })`),
which is what makes a fixed axis stay put when a filter lands elsewhere — and
dropping the ABSENCE rows first, with the library's own silence test
(`silenceTestOf`), because "unavailable" on an axis reads as a low number. An
INDEPENDENT channel asks for no rows at all (it has no domain to fold) and
still enters the frame, because `mode: 'independent'` is what tells a renderer
who draws that guide. The domains themselves are `frameDomains`'
(`vizfootprint/def`): the union has ONE owner, and this door is not it.

The gap this door has and names: it is one read per layer per basis, and the
port cannot ask N questions as one, so a refresh landing between two reads
folds one frame over two table versions until the next update. It is written at
`frameFor`, next to the `version` every answer already carries.

**A view with no layers has its own door, `viewFrameFor`.** Why: a definition
may declare axis settings on a plain view (a logarithmic curve, a zero line,
bounds, that the axis reaches zero, which rows it is measured over), and the
single-mark renderers honour what the frame holds for a channel they bind. But
`frameFor` folds layers, and with none it answers `{}`, so the declaration
never reached the renderer.

```ts
import { viewFrameFor } from 'vizfootprint/ui';

const frame = await viewFrameFor(session, { viewId: 'dots', table: 'planets', chartKind: 'point', encodings: state.encodings.dots, columns: state.columns, frame: view.frame });
// the definition declared `y: { transform: 'log' }` and nothing about x:
// { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [30, 4000], transform: 'log' } }
bound.view.update({ ...state, ...(Object.keys(frame).length > 0 ? { frame } : {}) });
```

It folds ONLY the channels the definition named and the view binds, which is
why it is a second door and not `frameFor` with one layer. Layers on one frame
need one scale, so `frameFor` folds every channel a layer binds. A view alone
needs none: an axis nobody declared anything about is drawn on the chart's own
extent, with its own margin, and an entry on the frame would take that away.
The rows are read the same way (`basis: 'rows'` at the view's own address,
`'table'` with nobody's clause), and silences are dropped by the same code.

The one exception is the `group` channel. Whenever a view binds it, this door
folds it whether or not anything was declared, and `frameDomains` folds it as
the LIST of its groups whatever the column's type (`{ scale: 'categorical',
domain: ['2023', '2024'] }` for a number column too). A list draws no axis
and takes no margin. Without it, a grouped bar or histogram orders its groups
from the rows it draws, so a filter would move a group to another sub-slot
and colour. `frameFor` hands every grouped layer the same list.

`chartKind` is required, in the definition's word (`'scatter'`, `'line'`,
`'bar'`, `'histogram'`, `'boxplot'`): the mark decides the zero default, so a
bar's and a box plot's magnitude axis folds to reach zero. The store's view
does not carry it; the host takes it from the definition.

An axis with no span to fold (a refused read, a column of silences, `basis:
'rows'` over no rows, a logarithm that can place no cell) is still answered
where a curve, a zero line or bounds were declared on it: the entry carries the
declaration, `unfolded: true` and no span, and the chart draws on its own
extent with what was declared. `frameFor` hands a stack the same entry; the
stack renderer does not draw on it (see `../contract/README.md`).
Unchanged by this door:
a histogram's span is folded over its bound column, not its bin edges, so any
entry on its x can leave an edge bin outside the plot (said in words).

**And the projection has to keep BOTH shapes a frame entry has — the scar.**
`mapFrame` kept a channel only when it named one of the two MODES, which is a
perfectly good reading of a LAYERED view and drops **every layerless one**: a
view with no layers may not carry `mode` at all (the def door refuses it there
by name — `shared` versus `independent` is a question about layers, and there
are none), so its whole declaration is the axis keys alone. Measured by the
consumer: the session served `{"x":{"zeroGuide":true},"y":{"zeroGuide":true}}`
on its own `overview()`, `createSessionView(...).getState().views[rama].frame`
was `{}`, and the consumer had to read its own def to learn what its own record
already said. That is "a prop the record never sees" arriving through the
reader's door instead of the writer's — the same defect, one layer over.

So the mapper keeps **two arms**: a resolution naming one of the two modes, or
**an axis alone** — no mode, and at least one of `domain`, `basis`, `guide`,
`zero`, `transform`, `zeroGuide`, `bounds` or `target`. The adapter reads this
list from the definition's `AXIS_KEYS`, so a plain view carries a target just as it carries bounds. Anything else is still dropped rather than
defaulted, for the reason it always was: a channel with no entry ALREADY means
shared/union/table/merged, so dropping a malformed one lands on the library's
own default instead of inventing a second one here — and an entry with no mode
and no axis key resolves nothing and declares nothing, which is that same
silence spelled with an empty object. Law 1, read strictly: a declaration the
library serves is PROJECTED, and a projection that drops a shape is a
re-derivation with extra steps.

### Law 1 again: the map's REFUSALS are part of the map

`src/links` records every default edge the reach law declined, each with its
reason (`LinkGraph.declined` — "declared === drawn" cuts both ways, so an
absence is owed an explanation). The overview served that list and `mapLinks`
dropped it, which is Law 1's failure read backwards: not a fact re-derived, a
fact thrown away — and a cockpit that watches a brush reach nothing at a chart
then has nothing to say about why.

```ts
state.links!.declined;
// [{ id: 'spread~buckets:interval→by_year~references', source: 'spread~buckets', kind: 'interval',
//    target: 'by_year~references', reason: 'view "spread~buckets" draws table "radii_per_planet" and … could be judged there' }]
```

`LinkGraphView.declined` carries it off both hosts. Two rules, both visible in
`mapDeclined`: each entry is kept **whole or dropped alone** (an entry missing
its `reason` would print the map's refusal with the reason blank, which reads as
a refusal nobody could explain), and the key stays **absent** when nothing was
declined, so a graph judged by no reach projects exactly as it did before the
key existed. The chart editor is what shows it (`../editor/README.md`).

### Law 1 again: what a selection reaches, and how many rows a linked chart keeps

The session states three keys at the cursor that the map used to drop:
`SelectionInfo.reaches` (each chart a selection's links send it to, with the
response and how it arrived), `ClearedSelectionInfo.released` (the charts a
clear let go) and `ViewInfo.rowCount` (the rows a chart keeps under the filters
that reach it, the number `viewQuery` counts). `linkedView.ts` carries them onto
`SelectionView.reaches`, `SelectionView.released` and `ViewView.rowCount`
through the one pair of mappers both hosts use (`mapSelections`, `mapViews`).

```ts
state.selections[0].reaches; // [{ view: 'B', response: 'filter', how: 'direct' }, …]
state.views.find((v) => v.viewId === 'B')!.rowCount; // 7
```

The same rules as `mapDeclined`: a `reaches` entry is kept when its chart,
response and way in are whole, a malformed `held` or `label` drops only itself,
`rowCount` must be a safe whole number at or above zero, and a key with nothing left
is absent (never `[]`). Every field is read as an own property, so a
`__proto__` key on the wire is not data. These keys are OPTIONAL, unlike the
checklist's fourth point: their absence is the session's own answer (no filter
reaches the chart; the selection reaches nothing), not an older wire.

No component reads them yet; the screen draws what it drew before. The
in-process path does not ask the session for counts (`overview({ rowCounts:
true })` costs one engine count per filtered chart, so `mapSession` leaves it
off): `rowCount` arrives only from a host whose own overview asks. On the
polled host they arrive only where the server sends them: the demo's
`/api/state` serves `views`, `activeSelections` and `clearedSelections` whole.
For example, after a point selection is cleared, its previous value and
`clearedBy` commit ID reach the polled adapter in the same row as on the live session.

### Law 1 again: where a past position's counts are not judged

Behind the head, the session reports tables whose recorded rows it cannot judge.
Both hosts read the list through `notJudgedOf`. The existing `notJudged`
field contains entries with a recognized data version reason. When a response
also contains an unfamiliar reason, `notJudgedReports` contains the full list
in wire order. A reader can use `state.notJudgedReports ?? state.notJudged`.
On an unknown-only reply the legacy field is absent and the complete list contains each named table.
An entry needs its own string table name and a supplied reason. An unfamiliar
reason becomes `unstated`. With no usable entries, both fields are absent.

The core's `DATA_VERSION_REASONS` covers a replaced table, a missing version
and an incomparable 3.x version. The readiness reader also recognizes
`count-refused`. The time bar, readiness panel and cited phrase use
`../panels/reasonWords.ts` for the explanations. A phrase with an unfamiliar supplied
reason carries `reasonUnstated: true`. A phrase with no check stays quiet.

A commit's `dataMoved` / `moved` (`movedSince`) names a table only when the
dashboard reads it: a table row the wire marks `unread` (`TableInfo.unread`: a
sourced table no view or layer draws, that is no derived table's parent and no
end of a declared relation) never marks a commit, although every commit stamps
its version. A wire with no `tables` is read as before.

---

## Adding a field to `SessionViewState` — the checklist

1. **Name the source.** Which session call already answers it? If the answer is
   "none, I'll compute it from `commits`", re-read Law 1.
2. **Both sources, one mapper.** Add it to `SessionLike` (or read it off
   `Overview`) AND to `RawPollState`, and map both through the SAME function.
   A field only one source fills is a field half the cockpit will never see.
   The commit rows themselves were the exception that proved it: `mapSession`
   and `mapPolled` each built `rawCommits` inline, byte for byte the same, so
   a new field on a commit had to be remembered twice. They share `mapCommits`
   now, and the in-process side reaches its records through
   `session.commits('anywhere')` rather than the raw log (Law 3).
3. **Server side too.** A polled field that no server serializes is absent
   forever. `/api/state` in the demo is the reference implementation.
4. **Required, not optional.** `saved?:` invited a `?? []` fallback in three
   callers and hid the empty list behind "an older wire". Both mappers set every
   field, so the type should say so.
5. **Test from the user's side.** `saved.integration.test.ts` is the pattern: a
   real dashboard, a real session, the store on top — "a picture saved through
   the library is on screen", "a rename keeps a note's link working". A test that
   asserts against a hand-built `RawPollState` proves the mapper; only a test
   over a real session proves the two ends agree.

A replay keeps each recorded source version. A table or resource with a 3.x `hash:<8 hex>` stamp on either side is listed in `dataNotJudged` or `resourcesNotJudged` on the commit. An independently comparable sibling can still be marked as moved. A content name verifies a match only when recomputed from the content. Replay reads unsigned stamps and does not establish who wrote them.

## Source map

[sessionView.ts](sessionView.ts) builds the state defined by [types.ts](types.ts) for both hosts. React subscribers use [useSessionView.ts](useSessionView.ts). The [index](index.ts) lists the public adapter exports.

| Files | What they read |
| --- | --- |
| [commitVersions.ts](commitVersions.ts), [compareView.ts](compareView.ts), [stepNav.ts](stepNav.ts) | Which sources or resources moved, how two positions differ (a test's p in the library's one formatter, `formatPValue`), and the branch map's lanes. Which commit a step back or forward reaches is the library's rule (`vizfootprint/session` · `stepBackTarget` / `stepForwardTarget`), passed on here. |
| [frame.ts](frame.ts), [layerRows.ts](layerRows.ts) | The requested frame and the rows a session serves for its layers. |
| [networkInside.ts](networkInside.ts) | Which map of a network with boxes a person is on. |
| [notebook.ts](notebook.ts) | `state.notebook`: every note on the head's lineage, whatever step is in view, each with the words it holds at the head, the last commit that wrote one of its slots (`at`; a slot taken away counts, because that changed what the note says) and whether the cursor holds it (`afterCursor`). It reads the library's own fold of the log (`vizfootprint/branches` · `foldStateAt`, the rule the session's prose fold keeps) rather than writing one, and orders the notes as the session orders `notes`: by the first commit that wrote each. The story tells the same notes through it (`../story/README.md`). Optional on the type only because a host's hand-built state predates it; both mappers always set it. A view reads it through `rememberedNotebook`, which folds again only when what the answer reads changed (the lineage's ids and parents, which commits are a note's, a note commit's slot, kind and record, the head; another cursor only re-marks), so a state build over an unchanged log does not refold it (`notebook.test.ts` counts the folds). |
| [linkedView.ts](linkedView.ts), [notJudged.ts](notJudged.ts), [proseRefs.ts](proseRefs.ts) | Where a selection reaches, which counts the record could not judge, and what the record says about a cited phrase. |
| [viewWindow.ts](viewWindow.ts) | A view's window (`views[].window`, `views[].windowNote`), kept only as the session serves it, in the one view mapper both sources share; and a renderer's `navigate(viewState)` sent back as the whole window (`window` with `null` on each position channel the state leaves out). A malformed window is dropped, never repaired. |
| [viewSort.ts](viewSort.ts) | A view's sort (`views[].sort`, `views[].sortNote`), kept only whole, as the session serves it; and the words `setSort` lands an order with when the host gives none: the session's own sentence for it (`sortAskWords`, the words its commit is said in), the view by its label, every label and column name isolated in its own direction (`isolate`). A malformed sort is dropped, never repaired. |

## Shared x scales across separate line views

Use `lineScaleGroup` with a named host declaration and the windows the stock
line views are about to draw. It infers one linear quantitative x span over
those windows and returns one frame map. Supply the numeric column declaration
for an empty source when its window projects only the row key. Separate views keep their own guides,
layout, y domain and interaction address. A successful empty view receives the
same span with its usual empty presentation. An all-empty group supplies no
span.

The host owns the cut. Before reading, capture the current cursor and each
table's version (including `null` for inline data) in a fresh `LineScaleCut`.
Use the same cut object on every member prepared from that update. A cursor
move, source refresh, binding change or change to what the recipient may see
starts a new cut. Its authority must cover all the rows before their combined
extent is served to that recipient. After any awaits, read the host's current
cut again and call `lineScaleGroup` synchronously. The cut identity, each
window's cursor and version, completeness, and whether the historical rows
were judged all take part in admission. A nonempty window includes both the
bound x field and its governing state field when declared. Independently
sampled windows with no common cut remain unavailable.

Replace the entire group result in one host render update with the same
admitted rows. Merge only the current reply's x override into each view's own
fresh frame. A refused reply carries an empty map, which clears any previous
group span. Start every publication from the current views’ local frames.

```ts
import { lineScaleGroup } from 'vizfootprint/ui';

const group = { id: 'volume', views: ['near', 'far'] };
const result = lineScaleGroup(group, currentCut, preparedMembers);
for (const [viewId, state] of localStates) {
  // localStates contains this update's ordinary frames, before grouping.
  nextStates.set(viewId, { ...state, frame: { ...state.frame, ...result.frames[viewId] } });
}
presentTogether(nextStates);
```

Report the reason when the result is unavailable. An explicit per-view bound
or host-supplied x domain, including identical ones, makes the entire inferred
group unavailable. Supply an explicit host override as `member.hostDomain`
so it can be declined while the local override remains effective. Incompatible
views, scale settings, and differing declared units also refuse the group.
The helper never rereads session data. It checks the aggregate row limit
before inspecting any cells.

## A column name is any text

A frame's domain cells are read by the library's reading law (`frame.ts` · `cellsFor`): a column named like an inherited member folds the row's own cells, and a class row's getter column is read.

## Confirm a layout against the displayed position

A viewer-approved chart order uses `view.setLayoutNote(note, { at: state, as: 'user' })`. Capture the displayed state from `view.getState()` and check the viewer and revision immediately before writing. The native session checks the position even if another writer advanced before the next refresh. This path requires a refreshed, user-owned native view with automatic refresh. The [position guard](nativePosition.ts) rejects a path change at an identical cursor. When the view is disposed, even a delayed response cannot re-enable approval. Open a fresh view for a new reader. A host should refresh after a lost acknowledgement. The ordinary one-argument method keeps its existing contract.

## Connect a row pick to its mounted chart

Create one address map per authorized dashboard. Keep that map for the mount
and replace it when switching viewers. Use a different map for a second
instance of the dashboard. A layer uses its full address such as
`trend~points`.

```tsx
import { useMemo } from 'react';
import { createViewLocators, VizScatter } from 'vizfootprint/ui';

const ports = useMemo(() => createViewLocators(['scatter', 'trend~points']), []);
const chart = <VizScatter viewId="scatter" data={points} locate={ports.get('scatter')} />;

function locateRow(viewId: string, id: string) {
  return ports.get(viewId)?.locate({ kind: 'mark', mark: { by: 'row', id } });
}
```

Supply the real row IDs in each point's `rowIds`. Give the pointer's view
lookup that same port, the mounted element and its current field bindings.
An unknown address has no port. An unmounted chart answers `not-mounted`.
A location explains where to point and confers no permission to select.
See [chart locations](../charts/locate/README.md) and
[the pointer's view lookup](../pointer/README.md).
