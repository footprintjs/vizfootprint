# Gesture tools

Five optional tools that let an agent do what a person does with the desk's
controls: step through the record, clear every selection, read the rows
behind a view, bring a view to the front, and point at a mark, a whole column
or a whole view. A host asks for
them by name when it builds the port. A port built without `gestures` serves
the same menu, byte for byte, as before.

```ts
const port = vizAsTools(session, { gestures: ['step', 'clear_all', 'rows', 'open', 'hover'] });
await port.call('viz.rows', { viewId: 'scatter', sort: { field: 'price', order: 'desc' }, limit: 5 });
```

The names come after the base tools (and after `chart_kinds`), always in the
order `GESTURE_TOOLS` lists them, whatever order the host wrote. An unknown
name, a name given twice, or a value that is not a list, throws a `TypeError`.
One tool says one sentence more beside another: `rows` sends an agent that only
wants a number to `hover`, where `hover` is on the menu too.

| Tool | Arguments | What lands | What it shows (`shows`) |
|---|---|---|---|
| `step` | `{ to: 'back' \| 'forward' \| <commit id> }` | the cursor moves (`session.seek`), with the agent call | one step item: the time-travel bar's button, or the commit's chip |
| `clear_all` | `{ intent? }` | ONE act, one commit, that clears every live selection (`clearAllAction`); one live selection is the ordinary clear of it. The commit carries a reason only when the call gives `intent` | the one act, naming the views it clears (`clear: ['bar', 'scatter']`), never `'all'` |
| `rows` | `{ viewId \| table, sort?: { field, order }, limit? (1–50, default 10), offset? }` | nothing: a read | nothing |
| `open` | `{ viewId, intent? }` | the layout notes on `layout:dashboard` that bring the view to the front (`preset = focus`, then `focus = <viewId>`), only those not already true; more than one is one group | each note, as an act |
| `hover` | `{ viewId, field, value }` (`value` a text, a finite number or true/false) for one mark, `{ viewId, field }` for a whole column, `{ viewId }` for the whole view, or `{ viewId: null }` | nothing: a read that never reaches the record | a mark: one look item; on the table's key field it names the row by the one reading of a row id (`rowIdText`: `-7` is the row `'-7'`), and a value that names no row (a number past 2^53 - 1 from zero) names none; a column or a view: no `shows`, but `looksAt` (`{ viewId, field? }`) |

`intent`, when it is not a text, is no intent, as `viz.dispatch` reads it: the
tool's own words are stored.

## What was read from the position lands only at that position

Every check of a call runs at `prepare`, against the session as it is then:
which commit a step goes to, which selections are live, which notes are
needed. So what a host shows is what lands.

`clear_all`, `open` and a relative `step` (`back`, `forward`) decide what they
do from where the session stands. The position is the session's own stamp,
the one `whats_here` serves as `asOf`.

**The session judges it, at the commit.** The clear and each layout note is
sent with the position it expects: the position prepare read for the first
step, the position this call's previous step left for the next. The session
refuses a stale `asOf` at its door and again just before the commit is written
(`../../session/README.md`, "An act that names `asOf`"), so no other act, a
person's or another call's, can land between the judgement and the commit.
The first step refused that way stops the call: nothing more is sent, and the
answer is `POSITION_MOVED` with `left` (how many steps were not sent) and only
what this call's own steps landed (`cleared` for `clear_all`, `landed` for
`open`; empty when none did). So a clear of nothing never lands, and the
answer never claims another actor's act. The `stale-offer` gap the session
files for the refused step is the session's own record, and stays. A
`stale-offer` refusal while the session still stands where the call expects
(a view with no voice of that kind) is that one clear's refusal, listed under
`refused`. `clear_all` is one act: a move refuses it whole (`left: 1`,
`cleared: []`), and any other refusal lists every selection under `refused`
and none under `cleared` — never half a clear.

So two calls started back to back cannot both land: the second's first step
is refused by the session, with nothing landed. No queue orders the calls, so
no call waits on another, and a call made from inside a land runs.

