# Attention: where the person's pointer is now

A person and an agent share one screen. With this option the agent can read
what the person is pointing at right now.

```ts
import { vizAsTools } from 'vizfootprint';

// the host answers the rows under the pointer, as ids of one table of the session
const port = vizAsTools(session, {
  attention: () => ({ hover: { table: 'films', ids: ['f12', 'f40', 'f41'] } }),
});

(await port.call('viz.whats_here')).attention;
// { hover: { table: 'films', rows: 3, ids: ['f12', 'f40', 'f41'], more: 0 } }
```

A host that draws with `vizfootprint/ui` and holds one `DashboardHover` passes
`attentionOf(hover)` (`ui/src/linkedPhrases/attention.ts`). Core never imports
screen code: the reader is the host's function.

This is the person's pointer, read by the agent. `viz.hover` (a gesture tool)
and `OnScreenOptions.hover` (`vizfootprint/ui/pointer`) go the other way: the
agent points at a mark, and the host lights the rows it points at. The ui's
hover store keeps the two apart: it holds one transient hover per actor, and
`attentionOf` answers the person's own (`ui/src/linkedPhrases/README.md`).

## What it is, and what it is not

- **A fact about the moment.** It says what is under the pointer when the
  answer is made. It may have moved by the time the agent reads it.
- **Not a decision.** Nothing is selected or filtered by it. The selections in
  force are in `activeSelections`, as before.
- **What, never why.** The part names rows. It says nothing about why the
  person points there.
- **Never recorded.** No commit, no gap row, no ledger step, no path event and
  no journal entry is written for it, by the read or by the answer.

## The part

`viz.whats_here` carries `attention` as its last key, on every answer (`ok:
true`): whole, narrowed by `of`, and a `since` delta alike.

| the host answers | `attention` |
|---|---|
| `undefined`, `{}`, `{ hover: undefined }` or `{ hover: null }` | `{ hover: null }`: nothing is hovered |
| `{ hover: { table, ids } }` | `{ hover: { table, rows, ids, more } }` |
| `{ hover: { table, ids, partly } }` with rows in part | `{ hover: { table, rows, ids, more, partly } }` |
| a list longer than the read bound | the same, with the counts in words: `"at least 10000"` |
| something it could not read | `{ unread, note }`, see below |

- The host's `ids` is every row the pointer touches on that table. `rows`
  counts the distinct ids read. The same id twice is one row. An id is read
  once by the library's one reading of a row id (`vizfootprint/data` ·
  `rowIdText`): text as written, a number no further than 2^53 - 1 from zero
  as its shortest decimal, a bigint as its decimal, so `1`, `1n` and `'1'` are
  one row (listed as `'1'`) and `'01'` is another. A number past 2^53 - 1 may
  be two ids made one on the way in, so it names no row and the answer is
  `malformed`.
- `ids` lists at most `ATTENTION_IDS_LISTED` (20) of them, the first ones. An
  id longer than `ATTENTION_ID_CHARACTERS` (200 UTF-16 code units) is counted
  and not listed.
- `more` counts the rows not listed: `rows` minus the length of `ids`.
- `partly` counts the rows of `rows` hovered only in part: a row that stands
  for more than the mark under the pointer covers (a group of which the mark
  holds some). The host names them in its own `partly` list. The key is
  present only when the count is above zero, so a hover with no such row
  reads as it did before. An id in the host's `partly` that is not among the
  ids read is not counted. A row hovered in part is still a row under the
  pointer: it is counted in `rows`, never left out.
- The ids are the host's words, handed to the agent as given (bounded in
  count and length); only the table's name is checked against the session.

`attention` is not a part of the overview. `of` cannot name it and does not
leave it out, `parts` has no row for it, and it is never on `omitted`. To read
it alone, ask `{ of: [] }`: the answer is the envelope and the pointer.

A refusal (`ok: false`), an acts page and a path-event page carry no
`attention`, and the host is not asked for them. A reply with no `attention`
says nothing about the pointer. Only `hover: null` says nothing is hovered.

## The read

- **At each call.** The host's function is called once for each answer, when
  the answer is made (at the land, not at `prepare`). Nothing is kept between
  calls.
