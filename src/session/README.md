# session — the interaction session

For a short list of recent actions, [read a page of ancestors](historyPages/README.md) with `openHistoryPages`. It uses the session index or an async index supplied by the host.

One session = one person's (or agent's) walk through a dashboard: a commit log of acts (select, filter, describe, link, …), a cursor into it, branches, bookmarks, and the fold that turns the log into what is on screen. Every act lands as a commit with a cause; reads never land anything.

A recorded clear can be carried across paths. For example, after a match was cleared with `values: null`, `await session.bringOver(clearId)` clears that view on the receiving path and records `cause.replayedFrom` with the original commit ID. A match with `values: []` is still a live match.

Six laws govern this folder, and the sections below are them in order: **1** an act either fully happens or it does not happen at all; **2** a fold result is detached; **3** folding as you walk equals folding a replay; **4** commit identity is per dashboard; **5** a read at a cursor answers about that cursor; **6** a session can replay a log into itself. The sections in between (the view-query port, saved selections, bookmarks) describe doors rather than laws.

## Where the code lives

The [session factory](session.ts) wires the [public interface](contract.ts)
to a single [session state](runtime/state.ts). The [operation map](runtime/README.md)
links directly to the handler for each task. Use the [type map](types/README.md) to find an
action, query, result or refusal in [types.ts](types.ts).

Each action uses the same cursor, commit log and stores. The order of validation,
commit, projection and notification is part of the contract. The table below
lists the helpers that each operation reuses.

| file | what it owns |
|---|---|
| `wire.ts` | the translations between a clause, a commit's flat triple, a saved condition and the act that lands one. The reason walk-equals-replay (law 3) holds: `doProbe` writes through one of these and `rebuildFold` reads back through another |
| `branchPath.ts` | the parent chain, read three ways — law 5's substrate. Each takes the whole log first and the position second, so a caller has to name the position it means |
| `clausesReaching.ts` | which gestures reach a view through the link graph (`carryingEdges`: which edge carries which source in), what a mapping renamed them to, and which arrive TRAVELLED (the session's sets, `travelledTo`) — the engine-side twin of the renderer's crossfilter law |
| `nearFold.ts` | what the source's engine said about one clause's rows (`NearFold`: the distinct near values and the count; on a stamped table each value's first position, and its size the values plus one count per position where the clause is in force), `nearAt` (the read at one position), `foldGrown` / `growStep` (how a door extends it) and `extentsInForce` (how far a replay folds each landing) |
| `travelFoldKey.ts` | the key a replay pass shares one travel fold under (`foldEveryLanding`): the table, the physical table and derived slots at the cursor, the clause, the extent and marks, the data versions, each value written with its type; a value it cannot tell apart has no key and is folded on its own |
| `travelPosition.ts` | the key one position's relation travel is reused under (`travelledSets`): every input the answer depends on — the cursor, the rows the position names, the edited edges, each live source and its landing commit, the data versions, the record writes — and never the moment a selection landed |
| `reaches.ts` | which charts a selection's links reach, as the overview lists them (`SelectionInfo.reaches`, `ClearedSelectionInfo.released`), from the same `carryingEdges` answer ("Which charts a selection reaches", below) |
| `selectionHistoryReader.ts` | the bounded read of committed point selections behind `viz.selection_changes`, under a live host grant. The grant's policy `revision` is a non-empty string of at most `MAX_POLICY_REVISION_LENGTH` = 128 UTF-16 units, held and compared on every read and never stored or served; 128 admits the library's own `session.revision` (73 units), which hosts and this repository's tests pass as a policy revision (it was 64 before 4.0.0) |
| `positionJudgement.ts` | determines which tables a read depends on, including the source of a filter that travelled across a relation. Behind the head, it checks each sourced table against the cursor commit using `positionRows.ts`. It also identifies the tables the dashboard reads for the Sources overview. |
| `rowCount.ts` | builds the overview's count port from the session's live window, column, version and position reads. `rowCountsHere` counts only views reached by a filter. Columns are shared for one pass and version; counts are kept for one position when a table's changes can be tracked ("How many rows a linked chart keeps", below). |
| `selectionKeeps.ts` | each live selection's own count, of its table's rows (`activeSelections[i].keeps`), through the session's one count; the reason when there is none ("How many rows each selection keeps", below) |
| `effectiveEncodings.ts` | what a view SHOWS once the encoding edges are read through, and the ONE-HOP law that keeps two views pointing at each other from becoming a solver |
| `offers.ts` | the offers list and the position stamp — and the line between them, which is why `offers` stopped churning on every act; and the words of an act the history moved under while it ran (`movedWhileRunning`) |
| `layers.ts` | a layer address (`viewId~layerId`) resolved against the map — which view, which layer, which TABLE an act is gated on, whose meta it lands with. Every guard that read `this.defaultTable` reads `tableFor(address)`; every reader of a view's SURFACE reads `surfaceOf(place)` (the prose plane's construction line and staleness); a plain viewId resolves to what it always did ([`../def/README.md`](../def/README.md), "Layers") |
| `neighbourhood.ts` | the five walks — one adjacency map, `egoIds` / `pathIds` / `componentIds` / `directedIds`, and the `walkNeighbourhood` door (with the id ceiling) a `neighbourhood` select records with its question. It reads an edge row with [`../network/`](../network/README.md) |
| `walkNames.ts` | the names of the walks this build knows, and which of them a dashboard can offer |
| `declaredDirection.ts` | whether the dashboard declares a direction, read synchronously by the agent port when it writes its menu |
| `declaredLevels.ts` | whether a table declares `levels`, read the same way for the same menu |
| `namespaces.ts` | the names a session-authored commit lands under: the reserved fields and the synthetic `encoding:` / `link:` / `chart:` / `layout:` identities |
| `stampCause.ts` | the cause a commit carries, validated and R1-forced rather than believed |
| `rowPlacement.ts` | where a columns act's per-row values land when it ran over ANOTHER table: joined by both tables' keys, read the way a row id is spelled (`rowIdentity.ts`), with the counts (`RowPlacement`), or the sentence it is refused in — never by position ("A column computed over one table lands on another only by row key", below) |
| `names/` | who holds a name — an analysis id, a column, a derived or filled table: held and reserved names, the one deciding function (`decideTaking`), supersession, names that read alike, an agent declaration's bounds and what a replay checks (its own [README](names/README.md); see *Who holds a name*) |
| `tablesInfo.ts` | the Sources rows — one of the two parts of `overview()` that project the MAP and not the trace; the other is `overview().relations` (`runtime.relations` echoed by reference, resolved once at build — [`../def/README.md`](../def/README.md), "Relations") |
| `approvedAct.ts` | a person's yes or no on an act, as the host states it: the approval read once as plain data (`readApproved`), which acts land no commit to approve (`commitFree`), a decline read the same way with its reason cut at 300 characters (`readDecline`), the one sentence a decline is filed under (`declinedDetail`), and the symbol door a prepared call declines through (`declineAct`) |
| `shownAnalysis.ts` | which analysis an approver was shown, for a call that runs one by its name: the symbol door a prepared call holds it through (`showAnalysis`), and the note of it on the approval (`approvalFor`, `notedOn`) |
| `shownPath.ts` | the same for a call that adopts a path: the symbol door through which a prepared call holds the steps that the path has (`showPath`) |
| `gapLedger.ts` | the R14 ledger, and `messageOf`, which turns whatever third-party code threw into a sentence a gap can carry |
| `viewWindow.ts` | a view's window (the range of x / y it is asked to show; a view that cannot draw a channel's range says so): the scope it lands under and the one codec for its stored value ("A view's window", below) |
| `columnCondition.ts` | a condition on a column as a chart's own act: the comparisons a declared type is offered (`conditionsFor`) and their words (`conditionWords`, a date's strict bounds read "after" and "before" by `rangeWords`, a date's equal "on the UTC day"), the typed text read once by the column's type, and the emission it lands (`conditionEmission`: an interval, a point or a match) or the sentence refusing it before anything lands. A number takes equal, not equal and one of beside its bounds and compares by value (`1` is `1.0`; `-0` is recorded as `0`); a literal that would land as another number is refused, naming it (a non-zero text that reads 0, such as `1e-400`; a whole number the record would print as another number, decided by reading the typed text exactly whatever its spelling and comparing it with the text the record prints, `String(n)`: `9007199254740993` and `9007199254740993.0` print `9007199254740992` and are refused; `1e20`, `1e23`, `1e300` and `-9007199254740992` print the number typed and land; past that range a typed fraction, which no double holds, is refused too), and one of lands each value once, in the order first typed. A date value names a moment (year 0001 on), so a day of year 0000 is refused in its own words ("is before 0001-01-01, the first day a moment can name"), never compared as text; 9999-12-31 is refused as a day, because the day after it cannot be named. A date's equal is the moments of that UTC day, recorded as the half-open range `[day, { exclusive: next day }]`, never compared as text; a date is not offered not equal or one of, since a match would compare its text and a set of days is more than one range. The screen's `<ColumnFilter>` and an agent's tool read the same rule; the column is a plain shape (`ConditionColumn`), so an overview's column facet fits as it is |
| `windowAsk.ts` | THE ONE JUDGE of a window, on both sides of the record: the ask read once as data (`../meaning/readData.ts`), the rules (channels, column types, the zero-anchored refusal, the bounds) each refusal a sentence; `windowOfView`, the one projection onto `ViewInfo.window`, which runs the same rules; and `askOfRecorded`, a recorded window asked again through the door for a bring-over |
| `viewSort.ts` | a view's sort (the order it is asked to show its rows in, first key first; the library's `SortSpec` keys, TanStack Table's sorting state in the library's names): the scope it lands under and the one codec for its stored value, every key written whole ("A view's sort", below) |
| `sortAsk.ts` | THE ONE JUDGE of a sort, on both sides of the record: the ask read once as data, the rules (keys, columns, directions, no column twice) each refusal a sentence; `sortOfView`, the one projection onto `ViewInfo.sort`, which runs the same rules; and `sortAskOfRecorded`, a recorded sort asked again through the door for a bring-over or an undo |
| `nearestNames.ts` | the closest real names to a view or column that does not exist (`RefusalGap.nearest`, on the answer only), one pure bounded function (Law 1, "A refusal for a name that does not exist names the closest real ones") |
| `savedRows.ts` | THE ONE ROWS READ for a pointer (`readRows`): the rows a list of conditions picks (over today's rows, or where a moment's commit stood), where a relation carries them, what each view draws of them, and every refusal in words. A saved selection is read through it (`readSavedRows`, `savedRows(id)`) |
| `momentRows.ts` | the rows a MOMENT selected (`readMomentRows`, `rowsAt(commitId)`): the selections in force at a commit, handed to the same read where the rows stood at that commit, and the refusals only a moment has (`not-held`, `no-selection`, and a table whose rows then are not known now) |
| `claims/` | the reader of a ref's claim: the `check` every read derives on each ref of a record that carries one, read at the cited position through a port that can count and cannot move or land anything, at most 16 claims a read, the rest named (its own [README](claims/README.md)) |
| `orderedHistory/sentence/` | the words of one commit and one act (`commitWords`, `actSentence`, `groupedSentences`): one owner for a person's log and an agent's read. A host may hand them a view's label (the chart an act was made on is named by it) and how many values a list names before it says how many more (`WordsOptions`); an act that adds a computed column says the column and what its record holds about how it was made. See [`orderedHistory/sentence/README.md`](orderedHistory/sentence/README.md) |
| `publicationScope.ts` | one invocation's exact landed records and queued effects; its shared synchronous/asynchronous finalizer attempts cleanup and publishes those records once on every exit, preserving the original completion error. It holds the position its invocation opened at (`readAt`, a commit id as data) and owns no cursor, fold, refs or session state |

The session keeps its cache keys. [Encoding reads](runtime/read/encodings.ts)
resolve the current bindings and reuse computed fits. [Replay](runtime/replay/restore.ts)
restores the log, cursor, refs, derived registry and folds in order. Replay and
the standalone log reader share the record conversion in [log.ts](../log/log.ts).

## Law 1 — the all-or-nothing law: an act either fully happens, or it does not happen at all

Everything on screen is derived from the TRACE. That is the whole claim of this
library, and it is a claim about *moments*, not about averages: there must be no
moment at which the live session has moved and no commit records it, and no
moment at which a commit is on the log and the session disagrees with it.

A half-applied act breaks that claim **silently**. There is nothing in the log to
show for it — that is precisely what it means for the state and the trace to
have come apart — so it does not surface as a bad answer, it surfaces as a
dashboard that is quietly no longer explaining itself. Every other law here
(the fold is detached, the trace is append-only, replay equals the walk) rests
on this one.

Every operation follows the three rules below.

### 1. JUDGE FIRST — every refusal happens before anything moves

Every door runs its guards and returns a `reject(...)` before it touches the
log, the cursor, the head, the filters, the folds, or a store. A view that is
not declared, a column the table lacks, a channel this chart kind has no slot
for, a saved picture that could land nothing: all refused with a typed gap
(R14), with the session exactly as it was.

`applySaved` is the sharpest case, and it says so in its own section below: it
judges every condition first, because a `replace` clears the live filters to
make room — and clearing to make room for something that then cannot land would
be a change to the dashboard nobody asked for.

#### An act that can leave nothing behind is refused

An analysis that makes columns or a table is judged once more when it has run,
before its commit: may anything it computed land? When nothing may, the answer
is `ok: false` with the reason as a gap, and no step stands for it. The judges
are the writer's own, asked first (`runtime/analysis/landing.ts`), so the
refusal is the sentence the write would have been refused in: a source column's
name, a declared table's name, a table nothing provides, an engine that takes no
new column (`canMaterialize: false`), a name the run's state cannot hold, rows
that are not the declared table's, an answer with no column in it.

```ts
const out = await s.declareAnalysis('double', { def: { builtin: 'formula', expression: 'price * 2', name: 'price' }, cause });
out.result.ok;     // false
out.commit;        // undefined, and the log is as it was
out.gap.detail;    // 'analysis "double" would write column "price" over the declared source column "price" of table "data" — …'
```

Four things stay an act, with the gap beside its commit:

- **An act that lands some of its columns.** Each of the others is a gap.
- **A test that reported its result.** The result is what it leaves behind, and
  its error budget is spent on it (a `hypothesis` on the analysis).
- **A write the engine turns down.** Nobody can know that before it is tried,
  and by then the act has happened: rule 3 below.
- **A name the engine took after the library last read its columns.** The check
  asks the columns on record, so that an act which may land is not kept waiting;
  the write asks the engine, and finds the name taken. Before an act is refused,
  or one of its columns is kept off the table, the engine is always asked.

Only the columns that this check lets through are written, and the commit says
which they are. Where the table loses a column of its own while an act lands, that
act does not take the name: nobody was asked about it. Pinned by
`runtime/analysis/ownNames.test.ts`.

A log written before this rule can hold a step that landed nothing. A replay
keeps it: the step stands, and the gap is filed again. Pinned by
`runtime/analysis/landing.test.ts`.

#### A refusal for a name that does not exist names the closest real ones

A `needs-view` or `needs-column` refusal for a name nothing answers to is
answered with `nearest` (`RefusalGap`): the closest real view addresses
(`{ viewId, label? }`, layer addresses included) or the closest columns of the
table the act was gated on (`{ field, label? }`), closest first, at most 5. The
sentence (`detail`) does not change, and the key is absent when nothing is
close.

`nearest` is part of the ANSWER only. The gap ledger files the row it always
filed (`gapLedger.ts` is unchanged), and `nearestNames.ts` · `withNearest`
hands the caller a frozen copy of that row with `nearest` on it. So
`gaps()`, an ordered-history checkpoint and the log hold the bytes they held
before, and a checkpoint restored and written again is the same body.

The rule is one pure function, `nearestNames.ts` · `closestNames`, the "did
you mean" rule of the Rust compiler (`find_best_match_for_name`) and the
TypeScript checker (`getSpellingSuggestion`): case ignored; close when the edit
distance is at most a third of the asked name's length (at least 1), or when a
name starts with an asked name of 3 characters or more; a name is also found by
its label and by each word of either.

Its bounds. An empty asked name matches nothing. An asked name of one
character matches only a name (never a label or a word) that is that character
or starts with it. An edit distance is worked out only when both texts are at
most 128 characters (`FUZZY_MAX_CHARACTERS`); a longer asked or known text can
match only by prefix. One comparison therefore costs at most 128 × 128 steps,
once per text a name can be found by (`closenessOf` reports the steps it took).

Every door that takes a view or a column refuses through the same helpers
(`missingView`, `missingColumn`), so `select` (a point, a match, an interval, a
cell, a neighbourhood), `filter`, `reencode`, `navigate`, `describe` and
`mountView` all carry it. `why()` misses for a chart, a selection or prose on a
view no address answers to carry the same `nearest` (`WhyTargetMiss`).

```ts
const r = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'prise', range: [60, 80], cause });
r.rejection; // { code: 'needs-column', op: 'filter', detail: 'no column "prise" in table "data"', target: 'prise', ts: 0, nearest: [{ field: 'price' }] }
s.gaps()[0]; // the same row without `nearest`
```

Not covered — these say a view or a column does not exist and carry no
`nearest`:

- the row window and find at an unknown view (`viewClauses`,
  `reason: 'unknown-view'`) and `saveSelection` naming an unknown view
  (`gatherConditions`); both sentences already list every view;
- a saved picture whose view or column is no longer here (`applySaved`,
  `savedRows.ts`): a stored record, not a typo;
- a link's own refusal (`../links/reach.ts`, and a link's column map when a
  window reads through it);
- the missing columns of a proposed chart;
- a `stale-offer` refusal, judged before the view is looked up;
- a `why()` column target;
- a column an engine refuses (`unknown-column` from a find, a window or a
  sort), and definition and analysis errors (`buildDashboard`, a bring-over,
  a formula, a table's absence law).

**A filter's range and a cell's two sides are read once and judged by the rule for a new act.** The door
copies the caller's `range` (`../data/rangeEnd.ts` · `copyRange`) or cell `values` (`copyCellValues`) into
plain data first: no getter runs, a trap that throws or a revoked Proxy is a refusal, and every later step, the
record included, reads the copy. After the column's own checks it asks the rule for a NEW act
(`newRangeIssue`): finite numbers or documented ISO moments, one kind, the low end not above the high end. A
refusal is `guard-failed` with the sentence (`filter on "when": the low end of the range (5) is above the high
end of the range (2) — …`); the log and the revision do not move. A STORED range is never asked that rule:
`replay` and a checkpoint's restore read it as it was written (`readStoredRange`), so a session saved by an
earlier version reopens; only a malformed clause is refused, and restore's error carries its sentence.

**A range's words say what is compared.** One owner says a range everywhere (`orderedHistory/sentence/commitWords.ts`
· `rangeWords`: the chip, the log, the history reader's sentence, what an agent reads, a chart's range in force).
Two rules keep the sentence from claiming a comparison no engine makes. A stored range no act door admits says how
it is read, after its ends: `apple – banana (compared as text)`, `3 – 1 (keeps no row: the low end is above the
high end)`, `1 – 2020-01-05 (keeps no row: the ends are of two kinds)`, `any value (no bound on either side)`. And
a date with no time, which is compared as 00:00 UTC of its day, says that moment on the two ends where the bare day
would read as the whole day: `up to 2026-05-31 00:00 UTC`, `after 2026-01-01 00:00 UTC` (and beside an end that
names a time of day; two kept ends that are one day read as the one moment, `2026-05-31 00:00 UTC`). The function
a caller hands in to print an end is handed the end's value as recorded, and what the words add is added outside
it. `rangeEndWords` says one end by itself in the same words, for a brush's thumb. The moment is said on
every column: the words are made from the range and are not told whether the column holds times of day. A range
an act door admits has no other change to its words. The tables are in `orderedHistory/sentence/README.md` and
`../data/README.md` ("One rule for a range's two ends"); `rangeWords.stored.test.ts` reads each stored range
through a reopened 4.15.0 checkpoint, a replayed log and an agent's `viz.whats_here`, and
`rangeWords.dateOnly.test.ts` checks the four forms of a date-only end on a column with times of day and on a
column of days, in memory and on DuckDB.

### 2. THE APPLY PHASE MAY NOT FAIL PARTWAY

Judging first is only half of it. Once judging is done, the steps that actually
move things must not be able to throw between them — otherwise the refusal is
sound and the *success* is what half-happens.

The shape is: **compute everything that can throw during the judge phase; leave
the apply phase as pure assignment.** Never a rollback. This codebase has no
state rollback anywhere, on purpose (a rollback path is more state you have to
get right, and it is exercised only when things are already going wrong).

Two windows were open and are now closed, both of them the same mistake — a
fallible step standing between two halves of one act:

- **`log.commit()` used to move the live selection before the record existed.**
  `port.clause(spec)` → `port.update(clause)` → *then* ask the session for
  the data stamp, render `predicateSQL`, build the record, deep-freeze it, push
  it. Four fallible steps after the screen had already moved. A throwing
  `stampData`, or a predicate whose `toString` threw, left the live selection
  standing on a clause with no commit behind it — the exact thing
  [`../detach/README.md`](../detach/README.md) says must be impossible. Now the
  clause, the stamp, the record and the freeze are all built while nothing has
  moved, and the apply phase is two assignments: push the record, drop the
  cached snapshot.
- **`proposeChart` used to render the spec BETWEEN its two commits.**
  `gateChartSpec` judges a spec's *shape* — it does not judge whether the spec
  can be written down. A spec carrying a `BigInt` (or a reference back to
  itself) passes every gate and then makes `JSON.stringify` throw — after the
  FDR ledger had spent a step and the `pValue` hypothesis commit was already
  history. That left a ledgered claim on the trace for a chart with no spec and
  no view. The wire form is rendered in the judge phase now, and an unwritable
  spec is an ordinary `chart-invalid-spec` refusal.

**A burnt commit id is NOT a window, and that is worth stating.** `nextId()`
mints before `log.commit()` runs, so a refusal inside `commit()` spends a number
nothing ever uses. That is fine, and it is fine for a reason already on the
record: ids are minted per DASHBOARD, so a session's own log has gaps in its
numbering anyway, and nothing anywhere reads an id as a position — order is the
parent chain and `ts`. See [`../log/README.md`](../log/README.md), Law 2. What
would NOT be fine is any *other* state surviving that throw, so the log's cell
refusal is now the first thing `commit()` judges, before it registers a source.

### 3. AN OUTBOUND EFFECT IS NOT PART OF THE ACT

Every semantic owner runs through `publicationScope.ts`: one explicit scope
records exactly the commits its writer lands, before any caller's ref/fold
callback. The shared finalizer attempts all completion tasks and releases
those records once even when post-land provider code or result projection
throws. Single/set encoding and all four prose doors finish at their semantic
wrapper, not at a lower writer. There is no global log slice or ambient scope
held across awaits; adopting a path remains separately scoped per step.

An escaped completion error still rejects with the original thrown value,
including a primitive. Its commits and spent FDR remain; an `effect-failed`
gap names the incomplete invocation, rather than inventing rollback or
successful completion. A cleanup failure cannot replace that original error,
and cannot prevent publication from being attempted. A cleanup-only failure
still escapes. Ordinary failure rebuilds at the **current reader cursor**,
preserving a later human seek; replay owns its temporary rerun walk and
restores the **current head** before publication. Nothing rewinds again after
listeners run. This is an ownership/finalization guarantee, not a general
concurrent replay scheduler.

Selection listeners are announced only after the session's record, cursor,
refs, active folds and provenance are settled. An analysis also awaits its
materialization attempt before announcing its clause (a failed write remains a
typed gap). A multi-record proposal or replay still emits one notification per
record, each exactly once, but every notification sees the complete settled
transition. `applySaved` remains a sequence of separately settled dispatches.
Publication is an explicit per-transition release, not a global transaction
held across awaits: one concurrent operation cannot flush another's pending
effects. Reentrant acts follow the settled cursor, and their notifications and
mounted renders queue behind the current batch. A later listener may therefore
see a newer, fully settled reentrant act, never a half-applied one; the earlier
notification does not promise to pin the cursor backwards.

Native identity is judged by the one snapshot/copy rule in
`../log/agentCall.ts` before definitions, reads, counters, refs or FDR change.
A malformed host call produces `PAYLOAD_INVALID` plus a `toolCall`
`guard-failed` gap; direct session doors return their normal gap refusal.
`declareAnalysis` uses `GuardRefusalResult` (`reason: 'guard-failed'`), never a
fabricated degenerate fit or engine refusal. An undeclared identity-refused
invocation may have `kind: 'unknown'`; a successful analysis cannot.

Some steps genuinely can fail and are genuinely not the act: they reach outside
the session, into code this library does not own. A mounted adapter re-rendering
(`ViewAdapter.applyClause`, R3 inbound). The selection port (`../selection`; the
Mosaic adapter when a host hands one in through `createSession({ selection })`)
relaying to whatever listeners a host attached. A provider writing an analysis column back
into the data space.

Those are moved OUT of the transaction, and their failure is a typed
`effect-failed` gap naming the act, the thing that failed, and what it said.
Never swallowed — the gap ledger is this library's channel for "something did
not work" and it is used here exactly as everywhere else.

The reasoning is worth being explicit about, because "swallow it" and "let it
throw" are both wrong. A dashboard whose chart failed to redraw is a dashboard
with a stale picture on it — annoying, visible, recoverable. A dashboard that
lost the commit because the chart failed to redraw is one whose picture is not
derived from the trace at all. And a dispatch that *throws* for an act that
already landed tells the caller the opposite of the truth: the rail, the fold
and the log all say it happened.

#### Worked example — an adapter that throws, and the act still stands

```ts
const s = buildDashboard(def).createSession();
s.mountView('bar', {
  capabilities: { canProbe: true },
  applyClause: () => { throw new Error('renderer blew up'); },
});

const res = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category',
                               value: 'Formal', cause });

res.ok;                                    // true  — it happened, and it says so
s.log.records.length;                      // 1
s.head === res.commit.id;                  // true
s.cursor() === res.commit.id;              // true
(await s.overview()).activeSelections;     // [{ viewId: 'bar', value: 'Formal', … }]
(await s.overview()).selectedRowCount;     // 8 — the filter really is applied

s.gaps().at(-1);
// { code: 'effect-failed', op: 'select', target: 'bar',
//   detail: 'commit s1 landed, but the mounted adapter for view "bar" threw
//            while re-rendering it: renderer blew up' }
```

Before this, that same call **threw** `renderer blew up` out of `dispatch` — with
the commit already on the log, the head already moved and the filter already
live. The caller saw a failure for an act that had entirely happened. A replay
of the trail (`adoptPath`) told the same lie in report form: it reported the step
`applied: false` while the commit it had just landed sat in the log. A step that
lands and then throws while the act completes is reported the same way now:
`applied: true`, with `landedAs`, and its `effect-failed` gap filed.

Two more of the same shape, same answer:

```ts
s.log.selection.addEventListener('value', () => { throw new Error('a chart blew up'); });
await s.dispatch({ verb: 'select', … });
// ok. gap: { code: 'effect-failed', op: 'commit', target: 's1',
//            detail: 'commit s1 landed, but the live selection for view "bar" threw …' }

// a provider that cannot write a materialized column back
const out = await s.declareAnalysis('clustering');
out.commit;                 // the analysis ran, and its commit stands
out.materialized;           // []  — honestly claims nothing was written
out.gap;                    // { code: 'effect-failed', op: 'declareAnalysis', target: 'cluster_id', … }
```

That write has a JUDGE in front of it, and the judge is rule 1 above, asked
before the commit and again at the write: a computed
column may never take a declared source column's name, refused before a single
value moves (`guard-failed` — or `derive-invalid` where the analysis is a
DECLARED column, which claims the derive taxonomy in one inert word,
`AnalysisDef.refusalTaxonomy`; see [`../derive/README.md`](../derive/README.md),
law 10). Which columns a derived one is allowed to take,
how two branches computing the same name stay apart, and why column VISIBILITY
is a consequence of that resolution rather than a second mechanism, are in
[`../data/README.md`](../data/README.md) — "a derived column belongs to the act
that made it".

The `op` on an `effect-failed` gap is the verb where there is one, and `commit`
where there is not: the live selection's update happens inside
[`../log`](../log/README.md), which does not have a verb — so the gap's `target`
names the COMMIT, which identifies the act more exactly than a verb would
anyway.

### What this means when you add a door

List, in order, what your `doX` mutates: the log, `_head`/`_cursor`, the refs,
`activeFilters`/`activeFilterCommits`/`clearedFilters`, `activeEncodings`/
`activeLayouts`/`activeLinks`, the prose folds, the memos, the gap ledger, the
dashboard-level stores, the adapters. Then ask of each step: *can it throw, and
if it throws, is what came before it observable?* Anything that can throw belongs
above `log.commit()`; anything that reaches outside the session belongs below the
last assignment, wrapped, with a gap.

