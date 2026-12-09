# Gesture tools

Five optional tools that let an agent do what a person does with the desk's
controls: step through the record, clear every selection, read the rows
behind a view, bring a view to the front, and point at a mark. A host asks for
them by name when it builds the port. A port built without `gestures` serves
the same menu, byte for byte, as before.

```ts
const port = vizAsTools(session, { gestures: ['step', 'clear_all', 'rows', 'open', 'hover'] });
await port.call('viz.rows', { viewId: 'scatter', sort: { field: 'price', order: 'desc' }, limit: 5 });
```

The names come after the base tools (and after `chart_kinds`), always in the
order `GESTURE_TOOLS` lists them, whatever order the host wrote. An unknown
name, a name given twice, or a value that is not a list, throws a `TypeError`.

| Tool | Arguments | What lands | What it shows (`shows`) |
|---|---|---|---|
| `step` | `{ to: 'back' \| 'forward' \| <commit id> }` | the cursor moves (`session.seek`), with the agent call | one step item: the time-travel bar's button, or the commit's chip |
| `clear_all` | `{ intent? }` | one clear per live selection, by the session's own clear rule; more than one is one group | each clear, as an act |
| `rows` | `{ viewId \| table, sort?: { field, order }, limit? (1–50, default 10), offset? }` | nothing: a read | nothing |
| `open` | `{ viewId, intent? }` | the layout notes on `layout:dashboard` that bring the view to the front (`preset = focus`, then `focus = <viewId>`), only those not already true; more than one is one group | each note, as an act |
| `hover` | `{ viewId, field, value }` (`value` a text, a finite number or true/false), or `{ viewId: null }` | nothing: a read that never reaches the record | one look item |

`intent`, when it is not a text, is no intent, as `viz.dispatch` reads it: the
tool's own words are stored.

## What was read from the position lands only at that position

Every check of a call runs at `prepare`, against the session as it is then:
which commit a step goes to, which selections are live, which notes are
needed. So what a host shows is what lands.

`clear_all`, `open` and a relative `step` (`back`, `forward`) decide what they
do from where the session stands. Their land compares the position prepare
read (the stamp `whats_here` serves as `asOf`) with the position now. If it
moved, the land answers `POSITION_MOVED`, sends nothing and files nothing: the
caller prepares again. So a second land of the same prepared call, or a land
after another act, never clears what is already cleared or reuses a group id.
A `step` to a named commit id is not refused this way: the commit it names
does not depend on where the cursor stands.

A group id (`clear-all#<n>`, `open#<n>`) is made at the land, from the session,
so two groups never share one. A host's own `correlationId` names the group
when it gives one.

Each clear names the offer of the position it lands at, when its view offers
that kind, as the session's replay does. So `clear_all` works on a session
built with `createSession({ requireOffer: true })`, and files no
`stale-offer` gap.

`clear_all` and `open` read the session with `overview()`, which is
asynchronous; the session has no synchronous read of the selections in force
or of the layout. So `call` waits once before it lands. The lands of these
tools on one session run in turn (`position.ts · inTurn`): two calls started
back to back do not both read the old position; the later one reads where the
earlier one left the session, and is refused. An act sent through another door
while a land is under way is not held, because the session does not order its
own doors; the position check still refuses a land prepared before that act
committed.

## Refusals

A refusal is `{ ok: false, reason, detail, nearest? }`. The reasons are
`VizGestureRefusal['reason']`:

| Reason | When |
|---|---|
| `PAYLOAD_INVALID` | an argument has the wrong shape |
| `UNKNOWN_VIEW` | no such view; `nearest` lists the closest names |
| `UNKNOWN_TABLE` | `rows` names no such table; `nearest` lists the closest tables |
| `UNKNOWN_COLUMN` | a field that is no column of the view's table; `nearest` lists the closest |
| `NOT_SHOWN` | `hover` names a column the view draws on no channel now |
| `UNADDRESSABLE_VALUE` | `hover` names a value of the wrong type for its column; the sentence is the one `viz.dispatch` files for the same value |
| `POSITION_MOVED` | the session moved since the call was prepared; nothing was sent |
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

`hover` counts the rows under one mark (`session.countMark`): how many rows of
the view's table have that value, under the selections that reach the view,
and of how many. It adds no commit, no cursor move, no gap and no
ordered-history entry. `hover.test.ts` ("THE LAW") pins it on twin sessions:
the record checkpoint before and after is the same. When the field is the
table's key and the value counts at least one row, the look carries the row
id (`rows`), so a host can light that row elsewhere; a value that counts no
row lights nothing. `{ viewId: null }` ends the pointing.

## `shows`

A tool that is not one dispatch hands its prepared call a list,
`VizPrepared.shows`, instead of `act`. Each item is a `VizShowing`: an act, a
step (`direction` `back`, `forward` or `to`), or a look. `onScreen` in
`vizfootprint-ui/pointer` points at each item in order and lands the call once,
at the last.

## Files

| File | Owns |
|---|---|
| `menu.ts` | `GESTURE_TOOLS`, the bounds, the five descriptors, `gestureDescriptors` |
| `names.ts` | the refusal type and the name helpers (`nearest` views, columns and tables) |
| `position.ts` | the position check of a land (`movedSince`) and the turn lands run in (`inTurn`) |
| `route.ts` | `gestureRoute`: which file prepares which tool |
| `step.ts`, `clearAll.ts`, `rows.ts`, `open.ts`, `hover.ts` | one tool each |

The session doors they use: `seek`, `stepBackTarget`/`stepForwardTarget`,
`clearAllActions`, `viewQuery`, `countMark` and `overview`. None of them is new
law: `clearAllActions` is the per-kind clear rule (`clearAction`) over a list,
and `countMark` is two engine counts.
