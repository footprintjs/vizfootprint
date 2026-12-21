# Note: an agent writes a finding down

With this option the agent can write what it found into the dashboard's
notes, and cite the steps the finding rests on. A note changes no chart.

```ts
import { noteFromMarkers, vizAsTools } from 'vizfootprint';

const port = vizAsTools(session, { notes: { model: 'model-7' } });

// the answer cites its steps; the host knows which commit each step landed
const answer = 'Sales fell in March [2]. Returns rose [3][4].';
const { text, refs, unlinked } = noteFromMarkers(answer, { 2: 's4', 3: 's6' });
// text: 'Sales fell in March. Returns rose.'
// refs: [{ span: [0, 20], commit: 's4' }, { span: [21, 34], commit: 's6' }]
// unlinked: [{ step: 4, at: 33, reason: 'no-commit' }]

await port.call('viz.note', { text, refs });
// { ok: true, verb: 'describe', note: 'n1', ... }
```

The tool is off by default, so a port that does not ask for it keeps the
bytes of its menu. `notes: true` turns it on; `notes: { model }` also names
the model on each note's author.

## What lands

One `describe` of the note's `caption` (`note:<id>`), the same act a person's
Save lands from a note cell:

- **text**: the words, as sent.
- **author**: `{ kind: 'agent', model? }` for an agent's port; `{ kind: 'human' }`
  for a port served to a person (`as: 'user'`).