`landed()` is written the same way and for the same reason: it routes the record
through the refs first (the one step that does real work — naming or advancing a
path, journaling the event) and moves `_head`/`_cursor` last, as two assignments
that cannot fail.

Pinned by `atomicity.test.ts` (the session half) and by the "judge everything
first, then apply" block in [`../log`](../log/README.md)'s `log.test.ts`.

**Deliberately not guarded**, and stated rather than hidden: `rebuildFold`
clears every fold map and refills it from the branch path, so a throw partway
through would leave a genuinely half-built fold. It is not defended, because
every record it reads is one this session's own doors landed and deep-froze —
plain JSON, judged on the way in — and every operation over them is a string or
`Map` write. If a door is ever added that lands a record `rebuildFold` has to
*interpret* (rather than route), that reasoning expires and the fold should be
built into fresh maps and swapped in.

## The view-query port (`viewQuery`, `clausesFor`)

The optional [point facet grid](https://github.com/footprintjs/vizfootprint/blob/v14.0.0/ui/src/facets/README.md) compares two host-permitted reads. Its `observeFacetQuery` callback forwards the issued query to `session.viewQuery` and returns the result. The session records the originating request and the membership at that cursor and table version. `sameFacetQueryOwner` checks whether both results carried that membership through the host handoff from one session. These observations live in process. An ordinary window retains its existing public shape.

A sheet window is ONE call: `viewQuery({ table?, viewId?, columns?, sort?, limit?, offset? })` answers `{ columns, rows, rowIds, positional, key?, count, start, version, cursor, clauses }` or a typed refusal with a sentence. `clausesFor(viewId)` is the engine-side twin of the renderer's crossfilter law — which gestures reach a view through the link graph (own clause excluded, each edge's response and mapping applied, a cleared source remembered per its `onClear`). With no view, the count is exactly what `Overview.selectedRowCount` counts. The engine keeps one sort permutation per (table, sort spec); a brush never rebuilds a sort. The version is read beside the provider and re-checked after the rows: a refresh in between is `version-moved`, never a misdated window.

**An answer that NAMES a view carries the name a person knows it by.** `ReachingClause.from` is an address (`net~nodes`), which is no name anybody declared for a reader — so the session resolves the declared label once and rides it along as `fromLabel`, and no consumer resolves one for itself (the same reason `narrowed.reason` is a rendered sentence rather than a code: a lookup repeated in each consumer drifts from the next one). The order stops at the first answer: a LAYER address → that layer's declared `label`; else the VIEW's declared `label`; else **nothing** — the key is absent, the consumer falls back to `from`, and a def that declares no labels gets byte-identical answers to before the field existed. A layer whose view alone is labelled answers with the VIEW's label ("Disease network"), never with a view label concatenated onto a layerId, which would manufacture a name that appears in no declaration — omit, never invent. `labelAt` (`./layers.ts`) is the one owner of the order, `labelledFrom` the one place it is filled in (both `clausesFor` and the no-view window pass through it), and it never falls back to the layerId the way the registry's `metaOf` must. So with `net~nodes` declaring `label: 'Diseases'`, a brush there reaching the edges layer answers `{ from: 'net~nodes', fromLabel: 'Diseases', response: 'filter', clause: … }`, and the sheet says *the selection from Diseases filtered nothing here · …* where it used to say *from net~nodes*.

**A layer address is a viewId everywhere a viewId is accepted.** A view over more than one table has layers, and an act names one by `viewId~layerId` (`vizfootprint/def`'s `layerAddress`). `viewQuery({ viewId: 'net~edges' })` defaults `table` to the layer's own table — and an explicit `table` that DISAGREES with it is refused rather than silently served, because the address is resolved in one place and one place only (`{ ok: false, reason: 'table-mismatch', rejected: 'layer "net~edges" reads table "edges", not "nodes" — ask for its window without a table, or ask table "nodes" without the layer' }`); `dispatch({ verb: 'select', viewId: 'net~edges', field: 'weight', … })` is judged against that table's columns (`no column "group" in table "edges"`), lands ONE commit whose `viewId` is the address, and registers the layer as its own source (`actorMeta: { actor: <the view's>, label: <the layer's label, else its id> }`). A clause on a layer of another table never enters the default table's count: `selectedRowCount`, `selectedRows`, the no-view `viewQuery` and an analysis's own-table input apply the clauses whose source is gated on the table asked (`clausesOn`), a plain view's always — the single-default-table limit, kept byte-for-byte. (An analysis handed the other table's clause would be refused by its provider for a column its table has not, and report that as a degenerate fit — a claim about the data.) `overview().views[i].layers` projects the declared layers (`{ layerId, table, chartKind, channels, initial?, fits?, label? }`), absent on a view that declares none.

**A layer carries prose of its own, read off the LAYER's surface.** A layer declares everything a view's words are judged against — a `chartKind`, `channels`, `initial`, and a table — so `describe` on an address is the same act it is on a view, judged against the columns the LAYER reads (propose, accept and decline alike). Two consequences the frame's surface would get wrong: a `derived` slot is the library's own construction line for THAT layer (`describe({ viewId: 'net~nodes', slot: 'howToRead', record: { author: { kind: 'derived' } } })` → `a point with size on size, group on color`, where the frame itself reads `a network with nothing bound`), and a basis that states the layer's bindings is CURRENT the moment it is written (`basis: { encodings: { size: 'weight' } }` on `net~edges` reads `current`, not `stale`) — a layer's bindings are its declared `initial` and no commit moves them, since `reencode` names the view.

**The fold knows the layers' bindings, and the plane judges each against its own table.** The `reencode` fold is keyed by ADDRESS — the same addresses `activeSelections` and `addressesOf` use — and a layer's declared `initial` seeds it under the layer's address exactly as a view's does under the view's id (`./layers.ts` · `layerAddressesOf`, and `rebuildFold`). So `viewEncodings('net~edges')` answers `{ size: 'weight' }`, `overview().encodings` and `overview().effectiveEncodings` carry an entry per address (`{ net: {}, 'net~nodes': { size: 'size', color: 'group' }, 'net~edges': { size: 'weight' } }` — a layer follows no encoding edge, so the two maps agree at a layer's address), and `views[i].layers[j].initial` says the same thing beside the layer. WHY: a layer's axes ARE declared on the layer, and the host that draws the layer must read them where every other binding is read; a frame used to answer nothing at all, so every desk carried its layers' axes as literals of its own. There is no commit to undo — `activeEncodingCommits` is never seeded and `reencode` at a layer is refused — so a seek restores a declared layer binding by leaving it alone. The verdicts follow the same law: `views[i].layers[j].fits` judges every column of the LAYER's table on each of the layer's channels (so the `edges` layer's `y` refuses `"source" is string; the y channel of a line needs a number`, and no `nodes` column is even a candidate), absent while the layer's table has no columns at this cursor (a minted table before its act lands); and a FRAME has no `fits` of its own, because it draws no rows of the default table to be judged against.

Not in this version: `reencode` on a layer (refused with a sentence — a layer's bindings are declared on the layer), a layer's prose in the overview (its claims are still checked on every read and count against the claim limit, though no read serves their checks: [`claims/README.md`](claims/README.md), "Limits"), prose DECLARED in the def under a layer address (the def's prose subjects are the declared views; a layer's words are set at runtime with `describe`), the data-version stamp of a commit on a layer (still the default table's).

### A clause a table cannot judge

**A sentence about a column these rows do not have is not a claim about these
rows.** A view's clause reaches every table (the single-default-table limit
above), a link's `mapping` may rename a field into a column nothing on the
target side declares, and a table an act mints has columns no other table has.
An engine asked to judge `radii = 4.5` against a table with no `radii` refuses
the **whole** read — so one gesture anywhere else on the dashboard could make
every read on that table impossible. That is the break a consumer hit: a
histogram over a minted table, the crossfilter default minting a `filter` edge
from it to all ten other views, and every one of their windows dead until the
definition declared `response: 'none'` on all ten by hand.

So every read narrows the clauses to the ones its table can judge, and the ones
it drops are **reported, never vanished** (omit, never deny):

- `unjudgeableColumn(clause, columns)` (`./clausesReaching.ts`) is the ONE owner
  of the law — which column of a clause the table does not have. `clausesOn`
  (every own-table read, the neighbourhood walk included) and the read door
  behind `viewQuery` / `findInView` both call it, judged against the SAME
  `effectiveColumnsOf` reading the doors' own guards were made against, so a
  guard and the read that follows it can never disagree about what the table has.
- A narrowed clause is still listed in `ViewQueryResult.clauses` — and so in the
  export receipt — carrying `narrowed: { column, reason }`, the sentence
  `unjudgeableWords` spells once: `table "measurements" has no column "radii" —
  a sentence about a column these rows do not have is not a claim about these
  rows`. It filtered nothing, and a reader of the sheet meets the reason where
  they already look.
- An engine that could not **describe** the table proves nothing about what it
  lacks: nothing is narrowed on that ignorance, and the door refuses the read by
  name instead.

### A clause whose VALUES cannot address its column is refused, not landed

**A sentence in the wrong quantity is not a claim about these rows either**, and
it is worse than the one above: the column IS there, the view DOES declare the
kind, and the act LANDS. A commit goes on the record saying a question was
answered, and no row can answer it.

Measured, end to end: a reader dragged across a line drawn as a **band** over a
column of numbers. A band's slots are named by the TEXT of the values (a band
axis is drawn from `String(cell)` all the way down), so the drag emitted a
`match` of **strings** against a column of **numbers**. The record went from 4
commits to **5**, the refused-requests panel stayed at **3**, and 185 marks in
force became **0** — every picture on the desk emptied. **A landed clause that
kept nothing is worse than a refusal, and worse than the dead gesture it
replaced, because the record now claims the question was answered.**

The probe door (`doProbe`) already read the column list and used it only for the
NAME. It now reads the TYPE too, as step 3c, for all three single-column kinds:

```ts
await s.dispatch({ verb: 'select', viewId: 'scatter', field: 'price', values: ['100', '120'], cause });
// { ok: false, rejection: { code: 'unaddressable-value', op: 'select', target: 'price', detail:
//   'view "scatter" delivered the match ["100","120"] on "price", whose scale is quantitative —
//    numeric values address that column, so no row can answer the clause; a selection addresses
//    the column it was drawn on' } }
// → no commit, no live selection, every row still kept
```

- **The judgement and the sentence have ONE owner**, and it is not this file:
  `unaddressableClause` / `unaddressableValueRefusal` (`../encoding/frame.ts`,
  beside law 13's own predicates — `../def/README.md`). The rule is the interval
  evaluator's own no-cross-type-coercion law read backwards, and the INTERVAL
  arm's sentence is the one that already shipped, byte for byte.
- **Its own gap code**, for the reason `derive-invalid`, `result-too-large` and
  `needs-act` have theirs: nothing about the view's capability, the declaration
  or the column is wrong, so an agent told `guard-failed` would re-read a
  definition that is entirely correct. The repair is in the VALUES it sent, and
  the sentence quotes them so it can see which.
- **A MATCH is judged strictly** — every member must address the column, which
  is the interval arm's own `every` read across a list. A set that silently lost
  half its members is the same lie in a smaller costume, and a commit has
  nowhere to record the loss.
- **Refused on evidence, never on ignorance.** A cleared clause, an empty
  keep-list, an open interval side, a column typed `unknown`, and a **date
  column read by ISO strings or by an epoch** (the library's own deliberate
  cross-type read) all pass untouched. So does a column folded as CATEGORIES:
  that fold names every cell it is given, so a column reported as text may
  honestly hold numbers, and refusing a value against that declaration would
  refuse clauses that keep rows.

**An aim that misses is not an accident (review finding, fixed).** A `mapping`
is the author *naming* the landing column, unlike the crossfilter default,
which never names anything — so a mapping onto a column the table lacks is a
declaration error, not a coincidence to omit quietly. Wherever the target's
columns are known at declaration, the def door already refuses this
(`../links/README.md`, "the mapped case"); a mapping onto a column only known
once the table is built (no static `columns`, an act-minted table) is not
knowable there, and the read door restores the refusal instead of narrowing it
away — `ReachingClause.mappedFields` names which of a clause's fields an edge's
mapping actually renamed (`from !== to`), and `viewQuery` / `findInView` refuse
the whole read when `narrowed.column` is one of them, in the SAME sentence the
def door uses (`unmappedColumnWords`, `../links/reach.ts`). An unaimed miss —
the crossfilter default, or an identity mapping — still narrows exactly as
above; only an author's own aim earns a refusal. `clausesOn`'s narrowing (every
own-table read, the neighbourhood walk included) is deliberately **not**
changed by this: one bad mapping on one edge must not be able to take down
`overview` / `selectedRows` on a table the broken edge never even targets — the
refusal lands only on the one read the edge actually reaches.

`clausesFor(viewId)` is deliberately NOT narrowed. It answers what the *graph*
sends — a pure function of the graph and the fold, the twin the renderer
contract enforces — while judgeability is a fact about the **table** that only
an engine can state, and only at a read. The map's own half of the law (the
crossfilter default declining an edge whose clause could never reach the
target's table, and the def door refusing a declared one) is
`../links/README.md`, "A default edge is a promise the engine can keep".

**A clause that filtered nothing says so where it was sent.** The session
states, once and per consumer, where a live clause filtered nothing; the wire
carries it whole; the fold picks the consumer's entry; the chip says it. No
tier infers it from rows or columns, and no consumer resolves a name for
itself. `Overview.activeSelections[i].narrowedFor` (and the same key on
`clearedSelections`, for a cleared source an edge still `leave`s in force) is
keyed by the CONSUMER's address — a viewId, or `view~layer` — and holds
`ReachingClause.narrowed`'s own two words plus the consumer's declared name
(`label`, by `labelAt`'s order, absent when nothing declares one — omit, never
invent). It is the SAME judgement `why({ kind: 'chart' })` makes wherever the
DEFINITION speaks: [`reachedBySource`](runtime/explain/reach.ts) stands at every
address on the map (`layers.ts` · `addressesOf`) and asks `narrowedByDef` over
`clausesFor(address)`, exactly as `reachingCommits` does for one view — one
`tableReachAt()` reading for the whole walk, so a dashboard whose clauses are
judgeable everywhere gets a byte-identical overview. Where the definition is
SILENT about a table's columns (a bare `rows` or `csv` source with no
`columns` key — `tableReachOf`'s `undeclared`), that one reading carries what
the engine LANDED for the table — `runtime.landedColumns`, learned once at
build and again at each re-land, kept beside the table's version
(`../data/README.md`, "What the engine landed is learned once") — so the
overview, `why()` and the Sheet's read door (`viewClauses`/`narrowToJudgeable`
· `effectiveColumnsOf`, which still asks the engine live, because a read must
see its current state) judge the same clause on the same table from ONE
knowledge. `why()` is synchronous and reads it as easily as the overview does:
the three judges no longer part ways, and [`narrowedAt`](runtime/read/reach.ts) is the
one judgement both synchronous doors ask — including the exemption for an aim
that missed (a `mapping`-named column, next paragraph), which holds wherever a
landing is the only reason a miss was found, so an author's error is never
softened into an ordinary miss by either door. The overview makes no engine
call for this walk: its Sources projection's per-table read is its own, and it
asks nothing further. WHY per consumer: a selection row is one entry per SOURCE, and
"could not be judged" is a fact about that clause AT ONE TABLE — the same
brush is narrowed on a histogram over a minted table and judged on the scatter
beside it — so a per-source flag could never hold it, which is why nothing
ever filled the renderer's `SelectionClauseView.narrowed` until this key
existed. So with a brush on `radius~bins` (the `radius` view's layer over
`measurements`, which has `radii`) reaching `planets_sheet` through the
crossfilter default, whose table `planets` has no `radii`:

```ts
(await s.overview()).activeSelections[0].narrowedFor;
// { planets_sheet: { column: 'radii', reason: 'table "planets" has no column "radii" — a sentence about a column these rows do not have is not a claim about these rows', label: 'Planets' } }
```

A FRAME reads nothing, so nothing reaches it and nothing is narrowed there: the
`radius` view above — one layer, no view-level `initial` — is listed on the map
as a frame (`LinkView.frame: ['radius~bins']`, `../def/README.md` "Layers", law
6a), the default rule mints no edge into or out of it, and so `clausesFor('radius')`
is `[]`, `why({ kind: 'chart', viewId: 'radius' })` credits no reaching-clause
commit, and `radius` is never a `narrowedFor` key — the same walk, the same map,
nothing inferred. The ONE thing the session ADDS for a frame is the emission
door: a gesture landed AT a frame is refused ([`probeGuard`](runtime/actions/capabilities.ts), before
the capability, under `guard-failed` — what refuses it is what the view
DECLARES) in words naming the layers that read for it, because the address
would hold a clause no edge can carry and no fold reads — a gesture the desk
shows and nothing hears. The three probe paths, `applySaved` and a runtime
`link` edit all meet it, so a mounted renderer with no bundle for its layers
(one whose view speaks at the frame's address) is refused by name, not landed.
For the same reason `offersOf` (`./offers.ts`) never offers a frame's own
address — every offer the door would refuse is a broken promise (the map
law) — and lists its layers' offers instead, each carrying the frame's own
voice under its own address:

```ts
await s.dispatch({ verb: 'select', viewId: 'radius', field: 'radii', value: 2.4, cause });
// { ok: false, rejection: { code: 'guard-failed', detail: 'view "radius" reads only through its layers — a gesture lands under one of them: radius~bins' } }
```

**A read at a frame's bare address is refused by name, under `frame`.**
`viewQuery`/`findInView` share ONE table resolver (`viewClauses`), and it asks
the map (`frameOf` — `LinkView.frame`, law 6a of `../def/README.md`) before it
resolves a table: a layered view with no view-level binding reads no rows at
its own address, so a window asked there would be served over the DEFAULT
table — rows the frame never draws — with `clauses: []`, a picture of a table
under the name of a chart that never reads it. It is refused instead, with the
addresses that read, in the emission door's own words (`probeGuard`, above):

```ts
await s.viewQuery({ viewId: 'mass_radius', limit: 1 });
// { ok: false, reason: 'frame', rejected: 'view "mass_radius" reads only through its layers — a window is read under one of them: mass_radius~planets' }
await s.viewQuery({ viewId: 'mass_radius~planets', limit: 1 }); // the layer's window, as before
```

`frame` is the eighth `ViewQueryRefusal` code (a tool-vocabulary change, made
here rather than borrowed: `table-mismatch` is for two tables that disagree,
`unknown-view` for a name nobody declared — neither names an address that
reads none). A host that read at a frame's bare address — the demo's
two-doors walk did — now sees the refusal and reads under the layer.
Ask at the layer's own address (`radius~bins`) for the window it actually
serves.

An AIM that missed is different, and stays different on purpose: a column an
edge's `mapping` named BY HAND is an author error, not an ordinary "filtered
nothing" — the read door refuses it by name (`viewClauses`, "AN AIM THAT
MISSED IS NOT AN ACCIDENT") whether or not the target's columns are declared,
and neither the overview nor `why()` credits a mapped miss with a mark where
the landed list is the only reason it was found — an authoring mistake is
never softened into a chip's note (`narrowedAt`). Where the definition knows
the column is missing (a live minted table outran its static declaration),
both name it — the projection marks, the read refuses
(`narrowedFor.session.test.ts`, (e)); where NEITHER the definition nor the
engine could describe the table (a stub; a landing that failed — no entry in
`landedColumns`: ignorance, not evidence), both stay silent, the same law
`clausesOn` already applies.

The RENDER tier's half is the same sentence one tier down, where a host folds
over rows with no column list in hand: a row that does not carry a clause's
column is never dropped by it (`ui/src/contract/README.md`, Law 6 —
`selection.ts` · `judgeable`, judged on the KEY, `field in row`, so a row
holding `null` is still judged), and `SelectionClauseView.narrowed` (protocol
1.7) is the consumer's own entry of `narrowedFor`, picked at the fold by the
view's address (`selection.ts` · `narrowedAt`), quoted, or not at all. One
law, three tiers: the map declines the edge, the read door narrows the
clause, the fold keeps the row — and the overview says where.

### A clause travels a relation

**A clause reaching a table that lacks its column, over an edge a declared
relation explains, travels the relation as a semi-join — computed by the
engine that holds the source's rows — and arrives as a `match` on the
relation's far column, the shape every tier already judges.** Where the
consumer's table has the column, the direct path (unchanged); where no
relation end reaches it, the narrowed reading above (unchanged). The relation
is the permission AND the join — `../calculations/bringOver/index.ts` says it for a
bring-over; the crossfilter says it now. Before this, the map's second ground
(`../links/README.md`, "A default edge is a promise the engine can keep") was
kept at the read only by the first: the edge existed because a relation joined
the tables, and then nothing carried the clause across, so the years chart on
the exoplanet desk "heard" a planet pick and filtered nothing — a promise
half-kept, and exactly what the map law forbids.

**The law: the travel is read at the cursor.** What a selection travels at
a position is derived there — from its clause, the link graph and the columns
at the cursor — and the only thing kept is what the source's engine said about
the clause's rows: one fold per landing commit and near column, stamped with
the data versions. At a position, a carried selection is folded over the
rows that position names — its commit's extent on a `growing` source
(`CommitRecord.extents`), every landed row at the head — so a row that
arrives after a selection landed travels for it from the first position
whose extent holds it, and no earlier position gains it (`nearFold.ts` ·
`nearAt`; a commit of an older log, stamped with no extent, reads every
landed row, as 3.1.0 did). A `growing` source only appends, so its fold
keeps no row: each distinct near value with its first source position, and
the row count at each extent kept — its size is the values, plus one count
per position where the clause is in force, never a function of the rows. A
reply's values and row count always come from one scan, cut at one kept
extent (`nearFold.ts`, "ONE SCAN PER REPLY"); a door extends the fold to the rows its position
names, and a replay folds each landing only as far as the last position
where it is in force (`extentsInForce`). So the answer at a position is a function of the record up to that position
and of the rows, never of how the session got there — save the one window
after the rows re-land, below: a selection made BEFORE a `link` commit added
its edge travels from that commit on, exactly as one made after it, live and
after export, import and a seek.
Three commit kinds can change a travel — a selection (it lands or drops the
clause), a `link` (edges, responses, mappings) and an `analyze` that lands a
column or a table (the columns at the cursor) — and none of them refolds
anything, because nothing that depends on them is kept. (Until this was fixed,
the record kept each consumer's set as it stood at landing: a brush and then a
`link` across a relation showed 3 rows `narrowed` live and 2 rows `travelled`
after a replay; `travelReplay.session.test.ts` holds the case table and a
generated property over both paths.)

**Where it runs, and what it costs.** The engine is asked at dispatch — the
three probe doors ([`doProbe`](runtime/selection/probe.ts), `doCellProbe`,
`doNeighbourhoodProbe`), through ONE step (`travelFor` → `foldTravel`), AFTER
the clause is judged and BEFORE the commit is written, so the log's cursor and
the folds move together and `clausesFor` is right the moment the act's promise
resolves — and by a replay, for every selection the log landed, at its own
commit, in one forward pass over the log (`foldEveryLanding`: the clause and
the extent are the record's own, so only the cursor moves to each landing,
for the columns there; a seek per landing rebuilt the whole fold each time
and made a replay grow with the square of the log; two landings that ask
the same question — the same table, physical table and derived slots at
the cursor, clause, extent and data versions, `travelFoldKey.ts` — share one
fold, kept only for the pass), so a seek after an import reads what a seek
on the walk reads. Every read then derives the sets
(`travelledSets` → `travelOf`, synchronous), worked out ONCE per position
and reused by every read there (the overview reads every chart) under
`travelPosition.ts`'s key — the cursor, the edited edges, each live source
and its landing commit, the data versions and a count of record writes;
never the moment a selection landed: per edge out of
the source at the cursor that carries `LinkEdge.via`, reaches (a response
other than `none`) and renamed none of the clause's fields (a `mapping` is the
author's aim, and the aim stands hit or miss — "an aim that missed" above):
where the consumer's table lacks a column the clause names by the ONE
knowledge every synchronous judge reads (`tableReachAt` · `columnStanding` =
`absent`; `undeclared` is ignorance, and ignorance travels nothing), the
clause travels — by the strategy its KIND has (below). The semi-join: the
FIRST relation on the edge whose far column the table HAS is travelled. The
source table's provider was asked ONCE for every near column together —
`evaluate(source, clause, { columns: nears })`, through the same door every
read takes (`ask`), so each column's values and the count come from one scan
cut at one extent — and each column's near values, deduplicated with
`null`/`undefined` dropped (a null key joins nothing), are that far column's
IN-list; the engine's own `count` rides as `via.rows`. When the engine
refuses that joint ask (a near column is not there yet, say a formula that
lands later), each near column is asked on its own, so each relation gets the
answer it gets alone: the absent column's relation is refused in the engine's
words, naming it, and every other relation travels. Two consumers over one
far table share one ask. So one gesture costs one projection on the
source's engine (one more per near column when the joint ask is refused) — the number the bench in `bench/via/README.md` produced,
quoted there and nowhere else. The near columns asked are those of EVERY
relation the source's table has (`projectedRelations.ts` · `nearColumnsOf`),
whether or not an edge carries the clause at that moment: a later `link`
commit may add the edge, and the answer there must not depend on the order.
A table no relation touches asks nothing, as before; a relation whose edge is
`none`, or whose consumer has the column, now costs its one projection where
it cost none.

**The travel is a strategy per clause kind, and a walk's is identity.** A
point, interval, match or cell clause travels by SEMI-JOIN ([`travelBySemiJoin`](runtime/relations/travel.ts), the paragraph above). A NEIGHBOURHOOD clause travels by
IDENTITY (`travelByIdentity`): its `ids` are already keys of the far table —
the walk was taken over the edge two declared relations make
(`../def/relations.ts` · `neighbourhoodEndpoints`, law 7) and RECORDED the
node keys it reached — so where the edge's `via` holds the relations FROM the
source table on the clause's two endpoint columns (both, either order; their
far end is the consumer's declared key, the one column a relation may point
at) and that key is on the table's own list, the consumer receives `{ kind:
'match', field: <key>, values: ids }` with NO engine ask: `via.path` names
both relations in declaration order, `via.rows` is the recorded set's size
(nothing was asked, so there is no count but that), and `via.label` is both
declarations' words joined as the path is spelled (`, `) — present only when
both declare one, never half-said. Where that fails — an endpoint with no
relation onto this table (a third table joined by one end), or a key the rows
never carried (an empty landing) — the narrowed reading stands, exactly as it
did before any clause travelled. A walk over a bipartite pair (two endpoint
columns naming two different identities) cannot be asked in this version at
all — law 7 refuses it at the door — so it has nothing to travel and is not
this packet. WHY a walk is never semi-joined: a semi-join would re-derive
from today's rows the set the walk recorded, and truncate it to ONE endpoint
— on the disease desk an ego from Mumps ({Mumps, Measles, Rubella}) reached
the nodes as the distinct `source` of its two ties, {Measles, Mumps}, and
Rubella, only ever a target, was dropped; and because the nodes then saw a
`match` and not a walk, the seed focus and the alt-click-to-clear affordance
went with it. The record is the answer; the picture and the record cannot
drift. Nothing about the record changes for it: a record with zero asks is
still a record — `at` stamps apply, a re-land of the far table refolds it for
free, a seek reads it back.

```ts
// the node-link fixture (`../def/network.fixture.ts`): nodes flu, cold, strep; ties flu→cold, cold→strep;
// both relations declared — edges.source → nodes.id ('one end of the tie'), edges.target → nodes.id ('the other end')
await s.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'cold', cause }); // records ids: ['cold', 'flu', 'strep']
s.clausesFor('net~nodes');
// [{ from: 'net~edges', fromLabel: 'Disease network', response: 'filter',
//    clause: { kind: 'match', field: 'id', values: ['cold', 'flu', 'strep'] },      ← the recorded set, whole, in the walk's own order
//    via: { path: [edges.source → nodes.id, edges.target → nodes.id], label: 'one end of the tie, the other end', rows: 3,
//           from: { kind: 'neighbourhood', fields: ['source', 'target'], ids: ['cold', 'flu', 'strep'] } } }]
// a semi-join over `source` would have answered ['flu', 'cold'] — strep, a target only, dropped
```

**What every reader sees.** `clausesFor(consumer)` answers the travelled
clause with `ReachingClause.via` — the relations (`path`, one hop today: one
relation for a semi-join, a walk's pair for identity), the declared `label`
when every one of them has one, `rows`, and `from`, the clause the
source actually made (omit-never-deny: the consumer's window says the pick
became a set of far values, and how). `narrowed` is ABSENT for it — it was
judged, on a column the table has by construction, which `narrowedAt` asserts
rather than re-checks. `viewQuery`/`findInView` judge it as any match. The
overview states it in the SAME walk that states `narrowedFor`
(`reachedBySource`, one reach reading, `addressesOf`):
`activeSelections[i].travelled` / `clearedSelections[i].travelled`, keyed by
the consumer's address, each entry the travelled clause, its `via` and the
consumer's declared `label` (`labelAt`'s answer, `NarrowedAt.label`'s twin)
— a consumer is under `travelled` OR `narrowedFor`, never both, and the key
is absent when nothing travelled, so every overview before it is
byte-identical. `why({ kind: 'chart' })` carries `via` on the reaching-clause
row — and on the anchor row when the travelled clause is the newest thing
that shaped the chart (`WhySources.declaringVia`, the `declaringResponse`
precedent) — with the relation, `rows` and `values`: *the pick on the scatter
reached the years through planets.radius_ref → references.ref: 3 planets → 2
references*. The render tier folds the travelled clause and never joins
(`../../ui/src/contract/README.md`, Law 8); the chip and the Sheet say it
(`travelledWords`, `travelledSaid`) — and for a walk, which travelled by
identity, they quote no relation: *reached Diseases as the walked set · 3
disease values*.

```ts
// five planets, four references, one declared relation planets.radius_ref → references.ref
await s.dispatch({ verb: 'select', viewId: 'mass_radius~planets', field: 'pl_name', values: ['Kepler-22b', 'TRAPPIST-1e', 'HD 209458 b'], cause });
s.clausesFor('by_year~references');
// [{ from: 'mass_radius~planets', fromLabel: 'Mass–radius', response: 'filter',
//    clause: { kind: 'match', field: 'ref', values: ['ref-A', 'ref-B'] },          ← Kepler-22b and HD 209458 b both cite ref-A: 3 rows, 2 values
//    via: { path: [{ from: { table: 'planets', column: 'radius_ref' }, to: { table: 'references', column: 'ref' } }],
//           label: 'where the composite took its accepted radius from', rows: 3,
//           from: { kind: 'match', field: 'pl_name', values: ['Kepler-22b', 'TRAPPIST-1e', 'HD 209458 b'] } } }]
(await s.viewQuery({ viewId: 'by_year~references' })).count; // 2
(await s.overview()).activeSelections[0].travelled;
// { 'by_year~references': { clause: { kind: 'match', field: 'ref', values: ['ref-A', 'ref-B'] }, via: { path: […], label: '…', rows: 3 }, label: 'Discoveries by year' } }
```

**The sets move with the log, and no synchronous read asks an engine.** The
near values are held per LANDING COMMIT ([`travelledByCommit`](runtime/state.ts),
a `TravelRecord`: near column → values, no consumer in it), and the live sets
are derived from the records of the live commits at the cursor
(`travelledSets`: a live source through `activeFilterCommits`, a cleared one
an edge still `leave`s in force through `ClearedSelection.landedBy`). So a
clear drops the set with the commit, a second pick replaces it, a `link` edit
moves it, and a seek reads the earlier set back exactly as `rebuildFold`
reads the clauses back — no engine in the room, and `clausesFor`/`why()` stay
synchronous. That is WHY the engine's answers are kept by commit rather than
asked again at a seek: the fold is synchronous, and an answer that needed an
engine to seek would be a second live cursor.

**The rows move: folded again at the next door that can ask an engine.** A
record carries the data versions it was folded at (`TravelRecord.at`, every
declared table's `sources[table].version`, `null` for inline rows that never
move). A re-land through the refresh door (`../def/buildDashboard.ts` ·
`refresh`, which bumps the version — and moves the near values, or brings a
column the consumer lacked) makes the record stale, and a record that is
missing (a replayed selection on a table no relation touches, which has
nothing to ask) is stale by definition. `retravelStale` folds every stale LIVE
record again, and it runs at the doors that can ask an engine: `overview()`
(which is also how `replay` closes),
the read door `viewClauses` (so a window never judges a set folded over rows
that are gone), and every probe door before its own travel. The WINDOW: such
a door folds again only the selections live (or remembered by a `leave`
edge) where the cursor stands when it runs. Until one runs there, a
synchronous read (`clausesFor`, `why()`) at a position serves the set as it
was folded over the old rows — after a door at the tip too, for a selection
that is live only behind the tip: a seek back to it serves the old set, and
a replay of the log, which folds every landing over the rows it is replayed
onto, serves the new. Rows that arrive on a `growing` source are a re-land
too: until a door runs at the head (or at a commit whose extent holds them),
a synchronous read there serves the set without them, as on 3.1.0 — the
answer at the nearest earlier extent the fold kept a count at, its values
and its row count together, never one without the other. An
engine-side door at that position (`overview()`,
`viewQuery`, a selection) ends the window there
(`travelFold.session.test.ts`, W1) — stated here because it is a fact, not a
bug. WHY a version
stamp and not a registry of open sessions the refresh door would call:
`createSession` returns and forgets, and the version is already the one fact
a re-land moves and every read door reads (`version-moved`) — one owner.

**The far (consumer) side counts too, and costs an ask it does not need.**
`TravelRecord.at` stamps EVERY declared table's version, not only the
source's — so a re-land of the CONSUMER's table stales the record exactly as
a re-land of the source's does, even though the far table's rows cannot move
the near values: the set is IN-list of near values folded from the SOURCE's
rows, and the far table only supplies the column those values are matched
against. The next engine-side door re-asks the source anyway and folds the
same IN-list back — correct (the read is live, never stale in what it
answers), but one avoidable ask per re-land of a table that was never on the
near side. One stamp for both sides is the simpler law, and the packet did
not spend a second one chasing an ask that costs nothing when it is wrong.

**The engine would not answer.** A rejection or a throw on the travel's ask
leaves that consumer's set absent: the narrowed reading stands, the chip
still says "filtered nothing" with its reason unchanged (omit, never deny),
the act lands, and the refusal is filed beside it as a `needs-backend-data`
gap naming the relation and the consumer — *the match on
"mass_radius~planets" could not travel planets.radius_ref → references.ref to
"by_year~references" — the engine went away*. Never a throw out of a door. A
fold at a read door files nothing: a projection does not spend the ledger.

**Not this packet, said plainly.** ONE HOP: a path through a third table is
not on `LinkEdge.via` and is not travelled. ONE RELATION per SEMI-JOIN: a
pair joined by several travels the FIRST whose far column the target has — a
point, interval, match or cell clause on an edge table reaches the nodes
through `source` alone; a union over both ends for THOSE kinds is its own
packet (the walk is the one kind that does not need it: it travels by its ids,
above, and names both relations). The SET RIDES THE WIRE whole; no ceiling is
implemented, and `bench/via/README.md` states the measured size and the
honest alternative (the engine keeps the set, the wire carries its count and
a handle) that the number decides later.

### Which charts a selection reaches

A person who brushes one chart sees others answer: one filters, one dims, one
moves its view. The record holds only the brush; which charts the links send it
to is a fact of the link graph at the cursor. So the overview says it on every
read: each `activeSelections[i]` lists `reaches`, one entry per chart an edge
sends the selection to, with the response sent and how it arrived (`direct`,
`travelled` across a relation, or `narrowed`: that chart's table cannot judge
it). A cleared row lists the charts an edge still holds (`reaches` with `held:
'leave'` or `'excludeAll'`) and, under `released`, the views that a link in
force at the cursor connects to the cleared selection and that, under that
link's `onClear: 'showAll'` (the default), show all their rows again. That is
read at the cursor, not remembered from the clear: an edge that was `none` when
the selection was cleared and is set to `filter` afterwards lists its view.
Both lists follow the order the definition lists the views in: the views
`encodings` lists, in its order, then any view only `actors` names, in its key
order; each view, then its layers (`reaches.ts` · `definitionOrder`; the
`actors` object alone would put integer-like ids such as `2` and `10` first).
Empty lists are left out.

Three laws. It is **derived, never stored**: `reaches.ts` asks
`clausesReaching.ts` · `carryingEdges`, the same function `clausesFor`
re-phrases each clause from, inside the walk that states `narrowedFor` and
`travelled` (`reachedBySource`); no commit gains a byte, so a seek, an undo or
a link edit moves the answer, and at one position it is the same whoever acted.
It is the same after export, import and a seek to that position, a selection
made before a `link` across a declared relation included (it travels from that
commit on, on both paths: "A clause travels a relation", the law). It is
**one hop**: an edge carries the
source's own selection, never a response another edge sent, so with A→B and
B→C a selection on A reaches B only. It says **what is sent, not what is
drawn**: sent by the link; whether a chart draws it is not recorded (no
built-in chart draws `navigate` or a `mirror` of a range today). The screen
applies the same law (`../../ui/src/contract/selection.ts` ·
`selectionForView`); `../../ui/src/contract/selection.reachLaw.test.ts` holds
the two to one answer over generated graphs. Every per-view fact is kept in a
`Map` and the answer is a list, because a view id is the caller's text.

```ts
// links: A→B highlight, A→C navigate (linkDefault 'none')
await s.dispatch({ verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause });
(await s.overview()).activeSelections[0].reaches;
// [{ view: 'B', response: 'highlight', how: 'direct', label: 'Regions' },
//  { view: 'C', response: 'navigate', how: 'direct' }]
await s.dispatch({ verb: 'filter', viewId: 'A', field: 'units', range: null, cause });
(await s.overview()).clearedSelections[0].released; // ['B', 'C'] — both links are in force and `showAll`, the default
```

### Which kind each chart is

`overview().views[i].chartKind` is the kind the definition declares for the
view (`encodings[].chartKind`), echoed as written, the same string
`defFeatures(dashboard).views[i].chartKind` reads. A view that declares no
encoding has no key: the kind is never guessed from the channels. A frame says
its own declared kind; each layer's is on `views[i].layers[j].chartKind`. It
is the definition's, so no act, seek or refresh moves it
(`viewChartKind.test.ts`).

```ts
(await s.overview()).views.map((v) => [v.viewId, v.chartKind]);
// [['scatter', 'point'], ['bar', 'bar'], ['cluster', undefined], ['display', undefined]]
```

### How many rows a linked chart keeps

`reaches` says a brush on A filters B; it does not say what B now shows. The
answer is a count, and the session already makes it: `viewQuery({ viewId: 'B'
}).count`. An agent should not have to ask for a window per chart to learn it,
so the overview states it on the view when asked: `views[i].rowCount`, the
rows that chart keeps under the filters that reach it.

```ts
// links: A→B filter (linkDefault 'none'), 12 rows
await s.dispatch({ verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause });
(await s.overview({ rowCounts: true })).views.map((v) => [v.viewId, v.rowCount]);
// [['A', undefined], ['B', 7], …] — A is not filtered by a link; B keeps 7
```

**Who pays, and when.** Counts are asked for, not always paid. `overview()`
works them out only under `{ rowCounts: true }`; without it the overview asks
the engine nothing more, awaits nothing more and serves the bytes it served
before the key existed. `viz.whats_here` always asks, in every form, because
the agent is the reader this fact is for. The screen's adapter does not ask (no
component reads the count); it carries the key when a host's own overview has
it. When asked, the cost is one engine count per chart a filter reaches on the
first read at a position, and none on a repeat read there; a position no
filter reaches costs nothing and awaits nothing. There is no batch count on
`DataProvider`, so on a Worker or server engine each count is its own round
trip; a table's columns are read once per table and data version within a
pass.

It is **the window's count, by the window's path** (`rowCount.ts`, asking
`viewClauses`, the one law `viewQuery` reads): direct, narrowed and travelled
clauses alike, a cleared source held by `leave` (its last clause) or
`excludeAll` (nothing kept, so `0`). It is the full count under that
position's filters, never the size of a screen's window. It is **present only
where at least one filter clause reaches the chart**, live or held; a chart
nothing filters keeps its table, so read `sources[table].rows` there (and
`selectedRowCount` for the default table under every live selection). It is
**absent, not guessed**, for a frame's own address (it has no clauses), a
mapped column the table lacks, an engine refusal, a data refresh during the
read, or a gesture that landed while a count was out (that answer serves no
count, never one from the position before); a `0` is a real count. The next
read counts again, but under a steady stream of gestures, each landing while
counts are out, every answer can come back without counts. A layer is
not a `views` row, so a layer's count is not served; ask
`viewQuery({ viewId: 'net~edges' })`.

`selectedRowCount` is a different number: it ignores links (every live
selection the default table can judge filters it). `views[i].rowCount` is the
per-chart one.

**Kept per position.** The counts are kept for ONE position, under
`positionKey` (the same key the travelled sets use): the cursor, the cursor
commit's own extents, the links and clauses in force, each table's data
version and the record writes. A seek, a gesture, a link edit or a refresh
counts again. A table a host answers through `providers` has no data version,
so its rows can move with nothing in the key to say so: its count is asked on
every read and never kept. A runtime built by hand without `hostTables` keeps
no count over any table with no data version. Reading a count moves no cursor and adds no commit
(`rowCount.bytes.test.ts`). `bench/row-count` measures the cost.

**Behind the head, a count is read at the rows that position saw** — or not
judged at all. Every commit stamps the data version of EVERY sourced table
(`CommitRecord.data`, the default table first), and a count reads more than
its own table: its view's table AND the source table of every filter that
travelled a relation into it. One rule decides each of them, for the counts
here and for a claim alike (`positionRows.ts` · `rowsAt`): the commit's version
equals the table's now (or neither has one), or the source is `growing` now
and the commit stamped its extent (a growing reading only appends, so the
extent still names the same rows). A count is judged only where every table it
reads passes. Otherwise none of it is a guess: that view's `rowCount` is
absent (over the default table `selectedRowCount` is `null` and
`analyses[i].selectedRows` absent too, and an analysis with a `minPoints` floor
is not `ready`, `guardNotJudged` saying why), and `time.notJudged` lists each
table the counts read that does not pass, in the claim reader's words
(`data-replaced`; `version-unknown` when the commit names no version for a
table that has one — every second table of a log recorded before every table
was stamped; `version-incomparable` when either side uses a 3.x check). A refresh that brings the same version back is not a
replacement; neither is a formula column; an earlier version brought back
whole is read again. A `viewQuery` window there serves today's rows under that
position's clauses and lists the same tables in `notJudged` (the sheet does
not withhold its grid). At the head nothing changes; behind it over the same
data the answer is byte-identical to one from before this rule except for the
stamp itself, which now names every sourced table, a `minPoints` analysis
whose count the engine refused (not `ready`, `count-refused`, at every
position), and `unread: true` on the `tables` row of a sourced table nothing
on the dashboard reads (`pastCounts.bytes.test.ts`,
`pastCounts.relation.test.ts`); live and replay agree
(`pastCounts.property.test.ts`, `pastCounts.relation.property.test.ts`).

A table no source answers (inline rows, a derived or act-filled table) has no
version to compare and is read as before. A table a host answers through
`providers` has no version either: its count behind the head is served as
before, over the rows it answers now, with nothing to say they moved. Still
open, served over today's rows with no mark: `compare` (a count at a named
commit), `findInView`, `selectedRows()`, and the sheet's block cache and HTTP
sheet (which drop a window's mark); a plain `rows` table rebuilt with other
rows and the log replayed over it is served unmarked, as before (it has no
version). A growing log replayed over different data that still grows cannot
be told from growth by the version alone.

The record stamps every sourced table, but the screen's commit log marks a
commit `dataMoved` only for a table the dashboard reads
(`tablesTheDashboardReads`: every view's and layer's table, the declared
parent of a derived or act-filled table one of those is, both ends of every
declared relation). A sourced table outside it is `TableInfo.unread`; every
table a count reads at a position is inside it, because a travelled source is
a relation's end. A replay ends
on the last lineage it landed (the exported log does not carry the path), so a
replayed session can stand on another head than the live one; on the same head
the two serve the same.

### How many rows each selection keeps

`overview({ selectionCounts: true }).activeSelections[i].keeps` is
`{ table, rows, of }`: over the table the selection's view draws (`tableFor`:
a layer's own, the default table for a view), the rows that match this one
clause with every other selection ignored, of that table's rows. Both numbers
come from the one count `selectedRowCount` is (`selectedCount`, at the rows
this position saw), once with the clause and once with none
(`selectionKeeps.ts`). No kind is left out by kind: a point, a match (with or
without `exclude`), an interval (closed, open at one end, an end left out,
dates), a cell and a neighbourhood are each one clause the engine counts. A
**missing value** is counted as the engine's clause reader counts it
(`../data/predicate.ts` · `matchesClause`): a pick, a match and a range keep
no row whose value is missing, and an `exclude` keeps none either (SQL's
`NOT IN`).

Absent, never guessed: behind the head over rows that are not the commit's,
`keepsNotJudged` is `data-replaced`, `version-unknown` or
`version-incomparable` and the engine is not asked; where the engine could not
count (no engine here, or it refused the read, as it does for a clause on a
column the table no longer has) it is `count-refused`; a selection made,
changed or replaced while the counts were out is `changed-while-counted` (no
count is for the clause now in force; the next read counts it). So a row of an
overview that asked carries exactly one of the two keys. A
cleared selection is not in `activeSelections` and carries neither key on
`clearedSelections`.

**Who pays.** Only an overview that asks (`selectionCounts: true`; the agent's
`viz.whats_here` asks unless its `of` leaves `activeSelections` out — see
`../agent/README.md`, "How many rows each selection keeps" — and the screen's
adapter does not): one engine count
per live selection and one of the whole table per table they draw, on every
read, nothing kept between reads. Measured with the memory engine, three live
selections on one table, mean of five reads: the overview took 1.4 ms at
10,000 rows (0.7 ms without the counts) and 185 ms at 1,000,000 rows (69 ms
without).

```ts
await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
(await s.overview({ selectionCounts: true })).activeSelections[0].keeps;
// { table: 'data', rows: 8, of: 40 }
```

## Find is a read too, and it moves where you STAND (`findInView`)

`findInView({ text, from, direction, table?, viewId?, sort?, columns? })` answers `{ position, rowId?, ordinal?, matches, version, cursor }` — where the next match is, in the order the reader is already in.

**Nothing lands, and nothing moves.** A find is the narrowest read there is: it changes where a person STANDS in one fixed order — exactly as a scroll does — and the rows are the same before and after. No commit, no clause, no cause. That is what makes it safe to press repeatedly, and it is why the agent surface does not have it: an agent that wants fewer rows FILTERS (`dispatch`, an act with a cause on the log); a person looking for a cell wants their table left alone. `bench/surface` is byte-identical after this door was added, which is the measurement of that claim.

```ts
const found = await session.findInView({ text: 'lyme', from: 0, direction: 'forward' });
// → { ok: true, position: 5, rowId: 'inline#4193', ordinal: 1, matches: 812, version: null, cursor: 'c7' }
const window = await session.viewQuery({ offset: found.position, limit: 50 });   // the row is the FIRST one here
```

**One owner of whose eyes.** `viewQuery` and `findInView` resolve the view through ONE private helper (`viewClauses`): the table (a layer address defaults to the layer's own, a disagreeing `table` is `table-mismatch`), the view (`unknown-view`), the sort gate (`unsupported-sort`), the reaching clauses and the row key. Two questions about one view can therefore never disagree about what that view SEES — a find that saw one row more than the window would send a person to a row that is not on their screen. So an act changes what a find sees, and seeking back changes it back:

```ts
await session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100], cause });
await session.findInView({ text: 'form', from: 0, direction: 'forward' });   // matches: 4 — the filtered view
session.seek(before);                                                        // and back again
await session.findInView({ text: 'form', from: 0, direction: 'forward' });   // matches: 8
```

**The position IS the offset, and the identity IS the window's identity.** `position` is 0-based in the view, so it is the `offset` a window opens at to show that row; `rowId` is minted by the same two facts a window mints it from (the declared key's value, else `<version>#<source index>`), so a grid can mark the row it was sent to. `ordinal` and `rowId` are present exactly when `position` is not null — `position: null` with `matches > 0` is the honest end of a walk (no match THAT WAY, some the other way), and nothing here wraps: the CALLER asks again from the other end and says so ("wrapped to the top").

