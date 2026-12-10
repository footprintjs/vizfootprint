# prose — the fourth plane

A view's **words** — title, caption, a short alt that identifies the chart, a long alt that carries the data, how to read it — as declared data with a cause. Every slot is a **record, never a string**: who wrote it, what kind of claim it makes, and what it was written against.

```ts
prose: [
  {
    viewId: 'map',
    slots: {
      title: { text: 'Pertussis by state, this week', author: { kind: 'human', by: 'sanjay' } },
      altShort: { text: 'A US map shaded by reported pertussis cases per state.', author: { kind: 'human' }, levels: ['construction'] },
      caption: {
        text: 'Oklahoma reports 502 cases, the most of any state.',
        author: { kind: 'agent', model: 'claude-opus-4-8', at: '2026-09-02T10:00:00Z' },
        levels: ['statistic'],
        basis: { encodings: { region: 'jurisdiction' }, filters: {}, columns: ['jurisdiction', 'cases'] },
      },
      howToRead: { author: { kind: 'derived' } },   // the library writes "a map with jurisdiction on region"
    },
  },
]
```

## The laws

- **Agent-written words state a basis.** Without one, a model's words are indistinguishable from stated fact.
- **An agent never states a cause.** Construction, statistics and trends are its levels; `causal` is refused with a sentence.
- **A basis names only what exists**: columns on the branch, analyses that are declared.
- **A derived slot has no text of its own**: the library writes the construction line from the encoding surface, every read, so it can never go stale.
- **Staleness is derived at read, never stored.** A slot whose basis no longer matches what is on screen renders as `stale` and names what moved (`encodings`, `filters`, `columns`, `analysis`). Shown, never hidden, never rewritten.

## Three doors, one validator

| Door | When | What happens |
|---|---|---|
| build | `buildDashboard(def)` | a `prose[]` entry that breaks a law throws with the sentence |
| dispatch | `describe` | the record is refused as a gap with the sentence; nothing lands |
| lint | `dashboard.lint()` | every declared slot judged with the data's real columns |

## The author port — propose, accept, decline, all as commits

A `describe` with `proposal: true` lands the record in the slot's **proposal lane** (`prose:<view>`, field `<slot>:proposal`), never as the live words, so a draft can never become the caption by last-wins. A person **accepts** it (`describe` with `accept: <the proposing commit's id>`): the record lands on the slot with `author.acceptedFrom` and `acceptedBy`, one commit, and the proposal reads *accepted* — derived from the live words, never stored. A person **declines** it (`describe` with `decline: { proposal, reason }`): the reason lands in the lane. Undo the accept and the proposal reads open again.

The model's permission follows the kind of claim: a **statistic** may be stated with a basis; a **trend** an agent perceived must be proposed (`agentTrend`); a **cause** is never an agent's to claim. The overview serves `views[].proposals`, one per slot, with the derived status.

## Refs

A record's `refs` are spans of its text that point at a commit, a bookmark, or a saved selection: a span inside the text, exactly one target, a target that exists **at this position**. A commit ref is judged against the branch these words are being written on, not against the whole log — a citation is a claim about evidence, and evidence from a branch these words never stood in front of is a confident answer about the wrong moment; the refusal says which of the two things went wrong (`… is on another branch` vs `… the log does not hold`) so a writer is never sent looking for a commit that is sitting right there in the rail. Seek to it, or bring the step over, and write the words there. The full argument is in [`../session/README.md`](../session/README.md), law 5. A bookmark and a saved selection are the other side of that same rule and see the whole store, because both name records that are dashboard-wide by design; both are named by their ID (`b1`, `p1`), never by their name — that is what lets either be renamed without touching a word of the prose; the ref's `label` keeps the words the writer typed, so the link still names its target as they wrote it (and a later rename simply leaves those words stale). A ref that points at nothing is refused by NAME AND ID together — `… does not exist: "coastal" (p3)` — because the words alone can name a record that does exist; a ref that shows no words gets the id and the list of the ones that do. In the UI each cited phrase is its own link (`PhraseLink`, drawn by `ProseText`), with what the record says about it written beside it.

## Typed links — a person's own words as a ref

An agent sends refs as data. A person types: a bare mention (`#s12`, `@[name]`, `./mentions.ts`) spans itself, and `[words](target)` ties the person's own words to a point in the record (`./link.ts`). The target is ONE mention of the same grammar, resolved by the same resolver (`resolveMention`); there is no second target grammar. The notation is input only: `parseLinks(typed, world)` gives the text with the brackets and the target removed, and one ref spanning the words, exactly as an agent would store it, so both go through the one validator and the commit's cause says who wrote them.