- **basis**: the selections in force (the overview's `filters`) and the commit
  the words were written at. So the note reads stale when the selections move,
  as a caption does.
- **refs**: what the words cite. Either typed links in the words
  (`[fell](#s4)`, `[the coast](@coastal)`, a bare `#s4`), or `refs` sent as
  spans: `{ span: [start, end], commit | bookmark | saved }`. With `refs` the
  words are stored as sent, and nothing in them is read as a link.
- **cause**: the port's actor, and the call's `intent` when it states one.

Without `id` the note gets the first `n<k>` no commit has named. With `id` the
call replaces the words of a note held at the cursor.

## Refusals

| Case | Answer | Recorded |
|---|---|---|
| no words, blank words, words not text | `PAYLOAD_INVALID` | nothing |
| an `id` that is not a note id | `PAYLOAD_INVALID` | nothing |
| `refs` not a list, a ref not an object, a name a ref does not take, a span not two whole numbers, a target not text | `PAYLOAD_INVALID`, naming the ref | nothing |
| more than `NOTE_REFS_LIMIT` (200) refs or typed links | `PAYLOAD_INVALID` | nothing |
| a typed link to a name that is no bookmark and no saved selection | `PAYLOAD_INVALID`, in the resolver's words, with the escape for a bare mention | nothing |
| a getter in the arguments | refused as the value it is not; the getter never runs | nothing |
| an `id` that names no note at the cursor | `UNKNOWN_NOTE`, with the notes held | nothing |
| a commit the log does not hold, or on another branch; a bookmark or saved selection that does not exist | the prose door refuses it, in its own words | one gap row |
| an edit that replaces words another actor wrote, with no approval by that actor | `NEEDS_APPROVAL`, naming who wrote them | nothing |
| a held call declined by the person | the session's `declined` gap | one gap row |
| the note was taken off, or the session moved to before it, between prepare and land | `UNKNOWN_NOTE` | nothing |
| a fresh id another call took between prepare and land | `POSITION_MOVED` | nothing |

## Another actor's words

Replacing words another actor wrote needs that actor's yes. The host gives
it through the existing approval path: it lands the held call with
`land({ approval: { by: 'user' } })`, and the approval is recorded on the
commit. Why: a note is someone's words, cited in a story. An agent that
replaced a person's words without a yes would speak in their place.

The words judged are the ones the call replaces: the caption. Their writer is
read from the record (`cause.requestedBy` of the newest caption commit, while
it holds words), and judged at the land, against the session as it is then. A
title another actor wrote is left as it is, and asks no yes.

**Who wrote a note.** Read `cause.requestedBy` on each commit (`agent` for this
tool), and the record's `author` for whose words they are. A note commit's
`actorMeta` is the lane's label, the same on every note commit
(`{ actor: 'user', label: 'a note' }`), NOT who wrote it. See
[the session README](../../session/README.md), "A note's `actorMeta` is the
lane's label, not its writer".

## The law: a note binds nothing

A note lands in the prose plane only. Counts, selections and what the agent
reads of the charts equal those of a session that never noted. The notes are
listed in `whats_here` (part `notes`), so an agent can read its notes back.
`law.test.ts` checks this over generated sessions.

## Step markers: `noteFromMarkers`

A pure function. It does not read a session.

- **A marker** is `[n]`, a whole number from 1. Markers apart only by spaces and
  one comma are one run (`[2][3]`, `[2], [3]`).
- **A marker read as text** stays in the words as written, and is reported in
  `unlinked` with why: `escaped` (`\[2]`), `link` (`[2](#s1)`, or a Markdown
  reference link `[the report][2]`), `code` (between backticks), `in-word`
  (`[2]nd`, `x[2]y`, `arr[2].length`). Nothing is dropped silently.
- **A run glued to a word** is a citation only when punctuation, a line break
  or the end follows it (`in March[1].`, `rose[3]!`, `下降[2]。`, `下降[2]，`).
  Followed by a space and more words it is text (`Use arr[2] here.`,
  `a[1][2] = 3.`), reported as `in-word`.
- **A marker read as text is one unit.** No span edge cuts it: a span that would
  start inside it (`fell.[2]Returns`) starts after it.
- **The span is the sentence the marker ends.** Sentences are cut by the Unicode
  rule (UAX #29, through `Intl.Segmenter`). A marker in the middle of a sentence
  cites the words from the sentence start, or from the previous run, up to it.
  A marker at the start of a sentence cites the sentence before. End marks of
  every script count (`Terminal_Punctuation`: `.` `。` `؟` `۔` `।` …). A list
  item's or a quote's marker (`- `, `> `, `1. `) is not in the span.
- **Nothing is invented.** A step with no commit in the host's map is left out
  and reported in `unlinked` (`no-commit`). A run at the start of the words or
  of a line, or after punctuation alone (`. [2]`), closes no words, and is
  reported (`no-words`).
- Spans count UTF-16 code units, as the prose door does.

## Limits

- A ref here takes no `claim`. A claim is a number a note states; this tool
  does not take one.
- Two steps in one run (`[2][3]`) give two refs over the same words. The note
  cell in `vizfootprint/ui` shows such a note, but does not open it for
  editing: its link notation cannot say two refs over one span.
- Code that ends in punctuation reads as a citation: in `x = arr[2];` the
  `[2]` cites `x = arr;`. Put code between backticks.
- Code is read between backticks only: a block fenced with `~~~` is not read
  as code.

| File | Owns |
|---|---|
| `menu.ts` | The tool's description and input schema. |
| `route.ts` | The call: what it reads at prepare, the act it holds, the checks at land. |
| `words.ts` | The words and refs, read as data. |
| `writers.ts` | Which notes stand at the cursor, and who wrote them. |
| `markers.ts` | `noteFromMarkers`. |

## Move a report without inventing a new basis

When possible present the existing session with
[`reportFromNotes`](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.2/studio/src/report/README.md#build-from-an-existing-session).
To reopen elsewhere, restore the authenticated ordered history on the same
definition and data revision. Preserve every original `author`, `basis`,
`text` and reference. A basis is what the author was looking at, including
`filters` and `atCommit`. A new session can have a different commit with the
same short ID. Never substitute its current filters or copy IDs by label.
If a genuinely new analysis must be made, obtain the target session's
evidence again and call `viz.note` there with newly verified references.
The tool writes its own basis. A copied sentence alone has no evidence.

For multirow references opt into
[verified group citations](../../session/noteCitation/README.md#verify-a-group-of-rows).
Persist saved conditions separately alongside the ordered history.

## Reopen the evidence

Enable `recordNoteCitations: true` on the authoring session before selecting the points.
Keep the writing commit with the authorized session checkpoint. Use the
[session reader](../../session/noteCitation/README.md) for each stored citation.
A point can refer to a different table from the dashboard's default. Preserve
its original bookmark or commit ID and span. Values and display names can
repeat across charts.

To present a paragraph with just the figures it cites, see
[linked reports in Studio](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.2/studio/src/report/README.md).
This display is optional. Reading or focusing a saved phrase never dispatches a selection.