**The default columns are the TEXT ones at the cursor.** A person typing letters means the columns that hold letters, so the default is the projection's `string` columns. A host may name others — a number column is searched as its digits — and a column whose type the tally never settled (`unknown`) is not searched unless named. No text column to look in at all is `no-columns` with a sentence, never a silent search of everything.

**An engine that cannot answer it is refused in words.** Only an engine can say where the next match is without walking the table, so the session never scans rows on a provider's behalf: a provider without `find`/`canFind` (the stub engines) is `{ ok: false, reason: 'unsupported-find', rejected: 'the server engine cannot find — filter instead' }`. Everything else is the window's own vocabulary, plus the engine's `bad-find` for a malformed ask (`src/data/README.md`, "A find is a READ, and it is a TEXT question"). The version is read beside the provider and re-checked after the answer, exactly as a window's is: a refresh in between is `version-moved`.

## Counting the rows under one mark (`countMark`)

`countMark({ viewId, field, value })` answers how many rows of the view's table
have `field` equal to `value`, under the selections that reach the view, and of
how many: `{ ok: true, viewId, table, rows, of }`. It is a read, like
`findInView`: no commit, no cursor move, no gap. It uses the same private
`viewClauses` helper, so it counts what the view sees. It asks the engine twice
(with the mark's `match` clause and without it), and checks the version as a
window does: a refresh in between is `version-moved`. An engine that refuses a
count answers `notJudged: 'count-refused'`; a view not judged at the cursor
answers its `notJudged` list. The agent's `hover` tool is built on it.

It refuses, and never throws. The query is read as plain own data, each field
once, and no getter is run (`markQuery.ts`): anything else is `bad-query`. The
value must be a text, a finite number or true/false (`null`, `NaN`, a record
or a list is `not-a-value`). An unknown view or field is refused with the
closest names under `nearest`, and a value of the wrong type for the column is
`unaddressable-value`, in the words `dispatch` files for the same value.

```ts
await session.countMark({ viewId: 'bar', field: 'category', value: 'B' });
// → { ok: true, viewId: 'bar', table: 'data', rows: 4, of: 12 }
```

## Counting the rows of a view, or of one column (`countRows`)

`countRows({ viewId, field? })` answers how many rows a view holds under the
selections that reach it (`of`), and how many of them hold a value in `field`
(`rows`). A cell holds a value by the library's one rule,
`describeTable.ts · holdsValue`: null, a missing cell, `NaN` and an invalid
Date hold none. With no `field`, `rows` is `of`: the whole view. The answer has
the shape `countMark` gives: `{ ok: true, viewId, table, rows, of }`. It is a
read with the same law: the private `viewClauses` helper, the version checked
after the engine answers (`version-moved`), `notJudged` when the engine refuses
or the view is not judged at the cursor. A whole view is one engine count. On
an engine that runs SQL a column is two counts, the second under an `IS NULL`
point: the landing writes `NaN` and an invalid Date as NULL there
(`../data/landing.ts`), so that count is the rule and no cell leaves the
engine. The memory engine keeps a `NaN` in the row and no clause names it, so
there the column's cells are read back under the same clauses, at most
`COUNT_ROWS_READ_LIMIT` (100,000) of them, and judged one by one. Past the
limit, or when the engine hands back fewer cells than it counted, the column is
not judged: `{ ok: true, viewId, table, notJudged: 'over-limit', note }`, the
note naming the rows and the limit (`RowsCountResult`). Never a count of part
of the rows. The agent's `hover` tool uses it for a look at a
whole column or a whole view.

It refuses, and never throws. The query is read as plain own data, and no
getter is run (`markQuery.ts · rowsQueryOf`): `viewId` a text, `field` a text
when given, anything else `bad-query`. An unknown view, or a field that is no
column of the view's table, is refused with the closest names under `nearest`.
Any column of the table is admitted, drawn or not: the session does not know
which columns a chart shows.

```ts
await session.countRows({ viewId: 'scatter', field: 'price' });
// → { ok: true, viewId: 'scatter', table: 'data', rows: 30, of: 40 } (10 rows hold no price)
await session.countRows({ viewId: 'scatter' });
// → { ok: true, viewId: 'scatter', table: 'data', rows: 40, of: 40 }
```

## An act that names `asOf` lands only at that position

`asOf` (the stamp `whats_here` serves) is judged at the act door, and judged
again just before the commit is written. Each probe door (point, match,
interval, cell, neighbourhood) reads the engine between the two, so another act
can land meanwhile; the second judgement, with nothing awaited before the
commit, refuses it as `stale-offer`, in the same words. So two acts naming one
stamp can never both land (`offerAtCommit.test.ts`). A `navigate` may name
`asOf` too, and is judged the same way: a layout note's door is synchronous,
and a navigate with a `window` reads the engine first, so it is judged again
before its commit. A session that requires an offer never requires one of a
navigate. The agent's `clear_all` (one act) and
`open` send each step with the position it expects, so the session is the one
that refuses a step the record moved under. A clear of several selections is
judged at its position BEFORE it reads what is in force there: a clear read
elsewhere clears nothing, and is refused whole.

## An act is bound to the position it read

An act that names no `asOf` is bound too: to the position it READ. An act
reads the session (its rows, its selections, the cursor), may await the engine
(a column list, a travel, a walk, an analysis run), and then commits. If the
history moved in between — a seek back, a step forward, a fork, a clear,
another act landing first — a commit at the new place would claim an act on a
state it never saw. So every door that awaits before its commit judges, just
before it and with nothing awaited between, that the session still stands
where the act opened (`heldGuard`; the position is `PublicationScope.readAt`,
the cursor when its invocation opened). If it does, the act lands exactly as
before: same records, same microtask (`actAcrossAJump.test.ts` pins the ticks).
If not, it lands NOTHING — no commit, no column, no budget row, no chart — and
answers the one refusal of a moved position, `stale-offer`, in words that name
both positions:

```ts
await session.dispatch(pick, {}); // its engine read is held open, and meanwhile the person seeks back to s1
// → { ok: false, verb: 'select', rejection: { code: 'stale-offer', op: 'select', target: 'bar',
//     detail: 'the history moved while this act ran: it read the session at o-s2, and the session now stands at o-s1, so nothing landed — run it again' } }
```

The doors: the five probe forms, `reencode` (one channel and several), the
three `describe` forms that read the engine (set, propose, accept), a
`navigate` with a `window`, `analyze` / `declareAnalysis` (judged before the
budget is spent), `proposeChart`, `bringOver` and `undo` (a move during the
engine read of the act they send refuses under that act's own op — `select`,
`filter`, `reencode`; only a move in the few microtasks before the act is sent,
while the plan is read, refuses under `bringOver` / `undo`),
`adoptPath` (each step lands only where the adopt's own last step left it; a
step that meets a moved position is refused and every later step is not sent),
and `applySaved` (each act it sends lands only where its own last act left the
session; an apply that landed nothing answers `{ ok: false, rejected }`, never
`ok`; one that moved later lists every refused clear and every act not sent in
`refused`, in words that say which clears and conditions already landed). An act named by `asOf` is judged by that first, in its own words,
as before. A door with no await between its read and its commit (`annotate`,
`link`, a layout note, a `decline`) cannot be moved under and is unchanged.
The position is the cursor, as the stamp is: a history moved away and back to
the very position an act read lets it land. Two acts read at one position: the
first to reach its commit lands, the other is refused. A replay is not judged
this way: it re-performs the log in order on its own walk.

## A person's yes or no on an act (`dispatch` options, `approvedAct.ts`)

`session.dispatch(action, { as, agentCall, approval })` takes an approval
beside the act: `{ by, approver?, asOf? }`. It says that the HOST stated this
actor approved the act. The library verifies nobody. The approval never comes
from the act itself: a key named `approval` inside an action or its cause is
not read as one.

- **It is recorded on every commit the act lands**, as `approval: { by,
  approver? }` (`../log/README.md`). With no approval, every commit, answer
  and checkpoint keeps the bytes it had.
- **A malformed approval is a refusal value**, `guard-failed`, filed before
  anything is judged or moved. The door does not throw.
- **`approval.asOf` is the position the approver was shown.** The session
  judges it as it judges an act's own `asOf`: at the door, and again just
  before each commit is written. A moved position is refused as
  `stale-offer`, and nothing lands. It is judged and never recorded. In a
  session that requires an offer it also stands as the act's offer when the
  act names none; in any other session it does not, so an approved act on a
  view that does not exist is still refused for the view.
- **An act that lands no commit has nothing to approve.** A fork, a bookmark,
  a navigate to a view, and a window reset that changes nothing are refused
  (`guard-failed`) when an approval is stated, and land as before without one.
- **A replay carries none of the original's.** A step brought over or an
  adopted path is a new act; the approval of the original stays on the
  original.
- **`adoptPath(name, { approval })` and `proposeChart(input, { approval })`
  take one too.** An adopt records it on every commit it lands, a proposal on
  both of its commits. A proposal judges `asOf` at its door and again just
  before its two commits, which are written together: a moved position lands
  neither. An adopt judges `asOf` at its door and refuses whole
  (`stale-offer`, one gap and one side act) when the session stands
  elsewhere. For a call that the agent port held, it also refuses whole
  (`guard-failed`) when the path has other steps by now (`shownPath.ts`). After
  that each step is expected where the adopt's own last
  step left the session. If another act lands between two steps, the steps
  already landed stay landed, with the approval; the step that met the moved
  position files its `stale-offer` gap, and it and every later step are
  reported `applied: false` with that sentence and are not sent. The adopt
  still answers `ok: true` — its `ok` means the adopt ran — so `applied: 0`
  with moved reasons on its steps means nothing landed. With no
  approval the same holds (an act is bound to the position it read), in the
  sentence of a moved history: `… so the steps it adopted stay landed and the
  rest of the path was not adopted — run it again`.
- **With an approval, an adopt stops at the first step that does not land**
  (`yesEnds.ts`), for whatever reason: the step is refused, it throws, it lands
  nothing here, or it is a chart. It also stops after a calculation whose commit
  landed and not all of its columns, or not its table: that step is
  `applied: true`, and its own gap says why. A later step can rest on it, and its
  approver was shown it after that one. So what lands is always the first steps of
  the path. The rest is reported `applied: false` and not sent, and one
  `guard-failed` gap names the step. With no approval the adopt goes on after such
  a step.
- **The session takes the approval as stated.** It does not check that the
  approver is someone other than the act's author: `by: 'agent'` beside an
  agent's act is recorded as given.
- **The position names the cursor only.** `asOf` is the stamp of the commit
  the session stands at. Data that changes under an unchanged cursor is not
  a moved position.
- **Another analysis under the same name moves no cursor either**, so a yes to
  run one is held against the analysis itself. The agent port notes on the
  approval which one stood there when the call was prepared
  (`shownAnalysis.ts`), and the session refuses the act (`guard-failed`) when
  that is not known to be the same by then. What counts as the same is said
  under [a step carried to another path](#a-step-carried-to-another-path-declares-nothing).
  The note is on the approval object itself, so a host that wraps `dispatch`
  or `adoptPath` hands that object on as it was given. An act that a host sends itself, with an
  approval and nothing prepared, is judged by its position alone.

A person's no lands no commit. The agent port's prepared call declines
through a symbol door (`declineAct`), which no tool argument and no public
method reaches. It files one gap with the code `declined`, whose sentence says
who declined, the host's label for them, what was declined when it was not
one act (the tool and its steps: `declined by user ("reviewer-7") —
open, 2 steps: "not now"`) and the reason in quotes, and it
writes one `refused` act in the ordered journal when a host opened one
(`orderedHistory/README.md`). That act holds the same words for what was
declined (`what`), and its sentence says them: `agent: was declined by user:
open, 2 steps, because "not now"`. The reason is cut at 300 characters. The gap
row is the host's to read: the agent's port gives a count of gaps, never
their sentences (`../agent/README.md`).
`GAP_CODES` holds `declined`, so the ledger's per-code counts
(`GapLedger.byCode`) have a `declined` key, zero when nobody declined.

`overview({ selectionActors: true })` adds `approvedBy` to an active
selection whose landing commit holds an approval. It is absent otherwise.

## Clearing every selection: one act, one commit (`clearAllAction`)

"Clear all" is ONE act, so it is ONE commit, or nothing. `clearAllAction(cause,
clear = 'all')` builds it: the clear form of `select`,
`{ verb: 'select', viewId: 'selections:clear', clear: 'all' | viewIds, cause }`
(`clearAll.ts`). The verb list stays at eight; the form is told apart by its
`clear` key, as the cell form is by `fields`. The session reads it once
(`readClearAsk`), against what is in force HERE:

| in force (of what it names) | what lands |
|---|---|
| none | refused, `guard-failed`: "nothing to clear — no selection is in force here" |
| one | the ordinary clear of that one, byte for byte what a single clear lands |
| two or more | ONE commit under `selections:clear` (field `*`, value `null`, kind `point`) whose `clears` names each selection — its view, kind, field, and a pair kind's two columns — in the order the overview lists them |

The commit is judged once (`asOf`, an approval's position, the move guard)
and lands whole or not at all. The log mints one cleared clause per entry on
the selection port, so each view and each mounted adapter hears its clear; a
listener that throws is filed ONCE for the commit (`onSelectionUpdateFailed`,
the first error), never once per view. A fold reads it as a clear of every view it names
(`branches/fold.ts` · `keysOf`, `foldStateAt`; the session's `rebuildFold`),
so one step back (`stepBackTarget`, the screens' undo) has every selection back
at once. `undo(id)` of it is refused (`not-undoable`, in words naming that
step): undo cannot put several selections back in one act yet. A bring-over
replays it as the same act (`PlanRecipe` `clear-selections`).

The words are one sentence: "cleared 3 selections: price, region, date"
(`orderedHistory/sentence/clearAllWords.ts`, the list cut by `listed`), with
one owner, `commitBody`: the chip, the value and the history sentence all read
them there. With the host's `labels`, each selection is followed by its view's
chart label, so two views on one column read apart: "cleared 2 selections:
category on "Sales", category on "Stock"".

Logs written before this keep their bytes and their meaning: a clear-all then
landed one ordinary clear per selection, under one `correlationId`, and those
still replay and fold exactly as they did, and are still said together
("cleared 3 selections"). Only the exact view id `selections:clear` is
reserved: a definition that names it is refused. Every reader keys on the id
AND `clears` (`isClearAll`), never on a prefix, so a view of another
`selections:` name, or an older record on a host view named `selections:clear`
(it has no `clears`), is an ordinary selection. The log admits `clears` on one
shape only (`log/clears.ts` · `clearsCarrierProblem`: that id, kind point, field
`*`, value `null`), at the write and on import, and only as a list of two or
more selections that never names `selections:clear` itself.

`clearAllActions(selections, cause, group?)` stays: one ordinary clear act per
selection, by the per-kind rule a single clear uses (`clearAction` in
`wire.ts`). The ui adapter's `clear` uses it for one view, and `clear_all` and
`clearAll` use it when one selection is in force.

## Export is a read that carries its address (`exportFromSession`, `exportWindows`)

Two laws, and neither of them is about files.

**Copy and export are READS, not acts.** Nothing lands on the log. Downloading
the sheet does not change what the dashboard says, so there is no act to record
and no commit to cite — and `readOnly` on a surface does not close this door,
because a read was never the thing `readOnly` guards. What leaves the system
carries its ADDRESS instead: an `ExportReceipt` naming the table, the view, the
version, the cursor, the sort, the columns, the count, the range that actually
left, whether it truncated, and the clauses that reached the view
(`ViewQueryResult.clauses`, already on the session's answer). The receipt exists
so a reader can return to the exact state the file was read at — **the cursor is
the address, the clauses are the courtesy copy.** The courtesy copy never carries
`ReachingClause.fromLabel`: a receipt is a `.receipt.json` a reader may hold long
after the def that named it changes, and a stale label baked in would have it
claim a name no declaration carries any more. `from` (the address) is the durable
fact; a label is presentation, resolved fresh from the live def by whoever reads
the receipt back through the session.

**The walk and the receipt live HERE, in the library.** A consumer that
re-derived the pagination, the RFC 4180 quoting and the receipt would be a
second author of one law. `exportWindows(ask, opts)` walks any door of the shape
`(offset, limit) => window | refusal`; `exportFromSession(session, opts)` is that
walk over `viewQuery`. Both are pure formatters over a read, so they ride this
barrel and get no subpath of their own (`../../PACKAGING.md`, Law 3: a subpath is
only for a symbol whose PRESENCE changes what the barrel costs). The UI's whole
job is to place a form beside the grid — `ui/src/sheet/ExportRows.tsx`, on the
`AddColumn` precedent — and hand the two files somewhere.

**Two versions never share a file.** A version, a cursor or the PROJECTION that
changed between pages refuses the WHOLE export (`reason: 'moved'`), the same
all-or-nothing discipline Law 1 above states for acts: half of one version
stapled to half of the next is a file no receipt can address, and page 2's rows
written in page 1's columns would be blank cells under a receipt that names the
wrong ones. `ExportWalkRefusal` is the whole vocabulary the WALK itself mints —
five words, beside whatever code the door's own refusal carried:

| `reason` | what happened | the sentence |
|---|---|---|
| `'moved'` | the version, the cursor, the projection or the count changed between pages | *the table moved while exporting (version v1 → v2) — export again* |
| `'misaligned'` | a page answered a window starting somewhere other than where it was asked (a door that ignores `offset`), or more rows than were asked for (a door that ignores `limit`) — the rows cannot be walked in order, and a file of one page repeated is not an export | *the table answered a window starting at row 0 where row 2 was asked for …* |
| `'short'` | a page answered no rows while rows remained: the end the count promised cannot be reached | *the table answered no rows at offset 2 while 3 of 5 remained — export again* |
| `'option'` | `pageRows` or `rowCeiling` was given and is not a finite number (`NaN`, an infinity, a string; `null` counts as omitted): no page is asked for. `NaN` used to export an empty body under a receipt saying it had not truncated | *the export option rowCeiling must be a finite number of rows, and NaN is not — nothing was exported* |
| `'count'` | the door's count is not a whole, non-negative number of rows, or is smaller than the rows the door itself answered. A bad count used to be read as 0: an empty view and a complete file, over rows the door had delivered | *the table answered a count of NaN, which is not a whole number of rows this file can state exactly — nothing was exported* |

`EXPORT_ROW_CEILING` (200,000) is a POLICY, not a measurement — a 200k-row ×
~10-column file is tens of megabytes of text, the practical size for one
in-memory string handed to a browser download — and the receipt SAYS when it
truncated. Omit, never deny.

**A cell is text, and no cell may abort an export.** `cellString` has ONE owner
and it is one layer down — `src/data/cellText.ts`, re-exported from
`vizfootprint/session` under the name it had here first. WHY it moved: the same
text form is what a copy puts on the clipboard AND what a FIND matches against
(`findInView`), and a find lives below the session — a search that read a cell
differently from the export would be a second answer to one question. It names every
value shape a row can hold and throws for none: an invalid `Date` reads
*Invalid Date* (`toISOString()` on one throws), a nested `BigInt` rides as its
digits, a circular value names itself. One throw here would escape the walk and
freeze whatever awaited it over a single odd cell. Nothing is locale-formatted —
`toLocaleString` would make the same number two different files on two machines.

**A formula-shaped cell rides through as it reads.** A cell beginning `=`, `+`,
`-` or `@` is exported unchanged, and some spreadsheets EVALUATE such a cell on
open (the "CSV injection" class). That is the reader's concern, and it is stated
here rather than fixed: prefixing a quote would change a person's data to protect
their spreadsheet, and a body that no longer matches the rows its receipt
addresses is the worse lie. A host that needs the mangling owns it — the rows are
right there in `ExportResult.body`.

```ts
const res = await exportFromSession(session, { table: 'data', columns: ['id', 'price'], format: 'csv' });
if (!res.ok) return res.rejected;   // 'the table moved while exporting (version v1 → v2) — export again'

res.names;                          // { body: 'data.csv', receipt: 'data.receipt.json' }
res.body.split('\n')[0];            // 'id,price' — the ENGINE's projection (a declared key rides every window)
res.receipt.cursor;                 // 's3' — session.cursor(): seek here and the numbers come back
res.receipt.count;                  // 17   — what the view holds
res.receipt.exported;               // { start: 0, rows: 17 }
res.receipt.truncated;              // false; true would mean the first 200,000 of a larger count
res.receipt.clauses;                // [{ from: 'scatter', clause: { kind: 'interval', field: 'price', … }, response: 'filter' }]
```

Pinned by `export.test.ts` (the quoting matrix, the paged walk, the ceiling, the
three refusals, and the cells that used to throw) and `exportSession.test.ts`
(the same rows `viewQuery` answers, in the same order, with the session's own
cursor on the receipt).

## One gesture on a node — the `neighbourhood` select

A node-link's most ordinary gesture selects a node **and the ties inside the set it walks to** — the induced subgraph, which is exactly the edge set the chart brightens for that gesture. That is one act, so it lands ONE commit, over a value recorded whole (`source IN (…) AND target IN (…)` over the edges table). So it is a selection KIND of its own (`kind: 'neighbourhood'`) for the reason the `cell` is one, never two composed clauses: two clauses would be two acts and two records of half a question.

```ts
await session.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'Salmonellosis', cause });
// one commit: kind 'neighbourhood', field 'source ↔ target', fields ['source','target'],
//             value { seed: 'Salmonellosis', derivation: 'ego', hops: 1, ids: ['Salmonellosis', …the 12 it co-occurs with] }
//             the rows: every tie BETWEEN those 13 — a neighbour's tie to a 14th disease is one hop further out
await session.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: null, cause });   // and cleared
```

Five laws.

1. **The act names an ENDPOINT, and the map names the other one.** `field` is one endpoint column of the acting view's own table (the EDGES table — a clause names columns of the table it is judged against, and this predicate is "both ends are in the set"). The other end is read off the declared relations, in declaration order, so a gesture on either end lands the same bytes (`../def/README.md`, law 7). The node table is reached FROM there, through the relation the endpoint declares — nothing infers a join from the rows. Every refusal is a sentence and lands nothing: `"edges.weight" is not an endpoint — the endpoints of "edges" are source, target` · `table "nodes" declares no relation, so "id" is not an endpoint …` · `no column "ghost" in table "edges"`.
2. **The walk runs ONCE, when the act lands, at the cursor.** It reads `allRows` over the edges table under the clauses of the OTHER views on that table — its own is left out, because a view is never filtered by its own selection (the crossfilter law), and reading under the last walk would answer about the ego net that walk left behind rather than about the graph the gesture was made on. Derived columns are resolved, so a walk over a column an analysis landed is walked over what is really there.
3. **The answer is recorded WITH its question.** `value` is `{ seed, derivation, hops, to?, ids }` — the materialized set, the seed included. A read at a cursor answers about THAT cursor and the rows may move, so a record carrying only the seed would re-walk today's rows and answer a question nobody asked; the question rides beside the answer so the act stays legible and could be walked again. The clause tier keeps only the answer (`ids`), the way a match's clause keeps only its `values`.
4. **A walk is DECLARED, never assumed.** Every other kind is assumed of a view that declares no capability; this one is not — nothing about an undeclared view says it has an edge to walk, and an assumed walk would put an offer on every chart in the cockpit that no gesture could answer (`../links/voice.ts`). A view that can be walked from says so: `capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }]`. The act door reads the same helper the offers do, so the two can never differ: `view "net~edges" declares no capability, and a neighbourhood selection is never assumed — declare encodings: ["neighbourhood"] on it`.
5. **Everything else is the vocabulary it already had.** It rides the `select` verb (the vocabulary stays at 8 verbs), the same fold key (`selection:${viewId}`, last-wins per view), the same clearing rule (`seed: null`, the one spelling of cleared) and the same branch-on-act parent, so branching, `compare`, `seek` and replay are untouched by construction. A saved picture carries the whole question and RE-ASKS the walk over today's rows when it is applied (saved logic, not a saved answer — which is why `clauseOfLive` is handed the landed commit's value: the clause alone cannot say what it walked from); a `bringOver` or `undo` of one re-asks it the same way, and a clear of one is kind-faithful — a cleared neighbourhood, pair and all.


### Which walk — one value shape

`walk` on the act says WHICH walk to run from the seed. Absent means one hop of `'ego'`, so every caller written before the other two existed lands the same bytes and the same record. The three below are **UNDIRECTED**: either end joins, whether or not the dashboard declares a direction. The two that follow one have names of their own ("Upstream and downstream", below), because a walk that went one way under the name `component` would answer a different question under the same recorded name.

```ts
// EGO — the seed and everything within `hops` of it. `hops` is the distance ASKED (1 or 2).
await session.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', walk: { derivation: 'ego', hops: 2 }, cause });
// value { seed: 'flu', derivation: 'ego', hops: 2, ids: ['flu', 'cold', 'strep'] }   ← seed first, then by distance, then row order

// PATH — the nodes IN ORDER from the seed to `to`, a shortest path, ties broken by row order.
await session.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', walk: { derivation: 'path', to: 'strep' }, cause });
// value { seed: 'flu', derivation: 'path', hops: 2, to: 'strep', ids: ['flu', 'cold', 'strep'] }   ← `hops` is the length in EDGES
// no path at this cursor?  { …, hops: null, to: 'measles', ids: ['flu', 'measles'] }  ← the two nodes, and no tie: the honest picture of "nothing joins them"
// `to` equal to the seed?  { …, hops: 0, to: 'flu', ids: ['flu'] }                    ← the trivial path

// COMPONENT — everything joined to the seed, however far.
await session.dispatch({ verb: 'select', viewId: 'net~edges', field: 'source', seed: 'strep', walk: { derivation: 'component' }, cause });
// value { seed: 'strep', derivation: 'component', hops: 2, ids: ['strep', 'cold', 'flu'] }   ← `hops` is the FARTHEST node's distance
```

**The picture is the same predicate for every walk: BOTH ends inside the recorded ids** — the induced subgraph over the set that was walked. For an ego set or a component that keeps the CHORDS: a tie between two of the seed's neighbours has both ends in the set, so it is in the picture (which is what a reader sees brightened). A path has none to keep — an edge between two non-adjacent nodes of a *shortest* path would BE a shorter path — so a path's picture is the path's own ties, and a `hops: null` path keeps no edge at all. A self-loop on a node of the set is a tie inside the set like any other.

```ts
// edges a—b, b—c, a—c (the chord), c—d
{ seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b', 'c'] }        // keeps a—b, b—c AND a—c: b—c joins two neighbours
{ seed: 'a', derivation: 'path', hops: 2, to: 'd', ids: ['a', 'c', 'd'] }  // keeps a—c and c—d: exactly its own ties
```

`hops` MEANS a different thing per derivation, and that is the point: for an ego walk it is the question, for every other walk it is part of the answer (which is why none of them may be TOLD one — `select.walk.hops is only asked of an "ego" walk …`). `to` belongs to a path and to nothing else, and it is REQUIRED there: a value that names no node (`null`, `undefined`) is missing, not a node. Every OTHER value is a node, including the falsy ones — `0`, `''` and `false` are ids a key column really holds — and a node id is compared, never coerced: the number `1` and the string `"1"` are two nodes here and stay two in the ids the commit records (`../network/ties.ts`, `sameKey`: the adjacency map's own SameValueZero law, `NaN` included). Two hops is the most an ego walk is offered — a POLICY of this build, said as one in its own refusal, because past two hops an ego set is most of any real graph; for everything reachable, ask for the component.

#### Upstream and downstream

Two walks follow the edges, on a dashboard whose relations declare which end is the source ([`../def/README.md`](../def/README.md#relations--the-edges-between-tables), law 8). They are the directed twins of the component: they go all the way, take no `hops` and no `to`, and record the farthest distance they reached.

- **`'upstream'`** is everything that leads to the seed.
- **`'downstream'`** is everything the seed leads to.

A small bakery, where each row of `steps` turns one item into another. `uses` is the source column, `makes` the target column:

```ts
// wheat > flour,  flour > dough,  water > dough,  dough > bread,  dough > pizza,  bread > toast
const ask = { verb: 'select', viewId: 'recipe', cause } as const;

await session.dispatch({ ...ask, field: 'uses', seed: 'dough', walk: { derivation: 'upstream' } });
// value { seed: 'dough', derivation: 'upstream', hops: 2, ids: ['dough', 'flour', 'water', 'wheat'] }
await session.dispatch({ ...ask, field: 'uses', seed: 'dough', walk: { derivation: 'downstream' } });
// value { seed: 'dough', derivation: 'downstream', hops: 2, ids: ['dough', 'bread', 'pizza', 'toast'] }

// ONE step needs no walk: a point on the column at that end.
await session.dispatch({ ...ask, field: 'makes', value: 'dough' });   // what leads straight to it: flour > dough, water > dough
await session.dispatch({ ...ask, field: 'uses', value: 'dough' });    // what it leads straight to: dough > bread, dough > pizza
```

[Run this example](../../examples/directed-network.mjs).

The rows a directed walk keeps are exactly the edges it walked: an edge out of a node reached downstream always leads to another node reached, and upstream is the mirror. The act names either endpoint column and lands the same bytes. A column that belongs to two edges names the one declared first, so name the column that only the wanted edge has. Sometimes there is no such column. Three edges over the columns `s, t`, then `t, u`, then `s, u` share every column, so no gesture can name the edge declared last. Keep that edge in a table of its own, or give it a column that no other edge uses.

On an edge that declares no direction the walk is refused with what to declare, as a `guard-failed` gap, and nothing lands. A saved selection that holds one is judged the same way before anything is cleared. The agent menu names the two walks only on a dashboard that declares a direction. A record that holds one still replays anywhere, because the recorded `ids` are the predicate. If the definition later swaps its two ends, the record keeps its old rows, while a saved selection and an undo walk again and follow the new ends. Versions 11.0.0 and 11.1.0 replay and name it too, over a definition without `end` (they refuse that key), and refuse by name to run it again.

**A date is one node.** Rows rarely share a `Date` object, so the walk door hands every `Date` endpoint of one moment to the walks as one object. A `Date`, ISO text and a plain day all name it, on both engines ([the rule](../network/README.md)). The body names the seed, `to` and every id as the edges hold them, and a date by its ISO text. So the seed is always one of the ids, and the record reads the same live and after a save.

**A ceiling on what a commit records.** The ids land IN the commit value and ride every replay, wire projection and saved picture, so a walk that would record more than `NEIGHBOURHOOD_ID_CEILING` (10,000 — a policy, not a measurement) is REFUSED with the count and a remedy, and nothing lands: `result-too-large: the component of "n0" holds 24,113 nodes, past the 10,000 one commit records — filter the edges first, or select by a column instead`. It is its own gap code because no re-reading of the declaration repairs it — the repair is smaller data or a smaller question. The ceiling lives at the walk's own door (`neighbourhood.ts`, `walkNeighbourhood`), so a saved picture's re-ask meets the same refusal the first ask did.

**The wire re-asks the same question.** A saved picture, a `bringOver` and an `undo` re-ask the walk they RECORDED — a picture saved with a path re-walks a path (`wire.ts`, `walkAsked`: for an ego body `hops` is the question and is asked back; for every other walk the recorded `hops` is the answer and never is). A body naming a derivation this build does not mint is re-asked VERBATIM, so `applySaved` refuses it by name before anything lands — quietly running a different walk under the recorded name would be worse than the refusal. Read as a CLAUSE that same body still selects by its recorded `ids`; that law belongs to `../data/clauseFromWire.ts` and is untouched.

Not in this version: a directed walk with a distance or a far end, hops past two, weighted or shortest-by-cost paths, all shortest paths (one is answered, deterministically), community detection, a walk over a self-join (the relation door still refuses one), and a walk from a view whose own table is the NODE table (its clause would name columns the table does not have).

## Gestures on a drawn network (`bindNetwork`)

**Experimental.** [bindNetwork.ts](bindNetwork.ts) turns a gesture on a drawing of a network into one ordinary act. A gesture names a mark by its position in the [picture](../network/picture/README.md) it was made on, and is handed over with that picture. The act carries the key cell the row holds: a number, a text, `true` or a `Date`, never text made from it.

| Gesture | Act |
|---|---|
| press a node | a point on the node table's key |
| press an edge | a point on the edge table's key (`columns.edgeKey`). Without a key, a cell on its two ends, which takes every row that names those ends in that order. The intent says how many lines that is |
| press with `add` | the mark joins the values selected on that key, or leaves them. An edge without a key is pressed as without `add`, and empty space keeps what is selected |
| walk from a node | a `neighbourhood` select with the `walk` of the gesture |
| draw around nodes | a match on their keys, through `bindMarkPicker` |
| press empty space, or clear | one clear of the two layers |

1. **A press on what is chosen lets it go.** Nodes and edges with a key are answered by the one rule the charts use ([pressed.ts](../selection/picking/pressed.ts)): a press on one of several narrows to it, a press on a node that is left out takes it back, and with `add` a set keeps its polarity until its last value goes, which is the ordinary clear. A walk is let go by the same walk from the same node. Another walk from there is a new question.
2. **What was pressed is read at the press, and what is selected when its turn comes.** Gestures land one after the other, so a quick second press lets go. A `clear` and a press on empty space need no picture: hand over `undefined`. Any other gesture without one answers `miss`.
3. **Nothing to do is nothing recorded.** A mark that is not drawn, an area with no node in it and a clear with nothing selected answer `miss` and never reach the session. A refusal by the session comes back in its own words, as `result`.
4. **A host that has only `dispatch`** passes `selections`, the overview's `activeSelections`. They must hold a step by the time its `dispatch` resolves. Where they follow later, a quick second press starts from the set before the first. Without them a second press selects again, and a press with `add` selects one.

**On a map of a network with boxes** ([one map at a time](../network/README.md#boxes-inside-boxes-one-map-at-a-time)) the picture carries its map, and the same binding follows this table. Going inside is an ordinary point select on the node layer. There is no act of its own for it.

| Gesture | Act |
|---|---|
| press a box, here or beside, also with `add` | a point on its level column, so its map opens |
| press a node, or a box with nothing inside | a point on its key. Beside, its own map opens with it chosen |
| press the chosen node again | the pick of this map: the node is let go and the map stays. On the first map, a clear |
| press empty space, or clear with the picture | a chosen line is let go first. Then as the row above |
| `{ kind: 'open', path }`: a step of the path, or one map up | the pick of that map. `[]` clears the node layer. A chosen line stays |
| press a line of one row | as without boxes, in the edge layer. The map stays |
| a walk, an area, a press on a line that stands for others, on a box no pick can open, or on a key read as empty | none. The answer is `refused` with a `sentence` |

5. **What is so already is not recorded.** The same box or the same step pressed twice is one act and one `miss`.
6. **A press is judged against the map it was made on**, because the picture is handed over with it. So it never means a box of a map that opened since.
7. **A box that no pick can open gives way.** A step of the path to such a box opens the nearest one around it that opens.

## Saved selections are saved logic (`saved`, `saveSelection`, `renameSaved`, `forgetSaved`, `applySaved`)

A saved selection is the whole picture a person had filtered to, written as data: one condition per view — which chart, which field, which test on the value — plus who saved it, when, and the data version it was made on. It lives BESIDE the log (the dashboard's store, shared by every session), never in it: saving lands nothing on the rail. `saveSelection(name, { live: 'all' } | { viewId } | { conditions })` names it; `applySaved(name, cause, { mode })` is the act — one ordinary select or filter commit per condition, all under one cause ("applied saved selection <name>") and one correlation id; `replace` (the default) clears the other live filters first so the picture comes back, `layer` adds to what is selected. The answer is honest per condition: what landed, what was cleared, and every condition that could not land with its sentence (a view no longer on the dashboard, a field the table lacks). Every picture carries its own short id (`p1`, `p2`, …), minted by the store, which NEVER MINTS A NUMBER TWICE (forgetting frees the name, not the number: words written at another moment in the history link that id, and the forget guard only sees the words on screen at the cursor); `by`/`at` are the CREATION stamp and never move, and a rename records `editedBy`/`editedAt` beside them — which is why the list, ordered by `at`, never reorders under a rename. A note's `@[name]` ref carries that ID (its `label` keeps the words the writer typed); a click applies it, never seeks.

Under a session that requires offers (`requireOffer`), an apply answers the current offer itself, recomputed before every commit it lands — the person chose the picture, and the offer is only the position's stamp, the same law `undo` and `bringOver` keep; an apply that landed nothing and answered `ok: true` would be an act that did not happen reading as one. Four laws at the moment of apply: it is JUDGED FIRST — a condition on a view that is gone or a column the table no longer has is refused before anything is touched, and an apply that could land nothing clears nothing (`ok: false`); a picture names a view ONCE (a second condition on the same view is refused at save); the clears a `replace` makes are marked `replacedBy` in their cause, so a link's `onClear` never remembers them — no ghost of the old picture survives; and `layer` is per view — a condition on a view already selecting replaces that view's clause, it does not union within it. Renaming is FREE, even while notes link the picture — they link its id, so nothing breaks; only the words an anchor shows may go stale, and the library never rewrites prose. Forgetting IS refused while words on screen link it, since the link really would break: the sentence names them (`"coastal" is linked from note n1, dashboard — change the link in the words first`). Undo is per commit today; the correlation id lets the rail fold the batch.

**The rows a picture holds, for a pointer (`savedRows(id)`).** A phrase that cites a saved selection lights its rows while it is pointed at (`ui/src/linkedPhrases`), and a hover is a list of row ids on a named table, so the session answers three things, every one of them through the ONE window read `viewQuery` uses (`windowOf`: whose eyes, the version read beside the rows and checked after them, the ids a window names rows by, `notJudged`), with the picture's conditions ANDed on:

- `rowIds` — the default table's rows that pass every condition, the table as it stands (`viewId: null`): the rows applying the picture would leave.
- `related` — the same rows on another table, only through a relation the session holds between the two (declared, or the one an aggregate minted back to its parent, `relationsAt`): that table's rows whose far column holds a near value of a held row, by its own ids. A row id is never carried across tables bare — two tables keyed `1..N` share every id and none of the rows. A table no relation joins gets nothing; one joined by two or more gets nothing (choosing would be a guess). WHERE ONE ROW STANDS FOR MANY, the mapping carries coverage: a row there is wholly in the picture only when every source row it stands for is held (counted over the source rows sharing its near value, a second window with the same limit), else it is listed in `partly` — an aggregate's poetry group, when the picture holds the paperbacks but poetry also holds a hardback. A consumer draws such a row `some`, never `all`.
- `views` — per address that draws rows, how many of the rows on its table its OWN window keeps (`reach: 'rows'`, `held`, `drawn`, and `partly`, how many of those are only partly in it), or why it draws none (`unrelated`, `ambiguous`, `not-here`). Per view, because crossfilter leaves a view's own clause off: after `select shelves = atlases`, the shelves view still draws every poetry row, and one global count would have called them filtered out.

It is a READ: nothing lands, the cursor does not move. What it cannot answer exactly it refuses in words, never with fewer rows: a picture the store does not hold, a condition on a view that is gone or on a layer over another table, a walk (asked again only when applied), a column the table no longer has, a window refused (`engine`) or a table refreshed while read (`version-moved`), and more than `SAVED_ROWS_LIMIT` (10,000) rows on any table.

```ts
await session.savedRows('p1');
// → { ok: true, savedId: 'p1', name: 'poetry', table: 'books', rowIds: ['2', '4'],
//     related: [{ table: 'loans', rowIds: ['1', '3', '5'], via: { near: 'id', far: 'book' } }],
//     views: [{ viewId: 'shelves', table: 'books', reach: 'rows', held: 2, drawn: 2 },
//             { viewId: 'ledger~loans', label: 'loans by month', table: 'loans', reach: 'rows', held: 3, drawn: 1 }] }
await session.savedRows('p9'); // → { ok: false, savedId: 'p9', reason: 'not-held', rejected: 'no saved selection "p9" is held' }
```

**The rows a moment selects, for a pointer (`rowsAt(commitId)`).** A commit is a moment, and every moment has a SELECTION IN FORCE: the selections the fold holds at that commit (`selectionsAtTip`, the read `compare` and the travel fold already use). Those conditions pick rows exactly as a saved picture's conditions do, so `rowsAt` hands them to the SAME read (`savedRows.ts` · `readRows`): the same refusals, limit, per-view counts and relations, with the same `version-moved` honesty. An agent's note cites the steps it rests on, so a phrase citing a step lights the rows that step was looking at. **They are the rows that stood at THAT commit, never the cursor's.** Each table the read reaches is judged by the one rule for reading a position again (`positionRows.ts` · `rowsAt`, which the claim reader and the counts at a past cursor use): a growing source is read at the extent the commit recorded, so a row that arrived after it is never one of its rows, at the head or behind it; a table whose data version moved since the commit is refused in the claim reader's words, `data-replaced` (`the rows of "sales" were replaced since this step, so the rows it picked are not known`), `version-unknown` or `version-incomparable`, never answered with today's rows. Each view's count is what that view draws NOW of those rows (the rows both then and at the cursor, the narrower extent), so the cursor's own judgement (`notJudged`) is never put on the moment's answer. Three more rules only a moment has: a commit the session does not hold is refused `not-held` (`no commit "s9" is held`); a moment with NO selection in force picks no rows and is refused `no-selection` (`no selection was in force at this step`), never answered with every row, since lighting everything would claim a choice nobody made; and a commit on another path is read, because the fold at that commit is still the selection in force there. Whether words citing it may be followed there is the linked words' rule: a commit a claim judges `off-branch` is drawn broken, and a broken link lights nothing. A walk in force is refused as the saved read refuses one, in a moment's words (`… is a walk, asked over the rows of that step, and a pointer does not walk it again`), and so is a selection made on a layer over another table.

```ts
await session.rowsAt('s2');
// → { ok: true, commitId: 's2', table: 'books', rowIds: ['b2', 'b5'], related: [], views: [ … ] }
await session.rowsAt('s1'); // a step that cleared the last selection
// → { ok: false, commitId: 's1', reason: 'no-selection', rejected: 'no selection was in force at this step' }
```

Persistence: a host reads `session.saved()` and puts the pictures back whole with `session.restoreSaved(list)` (or `dashboard.restoreSaved`) — judged, never re-stamped: id, who, when, any edit stamp, and on-what survive the round trip. A record keeps the id it arrives with when no other record holds it; when it carries none, or one already taken, the store names it and says so in `reidentified` — an id is never quietly overwritten. Not here yet: a "saved on version 3, applied on version 5" sentence in the UI, a group undo, a one-update-at-the-end seam for an apply of many conditions, and the rail's family filter that hides non-act commits.

## A note's `actorMeta` is the lane's label, not its writer

A note (`note:<id>`) commits under the lane `prose:note:<id>`, and every commit of that lane carries the same `actorMeta`, `{ actor: 'user', label: 'a note' }` (`namespaces.ts · NOTE_ACTOR_META`). It is the lane's label, NOT who wrote the commit: the log keeps one meta per lane, ever (`SourceRegistry`), so it cannot name a writer per commit. Who wrote each commit is its cause, `cause.requestedBy` (an agent's note reads `agent` there). Whose words they are is the record's `author` (`{ kind: 'human' }` or `{ kind: 'agent', model? }`). A reader that credits words reads those two, never `actorMeta` (`notes.test.ts`).

## Bookmarks are names on moments (`bookmarks`, `bookmark`, `describeBookmark`, `renameBookmark`, `forgetBookmark`, `restoreBookmarks`)

A bookmark is a name (and a description) on a commit, plus who made it and when — kept beside the log, never in it. Bookmarking lands no commit, starts no branch and saves no state; several bookmarks may sit on one commit; a name points at one moment. The `bookmark` dispatch verb is the same act. `bookmarkViews()` is the wire's view of the same bookmarks — the bookmark's `id`, its `label`, the bookmarked `commitId` (also `at`), the commit's position `ts` (`-1` when the bookmark names a moment this log does not hold), and the CREATION stamp: `by`, and the time under the name `madeAt`, because this view already spends `at` on the moment a bookmark NAMES (a place in the history) and the store spends it on a time on the clock. The stamp is there because `restoreBookmarks` requires it: a projection that drops a fact the store holds and a restore needs leaves its consumer stamping a provenance it cannot vouch for, which is a door discarding its own answer one field over ([`../../ui/src/adapter/README.md`](https://github.com/footprintjs/vizfootprint/blob/v14.0.0/ui/src/adapter/README.md), law 3). `whats_here` carries the records as `Overview.bookmarks`. Every bookmark carries its own short id (`b1`, `b2`, …), minted by the store — which never mints a number twice, for the reason a picture's never is — and that is what a note's `@[bookmark]` ref links: renaming is FREE, even under a link. `by`/`at` are the CREATION stamp and never move; a rename and `describeBookmark` (which is how a bookmark's words change) record `editedBy`/`editedAt` beside them, so the list never reorders. Forgetting IS still refused while words on screen link the bookmark — that link really would break. `restoreBookmarks` puts bookmarks back whole for a host's persistence, keeping a free id and naming any record it had to re-id (`reidentified`), and refusing a commit the session's log does not hold — `dashboard.restoreBookmarks` has no log to check against, so a host's own record is taken as it stands.

## A layout note is an ACT, and it is INERT by construction (`layout:${scope}`, LY-1)

An arrangement — which preset the cockpit is in, which cell is focused, what order the cells are in, how a sheet is sorted, where a third-party desk's panes sit — lands through the `navigate` verb under the synthetic identity `layout:${scope}`, with `field` = the prop and `value` = a plain string. **No verb was added for any of it.** The commit is recorded, cause-tagged and fold-carried (`rebuildFold` → `activeLayouts`, last-wins per (scope, prop)), so a seek, a path switch and a bookmark all restore the arrangement that was in force — and branch-on-act gives each path its own.

**THE LAW, said out loud because it is what makes the whole tier safe: after any layout act, no row's standing changes anywhere.** A layout note has no state key at all (`../branches/fold.ts` · `keyOf` returns `null` for this namespace), so it never enters `activeFilters`, never moves a row count and never reaches `foldDiff`. If rearranging cells could move a number, that would be catastrophic — so it is a test over the rows themselves and not a sentence (`runtime/layout/layout.test.ts`, *"AFTER A LAYOUT ACT, EVERY ROW'S STANDING IS UNCHANGED"*).

That inertness is now **checkable as well as true**. `../branches/fold.ts` exports `LayoutViewId` (`` `layout:${string}` ``) and `DataViewId<Id>`, which resolves a layout identity to `never`; a filter door typed `Id & DataViewId<Id>` refuses one at COMPILE time (`ui/src/adapter` · `SessionView.emit` / `clear`), and the run-time half is the namespace reservation — no view can be declared under `layout:`, so a probe there is a typed `needs-view` gap. The type lives beside `keyOf` deliberately: one owner, so a namespace added to the inert list is a namespace the type learns about in the same edit.

**The doors.** `SessionView.setLayout` serves the cockpit's three props and `setSheetArrangement` a sheet's four; a scope this library never heard of goes through **`setLayoutNote({ scope, prop, value, words })`**, which the other two are wrappers over. Three things it gets right that the fixed-prop doors did not: the HOST owns the words that reach the rail (a machine list is not a sentence a reader can account for); it HANDS BACK its refusal (`Promise<DescribeOutcome>`, so a host learns its act did not land without re-reading the fold) in the session's own words, judging only the one thing the session cannot see — that the act has words at all; and the one list codec it offers (`ui/src/layout/arrangement.ts` · `cellOrderToLayoutValue`) is the same one the cockpit's own order rides, so one prop never grows two grammars.

The session judges four things and files a typed `guard-failed` gap for each, never a silent drop: a bare `layout:` scope, a missing or blank prop, a value that is not a plain string, and a value over `LAYOUT_VALUE_MAX`. It does NOT judge scope or prop MEMBERSHIP — a layout vocabulary is the host's, which is exactly what lets a third-party desk have one.

## A view's window is a layout note (`navigate` with `window`)

A person zooms a chart to look closer. That is attention, not a decision, so the record keeps it the way it keeps an arrangement: `navigate` on a declared view with `window: { x?: [lo, hi] | null, y?: [lo, hi] | null }` lands ONE layout note under `layout:window:<viewId>`, prop `window`, through the layout's own landing (`landLayoutNote`). No commit shape, verb or checkpoint part was added, and a session that sets no window writes the bytes it always wrote. Without `window`, a `navigate` on a declared view lands nothing, as before.

```ts
await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-05', '2020-01-15'] }, cause });
(await s.overview()).views.find((v) => v.viewId === 'trend')!.window; // { x: ['2020-01-05', '2020-01-15'] }
await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: null }, cause }); // the whole x range again
```

- **It filters nothing.** The note's key is inert in the fold, like every layout note: twin sessions, one with random windows set, agree on every count, `keeps`, `selectedRowCount` and selection (`viewWindow.session.test.ts`, generated).
- **A channel left out keeps its window; `null` removes it.** The stored value is the whole window after the act, so the layout fold's last-wins rule gives the window at any cursor: a seek restores the earlier one and each branch keeps its own. An `undo` of a window act is refused like any layout note's (`planUndo`, "not-undoable"); stepping back is a seek.
- **One door and one judge.** The plain layout door refuses the `window:` scope (`guard-failed`, naming the window door), so a window lands only through `navigate` with `window`. The ask is read ONCE into plain data by the library's reader for caller input (`../meaning/readData.ts`: own data properties only, a getter is refused and never called, a throwing Proxy is a sentence), and that copy is what is judged and stored. A bring-over or an adopted path re-lands a recorded window through the same door (`askOfRecorded`): a channel the record set on another column than the target shows is refused. A reset (`null`) of channels holding no window lands nothing, the answer of a `navigate` without one; a reset on a view that can have no window on either channel is refused as a set is (a host sends the whole window, `null` where it shows none, so a histogram's count axis is never a refusal on its own).
- **Judged at the door** (`windowAsk.ts`), each refusal a `guard-failed` sentence, an unknown view a `needs-view` with `nearest`: the view is declared and is not drawn in layers; the channel is `x` or `y` and the view shows a column there; that column's `ColumnFacet.type` is `'number'` (two finite numbers) or `'date'` (two strings that name a moment by the rule a `filter` range reads its ends by, `momentOf`; an end a range would refuse, such as `Jan 5 2020` or `2024-02-30`, is refused in the range's own words); low end strictly first, two dates by the range rule's exact order (`momentOrder`, so `…00.0001Z` to `…00.0009Z` is a window, as it is a range). The bound words have one owner, `viewWindow.ts` · `boundsIssue`, which the door, the projection and the history sentence all say. A bar's, a box plot's and a histogram's extent is read from zero (`ZERO_ANCHORED_KINDS`, asked through `zeroAnchorsChannel`), so a window on that axis is refused with that reason; a histogram's bin axis is a position and may take one. A column whose cells are ISO strings is typed `'string'` and is refused as a category axis.
- **Served as a projection of the one fold, by the same judge** (`windowOfView`): `ViewInfo.window`, absent when no window is asked for. A record can come from a replay or another writer, so each stored channel is judged again before it is served: while the channel shows another column than the one the window was set on, or the rules refuse it (a y window on a bar, numbers on a date column), it is not applied and `ViewInfo.windowNote` says why. The codec reads SHAPE only (`boundsShape`: two finite numbers or two strings), so each channel is judged alone: a recorded x whose end no range reads (`2020-02-30`) is not applied, its `windowNote` and the history sentence name that end in the range's words, and a y beside it keeps its window. A value the codec cannot read at all is served as no window plus a `windowNote`, never as a guessed range. `overview().layouts` does not carry the `window:` scope: the typed `window` on the view is the one place.
- **What the session does not know.** Which channels the chart on screen can draw is the renderer's (`canPanZoom`), and no route carries it to the session today; `ViewInfo.window` is the range the view was ASKED to show, and a chart that cannot draw it says so on screen.
- **A window act moves the position.** It lands a commit, so in a session that requires an offer an act prepared before it is refused as stale (`viewWindow.session.test.ts`, V5).

## A view's sort is a layout note (`navigate` with `sort`)

A person clicks a table header; an agent asks for the most expensive first. The order of the rows changes what "the first row" is for everyone who reads the view next, so a sort is a recorded act: `navigate` on a declared view with `sort: [{ field, dir: 'asc' | 'desc', absent?: 'first' | 'last' }, …]`, first key first, `[]` for the table's own order. It lands ONE layout note under `layout:sort:<viewId>` (prop `sort`), served back as `ViewInfo.sort`.

```ts
await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'price', dir: 'desc' }], cause });
(await s.overview()).views.find((v) => v.viewId === 'table')!.sort; // [{ field: 'price', dir: 'desc', absent: 'last' }]
commitWords(s.log.records[0]!); // 'sorted table by price, highest first, missing last'
await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause }); // the table's own order again
```

- **The shape.** The library's own sort key (`SortSpec`, the one every engine orders a window by), in a list: TanStack Table's sorting state (`{ id, desc }[]`) in the library's names, with TanStack's `sortUndefined` as `absent`. The record writes every key whole, `absent: 'last'` too, so it holds exactly the order the view was asked to apply.
- **The whole order replaces the one before.** Each act records the entire order, so the layout fold's last-wins rule gives the order at any cursor: a seek restores the order of that position, a branch keeps its own, a replay serves the same order. The order the view already has lands nothing, on every door: clearing a view with no sort, asking again for the sort in force, and an undo or bring-over that would re-land it (the answer is `ok` with no `commit`; with an approval it is refused, there being no commit to approve).
- **Undo re-lands the order before it.** A plain layout note is inert to `undo`; a sort is not, because the state before it is known: the last sort of the same view on the commit's own path, or none. `undo(sortCommit)` re-lands that order through the sort door, with `revertOf`; `conflicts` names the sorts of that view on the cursor's path the commit's path does not hold.
- **Only on a view that orders its rows.** `viewSort.ts · ROW_ORDERING_KINDS` is the one list of chart kinds that do (today `table`); a view that declares no encoding is drawn by the host and takes a sort too. A sort on a bar, a line or a map is refused in words with nothing landed, and a stored one (an older record) is not applied, with a `sortNote` that says why; `[]` still clears it.
- **One door and one judge.** The plain layout door refuses the `sort` prop of a `sort:` scope, naming the sort door; any OTHER prop under that scope is the plain layout note it always was (an older log may hold one): it lands, replays, is served in `overview().layouts` and is brought over as before; a bring-over and an undo re-land a recorded sort through the same door. The ask is read once as plain data (no getter run). Refused in words: not a list, more than 8 keys, a key with another part, a field that is not a column of the view's table, a direction other than `asc`/`desc`, an `absent` other than `first`/`last`, a column named twice, a layered view or a layer address, a window and a sort in one navigate, a value too long to record.
- **Served by the same judge** (`sortOfView`): a stored sort this version cannot read, or one naming a column the table no longer has, is never served as `sort`; the view shows its rows in the table's own order and `sortNote` says why. A sort is applied whole or not at all.
- **It filters nothing.** A table draws it (`VizTable`, `RenderState.sort`); how a host draws a view with no declared encoding is the host's.
- **A sort act reads the table first**, so it is bound to the position it read: if the history moves while it runs, nothing lands (`actAcrossAJump.test.ts`).

## Law 2 — a fold result is DETACHED (`overview`, `viewEncodings`, `ledger`, `gaps`, `links`)

The FOLD derives what may responsibly be claimed now; a LENS serves a bounded
view of that fold to a reader. The law: **a reader never holds the object the
system is still using.** If it does, the reader can change what the dashboard
believes without a commit — and then what is on screen is no longer derived
from the trace, which is the one thing this library claims.

Three surfaces were breaking that law, and all three are one bug wearing three
hats — a *cached* thing handed out by reference:

```ts
dashboard.def.meta.title = 'HIJACKED';        // stuck. the def was documented frozen and was not

const enc = session.viewEncodings('scatter');
enc.x = 'FORGED';
session.viewEncodings('scatter').x;           // 'FORGED' — the live cached object

const ov = await session.overview();
ov.links.edges.push(forgedEdge);
(await session.overview()).links.edges.length; // 37, not 36 — with zero commits in between
```

None of them work now. Each throws a `TypeError`, and the next read says what
the trace says.

### Freeze or copy — chosen per surface, on cost

There are two honest ways to detach, and they cost different things (the helper
and the reasoning live in [`src/detach`](../detach/README.md)):

| surface | how | why this one |
|---|---|---|
| `dashboard.def` | **freeze**, once at build | The MAP is still: declared once, read by every fold, lint and overview, written by nobody. A copy per read would be the most expensive possible way to say something true forever. |
| the materialized link graph, and `overview().links` | **freeze**, once at build | `applyLinkOverrides` hands back the base graph BY REFERENCE when there is nothing to lay over it — which was the bug. A reference to something nobody can change is safe, and it keeps a call made several times per gesture free. An overlaid graph is frozen too; only its new edges are actually walked, since the base is already frozen. |
| `viewEncodings(address)` | **freeze**, where the fold stores it | Read several times per view per `overview()` and once per encoding edge. The fold only ever REPLACES these maps (`set(id, {...current, …})`) — it never writes into one in place — so freezing where they are stored costs nothing and a copy per read would not be free. |
| the effective-encoding and `fits` memos | **freeze**, where they are built | A memo is a cached object by definition, and `overview()` hands both to a reader. Rebuilt whole when their key changes, never written into. |
| `ledger()`, `gaps()`, `refs.events()` | **copy** the list, **freeze** each row | These are lists the session still APPENDS to, so freezing the list would stop the session working — but the rows inside are shared with the list, so each is frozen where it LANDS (an audit row, like a commit, is finished the moment it is written). All three are cold enough that a copy per call is the right trade. |
| `dashboard.sources` | **copy** | The one build-time record that MOVES: `refresh()` replaces a table's entry. |
| `saved()`, `bookmarks()` | **copy** (already did) | Store records a host may hold across edits. |
| a table's `rows` and inline `source.at` | **neither, on purpose** | Bulk data the AUTHOR still owns — the demo in this repo declares `data: { data: { rows } }` and keeps drawing its own chart from that same array. Every provider copies the rows at build, so nothing the dashboard reads is affected. Stated rather than hidden. |

### The sweep

Every getter that could hand back a cached object, a store's own array, or a
graph by reference was checked. Fixed: `Dashboard.def`, `Dashboard.sources`,
`Dashboard.engines`, `Dashboard.notes`, `Dashboard.journal()` and its entries,
`runtime.keys`, `applyLinkOverrides`/`materializeLinks`, `session.viewEncodings`,
the encoding and layout folds, the effective-encoding and `fits` memos,
`session.ledger()` (and the FDR rows inside it), `GapLedger.rows()`,
`BranchRefs.events()`, the registered chart views behind `charts()`, and
`overview()`'s `sources` / `journal` / `fdr.ledger` / `paths.events`.

Already correct and left alone: `saved()`, `bookmarks()`, `bookmarkViews()`,
`layouts`, `clausesFor()` (it copies each clause), and the journal records,
which this repo was already freezing by hand — the law was known here, just not
applied evenly. Also closed while passing: `BranchRefs`'s `Head` record, which
`head` and `state()` hand straight out (flat, replaced whole on every move, so
a freeze where it is assigned is enough). The one deliberate exception left is
a table's bulk `rows`, for the reason in the row above. Pinned by
`detached-folds.test.ts`.

**Detaching cuts both ways**, and this is the half that is easy to miss: a
frozen thing is safe to hand out, but it is not safe to have TAKEN. The commit
log copies the `value` a caller passes before it freezes the record — a
multi-select hands in the array the UI is still holding, and without the copy,
landing the commit would freeze the caller's own array under it. See
[`src/log/README.md`](../log/README.md), Law 1 ②.

A second-order bug fell out of this sweep and is worth remembering: spreading
an object EVALUATES its getters. The async builder used to layer its refresh
door on with `{ ...dashboard, refresh }`, which quietly froze a build-time copy
of `sources` the moment `sources` became a getter. `assemble` now takes the
refresh door as a parameter, so there is one dashboard object literal and no
place for that to happen again.

**A ledger row's p is printed one way.** `formatPValue(p)` (owned by `src/fdr`, beside `isPValue`, re-exported here because observing FDR is this barrel's half) gives `p = 0.0312` at four decimals and `p < 0.0001` below that, so a row never reads `p = 0` or `0.0000`; anything `isPValue` refuses reads `no p`. The ledger panel, the compare view and the demos all print through it.

```ts
import { formatPValue } from 'vizfootprint/session';
formatPValue(0.0312); // 'p = 0.0312'
formatPValue(0);      // 'p < 0.0001'
```

## Law 3 — the conformance law: folding as you WALK equals folding a REPLAY

The fold a session builds incrementally while a person walks (each door writing
its own bit of state as an act lands) must equal the fold rebuilt from nothing
but the commit log. If those two can disagree, "the dashboard explains itself"
is a story about the walk and not about the record — and a replay, a seek, a
shared link and a restored session each show something the trace cannot account
for.

`conformance.test.ts` is that law, written as a test. It drives one session
through a varied sequence — a point select, an interval filter, a match select,
a cell select, a clear, a re-encode, a link edit, an analysis, prose, a layout
move, a fork and a seek — capturing the fold after every act. Then it
serializes the log, replays it into a fresh session on a fresh dashboard, seeks
to each of those moments, and asserts the folds are equal.

```ts
const walked = buildDashboard(def()).createSession();
const { tip } = await walk(walked);              // the fold the DOORS built

const replayed = buildDashboard(def()).createSession();
replayInto(replayed, deserializeLog(serializeLog(walked.log.records)), tip.cursor);

expect(foldOf(await replayed.overview())).toEqual(tip.fold);   // ← the law
```

**EQUAL means** every surface the fold produces: the live selections and the
commits they came from, the cleared selections a link's `onClear` still
honours, the filters as a prose basis states them, each view's own and
effective encodings, the link graph, the layout arrangement, and every view's
prose and open proposals — at the same cursor.

**What may legitimately differ**, and why none of them is a fold: wall-clock
stamps (a replay happens later, by definition); `cause.replayed`, which a
replay ADDS and is the honest marker of the second run; HEAD, which is where
the walker is standing rather than what the fold says; the gap ledger, which is
a session-local record of what this walker asked for and did not get; the
`timestamp` of an FDR ledger row, which is the session's own clock (the rows
themselves are carried by `session.replay` — law 6, "The error budget comes
with the log"); and the stores
beside the log (saved pictures, bookmarks, the data journal), which live on the
dashboard and have their own persistence doors.

Materialized columns used to be on that list too, and no longer are on the
door this test walks through. `replayLog` rebuilds a log into a LOG and runs
nobody's code, so a column it never wrote is honestly absent. `session.replay`
(law 6) re-performs the acts that WROTE a column, at their own positions, so a
column-producing analysis folds identically on both sides — and what it could
not re-perform is a gap rather than a silence. (A materialized column that is
present is branch-scoped either way, and that scoping is one mechanism, not
two: see [`../data/README.md`](../data/README.md).)

One caveat, stated because it matters: a fold read after a `seek` is ALREADY a
rebuild, so comparing that to a replay compares `rebuildFold` with itself and
proves nothing. The test therefore compares the fold the doors built as each
act landed. It was checked against five deliberate fold bugs (dropping the
layout fold, the cleared-selection memory, the link-edit fold, the encoding
fold and the prose fold) and catches all five.

The test used to have no door to walk through: it re-committed every record
through `session.log` by hand — fifteen lines of record fields — and then
sought, which is what `replayLog` does at L1. That workaround was the evidence
the seam was missing. It is `session.replay` now (law 6), and this test is its
first consumer; what the law asserts did not change.

## Law 4 — commit identity is per DASHBOARD, not per session

A commit id (`s1`, `s2`, …) is minted from a counter on the dashboard runtime,
beside the saved-picture and bookmark stores — because those stores NAME COMMIT
IDS and are shared by every session on the dashboard. Two sessions used to both
mint `s1`, so a bookmark made in one silently resolved to a different act in the
other. A session's own log therefore has gaps in its numbering, which is
correct. The full law, the reproduction and a worked example are in
[`src/log/README.md`](../log/README.md), "Law 2".

### A session id is unique within its dashboard, and nowhere else

A session id (`sess1`, `sess2`, …) is minted the same way, from a second
counter on the same runtime. Each `buildDashboard` / `buildDashboardAsync` call
makes its own counter (a refresh keeps it), the counter is not written to the
log, and a replay does not raise it. So:

| two sessions on …                          | their ids            |
|--------------------------------------------|----------------------|
| one dashboard                              | `sess1`, `sess2`     |
| two dashboards, even of one definition     | `sess1`, `sess1`     |

The library keeps no store by the id, and it hands it out in one reference: a
compact analysis result's `retrieval: { kind: 'host-required', sessionId,
analysisId }` (`AnalysisRetrievalReference`, `../agent/compactAnalysis.ts`),
which asks the host to keep the full result. An `analysisId` is the
definition's own name, so two dashboards of one definition hand out the same
reference. Every grant, the ordered-history reader, the selection-changes
reader and the overview reader hold the session OBJECT and compare it by
identity, so the history reader of one dashboard's session refuses the other's
history even when both are `sess1` (`./sessionId.test.mjs`). The id is also
served as `basis.session`: within one dashboard it tells two sessions apart. A host that keeps parts, references or answers across more than one
dashboard keys them by its own name for the dashboard as well as the id. The
library takes no such name: none of its own stores outlives one dashboard.

## Law 5 — a read at a cursor must answer about that cursor

The session has two pointers. `_head` is the tip of the branch acts extend;
`_cursor` is where you are standing and looking. `branchPath(cursor)` walks the
parent chain and hands back the root→cursor prefix — everything this position
could have seen — and `rebuildFold` refills the fold from exactly that.

The commit log, though, is not a line. It is a tree, and `this.log.records` is
every commit on every branch of it. The [runtime reads](runtime/README.md) reach
for that array, and until this section they were not marked: some of them were
asking a question the whole tree answers, and some were asking a question only
the cursor's prefix answers, and nothing in the code said which was which.

**The door, so a reader never has to decide silently.** `commits(scope)` is
how anything outside the session reads the trace — the scope is a REQUIRED
argument, because the two answers are two different claims and the whole point
of this law is that the code should say which one it meant:

```ts
s.commits('path');       // root -> cursor: everything THIS position could have seen
s.commits('anywhere');   // every commit on every branch, in arrival order
```

The two words are this law's own, deliberately: `'anywhere'` rather than
`'history'`, because a reader can hear "history" as *the past* — the commits
behind the cursor — which is the very ambiguity the law exists to remove. The
door and the law now say the same thing, so reading one teaches the other.

`log.records` is still there (the trace is a public, frozen, append-only
array), but a consumer reaching for it is a consumer answering this law's
question in its own head. The demo did, in three places, and the cockpit
adapter had baked `readonly log: { records }` into its own session contract for
want of anything better to ask for. Two of those reads genuinely wanted the
whole history (a branch map draws every lineage; a citation check asks whether
an id names a commit at all) and one wanted the path (the last six acts, handed
to an analyst as context — which after a seek used to include acts from a
branch the dashboard was not standing on). One door, one word at the call site,
and each of them now says which.

**The rule, in one line:**

- A read that answers **what is true**, or **what happened**, is about a
  position — scope it to the cursor's branch prefix.
- A read that answers **what exists anywhere in this history** is legitimately
  whole-log: an existence check before a seek, the id set for minting, listing
  branches, comparing two branches, planning a bring-over between them.

The dangerous shape is a read that **sounds** cursor-scoped and is not. It does
not fail loudly. It produces a confident answer about a moment, built out of
evidence from a branch that moment never saw — and because this library dresses
its answers in provenance, the wrongness arrives wearing a commit id.

### Worked example of each side

**Position (must be scoped).** Two brushes off one pick — the affordable end on
path A, the premium end on path B — and a note written on B:

```ts
const root = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
const a    = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [30, 120], cause });
s.seek(root.commit.id);
const b    = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [120, 220], cause });

// standing on B, citing A's brush
await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', cause,
  record: { text: 'The premium end is where the ratings are, see the cheap brush.',
            author: { kind: 'human' },
            refs: [{ span: [46, 51], commit: a.commit.id }] } });

