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
name, or a value that is not a list, throws a `TypeError` that names the five.

| Tool | Arguments | What lands | What it shows (`shows`) |
|---|---|---|---|
| `step` | `{ to: 'back' \| 'forward' \| <commit id> }` | the cursor moves (`session.seek`), with the agent call | one step item: the time-travel bar's button, or the commit's chip |
| `clear_all` | `{ intent? }` | one clear per live selection, by the session's own clear rule; more than one is one group | each clear, as an act |
| `rows` | `{ viewId \| table, sort?: { field, order }, limit? (1–50, default 10), offset? }` | nothing: a read | nothing |
| `open` | `{ viewId, intent? }` | the layout notes on `layout:dashboard` that bring the view to the front (`preset = focus`, then `focus = <viewId>`), only those not already true; more than one is one group | each note, as an act |
| `hover` | `{ viewId, field, value }`, or `{ viewId: null }` | nothing: a read that never reaches the record | one look item |

Every check of a call runs at `prepare`, against the session as it is then:
which commit a step goes to, which selections are live, which notes are
needed. So what a host shows is what lands. A call landed later lands what was
prepared; the session judges it then, as it judges any act.

## Refusals

A refusal is `{ ok: false, reason, detail, nearest? }`. The reasons are
`VizGestureRefusal['reason']`:

| Reason | When |
|---|---|
| `PAYLOAD_INVALID` | an argument has the wrong shape |
| `UNKNOWN_VIEW` | no such view (or, for `rows`, no such table); `nearest` lists the closest names |
| `UNKNOWN_COLUMN` | a field that is no column of the view's table; `nearest` lists the closest |
| `NOT_SHOWN` | `hover` names a column the view draws on no channel now |
| `NO_STEP` | there is no step back or forward from the cursor; the answer carries `cursor`, `back` and `forward` |
| `UNREADABLE` | the session refused the read at the land (`rejected` says why) |

Argument admission (`../toolArguments/`) runs first, as for every tool: a
call with an argument its menu entry does not list is refused whole.

## `rows` is bounded, and says so

At most `ROWS_LIMIT` (50) rows per call. A text cell longer than
`ROWS_CELL_CHARACTERS` (200) is cut with `…`, and the answer counts the cut
cells under `cut`. Every answer says `shown` (rows in this answer) and `of`
(rows in the window), so a page never reads as the whole. The rows come from
the session's one window door, `viewQuery`: a view's rows are filtered by the
selections that reach it; a table's rows by none.

## `hover` never reaches the record

`hover` counts the rows under one mark (`session.countMark`): how many rows of
the view's table have that value, under the selections that reach the view,
and of how many. It adds no commit, no cursor move, no gap and no
ordered-history entry. `hover.test.ts` ("THE LAW") pins it on twin sessions:
the record checkpoint before and after is the same. When the field is the
table's key, the look carries the row id (`rows`), so a host can light that
row elsewhere. `{ viewId: null }` ends the pointing.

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
| `names.ts` | the refusal type and the name helpers (`nearest` views and columns) |
| `route.ts` | `gestureRoute`: which file prepares which tool |
| `step.ts`, `clearAll.ts`, `rows.ts`, `open.ts`, `hover.ts` | one tool each |

The session doors they use: `seek`, `stepBackTarget`/`stepForwardTarget`,
`clearAllActions`, `viewQuery`, `countMark` and `overview`. None of them is new
law: `clearAllActions` is the per-kind clear rule (`clearAction`) over a list,
and `countMark` is two engine counts.