```ts
parseLinks('[3 orders](#s12) came', world)
// { text: '3 orders came', links: [{ form: 'link', words: '3 orders', ref: { span: [0, 8], commit: 's12', label: '…' } }] }
```

While a name such as `@[Formal wear` is being typed, the note reader remembers how far along that line a bracket can close. The unfinished name stays plain text and other mentions on the line can still resolve. Both the note editor and `mentionsToRefs` use this rule.

The grammar, small and closed:
- Words are one or more characters with no line break and no unescaped `[` or `]`. Inside them a backslash before `[`, `]`, `\`, `#` or `@` stands for that character.
- Outside a link, a backslash escapes the three characters that can start something: `[`, `#` and `@`. So `\[` is a literal bracket and `\#1` is the words `#1`, never a mention. A run of backslashes before one of them is halved. This is the CommonMark reading, kept to the characters the notation needs: without it, words ending in a backslash right before a link could not be written back, and a mention-shaped word could not stay plain. A backslash anywhere else is itself.
- A bare `@name` never takes the backslash of an escape after it.
- Anything that does not match the whole form stays as typed, and a mention inside it is still a mention.
- Spans count UTF-16 code units, as the door does.

`parseLinks` is `resolveLinks(readLinks(typed), world)`; an editor that already has the reading asks `resolveLinks`, so a draft is read once per change. A bare mention typed that names nothing carries the resolver's sentence followed by the escape that keeps it plain: "#1 names no commit the log holds — to keep it as plain words, type \#1".

`unparseLinks(text, refs, world)` writes a stored record back as typed text:
- A ref whose words are a mention of its own target is written bare. Every other ref is written `[words](target)`, the target by `#id` or by the bracketed name that reaches it now (`targetMention`). Literal brackets are escaped, and so is a backslash before `#` or `@`.
- Every mention-shaped word no ref covers is escaped, including one only the notation makes a mention (after a link's `)`, or an `@` before a link's `[`). So a note that opens can be saved unchanged: the save neither links nor refuses it.
- A ref whose target no typed name reaches (a commit this world does not hold, a bookmark gone, a name a saved selection takes, a name the brackets cannot carry such as `a]b` or one with a line break) is handed back in `dropped`, its words written as plain words: the editor names it, and a save keeps the words without it.

It then READS what it wrote, mends what does not read back (a bare mention the reading loses is written as a link, an extra mention is escaped, every mend in one pass, so a record takes one or two passes), and answers only what reads back as the same text, spans and targets. Otherwise it refuses in one sentence (caller words cut to 60 UTF-16 units and escaped, for example `\u007f` for DEL, in `./quoted.ts`) and writes nothing. It refuses, among the links it keeps:
- links that overlap (the door allows them; a typed link cannot sit inside another);
- a span outside the text;
- words across a line, in the bare form too (a bracketed name may hold a `\r`).

A record with no refs always opens.

Three laws, held by a seeded property test (`link.property.test.ts`), and a fourth in the ui (`ui/src/notes/linkMarks.property.test.ts`):
1. `parseLinks(unparseLinks(text, refs))` gives back the text and the refs (spans and targets, in span order) whenever the writer opens a record, less exactly the refs it hands back in `dropped` (those no typed name reaches), and no other link; every link resolves, and the prose door accepts the record.
2. Typed text is stable after one pass, and drops nothing.
3. A record with no refs always opens, drops nothing, and reads back with no link.
4. A note that opens can be saved unchanged, except for what a line named when it opened: the cell's save path sends the same text and refs (labels and claims too), less a dropped link or a check the door refuses, each with its line, and the door accepts it.