// { ok: false, rejection: { code: 'guard-failed', detail:
//   '"note:n1".caption.refs[0] cites commit "s2", which is on another branch —
//    these words stand at a moment that never saw it; seek to it (or bring it
//    over) and write them there' } }
```

That used to land. The note then hung on the dashboard on path B with a working
anchor pointing at a brush that had never been applied there, and `why()` on
those words listed it as one of the commits they depend on.

**Existence (legitimately whole-log).** Every one of these still reads the whole
tree, on purpose:

```ts
s.seek(a.commit.id);              // travelling to another branch IS the point of a cursor
s.bookmark('the cheap end', a.commit.id);  // a name on a MOMENT; the store is dashboard-wide
await s.compare('A', 'B');        // comparing two branches reads both, by definition
await s.bringOver(a.commit.id);   // planning to carry a step across is not a claim about here
```

And after that bring-over, the citation refused above is honest here — because
the step is now on this path. The refusal never removed an ability; it named
the one step that was missing.

Each side of `compare` counts rows in the default table with the filters in force
at its tip. A filter applies when the table has every column it names, including
computed columns visible on that branch. For example, replaying a log onto a
table with `region` alone still applies a region selection and skips an amount
range. Both selections remain in the record. A backend that cannot count
returns `rows: null`.

A calculation that both sides made alike is no change. Two runs whose commits say
`rows: 'given'` are listed as one, even with equal numbers: no log carries those
rows, so nobody can say that they were the same.

### The full classification

**A citation here names a file and a symbol, never a line.** This table used to
carry line numbers and they were stale before anyone noticed, which is the
failure this whole folder has laws about: a claim that was true when it was
written and is not checked when it is read. A symbol survives every move that a
line number does not, and if a symbol is gone the reader learns something true
rather than landing in the middle of something else.

| read ([operations](runtime/README.md)) | side | why |
|---|---|---|
| `seek` — commit exists | whole | you seek TO other branches; that is navigation |
| `branchPath` — the id map | whole | the substrate the scoping is computed FROM; a parent chain crosses no branch |
| `rebuildFold` | scoped | the fold IS the position |
| `branches()` | whole | listing the branches of the tree |
| `paths()` | whole | listing named refs and their lengths; each `branchPath` is scoped to ITS tip on purpose |
| `newPathAt` — commit exists | whole | you may start a path at any commit |
| `pathToRewind` | scoped, to the named path | "is `at` on the path I would rewind" — deliberately not the cursor's |
| `discardFromHere` | whole for existence, scoped for the step count | two different questions, two different reads |
| `stepsSinceAncestor` | both, deliberately | it exists to compare two branches |
| `adoptPath` → `planBringOver` | whole | planning a bring-over between branches |
| `rowsAtTip` → `foldStateAt(records, tip)` | scoped by `tip` | `foldStateAt` walks the chain itself; the whole log is only its index |
| `compare` → `foldDiff` | whole | comparing two branches |
| `bringOver` / `undo` plans | whole | both are planned AGAINST the cursor, which the planner is given |
| `derivedAt` | scoped | which `risk` is in front of you — see [`../data/README.md`](../data/README.md) |
| `bookmark` — commit exists | whole | a bookmark names a moment anywhere; the store is dashboard-wide |
| `restoreBookmarks` — the id set | whole | validating restored records against the history |
| `applySaved` correlation id | whole | `records.length` is used as a counter, never as a claim |
| **`proseWorld` — `commits`** | **scoped (was whole)** | the mention world; the decision is below |
| `doFork` — commit exists | whole | you may fork from any commit |
| **`provenanceForAnalysis`** | **scoped (new)** | which run of `clustering` you are asking about |
| **`why()` — `vizRecords`** | **scoped to the TARGET's branch (was whole)** | the answer may only name commits the declaring act could have seen |
| `whyProse` — the entry at the cursor | scoped | which words are on screen |
| `whyProse` — the landing record | whole | an id-to-record lookup for a commit the fold already named |
| **`whyProse` — `vizRecords`** | **scoped to the WORDS' branch (was whole)** | same reason as above, at the words' own position |
| `whyProse` — input selections | scoped by `landing.id` | the selections live when the words landed |
| `bookmarkViews` — positions | whole | a bookmark may name a moment on any branch; `ts: -1` when the log does not hold it |
| `overview` — `cursorTests` | scoped | the two-truths surface: tests on YOUR path vs the session's whole ledger |

Four were on the wrong side. Every other row was already right, and several
were right in a way worth noticing: `foldStateAt`, `planBringOver`, `planUndo`
and `foldDiff` all take the whole log and scope it THEMSELVES from the tip they
are given, so handing them everything is correct — the position is the second
argument, not the first.

### The decision: may a note cite a commit on another branch? No.

There is a real argument on both sides, and it is written down here so it can be
revisited on purpose rather than by accident.

**For allowing it.** The commit exists. A note is a durable record that may
outlive the branch you were on — you might archive the path tomorrow — and
refusing to let a person point at something that demonstrably happened is a
strange thing for a provenance library to do. This repo already holds that
parking a path must not destroy the statistics (TL-1).

**Against, which is what we chose.** A citation is not a pointer, it is a claim
about *evidence*. A reader who follows a `refs[].commit` anchor is being told
"this is what these words rest on". Evidence from a branch the words' own
position never saw is precisely the confusion this law exists to remove, and it
arrives silently: nothing about the anchor looks different.

Three things settled it.

1. **The rest of this very world is already at the cursor.** `validateProseRecord`
   judges `basis.columns` against this branch's columns — its refusal literally
   reads *"names a column that is not on this branch"*. The commits were the one
   member of the same record's world that was global. That asymmetry was not a
   decision anyone made; it was the absence of one.
2. **Map versus trace.** The other members of the mention world — the columns,
   the declared analyses, the views with an encoding surface — come from the MAP,
   and the map does not move with the walker, so they are global and should be.
   Commits are TRACE. A world member drawn from the trace has to be read at a
   position, or it is not a reading of the trace at all.
3. **Scoping at write time makes the citation permanently sound; not scoping
   makes it permanently ambiguous.** A commit's ancestor set is frozen the
   moment it lands — the log is append-only, so the prefix behind the note can
   never change. A citation judged against that prefix is therefore true
   forever, including after the branch is archived, restored, serialized or
   replayed. Under the whole-log rule the citation stays *resolvable* but its
   MEANING quietly depends on which branch the reader is standing on. The
   durability argument, on inspection, favours the strict rule.

The refusal is also cheap to escape and the sentence says how: seek to the
commit and write the note there, or bring the step over and write it here. That
is why `proseWorld` gathers the off-branch ids as well — never to admit one,
only so the refusal can say *"it is on another branch"* rather than the untrue
*"the log does not hold it"*, the same courtesy `bookmarkNames` pays.

**What did NOT change, deliberately.** A `@[bookmark]` or `@[saved]` ref still
sees the whole store. Those name records that are dashboard-wide by design
(see [`../log/README.md`](../log/README.md), Law 2) — a bookmark is explicitly a
name on a moment anywhere in the history, and a saved picture is logic, not a
moment. They are the "what exists" side of the same rule.

**And on the way out, not only on the way in.** `basis.atCommit` is inert data
the describe door does not judge at all (a ghost id is dropped, never faked —
that law predates this one). So `why({ kind: 'prose' })` scopes its own record
list to the words' branch: a log restored from the wire, or written before this
door existed, can still carry an off-branch id, and the answer must not dress it
up as provenance. Same for `why({ kind: 'column' | 'hypothesis' })`, scoped to
the DECLARING commit's branch — which may legitimately not be the cursor's, per
`slotForColumn`.

**Dropped, and SAID.** Keeping the drop is right — refusing a basis would block
a note for a reason its author never chose and cannot repair, which is the
difference from an authored `refs[]` citation (see *refuse what the author can
fix, disclose what they cannot*, in [`../agent/README.md`](../agent/README.md)).
But dropping it silently is not. `why()` names every commit it could not honour
in `dropped`, each with `off-branch` (this log holds it, elsewhere) or
`unverified` (nothing found it) — which is why `why()` is handed
`commitsElsewhere` beside the branch: never to admit one, only so the answer can
say *"it is on another branch"* rather than the untrue *"the log does not hold
it"*, the same courtesy `proseWorld` pays at the door.

### why over a VIEW — what it holds, and what it shows

Two more targets ride the same join (see [`../why/README.md`](../why/README.md)
for the vocabulary and an example of each). What this session adds is how their
**sources** are built — and each has its own anchor law, because the two
questions are not the same question.

**A selection's anchor is the commit that landed it.** `activeFilterCommits` at
the cursor already knows which act put the live clause there, so nothing is
re-derived. The input is the OTHER views' clauses live at **that** moment
(`foldStateAt(records, landing.id)`, its own view removed) — the filter a walk
was walked under, the brush a match was matched beneath. `origin` /
`replaced` / `sibling` name what put it there: the commit an undo took back
(`cause.revertOf`), the clear that made room for a saved picture
(`cause.replacedBy`), and the rest of the batch (one `correlationId`) — a
sibling is any act of the same GESTURE, so the analysis a tool call ran beside
its select rides too.

A view holding nothing answers **`nothing-live`**, which is deliberately neither
of the two misses that already existed. `no-such-target` would say the chart is
not here, and it is; `declared-in-def` would say the declaration holds the
answer, and a selection has no declaration to fall back to. A person who cleared
a brush should be told the brush is gone.

**A chart's anchor is the newest commit on this branch that shaped it** — a
clause reaching it, a binding on one of its channels, an arrangement of its own
layout scope, an edit of a link into it, or its own brush. Nothing shaped it →
`declared-in-def`: the chart looks the way the definition says, which is an
answer and not a failure. Everything that shaped it rides as a related commit,
plus, for each DERIVED column the encoding draws, the act that computed it — so
*"why does this chart look like this"* reaches the arithmetic behind the column
it plots.

**Two things stand LATER than the anchor, and one rule admits them.** R5 says an
answer may name only commits on the target's path, and two named lists break the
shape of that rule without breaking the rule. A batch is ONE gesture, and
`applySaved` lands its conditions in SEQUENCE, so whichever condition anchors an
answer, the rest of its own gesture is *newer* than the anchor. A derived-column
act is deliberately not an anchor candidate — it made a column, it did not shape
a picture — so the act that computed a column a chart draws can be newer than
the chart's newest shaping act. Both stand on this very lineage, so `lineageTail`
admits exactly the commits the TARGET ITSELF named that this cursor's lineage
holds later than the anchor (checked against `branchPath(cursor)`): a
`correlationId` a caller reused, or a column act made, on a branch this cursor
left still comes back `dropped: off-branch`. Telling a reader that the other half
of their own gesture — or the arithmetic behind the colour in front of them —
happened somewhere else would have been false.

**Why the fold grew three commit-id twins** (`activeEncodingCommits`,
`activeLayoutCommits`, `activeLinkCommits`). `activeFilterCommits` already
proved the point: a fold that carries only VALUES cannot answer *which act did
this*, and a chart's provenance would otherwise have had to walk the log a
second time and re-derive an answer the fold was standing on. They are written
in the same two places their value maps are — live by the door, and by
`rebuildFold` on a seek — because a fold that is only correct after a seek is
not a fold.

Pinned by `view.why.test.ts`.

### Rebuilding at a cursor must rebuild everything derived from it

`rebuildFold(cursor)` is the whole of the position-derived state. The audit,
with what a person would see if a row were missing:

| derived from position | rebuilt? | verdict |
|---|---|---|
| `activeFilters`, `activeFilterCommits` | yes | correct — this is the fold |
| `clearedFilters` (the `onClear` memory) | yes | correct; a link's policy would otherwise honour a clear from another branch |
| `activeEncodings` | yes, re-seeded from each view's — and each LAYER's — declared `initial` first | correct — a seek restores the axes that were live. The fold is keyed by ADDRESS: a view under its id, a layer under `viewId~layerId`, so `viewEncodings('net~edges')` answers the axes that layer declares (`./layers.ts` · `layerAddressesOf`). |
| `activeEncodingCommits` | yes, and **not** re-seeded from `initial` | correct. A declared binding has no commit, and a fold that invented one would let `why({kind:'chart'})` name an act that never happened. |
| `activeLayouts` | yes | correct — each path keeps its own arrangement |
| `activeLayoutCommits` | yes | correct — the twin of the row above, last-wins per (scope, prop) |
| `activeLinks` | yes | correct |
| `activeLinkCommits` | yes, **deleted with** its value on an un-declare | correct — an un-declared edge shapes nothing, so it has no shaping commit either |
| `activeProse`, `activeProposals` | yes, re-seeded from the def's words first | correct |
| the derived-column registry (`runtime.derived`) | **not rebuilt — resolved** | correct, and better. It is a dashboard-scoped store; `derivedAt` resolves a name against `branchPath(cursor)` on every read. Visibility falls out of resolution rather than being a second mechanism beside it ([`../data/README.md`](../data/README.md), rule 3). Rebuilding it would be a second copy of the same truth. |
| the effective-encoding memo, the `fits` memo | **not rebuilt — self-invalidating** | correct. Each is keyed by a `JSON.stringify` of exactly what it depends on (`activeEncodings`, `activeLinks`, the facets). `rebuildFold` replaces those, the key changes, the memo recomputes. Clearing them too would be belt-and-braces on a key that is already the belt. |
| the FDR ledger (`_ledger`) | **not rebuilt, on purpose** | a session-local record of what THIS walker asked for. Alpha is spent when a test is run, not when its commit is in front of you; the ledger counts every test including those on archived paths, which is the whole point of an online-FDR budget. Rebuilding it per cursor would refund alpha by walking away — the one thing the procedure must never do. A REPLAY is different: it is a beginning, not a walk, and it carries the ledger from the log (law 6). |
| the gap ledger (`gapLedger`) | **not rebuilt, on purpose** | likewise session-local: a record of what this walker asked for and did not get, including asks that landed nothing at all and so have no position. Already stated under Law 3. |
| the chart register (`_charts`) | **not rebuilt, on purpose — a third session-local record** | a proposal spends ledger budget the moment it is made, so a chart carries `ledgered: true` and a `ledgerStep`. If `charts()` hid a chart when you walked to another path, the ledger would still be charging you for a claim you could no longer see. It belongs on the same side of the line as `_ledger`, and it is named here because it is the one row of this table that could plausibly have gone either way. Its `view.commitId` names the moment the claim was made — and `overview().charts` now CARRIES that moment (`commitId`) plus `onPath`, whether it is on the branch you are standing on, so a reader can tell a claim about now from one made somewhere this position never saw. Listed, never hidden; disclosed, never concealed. `adoptPath` skips a chart commit for the matching reason: a proposal is re-proposed, never replayed. |
| the `why` provenance maps (`whyByColumn`, `whyByAnalysisId`) | **not rebuilt — resolved, like the derived registry** | keyed by SLOT and by analysis id, and read through `slotForColumn` / `provenanceForAnalysis`, which resolve at a position. `whyByAnalysisId` used to be a last-wins slot, which is the bug this law names: run `correlation` on two branches and both branches answered with whichever ran last, ledger row and all. It is a list now, and the resolver applies the law `slotForColumn` already stated — the run on your branch, else the only run there has ever been, else no answer. |
| `_head` | **not rebuilt, on purpose** | HEAD is where the walker stands, not what the fold says. `seek` is navigation, not mutation. |
| `refs` / `BranchRefs` | **not rebuilt, on purpose** | refs live beside the log; `seek` detaches HEAD rather than moving a ref. |
| `_currentView` | **not rebuilt, and not derived** | a navigate on a declared view with no `window` lands no commit at all, so there is nothing on the trace to rebuild it from (a window act lands a layout note, and the window is what is rebuilt from it, not the focus). |

**The expiry condition under Law 1 still stands.** Two places there are sound
only because `rebuildFold` cannot throw over records this session's own doors
landed and froze. Nothing in this law touched `rebuildFold`, and every read it
added is either in a judge phase (`proseWorld`, before anything moves) or in a
read-only door (`why`, `charts`); the one write it changed,
`noteAnalysisProvenance`, is a `Map` read plus a `push`, which is the same class
of step the assignment it replaced was. If a door is ever added that lands a
record `rebuildFold` has to *interpret*, that expiry fires exactly as written.

Pinned by `branchScoped.test.ts`.

### And a derived TABLE is the same law, one level out

An **aggregate** is an act AND a derived dataset. It is computed ONCE, over the
rows visible at ITS cursor — the selection folded then — and recorded as one
cause-tagged commit whose value carries the parent, the group columns, the
measures and an optional filter. The ROWS live in a provider of their own and
are recomputed on replay from that record; they are never serialised. A later
selection does not recompute the table. **A new act does.**

So it belongs to the act that made it exactly as a derived column does, through
the same resolution: `derivedTablesAt()` resolves a table NAME against
`branchPath(cursor)`, `tablesAt()` is the list every door judges a name against,
and `relationsAt()` is the declared edges plus the one each visible derived
table MINTED back to its parent — the group column is the derived table's key,
so `parent.groupCol → derived.groupCol` is an edge nobody typed. Seek before the
act and the name stops being a table; a sibling branch never saw it at all.

```ts
const made = await s.declareAnalysis('by_disease', { cause });   // ONE commit
s.tablesAt();                                  // ['cells', 'by_disease']
(await s.viewQuery({ table: 'by_disease' })).rows;
                                               // [{ disease: 'flu', total: 30 }, …]