- **Never in a base.** The overview reader makes its reply first, with the
  base it keeps for a later `since`. `attention` is added to the reply
  afterwards (`answer.ts`), so no base holds it and a delta carries the fresh
  part every time. An answer's name leaves the key out
  (`../answerName.ts` · `DELIVERY_KEYS`), so `since.madeFrom` names the whole
  answer a caller holds, `attention` included, and `applySurfaceDelta` rebuilds
  from it. The rebuilt answer carries the delta's `attention`.
  A rebuilt answer holds `attention` only when the delta in hand carries one:
  the held answer's is from an earlier call and is never carried over. The
  ordinary door and the budgeted door (`{ budgetedOverview: true }`) decide
  that in one place (`../narrow.ts` · `overlaySurfaceDelta`), so a delta whose
  pointer did not fit a byte budget rebuilds an answer with no `attention`.
- **As data, once.** The answer is read through the owner the tool arguments
  use (`../toolArguments`): `admit` holds it to the names `hover`, `table`,
  `ids` and `partly`, and `admitIds` reads each list. Only own data
  properties are read, each from its descriptor. The answer must be plain
  data with exactly those names, and each id one that names a row
  (`../../data/rowId.ts`).
  - A getter is never run.
  - The `get`, `has` and `apply` hooks of a Proxy are never asked.
  - Telling a plain property from a getter does ask a Proxy for its
    prototype, its keys and its descriptors, a bounded number of times: once
    each for the prototype and the keys of the answer and of `hover`, and one
    descriptor for each name and each list entry read (at most 10 001 for one
    list). What such a Proxy answers there is taken as the host's data, as
    any answer of the host's reader is. One of those hooks throwing leaves
    the part out as `malformed`.
  - Every own name is read, enumerable or not. A `hover` the answer holds as
    a hidden property is read as the data it is, never passed by as "nothing
    hovered". A name on a prototype and a symbol key are not data and are not
    read.
- **Bounded.** At most `ATTENTION_READ_LIMIT` (10 000) entries of `ids` are
  read, and as many of `partly`. One mark of a chart can stand for many rows,
  so the bound is high enough to count an ordinary mark exactly, and it keeps
  the cost of one read fixed whatever the host hands over. Nothing past the
  bound is read, so no count is stated beyond it: `rows` and `more` then say
  `"at least <number>"`, in words. So does `partly` when the host named rows
  in part and either list was longer than the bound: an id that was not read
  may be one of them.

## Left out, in words

The call never fails because of the pointer. When it could not be read,
`attention` is `{ unread, note }` and no `hover` is stated:

| `unread` | when |
|---|---|
| `reader-threw` | the host's function threw. What it threw is not read. |
| `malformed` | the answer is not `{ hover?: { table, ids, partly? } }` as plain data with ids of text, bigints or numbers no further than 9007199254740991 from zero: another type, another name, a getter, a hole, an id that names no row (`NaN`, an infinity, `true`, `null`, an object), a Proxy hook that throws. |
| `unknown-table` | `table` is not a table the session holds at the cursor (`session.tablesAt()`). |
| `over-budget` | only on a port with `overviewMaxBytes`: the part did not fit the reply's byte budget. |

Each `note` is one fixed sentence of the library. Nothing the host answered or
threw is repeated in it.

On a port with `overviewMaxBytes` a reply never grows past the budget. The
part is added when the reply still fits with it. Otherwise the short
`over-budget` form is added when that fits. Otherwise the reply goes out as it
was, with no `attention`.

## The menu

With the option, the `whats_here` description gains one group of sentences at
its end (`description.ts`): where the person's pointer is now, what and never
why, not a decision, nothing is filtered by it, nothing is recorded, it may
have moved. Every other
descriptor keeps its bytes. `vizToolDescriptors({ attention: true })` describes
the same menu. Without the option the menu keeps its digest and no answer
carries `attention`.

## Files

| File | Job |
|---|---|
| `read.ts` | `readAttention`: ask the host once and read its answer; the three bounds; `VizAttentionReader`, `VizAttention`, `VizAttentionHover`, `VizAttentionUnread` |
| `answer.ts` | `attentionOn`: add `attention` to one reply of `whats_here`, within a byte budget when the port has one |
| `description.ts` | `WHATS_HERE_ATTENTION_SENTENCE`, `withAttentionDescription` |

## Not done

- Selection, zoom and the view in front are not attention, and are not read
  here.
- Nothing is stored: there is no history of where the pointer was.
- No tool moves the person's pointer.
- The rows a hover reaches on other tables through a relation are not
  carried: the part names one table.
- Which rows are hovered in part is not listed, only how many.