**"Check this number"** (`./linkClaim.ts`): `wordsNumber(words)` reads the one number a link's words state with the door's own digit rule (`digitRuns`). Every run must read as the same number; otherwise the answer is `several` (`3 of 4`, `1.204`), `no-digits`, or `too-large` (past 2^53 − 1). The rule reads digits, not signs: `-3` states 3.

`claimAfterEdit(now, before)` is how a claim follows an edit, by one rule:
- Untouched words keep the stored claim as stored while it cites the same commit and the door reads the words as agreeing.
- Edited words follow the rule freshly typed words follow: no number or several numbers, no claim; one number, a claim of it. That is the stored claim itself when it already says that number about that commit; otherwise it is the stored claim's other parts (its table) with the new value.

## Claims

A ref that cites a **commit** may carry a **claim**: the number its words state about that commit. A claim is made about a commit, never about a bookmark: a bookmark is a name that can move (minted again under the same id, restored under another, pointing elsewhere in another session), so a claim on one could be read at a moment its words never cited. A claim is stored in the `describe` commit beside the ref; whether the record holds it is never stored, it is derived at every read (the `check`, below).

```ts
refs: [{ span: [10, 11], commit: 's4', claim: { measure: 'rows', value: 8 } }]   // "There are 8 formal dresses."
```

**`rows`** is the only measure: the rows selected at the cited commit with every filter then in force, of the named table or of the dashboard's only table — the whole-dashboard count (`selectedRows`), not one chart's: a filter on a column the table lacks is dropped, as on the screen. While a filter in force there reaches the table by travelling a relation (a chart on that table applies it, the count would not), no number is served: the check is `not-checked` with `relation-filter`. `measure` is the discriminant; each measure has one reader, in its own file (`../session/claims/`). The word "claim" here is the number on a ref; `levels` (`CLAIM_LEVELS`) is a different thing, the kind of claim a whole record makes.

The door (`validate.ts`, rules in `claimDoor.ts`) refuses, each in its own sentence, and prints no text the caller sent:

- a claim that is not a record `{ measure, value, table? }`;
- a claim on a ref to a bookmark: the sentence says to cite the commit the bookmark marks, and names it when the store holds the bookmark (`claim-bookmark`);
- a claim on a ref to a saved selection, which has no position to count at;
- a `measure` that is not one of `CLAIM_MEASURES`;
- a `value` that is not a whole number from 0 to 2^53 − 1;
- a `table` that is not a name, or that the dashboard does not hold; and no `table` on a dashboard with more than one;
- a span whose digits disagree with the value. **The digit rule** (`claim.ts` · `spanDigitsAgree`): a digit is any Unicode decimal digit (0–9, Arabic-Indic `٣`, Persian `۳`, full-width `３`, Devanagari …), read by its numeric value. Six grouping separators, and only these (`claim.ts` · `GROUPING_SEPARATORS`), join two runs of digits, and only when one stands between a digit and a run of exactly three digits: comma `,` (U+002C), space (U+0020), no-break space (U+00A0), thin space (U+2009), narrow no-break space (U+202F, what `Intl.NumberFormat('fr-FR')` writes: `1 204`) and Arabic thousands separator (U+066C, what `ar-EG` writes: `١٬٢٠٤`). So `1,204` and `1 204` are 1204; anywhere else a separator ends the run, so `8 9` is 8 and 9 and `in 2024 12 orders` holds 2024 and 12; and nothing else groups — a period does not, so `1.204` is 1 and 204. If the span holds one or more runs, one must equal `value`. A span with no digit is accepted ("three orders" may carry a claim of 3): the library does not read words, and nothing else in the text is parsed.