(await s.overview()).relations;                // [{ from: { table: 'cells', column: 'disease' },
                                               //    to: { table: 'by_disease', column: 'disease' },
                                               //    kind: 'many-to-one' }]  ← minted, not declared

s.seek(before);                                // one step back, before the act
s.tablesAt();                                  // ['cells']
(await s.viewQuery({ table: 'by_disease' })).rejected;
                                               // 'no table "by_disease" here — the tables at this point are cells'
```

Three outcomes, and they stay distinct. **EMPTY** — zero groups — is
`{ ok: true }` and an honest table that LANDS. **UNAVAILABLE** is
`{ ok: false, reason: 'unavailable', rejection }`: the parent's engine refused
the read, so the act was never performed and nothing is known about the data —
which used to be reported as a degenerate fit, a claim about rows nobody had
seen. **REFUSED** is the judge's sentence, before anything moves. A refresh of
the parent DROPS the table rather than serving yesterday's rows under today's
name, and says so by name (`derivedLost`, beside `materialisedLost`).

**A view may DRAW that table, and the probe door says why it cannot speak yet.**
The definition already declares the act, so it already declares the table's name
and columns — a layer may name it (`../def/README.md`, "Layers", law 3). Whether
it is HERE is this law's question, not the definition's, so a probe on such a
view while the table is absent is its own typed gap naming the act, in
`viewQuery`'s voice above:

```ts
// encodings: [{ viewId: 'bars', …, layers: [{ layerId: 'agg', table: 'by_disease', … }] }]
await s.dispatch({ verb: 'select', viewId: 'bars~agg', field: 'disease', value: 'flu', cause });
// { ok: false, rejection: { code: 'needs-act', detail:
//   'view "bars~agg" draws "by_disease", which the act "byDisease" mints — it has not landed on this path' } }