**The stamp names the cursor.** It is the same after a person branches from
the cursor and seeks back to it. What the selections in force and the layout
are at one cursor does not change with that; what "forward" leads to does. So
a relative `step` also resolves its target again at the land and compares
(the session's stamp is not patched here). `seek` is synchronous, so that
check and the move are one, and a refused step files nothing. A `step` to a
named commit id is not refused this way: the commit it names does not depend
on where the cursor stands.

A group id (`open#<n>`) is made at the land, from the session, so two groups
never share one. A host's own `correlationId` names the group when it gives
one; `clear_all`'s one commit carries the host's `correlationId` when it gives
one, and none otherwise.

Because the clear names the position, `clear_all` works on a session built
with `createSession({ requireOffer: true })`. The layout notes `open` lands
name it too; a session never requires one of a navigate.

`clear_all`, `open`, `rows` and `hover` read the session with `overview()`
(or a count), which is asynchronous; the session has no synchronous read of
the selections in force or of the layout. So their `call` waits for that read
before it lands.

## A person's yes or no

`clear_all` and `open` land commits, so a host can land a held one with an
approval or decline it (`../README.md`, "A person's yes or no on a held
call"). The approval is sent with every step and recorded on every commit
the call lands (`clear_all` lands one). Each step is expected where the one before left the session.
If a person acts between two steps, the steps already landed stay landed,
with the approval, the rest are not sent, and the answer is `POSITION_MOVED`
with the landed steps (`cleared`, `landed`) and how many are `left`. A
decline is recorded once for the whole call, and its sentence says the tool
and its steps (`declined by user — clear_all, 1 step`, under the identity its
commit lands under, `selections:clear`). A `clear_all` with
nothing to clear, an `open` with no note to land, and `step`, `rows` and
`hover` land no commit: they answer `NOTHING_TO_APPROVE`.
`stale()` of a relative `step` is also true when the step would now go to
another commit.

## Refusals

A refusal is `{ ok: false, reason, detail, nearest? }`. The reasons are
`VizGestureRefusal['reason']`:

| Reason | When |
|---|---|
| `PAYLOAD_INVALID` | an argument has the wrong shape |
| `UNKNOWN_VIEW` | no such view; `nearest` lists the closest names |
| `UNKNOWN_TABLE` | `rows` names no such table; `nearest` lists the closest tables |
| `UNKNOWN_COLUMN` | a field that is no column of the view's table; `nearest` lists the closest |
| `NOT_SHOWN` | `hover` at a mark names a column the view draws on no channel now (a look at a whole column admits any column of the table); a look at a frame (a view that reads only through its layers) is refused at prepare, `nearest` listing its layer addresses |
| `UNADDRESSABLE_VALUE` | `hover` names a value of the wrong type for its column; the sentence is the one `viz.dispatch` files for the same value |
| `POSITION_MOVED` | the session moved since the call was prepared or since its last step; `left` steps were not sent, and `cleared`/`landed` list what this call's own steps landed |
| `NO_STEP` | there is no step back or forward from the cursor; the answer carries `cursor`, `back` and `forward` |
| `UNREADABLE` | the session refused the read at the land (`rejected` says why) |

Argument admission (`../toolArguments/`) runs first, as for every tool: a
call with an argument its menu entry does not list is refused whole.

## `rows` is bounded, and says so

At most `ROWS_LIMIT` (50) rows per call. A text cell longer than
`ROWS_CELL_CHARACTERS` (200) is cut with `…`, and the answer counts the cut
cells under `cut`. Every answer says `shown` (rows in this answer) and `of`
(rows in the window), and `offset` is the offset asked, even past the last
row (then `shown` is 0 and `of` is the true count), so a page never reads as
the whole. The rows come from the session's one window door, `viewQuery`: a
view's rows are read under the selections that reach it (its own left out); a
table's rows under every selection in force. `under` lists those selections,
in the words `whats_here` uses (`viewId`, `kind`, `field`, `value`), so a
narrowed answer never reads as the whole table; with none in force it is
`[]`.

## `hover` never reaches the record

`hover` points at one mark, a whole column or a whole view. Each answer
counts the view's rows under the selections that reach it (`of`) and the rows
the look holds (`rows`):

| the look | arguments | `rows` | the session door |
|---|---|---|---|
| one mark | `{ viewId, field, value }` | the rows with that value | `countMark` |
| a whole column | `{ viewId, field }` | the rows that hold a value in that column (not null) | `countRows` |
| the whole view | `{ viewId }` | all of them | `countRows` |

A look at a column admits any column of the view's table: the session does
not know which columns a chart draws (a table shows columns no channel names),
so the screen says where the column is, or that it is drawn nowhere. On the
memory engine a column look reads at most 100,000 cells
(`COUNT_ROWS_READ_LIMIT`); past that the answer says `notJudged: 'over-limit'`
with a `note` naming the limit, and counts nothing. Neither a
column look nor a view look names a row, so they light none. A frame reads no
rows at its own address, so a look at it (whole, or at a column) is refused at
prepare, before anything is shown, naming the layers to point at instead.

None of them adds a commit, no cursor move, no gap and no
ordered-history entry. `hover.test.ts` ("THE LAW") pins it on twin sessions,
for all three looks: the record checkpoint before and after is the same. When the field is the
table's key and the value counts at least one row, the look carries the row
id (`rows`), so a host can light that row elsewhere; a value that counts no
row lights nothing. `{ viewId: null }` ends the pointing.

This tool is the agent pointing. What the person points at is read the other
way, by a port given `attention` (`../attention/README.md`).

## `shows`

A tool that is not one dispatch hands its prepared call a list,
`VizPrepared.shows`, instead of `act`. Each item is a `VizShowing`: an act, a
step (`direction` `back`, `forward` or `to`), or a look. `onScreen` in
`vizfootprint/ui/pointer` points at each item in order and lands the call once,
at the last.

A look at a whole column or a whole view is not a `VizShowing` (a new kind
there would break a host that reads the kinds exhaustively). Its prepared call
carries `VizPrepared.looksAt` (`{ viewId, field? }`, frozen) and no `shows`.
`onScreen` points at the column's title or the view, and lights no row.

## Files

| File | Owns |
|---|---|
| `menu.ts` | `GESTURE_TOOLS`, the bounds, the five descriptors, `gestureDescriptors` |
| `names.ts` | the refusal type and the name helpers (`nearest` views, columns and tables) |
| `position.ts` | the position a step expects (`positionOf`, `positionAfter`) and the `POSITION_MOVED` answer, also given by an approved land of any call the session moved under |
| `route.ts` | `gestureRoute`: which file prepares which tool |
| `step.ts`, `clearAll.ts`, `rows.ts`, `open.ts`, `hover.ts` | one tool each |

The session doors they use: `seek`, `stepBackTarget`/`stepForwardTarget`,
`clearAllAction`, `clearAllActions`, `viewQuery`, `countMark`, `countRows` and `overview`.
None of them is new law: `clearAllAction` is the session's one clear of
several selections, `clearAllActions` the per-kind clear rule (`clearAction`)
over a list, and `countMark` and `countRows` are two engine counts each.