A person and an agent write a claim through the same door; the commit's cause says who.

**The check** (`ClaimCheck`, served on `ProseStatus.refs[i].check`): when a record carries at least one claim, or holds a ref naming something the session no longer holds (`not-held`), EVERY ref of it is served with a check; a record with no claim whose every target is held is served exactly as stored, byte for byte. A record with no claim is never judged `off-branch`.

| `status` | means |
|---|---|
| `holds` | the count was read from the record at `at` and equals `value`; `recorded` is that count |
| `differs` | read, and not equal; `recorded` is what the record holds |
| `cites` | a ref with no claim whose target is held (served when a sibling carries a claim or is not held) |
| `not-held` | the cited commit, bookmark or saved selection is not held any more (a bookmark or a saved selection only on a ref with no claim) |
| `off-branch` | in a record that carries a claim: the cited position is neither on the lineage of the words nor a descendant of its tip |
| `not-checked` | the count was not read at that position; `reason` says why (`NOT_CHECKED_REASONS`) |

The data version subset of `NOT_CHECKED_REASONS` is exported as `DATA_VERSION_REASONS`. Position and readiness readers share that vocabulary.

Limits: the library does not scan prose for numbers, so a phrase with no ref has no check; a claim does not change `basis` or `stale`; proposals carry their claims as written and are not checked until they are the words; a layer's words are checked but no read serves them. How the check is read, the reasons, the per-read limit and the full list of what is not checked are in [`../session/claims/README.md`](../session/claims/README.md) ("Limits").

## What is not here yet

- A person's edit of an agent's words keeps the basis but is not re-judged for staleness against a new basis.

See the build order on the Interaction Grammar page.

## Files

`types.ts` the vocabulary · `mentionReader.ts` the shared grammar and per-note reader · `mentions.ts` the resolver and ordered refs · `link.ts` typed links: the reader, `parseLinks`, `unparseLinks` · `linkClaim.ts` a link's one number and how a claim follows an edit · `claim.ts` a ref's claim, its check, the digit rule and the door's whole rule for a stored claim (`storedClaimReadable`) · `claimDoor.ts` the claim's door rules · `sentences.ts` templates · `validate.ts` the validator, both doors · `status.ts` staleness, the construction line, and the served checks

## Shipped after the first cut

- **`why()` over a slot** — `why({ kind: 'prose', viewId, slot })`: the `describe` commit that landed the words anchors the answer; the selections live at that commit are its input; the proposal it was accepted from (`proposal`), the commit its basis names (`basis`) and the commits its spans cite (`ref`) ride as related commits, each checked against the words' OWN branch (a commit from elsewhere is dropped, never faked — which matters for `basis.atCommit`, inert data the door does not judge — and NAMED in `dropped`, with `off-branch` or `unverified`, so a reader learns a basis was stated and could not be honoured rather than watching it vanish); a basis that quotes an analysis lends that analysis's run and ledger row. Words the declaration itself carries answer `declared-in-def` — no commit landed them.
- **The accessible name** — every chart takes `ariaLabel`; a host passes the slot `altShort` so the graphic is named by the prose plane, and a chart with no words names itself from its bindings.
- **A person's edit of an agent's words** (`author.kind: 'humanEdited'`) is judged on the screen it was made on: the basis keeps the keys the agent stated, re-stamped to now (`encodings` = the effective bindings, `filters` = the live selections, `atCommit` = the cursor). The edit reads fresh, and goes stale on its own terms when the screen moves again.

## A list in a sentence

`./quoted.ts` also exports `escapedText`, the escape `unquoted` uses without the cut, for a caller that cuts with `clipped` itself and sets something between the escaped part and the cut note (an act's sentence closes a right-to-left value there).

`./listed.ts` is the one rule for shortening a list in words: the first five items (or as many as the caller says), then the exact count of the rest, "a, b, c, d, e, and 35 more". Agent replies (`../agent/quoted.ts`) and the sentence of an act (`../session/orderedHistory/sentence/`) both write lists through it.