await s.declareAnalysis('byDisease', { cause });   // …the act lands…
await s.dispatch({ verb: 'select', viewId: 'bars~agg', field: 'disease', value: 'flu', cause });
// { ok: true, … } — and the clause narrows the layer's own table

s.seek(before);                                    // back past the act: refused again, same sentence
```

It is `needs-act` and not `guard-failed` because the repair is to PERFORM the
act: nothing about the view's capability is wrong, and an agent that could only
see `guard-failed` would go looking in the definition for a refusal it does not
hold. This is the honest replacement for declaring such a view
`canProbe: false` — a chart a reader can see and can never click, with no
sentence saying why.

Pinned by `aggregateTable.test.ts`.

## Law 6 — a session can replay a log into itself

A log is the portable, tamper-evident record of everything that happened. Until
this door existed, nothing could turn one back into a SESSION. `replayLog` (L1)
rebuilds a log into a fresh Selection and a fresh registry, which is a **log**
rebuilt — not the fold, not the refs, not the dashboard's id counters, not the
columns an analysis wrote.

The evidence that the seam was missing is law 3 above. To prove it,
`conformance.test.ts` had to re-commit every record through `session.log` by
hand — thirteen record fields spelled out in the test, kept in step with
`CommitRecord` by nobody — and then seek. **A test standing in for a door is a
door that is missing.**

```ts
session.replay(records)                     // the records
session.replay(serializeLog(records))       // or the JSON they serialize to
```

It is the foundation of an export: a static page carrying a serialized log and
no server rebuilds the whole session from it. The answer is the fold a walk
would have produced, plus the short version of what happened:

```ts
{ ok: true, landed: 12, reran: 1, filed: 0, overview: {…} }   // or
{ ok: false, gap: { code: 'guard-failed', op: 'replay', detail: '…' } }
```

### A replay is a BEGINNING, not a merge

A session that already holds commits is refused, and stays refused. Merging two
logs is unsafe here and is meant to be: ids are minted per dashboard and would
collide, parent chains from two histories would cross, and the fold would be
built out of a lineage that never existed. The refusal says so and says what to
do instead:

```ts
await used.replay(wire);
// { ok: false, gap: { code: 'guard-failed', op: 'replay', detail:
//   'this session already holds 3 commits — a replay is a beginning, not a
//    merge; open a fresh session and replay into that' } }
```

### A log is trusted input: the name rule is not asked again

The name rule (*Who holds a name*, `./names/`) is asked of LIVE acts. A replay
lands what the log says: who declared each analysis and who holds each name
are read from the log, in order, and the rule is not asked again — so a log
written by an older build replays as it always did, and so does a log a host
edited. A host that takes a log from somewhere it does not trust checks it
before it replays it.

Two fields the rule writes state facts about the log itself, and those are
checked in the dry run (`./names/replay.ts`), refusing the replay in words:
`adopts` only on an act with a record whose actor is not an agent, where what stood
under its id may have been an agent's (the agent's own step can be on a path that is
not in the log); `supersedes` only naming
an analysis that may have held that name on that table at that point, as an
agent's — an earlier commit of that analysis on the act's branch names it, and
may have run what an agent declared. A log that carries neither is not checked.

What the log cannot show is no contradiction, and is taken at its word:

- No commit says whether its values were written. It names what its act was
  about to write (its record's names, or `lands`), and the engine may
  refuse that afterwards. So a later act that names the same column does not
  show that the earlier holder lost it.
- A commit of 14.0.0 or before does not say whose declaration it ran. So its
  code may be an agent's, and so may what a step of another path ran.
- Nor does it name the columns that its record leaves open, so the step makes what
  its record gives here, and nothing says that it made more. The columns of a
  `bringOver` are called after the relations of the dashboard: with one more relation
  here, it makes one more. A step that landed only some of its columns, because its
  table had one of that name itself, lands that one too where the table has it no more.
- One such column is not given. Where an agent declared the `bringOver`, or nobody can
  tell who did, it gets no column that another analysis holds there and that is not an
  agent's, unless its commit says that it took it (`supersedes`). That is a gap, and
  what is held stays, also for the steps that read it later. Where a person had run an
  agent's `bringOver` over such a column the log does not show it, so that step is not
  given it either.

Up to 14.0.0 a log could be refused where a column was taken over from an
agent's code, or taken from its holder after another step had failed to write
it.

**Whose each step is, its commit says** (`declaredBy`, [below](#whose-declaration-a-step-ran)),
so the names of a replayed log answer for the same declarers as before, and so they do in the
log of one path alone. A commit of 14.0.0 or before does not say it. It is read like this:

- a step that no agent made is no agent's: it is its actor's, or that of whoever else had
  declared the same record there;
- an agent's run of the record that stood there belongs to who declared that;
- an agent's run of another record, where something that is not an agent's stood, and an
  agent's step that was brought over from another path: nobody can tell;
- an agent's run of code: nobody can tell, unless this session has code of its own there.
  Then it belongs to who declared that.

Where nobody can tell, an agent may not take the names, and may not declare over the id.
One case stays open: a record that an agent ran under an id where nothing stood. It counts
as the agent's, and such a log does not show where somebody else had declared it: the host,
the definition of that time, a person whose act did not land, or one whose step is on a path
that is not in the log.

### It judges EVERYTHING, and a refusal moves nothing at all

Law 1 governs this door like every other: the whole judge runs while nothing has
moved, and the apply phase is assignment. Three things are judged, in this
order, and every one of them refuses with the session exactly as it was —
no record landed, no counter raised, no cursor moved:

1. **this session's own state** — the refusal above. It is judged first because
   it is the one refusal that does not depend on the payload at all, so a
   caller replaying into a used session reads *why* rather than reading about
   their log;
2. **the payload** — `parseCommitLog`, the door back in
   ([`../log/README.md`](../log/README.md), Law 1 ③): shape, duplicate ids,
   every parent present, no cycles, stopping at the FIRST bad record so the
   sentence names one commit rather than a wall of text (a string payload is
   `JSON.parse`d first, and *"the log is not JSON"* is its own refusal);
3. **a DRY RUN of the landing.** This is the one worth explaining. A record can
   parse and still not be landable, for reasons no parser has the world to
   judge: a `clientViewIds` naming a cross-filter client no earlier commit ever
   registered, two commits claiming one `viewId` with different actor metadata,
   a `value` the selection port refuses to mint (`value` is inert data —
   the parser deliberately accepts any type in that slot). So every clause is
   built once against a scratch log that starts exactly as empty as ours, and
   only then for real;
4. **every act the replay will have to RE-PERFORM**, in the same pass — the
   next section is what that means and why it is a refusal rather than a gap.

```ts
const wire = JSON.parse(serializeLog(source.log.records));
wire[1].clientViewIds = ['scatter', 'ghost'];      // parses; cannot land

