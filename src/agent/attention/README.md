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

A host that draws with `vizfootprint-ui` and holds one `DashboardHover` passes
`attentionOf(hover)` (`ui/src/linkedPhrases/attention.ts`). Core never imports
screen code: the reader is the host's function.

This is the person's pointer, read by the agent. `viz.hover` (a gesture tool)
and `OnScreenOptions.hover` (`vizfootprint-ui/pointer`) go the other way: the
agent points at a mark, and the host lights the rows it points at.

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
| `undefined`, `{}` or `{ hover: undefined }` | `{ hover: null }`: nothing is hovered |
| `{ hover: { table, ids } }` | `{ hover: { table, rows, ids, more } }` |
| a list longer than the read bound | the same, with `rows` and `more` in words: `"at least 10000"` |
| something it could not read | `{ unread, note }`, see below |

- `rows` counts the distinct ids read. The same id twice is one row.
- `ids` lists at most `ATTENTION_IDS_LISTED` (20) of them, the first ones. An
  id longer than `ATTENTION_ID_CHARACTERS` (200 UTF-16 code units) is counted
  and not listed.
- `more` counts the rows not listed: `rows` minus the length of `ids`.
- The ids are the host's word. They are not checked against the rows of the
  table; only the table's name is checked.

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
- **As data, once.** The answer is read through the owner the tool arguments
  use (`../toolArguments`): `admit` holds it to the names `hover`, `table` and
  `ids`, and `admitStrings` reads the ids. Only own data properties are read,
  each from its descriptor. A getter is never run, and a Proxy's `get` hook is
  never run: a Proxy is read as the data it holds. The answer must be plain
  data with exactly those names, and each id a string.
- **Bounded.** At most `ATTENTION_READ_LIMIT` (10 000) ids are read. One mark
  of a chart can stand for many rows, so the bound is high enough to count an
  ordinary mark exactly, and it keeps the cost of one read fixed whatever the
  host hands over. Nothing past the bound is read, so no count is stated
  beyond it: `rows` and `more` then say `"at least <number>"`, in words.

## Left out, in words

The call never fails because of the pointer. When it could not be read,
`attention` is `{ unread, note }` and no `hover` is stated:

| `unread` | when |
|---|---|
| `reader-threw` | the host's function threw. What it threw is not read. |
| `malformed` | the answer is not `{ hover?: { table, ids } }` as plain data with string ids: another type, another name, a getter, a hole, an id that is not a string. |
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