await fresh.replay(JSON.stringify(wire));
// { ok: false, gap: { … detail: 'commit #1 "s2" cannot be landed:
//                     no source registered for viewId "ghost"' } }
fresh.log.records.length;   // 0 — commit #0 was landable and did not land either
```

**A dry run costs a second pass**, and that is the price of an apply phase that
cannot fail partway. There is no rollback anywhere in this library, on purpose
(rule 2 of law 1). The alternative — enumerating the ways `log.commit` can
throw — would be a copy of L1's rules living in this file, and it would be
wrong the day one of them changed. The dry run is the same code, so it cannot
drift from it.

### Then every record lands VERBATIM, and the ids it names stay spent

Ids are preserved, which is the whole point: a bookmark, a saved picture or a
prose `#s3` ref that names a commit id still resolves after the replay. And a
number a landed record already names is **spent** — the dashboard's commit-id
counter is raised past every one of them, exactly as restoring a bookmark
already did ([`../log/README.md`](../log/README.md), Law 2). Without that, a
fresh dashboard whose counter starts at 0 would cheerfully mint `s3` again and
the replayed `s3` would start meaning two acts.

**A replay stamps nothing.** `stampData` records which data version an act was
true of *at the moment it happened*; a record that carries one replays it
verbatim, and a record that carries none never made that claim. Writing today's
version onto it would be the replay inventing provenance, so the hook is
suppressed for the landing and put back after it — and so is `stampExtents`: a
record that holds no extent was true of no extent it can be read at.

The cursor, the head and the named paths come back where the walk left them:
each record is routed through the refs as it lands, so a fork in the log
becomes a second lineage here, and the fold is rebuilt from the tip.

### It RE-PERFORMS the acts it can, and says which it could not

Here is the thing a log genuinely does not carry. **The log is the record of
ACTS.** An analysis commit records that `clustering` ran; the column values it
wrote live in the provider store, and no log has ever carried them
([`../data/README.md`](../data/README.md) — "a derived column belongs to the act
that made it"). So a replay re-performs the acts it can:

- an analysis this session declares that **produces columns** is re-run, **at
  its own position** and **over the table it read**. The position matters
  because which `risk` an analysis could read is a question about the cursor
  (law 5), and running them all at the tip would answer it with columns the act
  never saw; the table matters for the reason the section below this one is
  about. Its output lands in the slot the act's own commit id names
  (`risk@s2`), which is the same slot the original run used, because the replay
  kept the id. Two branches keep their own numbers, exactly as they did on the
  walk;
- an analysis that **makes a table** is re-run too: an aggregate cuts its table
  again, and one that fills a declared table fills it again;
- an analysis that made **neither** — a statistic, a fit, the answer of a
  `groupBy` that fills no table — is never re-run. Nothing of it lives outside
  the log, so re-running it would buy nothing and cost real time. No hypothesis sink is passed either: a
  re-performance is not a new test, and the budget each test spent was already
  carried from the log (see "The error budget comes with the log" below);
- an act **over rows that the app handed in** is made again only where the table
  can give those rows, or the same answer, because no log carries rows (see "What
  is not here afterwards" below);
- everything it **could not** re-perform is a gap (R14), never a silence:

| what happened | the gap |
|---|---|
| the analysis is not declared on this session, and its commit carries no declaration of its own | `needs-analysis-kind` — *"commit s1 ran analysis `byPrice`, which this session does not declare — any column it wrote could not be rebuilt; declare it and replay again"* |
| its input could not be read back | `needs-backend-data` |
| re-running it threw | `effect-failed` — an outbound effect of an act that already landed |
| re-running it produced no columns on this data | `guard-failed` |
| its code computes other columns than its commit says | `guard-failed` |
| it reads a column, or a table, of an act that is in this list, or is code whose rows had that column | `needs-column`, or `needs-backend-data` |

The first is the one to understand, because its consequence is what makes the
whole thing honest. The record still lands — the act really did happen — and
the column simply is not here. So a later read says `needs-column`, which is
true, rather than showing nothing and letting a reader believe there was
nothing to show:

```ts
const res = await s.replay(source.log.records);   // a def without the module
// { ok: true, landed: 1, reran: 0, filed: 1, overview: … }

s.gaps().at(-1);
// { code: 'needs-analysis-kind', op: 'replay', target: 'byPrice', detail: '…' }

(await s.dispatch({ verb: 'select', viewId: 'scatter', field: 'risk', value: 1, cause }));
// { ok: false, rejection: { code: 'needs-column', … } }
```

So code that the host registered, or that an act brought, is registered on the
fresh session BEFORE the replay (`registerAnalysis`). Register the code that ran:
the commit does not say which code that was, so whatever the session has under
the id is taken for it, and other code there leaves other numbers and no gap. It
lands no column that the commit does not name (`lands`), and a column that the
commit names and that it does not compute is a gap.
Where two codes ran under one id, both steps run the one that is registered.

A step of code puts an end to the record that stood under its id. What this session
has there by itself is in force again after the replay: that code, or nothing.
Where it has nothing, the id is still that of who declared the code: an agent does
not declare over a person's.

Missing code is a gap as well where the log declares a record under the same id,
earlier or later, as that is not what the step ran. The gap says "any column it
wrote", because only a commit made since 11.8.0 names the columns that its code
computed (`lands`, below). A saved history opens whole or not at all, so
[`restoreOrderedHistory`](orderedHistory/README.md) refuses one with such a gap.

### What is not here afterwards, and no older answer in its place

An app may hand an act its own rows: `declareAnalysis(id, { input })`. No log
carries rows. So the commit says what a replay has to know of them (`rows`):

| the rows handed in | the commit says | a replay |
|---|---|---|
| the table's own, as they are | nothing | reads the table |
| the table's own with some of its columns only, or with its columns in another order | `rows: { columns: ['id', 'cases'] }` | hands over the table's rows with these columns, in this order |
| others, where the table gives a calculation of the library the same answer | nothing | reads the table |
| any others | `rows: 'given'` | does not make the act again |

In the last case the column or table is missing afterwards, and the answer says so:

```ts
// the table holds 2, 4, 6, 8, and the app hands in 200, 400, 600, 800
const { commit } = await source.declareAnalysis('tenfold', { input: appRows, cause });
commit.value;   // { id: 'tenfold', table: 'data', rows: 'given', def: { builtin: 'formula', … } }

const res = await fresh.replay(source.log.records);
// { ok: true, landed: 1, reran: 0, filed: 0, …
//   notMade: [ { commitId: 's1', analysisId: 'tenfold', reason: 'rows-given',
//                names: [ { kind: 'column', name: 'tenfold', table: 'data' } ],
//                words: 'commit s1 ran analysis "tenfold" over rows that the app handed in, …' } ] }
```

Up to 11.7.0 the act was made again over the rows of the table: other numbers
under the right name, and no word of it.

Nothing went wrong, so `notMade` is not a list of gaps, and a saved history with
such an act still opens (`notMade` on the opened history). The column is back
once the app runs the act again, with its rows. To have the values in the log,
land them as a `keyedColumn`, whose record holds them:

```ts
const def = { builtin: 'keyedColumn', table: 'data', name: 'tenfold', values: [['a', 2000], ['b', 4000]] } as const;
await source.declareAnalysis('tenfold', { def, cause });
```

**How the commit knows** ([givenRows](runtime/analysis/givenRows.ts)):

- **The table's own** are its rows in its order, cell for cell, where a column
  that is left out is left out of every row. A cell that holds `null` is not a
  cell that is absent: `viewQuery` answers `null` for a cell that a row lacks, so
  what it answers for such a row is another row. An app's own list, which never has
  the columns that the steps of a session landed, is the table's own rows with
  some of its columns.
- **Over other rows, a calculation of the library** is made once more, over the
  rows of the table, and the two answers are held against each other. Fractions
  count to twelve digits, because a sum over rows in another order can end in
  another digit. A whole number counts in full.
- **Code is not run twice** to find out, so other rows are `'given'` for it. Rows
  with more to them than plain cells, such as objects of a class, are other rows.
- What code says it reads (`inputs`) decides nothing here: nobody holds it to that.
- Where the table cannot be read, any rows are `'given'`.

So an act over other rows takes about two runs, and of two acts that start
together the other one may land first (*Two acts read at one position*, above). A
table behind an engine is read for this only when the act leaves a column or a
table behind, and a cut table only when the engine holds as many rows as the app
handed in. The tools of an assistant take no rows, so no act that comes through them
says it.

A table that an act cut is the same answer whatever the order of its rows. Cut
from rows in another order, it comes back with the same values, in the order the
table gives. No commit says that, so let code that goes by the order of such a
table's rows, a running total for one, sort them itself.

**No older answer takes the place of one that is missing.** What a replay could
not make again, for this reason or for one in the table of gaps above, leaves its
names empty from its own step on. A read says `needs-column`, `why` answers
`no-such-target`, and the name stays the analysis's own, so an assistant cannot
take it. A pick on such a column filters nothing, as on any column that a table
does not have, and `narrowed` says so at the view it reaches. It can be cleared and
undone like any other pick ([`takeBack`](runtime/selection/takeBack.ts)), but an undo
that would bring it back is refused. An act that lands the name again ends this.

**A later act that reads such a name** is not made either: beside the answer, with
`reason: 'reads-not-made'` and the commit in `because`, or with a gap of its own
where the act before it was a gap. Up to 11.7.0 it computed on an older column of
that name, or on nothing.

- A calculation of the library reads what its record says. An act under a pick on
  such a column reads it too, because the pick chose its rows.
- Code may have read any column of its rows, whatever its `inputs` say, because
  nobody holds it to them. So where a column that its rows had is missing, code is
  not run again, and what it landed is missing too. What its rows had is read off
  the log: what the acts before it had landed there. Some of that would have come
  back right. But nothing comes back wrong, and the sentence says why it is not
  here: *its answer may depend on it*. The same goes for a table that code reads
  beside its own.

**To have them back,** run the act whose column is missing, with its rows, and then
the ones after it, in that order. Code that the app runs before the column is back
gets the rows as they are now, without it, and answers for such rows. The next replay
leaves that answer out too. A step that was made with the column cannot be brought over
from another path instead (*A step carried to another path declares nothing*, below).

**A commit names the columns it lands where its record alone does not say them.** Code
has no record, so every commit of code names them: `lands: ['risk']`, or `lands: []` where
the code computed no column. Without the code here, a replay still knows what is
missing. With other code under the id, which computes none of these names, the step
is a gap and not another column. A column that came out without values is not in the
list: it never landed, and an older one of its name is still the one in force. The
names are said before the values are written, so one that an engine then turns down
is in the list, and the act's `gap` says so.

The record of a `bringOver` does not say them either: it calls its columns after the
relations that the dashboard declares. Nor does a record that lands only some of its
columns, because the table has one of that name itself. Their commits name them too,
and a replay makes no others. Without that, a dashboard that has got one more relation
since would have the step make one more column, maybe over a person's. Where a relation
is gone, the column that came with it is a gap.

What a replay cannot see: code that goes by anything beside the cells of its rows,
such as which row object it was handed, a list of its own or the time of day, may
answer otherwise there, and nothing says so.

A log of an earlier version has neither word. An act over handed-in rows is made
again over the table there, as it always was, and nobody can tell that it was
one. Where its code is missing, nobody can say which columns are. And code after
an act that failed is run again, as it always was, unless its `inputs`, or a pick
that chose its rows, name a column that is missing.

### The error budget comes with the log

An online error budget is spent test by test and never refunded. That has to
hold across a save and a replay too, or saving and replaying is a way to get a
fresh budget.

It used to be one. A replayed session started with the full budget although
its log held tests, so the next test was judged as the first, at the loosest
threshold the procedure has.

So `replay` carries the budget. After the records land, every test the log
holds — a point commit on the reserved test field, in an analysis or chart lane
(`loggedTests`) — is fed through this session's stepper in arrival order,
every branch counted. No test is run again and nothing new is spent; the
replayed session, in the dashboard that made the log, stands where the one
that made it stood.
`ReplayResult.tests` says how many were carried.

```ts
const saved = original.log.records;          // holds two tests
const session = dashboard.createSession();
const res = await session.replay(saved);
res.ok && res.tests;                          // { carried: 2, unreadable: [], rejudged: [], unchecked: [] }
session.ledger().length;                      // 2 — the next test is step 3, as it would have been
```

What it will not pretend:

- **The ledger rows are this dashboard's, and each is checked.** The carried
  rows are computed by the replaying session from the p-values, because its
  procedure is the one that goes on judging. Every test also records, on its
  own commit, the row it got where it was made (`TestAct.ledgerRow`: position,
  threshold, verdict, budget before and after). The replay compares the two
  and reports each test whose rows differ in `tests.rejudged`, with both rows
  and what differs (`step`, `threshold`, `verdict`, `budget`):

  ```ts
  const res = await otherDashboard.createSession().replay(saved);   // alpha-investing; the log was made under LORD++
  res.ok && res.tests.rejudged[0];
  // { commitId: 's1',
  //   recorded: { step: 1, alphaThreshold: 0.00125…, reject: true, wealthBefore: 0.025, wealthAfter: 0.0487…, … },
  //   computed: { step: 1, alphaThreshold: 0.025,    reject: true, wealthBefore: 0.05,  wealthAfter: 0.1,     … },
  //   differs: ['threshold', 'budget'] }
  ```

  Replayed whole into a dashboard configured as the one that made it,
  `rejudged` is empty. A test is listed when its computed row's position,
  threshold, verdict or budget is not the recorded one: another procedure,
  settings that change a row, tests missing from the log, or one of those four
  edited. Settings that happen to give the same rows list nothing. The row's
  name and branch label are TAKEN from the recorded row, not checked, and its
  clock and first-discovery mark are ignored; an edit to any of those is not
  reported. The session's ledger holds the computed row either way; `recorded`
  is what the log says the test got. Two numbers count as the same when they
  agree to nine significant digits. The procedure's settings are not written
  down as such (a custom `gamma` is a function and cannot be); the row is what
  they produced, and it is the row that is compared.
- **A test with no recorded row cannot be checked, and is listed.** A log
  written before rows were recorded, or a row that cannot be read, puts the
  test's commit id in `tests.unchecked`. Nothing then says its carried row is
  the original one. The check also only shows that the rows agree: it is not a
  signature, and someone who rewrites both a p-value and its row consistently
  is not caught by it.
- **A test whose record cannot be read still spent budget.** Its p-value is
  unknown, so it is entered at p = 1: it costs what a test costs and can never
  be a discovery. It is listed in `tests.unreadable` with the reason, so a
  consumer can say "N tests in this history could not be read". Under **LORD++**
  that is the cautious side: raising a p-value can never add a discovery or
  loosen a later threshold. Under **alpha-investing** it is not guaranteed to
  be — that procedure's wealth is not monotone in the p-values — and no fixed
  value would be.
- **A carried row's `timestamp` is this session's own clock**, not the
  original's. The log does not record that clock, and no threshold depends on it.
- **A carried row's name comes from its recorded row.** With no recorded row
  it is read from the analysis this session declares under the act's id (the
  act's id itself when it declares none), so for such a log an analysis
  declared twice under one id, or a module that named its own hypothesis, is
  not reproduced.
- **`why({ kind: 'hypothesis' }).fdr` comes back only for a test the replay
  re-performs** (one that also wrote a column or a table). A plain-statistic
  test is carried into the ledger and is still not answerable by `why` on the
  replayed session, as before.
- **Charts are charged and not shown.** A chart claim's budget is carried, but
  `charts()` is not rebuilt by a replay, so the replayed session holds a ledger
  row for a chart it does not list.

The rebuild table under Law 5 still holds: travelling to another cursor never
rebuilds the ledger, because walking away must not refund budget. A replay is
not a walk. It is a beginning, and it begins with what was already spent.

### A commit records enough of an act to perform it again, or it is not a record of the act

That is the principle, and this door is what turned it into a requirement —
because until there was a door that re-performs an act, nothing ever asked a
commit to be sufficient for one. The first version of this law did not hold it,
and the way it failed is worth keeping on the record.

`declareAnalysis(id, { table })` takes the table the analysis reads. The commit
**forgot it**: the value slot carried the analysis id alone, which the `viewId`
(`analysis:<id>`) already said. So the slot said nothing the record did not
already say, and the one thing a re-performance actually needs was the one
thing the record did not carry. A replay had no choice but to assume the
default table:

```ts
// a dashboard with two tables — same row count, prices running the other way
await s.declareAnalysis('onOther', { table: 'other' });
await s.viewQuery({ table: 'other', columns: ['id', 'risk'] });
// risk: [3, 3, 3, 3, 3, 3, 3, 3, …]   the top quantile, because `other` runs high-to-low

// replayed, over the DEFAULT table, because the record did not say otherwise:
await replayed.viewQuery({ table: 'other', columns: ['id', 'risk'] });
// risk: [0, 0, 0, 0, 0, 0, 0, 0, …]   ← `data`'s bins, wearing this act's own commit id
```

**Wrong numbers under the right provenance, silently** — which is the one
failure this library is built to make impossible, arriving through the door
meant to guarantee the opposite. So the value slot carries the ACT:

```ts
made.commit.value;   // { id: 'byPrice', table: 'data', lands: ['risk'] }
//                   // …`lands` since 11.8.0: the columns that code landed, or a record that does not say them
```

There is no alias and no fallback for the old spelling. A slot whose whole
content was already elsewhere on the record is not worth staying compatible
with, and a fallback to "the default table" is exactly the guess this section
exists to remove.

### And when the analysis IS data, the record carries that too

The rule above is a claim about sufficiency, and it was still short by one
thing. "Which analysis, over which table" is enough to perform an act again
*only if the analysis is already here*. For an analysis a developer wrote that
is unavoidable — a module is code, and code cannot ride on a log. For an
analysis declared as a **builtin record** it was pure caution: the record is
data, every other key of it is already JSON, and refusing to carry it made the
commit an incomplete record of its own act for no reason.

So `AnalysisAct` carries an optional `def`, and it is the record the analysis
was actually built from:

```ts
made.commit.value;
// { id: 'rate', table: 'data',
//   def: { builtin: 'formula', expression: 'cases / people', name: 'rate', id: 'rate' } }
```

Two consequences at replay, both about WHOSE declaration an act is. An id
declared twice on one log is two acts with two declarations, and each is
re-performed with ITS OWN — the module its commit carried, never the one the
tip registered — because a re-performance that read the tip's registration
would rebuild the earlier act's column from the later formula, under the
earlier provenance, and look exactly like a correct answer; the tip still
registers the last word. And a carried declaration whose analysis made no
column is registered too, with nothing re-run and no gap filed: the log does
declare it, so `hasAnalysis` says yes afterwards and a later `declareAnalysis`
finds it.

**Who declared it is read from the record too.** `analysisDeclaredBy(id)`
answers for the declaration now in force under an id: `{ by: 'definition' }`
when only the dashboard's definition declares it, `{ by: 'host' }` when the
host's `registerAnalysis` put it there, `{ by: 'act', commitId, actor }` when
an act's commit brought it — the actor is the one that commit names, looked up in the
log when asked: its own (`cause.requestedBy`) or, where it was the first to run what
another act had brought, that act's (`declaredBy`) — and `{ by: 'unlanded', actor, ended }` when
an act no agent made brought it and that act's commit has not landed: the act
is still running (`ended: false`), or it ended without landing (`ended: true`).
Such a declaration is in force from the moment its act begins and stays in
force however the act ends, as it always has; no commit stands behind it, so a
replay of the log does not bring it back, and the name rule's sentences name
that act, never the host. A landed act comes ahead of an unlanded one: when
any act — an agent's or not, a plain run or the same record brought again —
lands a commit carrying the very record such an act brought, that commit is
the first with that declaration, and `analysisDeclaredBy` answers
`{ by: 'act', commitId, actor }` — what a replay, which never sees the
unlanded act, reads back. An agent that runs what a
person declared in vain does not make it an agent's: its commit names the person. A commit carrying another record (a run that began
before the unlanded act registered its own) does not. The registration itself
is untouched.

**A declaration is copied where it is admitted.** `registerAnalysisSlot`
judges a builtin record, copies it with `structuredClone` and freezes the copy
(`../def/builtinAnalyses.ts` · `detachedRecord`). That copy is the declaration
in force: what the analysis is built from, what every commit of it carries,
what a replay rebuilds. A caller that keeps its object and changes it after
the call — a keyed column's `values`, a receipt's `parameters` — changes no
act, no commit and no declarer, live or after a replay.

**An act no agent made is performed as it always was.** A declaration it
brings is registered at once, before the act runs, where every other act can
see it, and stays registered however the act ends — refused, thrown or
aborted. Nothing holds an id or a name for it, and nothing refuses, delays or
changes it by name: two overlapping runs of one analysis, or two analyses
landing one column at once, are judged only by the position each read (the
first to commit lands; the other is refused as moved, as every act is — see
"An act is bound to the position it read"), and the host's `registerAnalysis` may
register any id at any time. What the session adds is bookkeeping only: who
declared what is in force (the act's commit, once it lands, if its
declaration is still the one in force), and three fields on its commit, absent
unless an agent or an agent's analysis is involved — `adopts`, `supersedes` and `declaredBy`,
below (a step brought over from another path has the last one in any case). A
differential test performs the same acts, overlapping ones included, on this
build and on the build before the name rule, and compares the answers, the
commits, the tables, the rows and the analyses registered
(`../../test/declaration-runs.test.mjs`). Two answers differ since, for every
actor: an act that can leave nothing behind is refused before its commit (law 1),
and one over rows that the app handed in says on its commit what a replay has to
know of them.

**An agent's act yields.** A declaration an agent's act brings is PRIVATE to
the act until its commit: the act runs the module it was handed, and nothing
is registered where another act could see it. It is judged before it runs and
again at its own commit, against what is in force THEN; the judgement, the
commit and the registration are one synchronous step ([`agentAct`](runtime/analysis/authority.ts)). If a person's or the host's act took the id or a name meanwhile,
it is refused in words; a run of a declaration that was declared again while
the run ran is refused too (its commit would carry a record no longer in
force). Against another agent's act there is no name refusal: the later commit
stands. Two acts that read the session at one position cannot both land,
though (an act is bound to the position it read): the one that commits second
is refused as moved, whoever made it. On any other way out — a refusal, a throw, an abort — nothing was
registered. The session's default actor is `agent`: an act handed to it with
no `cause` and no `as` is an agent's act.

One rule says what stands under an id as a log is read back (`./names/standing.ts`), and
the live session follows it: a declaration a commit carries takes force and its
commit is who declared it, unless it is the declaration already in force (the
same record, carried again by a plain run or re-declared unchanged), whose
declarer stands, or the commit says that it declares nothing, as that of a step
[carried to another path](#a-step-carried-to-another-path-declares-nothing)
does. One exception: a person, the system or the host declaring again the very
record an agent's act declared ADOPTS it — from that act on the declaration is
theirs (the host's `registerAnalysis` always was), and the act records it
(`adopts: true`) so a replay adopts at the same commit. An agent declaring again
the very record someone else declared brings the same declaration and changes
nothing. So a plain run never changes who declared a name, and a definition's
own analysis stays the definition's.

#### Whose declaration a step ran

An agent runs what a person declared, and a person runs what an agent declared. So
every commit of an agent's act says whose declaration it ran, and so does every commit
that ran what an agent declared.

```ts
run.commit.value;   // an agent ran what the dashboard's definition declares
// { id: 'rate', table: 'data', def: { … }, declaredBy: 'definition' }
```

It is `'definition'`, `'host'` or an actor: `'agent'` where an agent declared it. A step
that was brought over from another path says it too, as that path need not be in the log.
The log cannot show it otherwise: a host's registration is not in it, nor is an act that
was refused though its declaration stayed in force. No agent is involved in a commit
without it, unless a version up to 14.0.0 wrote it, or it ran what such a log left open: that
commit does not tell. After a replay `definition` and `host`
can be those of the dashboard that the log was made with.

**Who holds a name** (`./names/`, its own [README](names/README.md); the one
deciding function is `./names/decide.ts` · `decideTaking`). Every name an
analysis's act can put into the session — its id, a column on a table, a
derived table (its measures are that table's columns), a declared table it
fills — answers for the DECLARER of what put it there, never for whoever ran it.

- A name is HELD where it has LANDED: by the analysis whose act's commit landed
  it, on the path of the cursor, from that commit on (`./names/ledger.ts`). While
  the values are still being written it is held already, and by the act before too,
  as the write may fail. It stays held where the values are gone since: after a
  refresh of the table, after the table was cut again, or where a replay could not
  make them again. It answers for who declared what THAT act ran, whatever stands
  under the analysis's id by now. So a declaration that an agent may replace does
  not give the agent a column that a person's one landed.
- An act that cuts a table takes the names of its columns too, its groups and its
  measures. An agent that cuts its own table again does not give one of them the name of
  a column that a person computed there. It may cut the table without that name. The
  column is not there then, and its name is still the person's. So is that of a measure
  of a person's own table, after that table is cut again without it.
- What an agent made on a table goes with it when it is cut or filled again. It is held
  for nobody then: its name is free, and the act says only of the table that it took it.
- A name is RESERVED where a declaration in force that no agent made says its
  act will land it (`namesDeclaredBy`: a formula's, derive's or keyed column's
  `name`; a clustering's `outColumn` and a layout's `xColumn`/`yColumn` when
  the record names them — each on the table the record lands its columns on,
  its own `table` or the builtin's default; an aggregate's table `name`; and
  each measure of a rollup, by its own name). An
  agent's declaration that has not landed reserves nothing against anyone.
- An act whose actor is not an agent is never refused by the rule. An agent's
  act takes with an agent's authority when it brings its own declaration or
  runs one an agent's act declared; then a name held or reserved by an
  analysis no agent declared is refused to it — reserved blocks an agent's
  taking — and a name an agent's analysis holds is taken.
- Only a HELD name can be superseded. `supersedes: [{ kind, name, table,
  heldBy }]` is recorded once, on the commit that displaces a landed name an
  agent's analysis held on that table, and never again by later re-runs: from
  that commit on, the name is the displacing analysis's. The field is absent
  whenever nothing was displaced, also where the act had nothing to land under
  that name itself.
- A name an agent's act introduces — an analysis id, a column, an aggregate's
  measures, a table — is 1 to 128 characters with at least one a reader can see; it holds no control, format or surrogate character, no line or paragraph separator, no character a renderer may draw as nothing (`Default_Ignorable_Code_Point`, the blank braille pattern U+2800), no white space but U+0020, never two spaces in a row and no space at either end. Combining marks stand, and an accent is part of the spelling. Letters of another script that look the same (a Cyrillic `о` for a Latin `o`) are not caught — a known limit. It is refused when it READS LIKE a
  name another holder holds or reserves: the same after NFKC, case folding and
  removal of the characters a renderer may draw as nothing and of white space
  (`../name/visible.ts` · `nameProblem`, `readsAs`; `./names/README.md`). An id is compared with
  the ids of code that is not here, too, after a replay. The refusal names the
  name it reads like and who holds it. Acts no agent made are not newly
  refused.
- The table itself — a source column, a table the definition declares — is no
  act's to take, whoever its actor: that column or table does not land (the
  source law, decided by `judgeSource`). A name an agent's act brought that
  reads like one of them does not land either. An act that would land nothing
  else is refused before its commit; one that lands its other columns is an act,
  with a gap for the one it could not ("An act that can leave nothing behind is
  refused").

**Who chose the rows.** An agent's act that runs an analysis no agent
declared runs it as declared, or not at all. A table is the act's CHOICE
unless the session or the record fixed it: the act may name no table, the
session's default table, or the table its record FIXES — the one the record
names (`table`), else the one its builtin has of its own (`nodes` for a
layout, `edges` for a bringOver; `./names/rule.ts` · `fixedTableOf`). A record
that names none and whose builtin has none — a group-by, a correlation, an
aggregate naming no table — and a module fix no table. Any other table, and
any rows the act hands the run (`input`), is the act's choice, refused in words
before any row is read: "an agent runs that analysis as declared, or not at
all", naming the tables it may name. This holds for every kind alike. An
analysis an agent's act declared, an agent may run over any rows. An act that
is not an agent's is never refused for its rows: for the declarer and for every
act no agent made, the table stays open. The agent tool's `table` argument is
the same `table`. No other parameter of a run sets or renames an output name;
`cause`, `as`, `correlationId` and `agentCall` decide none.

One door inside the library fixes the table of the act it dispatches itself:
the dashboard join's `analyze()` runs the join profile's analysis over the
table the profile adds. It VOUCHES for that table (`./names/hostDoor.ts`), and
its act, recorded as an agent's as it always was, is not refused for it. The
vouch is the membership of that one action object in a module-private set:
JSON, a tool argument, a string or `Symbol.for` key, a copy and a replayed log
carry nothing, and no package entry exports it. It is not a secret: a host
that imports that file by its path can vouch, and a host can already state any
actor. It is about the table only: rows handed to the run are refused on a
vouched act as on any other, and a vouched act takes no name it could not take
without it.

**An act that names no actor is an agent's.** The session's default actor is
`agent`: an act that does not say who acts gets the least authority. A host
that never says who is acting, and runs an open declaration over a table that
is not the default, is refused — and when nothing stated the actor (no `cause`,
no `as` on the call, no `as` when the session was opened), every refusal of
the name rule ends with how to say so: "this call named no actor, so it counts
as an agent's; if a person or the host is acting, say so: `as` or `cause` on
the call, or `as` when the session is opened". An act that stated `agent` is
not told this.

**What bounds an agent's declaration** (`./names/bounds.ts`). A record an
agent's act brings is at most `AGENT_DECLARATION_MAX_BYTES` — 65,536 bytes as
JSON, the ceiling the agent door already sets on what a comparison carries —
and a keyed column brings at most one pair per row of its table. Both are
refused in words before the analysis runs (the size before anything is read,
the pairs once the rows are). A person's and the host's declarations are not
bounded. A known cost, for every actor: a plain run of an analysis an act
declared carries its whole record again on its commit, so a large declaration
makes every later run of it as large.

The tests are generated from the three tables below, live and after a replay
(`names/names.session.test.ts`), and a kind of name (`SessionName`,
`names/rule.ts`) with no row here fails them. First, an act that brings a
declaration — under the id `x` for the id channel, and a declaration of its own
that lands the name for the others:

| channel | held by | reserved by | an agent's act | a person's act |
|---|---|---|---|---|
| analysis id | nothing | nothing | takes it | takes it |
| analysis id | an analysis an agent's act declared | nothing | takes it | takes it |
| analysis id | an analysis an agent's act declared, the same record again | nothing | takes it, as the same declaration | takes it, adopting it |
| analysis id | an analysis the definition declares | that analysis | refused | takes it |
| analysis id | an analysis the definition declares, the same record again | that analysis | takes it, as the same declaration | takes it, as the same declaration |
| analysis id | an analysis the host registered | that analysis | refused | takes it |
| analysis id | an analysis a person's act declared | that analysis | refused | takes it |
| analysis id | nothing, the id reading like the definition's | — | refused, reads alike | takes it |
| column | nothing | nothing | takes it | takes it |
| column | the same analysis | nothing | takes it | takes it |
| column | an analysis an agent's act declared | nothing | takes it, superseding it | takes it, superseding it |
| column | nothing | nothing, an agent's declaration not landed there | takes it | takes it |
| column | an analysis an agent's act declared, adopted by a person | that analysis | refused | takes it |
| column | an analysis the definition declares | that analysis | refused | takes it |
| column | nothing | an analysis the definition declares | refused | takes it |
| column | an analysis the host registered | that analysis | refused | takes it |
| column | an analysis a person's act declared | that analysis | refused | takes it |
| column | an analysis a person's act declared, the name reading like it | — | refused, reads alike | takes it |
| column | nothing | an analysis the definition declares, the name reading like it | refused, reads alike | takes it |
| column | nothing | a rollup the definition declares | refused | takes it |
| column | nothing | a rollup the definition declares, the name reading like it | refused, reads alike | takes it |
| column | the table itself | — | not landed | not landed |
| column | the table itself, the name reading like it | — | not landed, reads alike | takes it |
| derived table | nothing | nothing | takes it | takes it |
| derived table | the same analysis | nothing | takes it | takes it |
| derived table | an analysis an agent's act declared | nothing | takes it, superseding it | takes it, superseding it |
| derived table | an analysis the definition declares | that analysis | refused | takes it |
| derived table | nothing | an analysis the definition declares | refused | takes it |
| derived table | an analysis the host registered | that analysis | refused | takes it |
| derived table | an analysis a person's act declared | that analysis | refused | takes it |
| derived table | an analysis a person's act declared, the name reading like it | — | refused, reads alike | takes it |
| derived table | the table itself | — | not landed | not landed |
| filled table | the definition | that analysis | refused | takes it |
| filled table | the definition, the same record again | that analysis | takes it, as the same declaration | takes it, as the same declaration |

Second, a RUN of a declaration in force — a formula that lands `dbl` on
`cells`, the session's default table being `cells` — by each actor, as
declared or over rows the act chose:

| the run | the analysis was declared by | an agent | a person | the system |
|---|---|---|---|---|
| as declared | the definition | takes it | takes it | takes it |
| on the default table, named | the definition | takes it | takes it | takes it |
| on another table | the definition | refused | takes it | takes it |
| with rows the act hands it | the definition | refused | takes it | takes it |
| on another table | the host | refused | takes it | takes it |
| on another table | a person's act | refused | takes it | takes it |
| on another table | an agent's act | takes it | takes it | takes it |
| with rows the act hands it | an agent's act | takes it | takes it | takes it |

Third, an AGENT'S run of every kind of analysis (`BUILTIN_ANALYSES`, a module
the host registered, and the analysis that fills a declared table), declared
by the definition or the host: over the table its record fixes, over a third
table no one fixed, over rows the act chose, the default table named, and an
agent's own declaration of the same record on a third table. The session's
default table is `cells`. A row per kind; a kind with no row here fails the
tests:

| the analysis | the table its record fixes | on that table | on a third table | with rows the act hands it | on the default table, named | its own, on a third table |
|---|---|---|---|---|---|---|
| groupBy | none | — | refused, no row read | refused, no row read | as with no table | not refused |
| correlation | none | — | refused, no row read | refused, no row read | as with no table | not refused |
| regression | none | — | refused, no row read | refused, no row read | as with no table | not refused |
| clustering | other | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| formula | other | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| layout | nodes | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| bringOver | edges | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| derive | other | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| aggregate | none | — | refused, no row read | refused, no row read | as with no table | not refused |
| rank | none | — | refused, no row read | refused, no row read | as with no table | not refused |
| keyedColumn | other | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| rollup | nodes | as a person's | refused, no row read | refused, no row read | as with no table | not refused |
| a module | none | — | refused, no row read | refused, no row read | as with no table | — |
| a filled table's analysis | none | — | refused, no row read | refused, no row read | as with no table | — |

*as a person's*: the agent's act runs, and its answer and commit are the bytes
a person's run over that table gives, apart from the actor and `declaredBy`. *as with no
table*: the act's answer and commit are the bytes a run with no options
gives, apart from ids and clocks. *not refused*: the rule does not refuse it;
what the analysis makes of those rows is its own answer. A module is not data
an agent can declare, and the table a definition says an analysis fills is
held by it, so those have no *its own* case. For a person and the system,
nothing here changes (the differential test).

*refused*: nothing is committed, and the gap (`guard-failed`) names the name
and the analysis that holds it, or — for a run — the analysis and that an
agent runs it as declared or not at all. *refused, reads alike*: the same,
naming the name it reads like. *not landed*: the gap names the source column
or the declared table the act would have covered (for a person, the source law;
*reads alike* only for an agent's), and the act, which brings nothing else here,
is refused before its commit. *the same
analysis*: re-landing a name that it landed as this actor declared it. *as the same declaration*: the act runs
the declaration in force, whose declarer stands. *adopting it*: the act's
actor declares it from now on (`adopts: true` on its act). *filled table*: the
definition names the analysis that fills each declared table, and the def door
refuses any filler that is not one of its own analyses — so an agent's
declaration of another record under that id is refused by the id rule before
it could fill anything, and a run of it, by anyone, fills it as the
definition's. `__proto__`, `constructor` and `prototype` are refused as column
names by the state-name law before this rule is asked.

Present for a record, absent for a module — an asymmetry that is
not a policy but a fact about functions. `registerAnalysisSlot` keeps the record
beside the module it built (`RegisteredAnalysis.record`), so there is one place
that knows, and `declareAnalysis` reads it off there rather than looking at what
it was passed.

What it buys is the whole of this law for an analysis nobody wrote in
TypeScript. A formula somebody typed into the desk's *add a column*, or a
dashboard a person made in the wizard, **replays from the log alone**, on a page that
[brings those calculations](../calculations/README.md):

```ts
const fresh = buildDashboard(defWithNoAnalysesAtAll, { analyses: allCalculations }).createSession();
await fresh.replay(JSON.stringify(source.log.records));
// { ok: true, landed: 2, reran: 2, filed: 0 }   — and both branches' numbers are there
```

The replay builds each carried declaration during the DRY RUN, where nothing has
moved, and registers the built modules in the apply phase — `registerAnalysisSlot`
returns a value and touches nothing, so a record this library cannot build
refuses the whole replay with the library's own sentence rather than leaving the
session holding half a history:

```ts
// commit s1 "cannot be re-performed: analysis "byPeople" carries a declaration
//   this library cannot build: invalid builtin analysis: builtin analysis.expression
//   is not a formula: the formula has no rule for "%" at position 7"
```

A later commit declaring the same id supersedes an earlier one, exactly as a
re-registration does on a walk: the log is read in order, so the last word is
the last word here too. But each act is performed with what IT ran: the
declaration on its own commit or, where that carries none, the analysis this
session itself has under the id, never one that another commit declares there.

**A record that cannot answer is refused at JUDGE time.** Not gapped after
landing — the session must never be left holding an act it could not do:

```ts
await s.replay(wire);
// { ok: false, gap: { … detail: 'commit #1 "s2" cannot be re-performed:
//   analysis "onOther" read table "other", which this dashboard does not declare
//   and no earlier step of its path cut — the tables there are data' } }
s.log.records.length;   // 0 — commit #0 was landable and did not land either
```

A table that an earlier step of the same path cut counts as well: the replay
cuts it again before it gets to the step that read it
(`runtime/replay/cutTables.ts`). One that only another path cut does not.

**The line between a refusal and a gap** is whether the act would be
*attempted*. An analysis this session does not declare, and whose commit brings
no declaration of its own, is a gap, because nothing will be re-performed
wrongly: nothing is re-performed at all, and the honest consequence —
`needs-column` on a later read — is right there to see. An act that WOULD be
attempted, over rows nobody can name, is the opposite: it lands real numbers
under real provenance and looks exactly like a correct answer. That one has to
stop before anything moves. A commit that carries a declaration this library
cannot build sits on the refusal side for the same reason the missing table
does: the record claims to be sufficient for its own act, and it is not — which
is a broken record, not a missing capability.

**And then the last lane obeyed it too.** The rule above was stated for the
`__analysis__` lane, and one lane was left outside it. A `kind: 'test'`
analysis lands on the reserved `pValue` field, and that field's value slot WAS
the p-value — a bare number, by the L1↔L4 convention `src/fdr/fromLog.ts`
documents and `isTestAnalogCommit` enforces. A number names neither the
analysis nor the table it read, so a test analysis that ALSO writes columns
recorded no table, and a log holding one was refused at judge time
(*"analysis "tested" writes columns, and the record does not say which table it
read"*). That refusal was honest — that record really was not a record of its
act — but what it described was a capability this library PERMITS and could not
replay. The honest refusal was the symptom; the incomplete record was the
defect.

So the lane carries the act, exactly as the other one does, with the p-value
beside it:

```ts
made.commit.field;   // 'pValue'
made.commit.value;   // { id: 'tested', table: 'other', lands: ['risk'], pValue: 0.01 }
//                   // …and `def` in place of `lands`, when the analysis was declared as a record
```

`TestAct` (`src/fdr/fromLog.ts`) is `AnalysisAct` widened by one number, and
that is the point: `analysisActOf` reads the act half off EITHER lane, so
`actToReperform` asks one question of both and the special case disappeared
rather than being handled. `isTestAnalogCommit` and every reader of the lane —
the FDR ledger rebuild (`hypothesisRecordsFromLog`),
`overview().time.cursorTests`, the compare view's words — read the widened shape
and nothing else. **There is no alias and no fallback for the bare number**, for
the reason this whole section gives: a shape whose only reader is a mistake is
not a shape worth staying compatible with.

Two consequences, both deliberate:

- **A declared TEST is answerable by `why({kind:'hypothesis'})` whichever
  channel it produced on.** It used to be indexed by analysis id only when it
  produced a scalar, a table or a fit; a columns output sent it to the column
  index alone, so the one question you ask a test — *why this hypothesis?* — had
  no answer for a test that also wrote a column. It is indexed on both channels
  now, on the walk and on the replay.
- **The ledger row comes back with the log.** A replay runs no test again, and
  it does not forget one either: the recorded results are fed through the error
  budget in the order they arrived, so `why(...).fdr` answers on the replay with
  the step and, in the dashboard that made the log, the verdict it had on the walk.

**The judge did not soften — it became possible.** A record naming a table that
is not there is still refused before anything moves, on either lane. What is
left of the old refusal is the case it was really for: a record this library did
not write, whose value slot carries no act at all.

Pinned by `replay.test.ts` — "a test analysis that also writes columns is
replayed like any other act": declared, run, serialized, replayed into a fresh
session, and the ledger rebuild, the hypothesis answer and the column all agree
on both sides.

#### A step carried to another path declares nothing

`bringOver` and `adoptPath` run an analysis again as its step ran it, over the
table it read ([`carriedStep`](runtime/analysis/carriedStep.ts)): the record on the
step's commit or, as a commit cannot carry code, the code the session ran it with.
Rows that the app handed in are on no commit. Where they were the table's own, or the
table gave a calculation of the library the same answer, the step is carried like any
other, and where they were its own rows with some of its columns, over this path's rows
with those columns. Else the commit says `rows: 'given'` and the step is refused in
words: run it again on this path, with the rows it is to have.

The step is refused as well where it read a column or a table that a replay did not
make again, or landed a column on such a table. That goes by the rule of a replay (*A
later act that reads such a name*, above), and it is asked at two places:

- where the step was **made**. What this session could not make again there is gone, and
  the step is refused, also where a column or a table of that name stands here by now:
  that one need not hold what the step had, and nobody could tell. Code that this
  session ran itself since it was opened is not asked this, because the rows it had are
  the ones that are there;
- where the step **goes**. What it had there must not be missing here. So code whose rows
  never had the missing column comes over, and answers for the rows that are here. A pick
  in force here on a missing column refuses a step too, where it would choose its rows.

The refusal says what to do instead:

- `run analysis "risk" here again, once what it reads is here`. It is a step of this path
  then, and stands for what this path holds. That runs what is in force under the id now,
  which may have been declared again since (below);
- `clear that pick first`, where a pick in force here is the reason.

A step that is refused only for what is missing **here** comes over with `bringOver`, too,
once this path has it.

A walk along the ties of a network ([`walkAgain`](runtime/navigation/walkAgain.ts))
is asked again where it is carried to, and where an undo brings it back. So where a
pick on those ties names a missing column it would reach other nodes, and it is
refused in the same way: `walk here again`.

`adoptPath` leaves such a step behind and goes on
([`leftBehind`](runtime/navigation/leftBehind.ts)). So it does with a step whose code
nobody here knows. What the step landed is not here then, and a later step of that
path stays behind with it:

- where it read that, code whose rows had the column among them. Over nothing, or
  over a column of that name that this path happens to have, it would give another
  answer;
- where a pick on that column had chosen its rows, or the ties of its walk. The pick
  cannot be made here, so its view picks otherwise here than there, until a pick of
  that view or the clear of one comes over.

After a step that is not carried for a reason of its own, such as one that this agent
may not bring over, the later ones read what this path holds. With an approval they are
not sent at all ("With an approval, an adopt stops", above). The answer names every
step that is not here, with the reason (`steps`, `skippedReason`).

Its id may have been declared again since. That declaration stays in force and
stays its declarer's, and so does what the step ran: whoever carries it, the names
that it lands here answer for who declared it (`declaredBy`). So an assistant whose
path a person adopted can still correct its own analysis, and does not get a
person's column by carrying it. A commit that ran something else than what is in
force says so, and a replay reads it there:

```ts
brought.commit.value;
// { id: 'rate', table: 'data', def: { builtin: 'formula', expression: 'cases / people', … },
//   declares: false, … }   ← present only then
```

An agent carries a step that ran what is in force now, whoever declared that, by
the rules of a plain run of it: over a table that it may name (*Who chose the
rows*, above), and only while nothing declares the id again before its commit. A
step that ran anything else it carries only where an agent declared what is in
force: over anyone else's declaration the step is refused in words. A record is the
same where it says the same. Code is the same where it is the very same module,
however often it is registered: two functions cannot be compared, so code made anew
counts as something else. A page that registers its code each time a screen opens
makes the module once (`defineAnalysis`) and keeps it.

Nobody carries a step of code that this session did not declare when it replayed the
log, not even once the code is registered: its commit does not say what ran.

In a log of the receiving path alone, the step's record may be the only one under
its id. It is then in force there, as its declarer's.

What the step ran reaches its act with the cause that the library made for it. So a
host that wraps `dispatch` passes on the action it was given: the act of a copy is a
plain run of what is in force.

### The tables an act read BESIDE its own

An analysis may declare `reads: ['edges']` — the tables it needs beside the one
it runs over — and a declared relation between the two is the permission for it
(`../def/README.md`, law 6). That adds nothing to the commit: the record still
carries `{ id, table }`, because the def already says which tables it reads and
a def is not a thing the log has to repeat.

What it does add is a second table to the INPUT, and the input is not on the log
either — it never was. Both tables therefore come back the one way rows have
always come back for an act: `resolveAnalysisInput`, at the act's own position,
each table under its own clauses, derived columns visible under their logical
names. The replay arm calls it with the same arguments the door did, which is
the whole of why re-performing a two-table act needed no new machinery:

```ts
await source.declareAnalysis('pull');        // nodes, reading edges
await fresh.replay(JSON.stringify(source.log.records));   // { ok: true, reran: 1, filed: 0 }
// pull is the same column on both sides — the same rows, read the same way
```

The permission is NOT re-judged on the way through. A replay re-performs an act;
it does not re-decide it. And because a related table is read under its own
selection, the brush that shaped it is recorded as an input of the column on
both sides — `why({ kind: 'column' })` names it, and would be lying if it did
not (pinned by `relatedReads.test.ts`).

### A column computed over one table lands on another only by row key

A columns analysis computes one value per row of the table it READ, in that
table's order, and lands on the table its output names. When those are one
table, the order is the identity and the values land in it as they always have.
When they are two — a formula declared on `plots` and run with `{ table: 'fields' }`
— row 3 of the answer is not row 3 of `plots`, and it used to be written there
anyway: the record then held values beside rows they were never computed from,
and nothing said so.

So the values cross only by the row's identity (`rowPlacement.ts`), for every
actor, under the rule that already decides which tables an agent's act may read
(`names/`):

```ts
await s.declareAnalysis('ratio', { table: 'fields' });   // declared on `plots`
// each value lands on the `plots` row with the key it was computed for
made.placement;      // { computedOver: 'fields', landsOn: 'plots', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 2, missing: 1, unplaced: 1 }
made.commit.value;   // { id: 'ratio', table: 'fields', landsOn: 'plots', missing: 1, unplaced: 1, def: { … } }
```

- **Joined by the keys** each table declares (or an act minted), read the way a
  row id is spelled (`rowIdentity.ts` · `keyedRowId`). A target row no computed
  row names gets no value (missing, counted); a computed value whose key no
  target row holds is not written (counted, `unplaced`). An empty key cell names
  no row. A key is a name by its text, so the number `1`, the bigint `1n` and
  the text `'1'` are one key: two rows of one table holding them are a key on
  two rows, and the refusal names the kinds (`held as the number 1 and the text
  "1", which read as one name`). A number key the one reading of a row id names
  no row by (past 2^53 - 1 from zero, `NaN`, an infinity) is refused too: past
  2^53 - 1 two keys may have become one number on the way in.
- **No key, or a key on two rows, is refused** after the run and before the
  commit, so nothing lands — what was asked, why it cannot be placed, and what
  would make it work:

  ```
  analysis "ratio" was run over table "fields" and lands its columns on table "plots", so each value can be placed only on the row it was computed from, by that row's key — and table "fields" declares no key, so nothing was written by position and nothing landed. Declare data.fields.key, or run "ratio" over "plots".
  ```
- **Rows a caller HANDS the act (`input`) are placed by identity too.** On a
  keyed table they are joined by its key, so its own rows in its order land
  exactly where a run handed nothing would land them, and any other rows land
  on the rows with their keys. On a table with no key they land only when they
  are exactly its own rows in its order — the same row objects, or the same
  cells row by row — and anything else is refused in words (`Declare
  data.<table>.key, or hand it the table's own rows in their order.`). The
  placement says the values were computed over rows HANDED in (`handed: true`)
  and names no table they were read from, because none was read.
- **The record says so.** The act's `table` is the table it was computed over,
  as it always was; `landsOn` is added only when the values landed elsewhere,
  with `missing` and `unplaced` beside it, so a reader of the log sees how the
  rows met. Every act that landed on its own table is the bytes it always was.
- **A run over its own table, handed nothing, is not moved by a tick.** Nothing
  is read to place it (`placementFor` answers synchronously), so its commit lands
  at the microtask it always did.
- **A replay places them again and CHECKS the record.** A `landsOn` that names
  another table than the one the replay lands on files a gap and writes nothing
  for that act; so does a `landsOn` naming the very table the act read, which no
  act records — that record was not written by this library as it stands. A
  dashboard that cannot place the values at all (no key, rows it cannot read)
  files a gap and writes nothing.
- **What landed differently from its record is REPORTED, never filed.** A gap is
  a refusal: nothing was written. When the values DID land, but not as the
  record says, the replay lists the act on `ReplayResult.placements.rewritten`
  (`RewrittenPlacement`: the commit, the analysis, why, what the record says,
  how it was placed, one sentence) — the way `tests.rejudged` lists a test whose
  row moved. Two reasons: `recorded-by-position`, a log written before records
  named the table (no `landsOn`, run over another table), which wrote by
  position when it ran and is placed by key now, so its values may differ; and
  `counts-differ`, a record whose `missing` / `unplaced` are not what this
  replay met. An act is listed there only once its values HAVE landed; one whose
  write the landing door refuses (a source column of that name, say) is a gap,
  and only a gap.

A table that is not a table here is not joined to: nothing can land there, so
the act is refused in the landing door's words (law 1).

### A commit may only mean what JSON can carry — so cleared is spelled `null`, once

The law above says a log must fold to the same thing on the second reading as
on the first. That puts a requirement on the SHAPES a commit may carry, not
just on the door: **anything a record means has to survive the round trip, or
the replay is reading a different record from the one that was written.**

"Cleared" used to have two spellings. A point cleared with `undefined`, because
the clause tier mirrors Mosaic's own three-way point split (`undefined` clears,
`null` is a real IS NULL, anything else is equality). Every other kind cleared
with `null`. Both were true statements about the CLAUSE tier, and one of them
was smuggled onto the wire, where it does not exist: `serializeLog` drops an
`undefined` value, JSON has no way to write one, and the record came back with
the key simply absent. It read as `undefined` again and folded correctly — by
accident, off a property of the encoding nobody had chosen and no test named.

It broke the first time the spelling had to travel through anything else. On
the live desk an act called *"let the whole country back in"* landed
`map · point · jurisdiction · null` — a person, and then a model, writing the
one spelling of "nothing" that a wire can carry. The fold did not recognise it
as a clear, so it stood as a live clause matching no cell, and the trend and the
week line were empty from that commit on. Nothing failed; the dashboard just
quietly stopped being about anything.

**So there is ONE spelling of cleared on the wire, `null`, for every kind**, and
`isClearedSelection` (`../branches/fold.ts`) is the one line that says so:

```ts
export function isClearedSelection(rec: Pick<CommitRecord, 'kind' | 'value'>): boolean {
  return rec.value === null;
}
```

Three consequences, each deliberate:

- **A missing value is REFUSED, not read as a clear.** A point's slot is typed
  `unknown` — every other kind says `| null` in its own type — so the door is
  where it gets said: *"select.value is missing — a point names the value it
  selects, or `null` to clear it"*. Judged before anything moves, like every
  other refusal (law 1). Treating an absent value as a clear would have been the
  other honest option; it was not taken, because it is a fallback, and a
  fallback here is exactly the guess that let the two spellings live side by
  side unexamined. Refusing means no log this library writes can ever carry the
  spelling that does not survive JSON — enforced, not promised. An interval's
  `range` gets the same door (*"filter.range is missing — an interval names its
  bounds, or `null` to clear it"*), for a sharper reason: `undefined` is the one
  value the selection port (which mints it as CLEARED) and the fold (which
  keeps it as LIVE) disagree about, and a live clause with no bounds breaks
  every read after it.
- **A mode is its own key, never a sibling's presence.** `describe` has three
  modes — set the words, accept a proposal, decline one — and `DispatchAction`
  spells them as three members, each REQUIRING its key (`record`, `accept`,
  `decline`). One shape with optional `accept`/`decline` would make
  `record: null` mean two things: back to the def's own words, and "the accept
  whose key was dropped" — and the second would LAND a clear.
- **`null` INSIDE a compound is untouched, and still means IS NULL.** A cell
  side, a value in a match list. The rule is about the TOP of the value slot,
  where a `null` is the whole clause and there is nothing left for it to be a
  value of. A standalone IS-NULL point is therefore not reachable through
  `select` any more, and is reachable through a cell or a match — stated here
  rather than discovered later.
- **The clause tier keeps Mosaic's split, and one line translates.**
  `pointValueFromWire` (`../data/clauseFromWire.ts`) is that line, and BOTH
  readers of a point triple call it: `clauseFromWire`, which reads a commit as
  the clause it means, and every selection port's `clause()` (`../selection`,
  `../mosaic`), which mints the live clause the same commit lands on. Two
  translations would be two answers,
  and the two doors of one act would disagree about whether it cleared — the
  live selection standing on IS NULL while the fold said the view was clear.

There is no alias and no fallback for the old spelling, for the reason the
section above this one gives: a shape whose only reader is a mistake is not a
shape worth staying compatible with.

Pinned by `replay.test.ts` — "a cleared point means the same thing on both sides
of the wire": a clear landed through `dispatch`, serialized, replayed into a
fresh session, and read back, is a clear on both sides.

### The worked example

Serialize a session. Open a fresh one on the same def. Replay. The fold is the
same fold, and the bookmark still names the same act:

```ts
const walked = buildDashboard(def).createSession();
const pick = await walked.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
await walked.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120], cause });
await walked.declareAnalysis('byPrice');            // writes the column `risk`
walked.bookmark('the Formal pick', pick.commit.id);

const wire = serializeLog(walked.log.records);      // the trace, and nothing else
const saved = walked.bookmarks();                   // the store beside it

// ── somewhere else entirely: a fresh dashboard, no server ──
const dash = buildDashboard(def);
dash.restoreBookmarks(saved);
const replayed = dash.createSession();

const res = await replayed.replay(wire);
res;                                       // { ok: true, landed: 3, reran: 1, filed: 0, overview: … }

// the FOLD is the same fold
res.overview.activeSelections;             // [{ viewId: 'bar', value: 'Formal', … }, { viewId: 'scatter', … }]
res.overview.selectedRowCount;             // the same count the walk was showing
await replayed.viewQuery({ columns: ['id', 'risk'] });
                                           // the same numbers — the act was re-performed

// the BOOKMARK still names the same act
const back = replayed.bookmarks()[0];
back.commitId;                             // 's1' — the id it always had
replayed.seek(back.commitId).ok;           // true
(await replayed.overview()).activeSelections.map((s) => s.value);   // ['Formal']

// and the next act cannot be given a number the replay already spent
(await replayed.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }))
  .commit.id;                              // 's4' — never s1…s3 again
```

Pinned by `replay.test.ts`, and by `conformance.test.ts`, which is this door's
first consumer: law 3 is now stated through law 6's door rather than around it.

See [Continue a drained dashboard reader across a declared join](columnHistory/PUBLIC-JOIN.md) for the opt-in host contract.

Historical row counts and claims that depend on a 3.x HTTP version report `version-incomparable`, even if both stamp strings match or the record carries a growing extent. A multi-page export that needs that comparison refuses with `not-judged`.

## A column name is any text

The rows the session hands out (`viewQuery`, `selectedRows`, an analysis's related rows) are plain copies that keep every own cell, `__proto__` included, and every cell the session reads (a row id, a near fold, a saved selection, an export field) is read by the reading law: a name `Object.prototype` also carries is a cell only when the row owns it (`../data/rowRecord.ts`).

## What each view offers, read without waiting

`overview().views[].selectionKinds` and `canProbe` come from one private owner
(`voiceFacts`). The same two facts are offered synchronously, off the public
interface, through the symbol `viewActsNow` (`./viewActs.ts`), the way
`pathEventOverview` is: the agent port reads them when it is made, to check an
app's meaning table against this session's views (`../agent/declaredActs/README.md`).
With them comes `frame`, present only for a view drawn as layers: the layer
addresses its acts land on, from `frameOf`, the same owner the act door asks,
so the port knows which views an app's row cannot name.
