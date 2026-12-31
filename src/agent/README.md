# `src/agent` — what the served answer owes its reader

This folder is the LENS the agent looks through. `vizAsTools(session)` hands a
fixed tool surface to its host. Native execution identity is a separate
host-only third argument, never a model-visible schema field:

```ts
const port = vizAsTools(session, { agentEventLog: () => nativeFrames });
// Inside the native runtime's execute(args, ctx):
await port.call('viz.dispatch', args, {
  toolCallId: ctx.toolCallId, runId: ctx.runId,
});
```

Capture `nativeFrames` from actual tool-start events: payload `toolCallId`,
metadata `runId` and `runtimeStageId`. The getter is read when `viz.why` runs,
not when the port is created. A host that receives an already-created port
can instead pass the current frames as `context.agentEventLog`. A host-owned
`context.correlationId` may also group a turn, but never proves attribution.
A model cannot supply any of it: no tool lists `toolCallId`, `runId`,
`agentCall` or `correlationId`, and a call that sends an argument its tool
does not list is refused (`toolArguments/README.md`).
The same identity reaches annotations, analyses, both proposal records and
new commits made by `paths adopt`; `cause.replayedFrom` separately names the
old source. Read-only calls do not create a new attribution.

`vizAgentTools(session, { context(call) { … } })` ([its guide](agentTools/README.md))
resolves this real context where a server or a loop hands the calls on. It
receives the `id` that the server gave a call only as a lookup input; that is
never automatically called an agent id. Without that bridge, records remain
honestly unlinked. Tool descriptors stay fixed and contain no execution-identity
properties.

A supplied malformed identity is refused before registration, provider work,
id minting, FDR spending or commit changes. The port returns the existing
`PAYLOAD_INVALID` refusal with a recorded `guard-failed` gap (`op: 'toolCall'`);
direct session mutation doors also return recorded guard refusals. Identity
fields are read once, validated and copied before any await, without freezing
the caller's context. An absent context, or a valid call id without a run id,
still works but cannot prove an exact agent join.

`declareAnalysis` now represents a pre-execution refusal as
`result: { ok: false, reason: 'guard-failed', detail }`, not a degenerate data
fit or an engine outage. Its `kind` is `'unknown'` only when that refused
invocation has no resolved analysis kind. Consumers handling failed analysis
results must handle this additional arm; executed analyses retain their
existing result shapes. See `src/session/types.ts` and
`src/session/identityBoundary.test.ts` for the exact contract.

`vizAsTools(session)` hands a
model nine tools by default (more when the host turns optional tools on) whose bytes never change, and everything the model learns
arrives as the RESULT of calling one — never as a change to the tool list, so a
prompt cache downstream stays warm and the library stays a plain MCP server.

That makes the projection the whole surface. A fact the session decided and the
projection did not carry does not exist as far as the model is concerned, and
it does not fail loudly: the answer still parses, still reads confident, and is
simply missing the thing that would have changed what the model did next.

### Declaring an analysis as data

`viz.declare_analysis` also takes `def`: a builtin record, as data, declared
under `analysisId` and run in the same call (and `table`, the table it reads).
So an agent that computed a value per row lands it as a real column, and the
commit carries the call's identity like any other act:

```ts
await port.call('viz.declare_analysis', {
  analysisId: 'score', table: 'cells',
  def: { builtin: 'keyedColumn', table: 'cells', name: 'score', values: [['a', 0.9], ['b', 0.4]],
         receipt: { formula: 'zscore', inputs: { cells: 'sha256:9f2c…' } } },
}, { toolCallId: 'call-7', runId: 'run-1' });
// answer.analysis.result.output.join: { key: 'id', rows, matched, missing, values, unmatched, unmatchedKeys }
```

A `def` that is not a builtin record is refused before anything runs
(`declare_analysis.def, if given, must be a builtin record { builtin, … } — a
declaration as data`); the session's own validator judges the record. The
`dispatch` tool's `analyze` verb still reads only `analysisId`.

**An agent's declaration takes only a name nobody else holds.** Every chart
and reader bound to an analysis id, a column or a table shows what is under
that name, so an agent that could put its own computation under a name the
dashboard, the host or a person declared would show it where a person trusts
the name. This door does not decide it: the SESSION does, in one function for
every door an agent's act arrives through — this tool, the `dispatch` tool, a
host that hands the session an act as an agent (`../session/names/`; the full
table, one row per channel and case, is in `../session/README.md`, *Who holds
a name*). Only an act whose actor is an agent is judged: a person's and the
host's acts run exactly as they did before the rule. This door carries the
session's refusal back in the session's words:
`{ ok: false, verb: 'analyze', gap: { code: 'guard-failed', detail } }`.

A name is HELD by the analysis whose act landed it, and RESERVED by a
declaration in force that no agent made and that says its act will land it.
A held name answers for who declared what landed it. That is read from the record,
so it answers the same after a replay and on any branch — never by whoever ran it,
nor by what has been declared under the id since.

| the name (an id, a column, a derived table) | an agent's declaration taking it |
|---|---|
| held and reserved by nothing | takes it |
| the same analysis's own name, landed again as an agent declared it | takes it |
| held by an analysis an agent's act declared | takes it, superseding it (recorded once, on the commit that displaced it) |
| held or reserved by an analysis the definition declares, the host registered, or a person's act declared | refused |
| reads like one of those (the same once folded: NFKC, case, characters nobody sees) | refused, reads alike |
| the table itself (a source column, a declared table) | not landed, for every actor (the source law); a declaration that would land nothing else is refused |

A name an agent introduces — an id, a column, a measure, a table — is 1 to 128
characters with at least one a reader can see. It holds no control, format or
surrogate character, no line or paragraph separator, no character a renderer
may draw as nothing (`Default_Ignorable_Code_Point`, the blank braille pattern
U+2800), no white space but U+0020, never two spaces in a row, and no space at
either end; one space between words stands (`unit price`), and so do combining
marks. Names are compared after folding (NFKC, case, characters nobody sees,
white space), so `host Score` reads like `hostScore`; an accent is part of the
spelling, so `hostScoré` is another name. A known limit: letters of another
script that look the same (a Cyrillic `о` for a Latin `o`) are not caught
(`../name/visible.ts`). A record the agent brings may carry only the id it is
declared under.

**The port is an agent's door.** Every act `vizAsTools` and `vizAgentTools` make is
an agent's (`requestedBy: 'agent'`) unless the host states another principal
on the port itself (`vizAsTools(session, { as })`, the same option on
`vizAgentTools`). The port never takes the session's default actor, and no tool
argument can name an actor: `cause` and `as` are refused by name.

**An agent runs an analysis as declared, or not at all.** A call without
`def` runs a declaration that is in force. If no agent's act declared it, the
call may name no table, the session's default table, or the table its record
FIXES — the one the record names, else the one its builtin has of its own
(`nodes` for a layout, `edges` for a bringOver). Each is fixed by the session or
by the record, so the call chooses nothing. Any other `table`, and any `input`
rows, is refused before any row is read (`an agent runs that analysis as
declared, or not at all`), for every kind alike; a record that names no table
and whose builtin has none, and a module, fix no table. An analysis an agent
declared, the agent may run over any rows. A `def` that is
the very record already declared under that id is that declaration run again
— not a refusal, and it changes nobody's declaration.

**An agent's declaration is private until its commit.** Nothing it brings is
registered while its act runs; the act is judged before it runs and again at
its commit, and the judgement, the commit and the registration are one
synchronous step. An agent yields: if a person's or the host's act took the id
or a name meanwhile, the agent's act is refused in words. Between two agents'
acts, the later commit stands. A person's and the host's own declarations may
take any name an agent's holds; their commit records which analysis held it
before (`supersedes`). A person who declares an agent's very record again
adopts it: it is the person's from then on (`adopts` on that act).

**What bounds an agent's declaration.** Its NAMES pass the port's admission
(`toolArguments/`): `declare_analysis` takes `analysisId`, `intent`, `def` and
`table`, and nothing else. `def` is an open object there, so its value reaches
the tool as it was sent; the session's validator then judges it whole before
anything registers. The whole record is at most `AGENT_DECLARATION_MAX_BYTES`
— 65,536 bytes as JSON, the same ceiling this door sets on what a comparison
may carry — and a keyed column brings at most one `(key → value)` pair per row
of its table; both are refused in a sentence. The `receipt` is bounded too
(4,096 bytes as JSON, 16 levels, counted before it is expanded,
`../def/receipt.ts`). A person's and the host's declarations are not bounded
by these. The cost they keep: every commit of a declared analysis carries its
record, so a plain run of it carries the whole record again. The door sets no
overall size bound on a call's other arguments — a host that serves this port
to a model bounds the bytes it accepts in its own transport.

### Optional compact analysis output

Full native analysis output remains the default. A host that needs a bounded
first page of a saved native rank can opt in without changing any tool descriptor:

```ts
const port = vizAsTools(session, {
  analysisResults: { mode: 'compact', rowLimit: 3, maxCharacters: 16_000 },
});
const answer = await port.call('viz.declare_analysis', { analysisId: 'nodeLatencyRank' });
// answer.analysis.result.projection.status: 'summarized' | 'omitted'
// answer.analysis.commit, hypothesis, fdrStep, materialized and gap still ride.
// whatLanded(answer) still names the actual landed commit.
```

This mode recognizes a committed `builtin: 'rank'` declaration and its matching
`output.ranking` receipt. It delegates to `summarizeDataResult`; it does not read
rows, rerun an analysis, calculate statistics, or register a derived table. The
summary includes source/selection/result/operation references, complete row keys,
units and meanings, known/missing population counts, ranking conventions, and
separate top-N and summary-page omission counts. The output channel/name remain
under `projection.output`. The full `result.output` is replaced, not duplicated.

An arbitrary module's property named `ranking` is **not** proof that it implements
this contract. Other native analyses return `status: 'omitted'` with
`reason: 'unsupported-analysis'`; invalid or mismatched receipts use
`invalid-receipt`, and a supported summary exceeding the host's limit uses
`summary-limit`. These are presentation outcomes **after execution**:
`result.ok` stays true, `projection.executed` and `projection.committed` say what
happened, and all decision receipts remain. Native failed/degenerate results are
unchanged. Direct profile/group-profile callers can use the shared `/data`
`summarizeDataResult` API; those are not automatically recognized native analysis
outputs today.

`maxCharacters` limits the supported summary's serialized JSON UTF-16 length,
not tokens, bytes, the complete tool response, or its decision receipts. Defaults
are 3 ranked rows and 16,000 characters; maxima are 16 rows and 64,000 characters.
Invalid host options throw before any act. Budget the complete returned envelope
separately before passing it to a model.

`projection.retrieval` names the session, analysis and committed invocation when
one exists. It is a **host-managed reference**, not a new retrieval tool or an
automatic output store. A host needing later full-result pages must capture and
retain the native result under its own authorization rules. Existing session
reads only cover their documented data; re-running the analysis creates a new
invocation and may spend FDR budget. No fallback rerun is performed here.

The existing `VizAnalysisResult` and `VizDispatchResult` aliases keep their full
native shapes. Opt-in consumers use `VizCompactAnalysisResult`; code reading
either mode uses `VizServedAnalysisResult` / `VizServedDispatchResult` and narrows
successful results on `'projection' in result` before accessing the output.

**The trace is tamper-evident** ([`../log`](../log/README.md)), **the fold is
detached** ([`../session`](../session/README.md)), and this folder is the third
leg: **the served answer is honest and lean.** One law, five clauses. Each is a
defect that was live and is now closed, so each has a worked example of the
thing that used to go wrong.

---

## Clause 1 — the answer owes everything the session decided

If a door decided something, the projection carries it. Not "the important
part" — the decision. The session is the judge; the projection is a courier,
and a courier that opens the envelope and keeps a page is not being concise, it
is being unreliable.

`DispatchResult`'s success arm carried four decisions the projection dropped:
`coerced`, `linked`, `described`, `proposed`. Every one of them is a case where
what the session did is NOT what the agent asked for — which is precisely when
telling it matters.

**Worked example — the re-encode that silently did something else.**

```ts
// a dashboard whose policy lets a named coercer take a misfit
const p = vizAsTools(buildDashboard(def, { encoding: { coercers: [discreteCoercer] } }).createSession());
await p.call('viz.dispatch', { verb: 'reencode', viewId: 'bar', channel: 'x', field: 'price' });

// what the agent used to read — and it is not false, it is just not the whole answer:
// { ok: true, verb: 'reencode', commit: {…}, reencoded: { viewId: 'bar', channel: 'x', field: 'price' } }

// what it reads now:
// { …, coerced: [{ severity: 'coerced', field: 'price', channel: 'x',
//                  coercedTo: { field: 'price', scale: 'discrete', type: 'number' },
//                  sentence: '"price" is continuous; the x channel of a bar needs a discrete column' }] }
```

The agent's next sentence is a caption about that chart. Under the old answer
it describes a continuous x axis, because that is what it asked for and nothing
told it otherwise.

**Worked example — the proposal it could not cite.** An agent proposes a
caption for a person to accept. The proposal is a real commit; the id of that
commit is what a reply must point at to say *"the caption I just proposed"*.

```ts
const res = await p.call('viz.dispatch', {
  verb: 'describe', viewId: 'scatter', slot: 'caption', proposal: true,
  record: { text: 'Price rises with rating.', author: { kind: 'agent', model: 'm' },
            levels: ['statistic'], basis: { columns: ['price', 'rating'] } },
});
res.proposed;   // { slot: 'caption', proposal: 's1', status: 'open', by: 'agent', record: {…} }
res.commit.id;  // 's1' — the same moment, and the demo's act-to-commit resolver finds it
```

An agent signs as an agent. A record that says `author: { kind: 'human' }` or
`'humanEdited'`, or that a person accepted it (`acceptedFrom`, `acceptedBy`), is
refused in words, and nothing lands: an agent's words need a basis and may never
claim a cause, and a person's signature would lift both rules. Who accepts a
proposal is written by the session. A port that stands for a person,
`vizAsTools(session, { as: 'user' })`, may sign as one.

`described` is spread on `!== undefined`, not on truthiness, for the same
reason: a describe that goes back to the declaration's own words answers
`described: null`, and `null` is the answer — *there are no landed words here
now* — not an absence.

**A phrase's number, checked.** A ref in a `describe` record may carry a
claim, `{ measure: 'rows', value, table? }`: the number its words state about
the COMMIT it cites — the rows selected there with every filter then in force
(the whole-dashboard count: a filter on a column the table lacks is dropped, as
on the screen; while a filter in force there reaches the table across a
relation, the check is `not-checked` with `relation-filter`, and no number). A claim on a bookmark is refused, and the sentence names the commit
the bookmark marks, to cite instead. The agent writes it through `viz.dispatch` like any other part
of the record, through the same door a person uses, and the commit's cause
says who wrote it. Every read then serves `check` on each ref of that record —
in `described` and in `viz.whats_here` (`views[].prose`, `dashboard.prose`,
`notes[].prose`): `holds` or `differs` (with `recorded`, the count read at
that position), `cites`, `not-held`, `off-branch`, or `not-checked` with a
`reason`. A record with no claim is served byte for byte as before. The tool
count does not change; on a port with `overviewMaxBytes` the checks are bytes
of the part they ride in, like any other. The statuses, the reasons and the
per-read limit: [`../session/claims/README.md`](../session/claims/README.md).

A check is CONTENT: it is part of what an answer's name (`since.madeFrom`,
below) is made from. So a check can move while the words and the cursor stay
(a bookmark cited beside a claim forgotten in another session, the source refreshed), and
that is another answer. Asked `since` a position the port has served one
answer at, the delta carries the part whose check moved, and both forms of
`applySurfaceDelta` rebuild the answer read now. A position without a read
grant that has named two answers gets the whole answer instead, with
`since.served: 'full'` and the reason; it is the answer, over either held one
(`claims.delta.test.ts`).

`propose_chart` was the sharpest case of all: it landed a commit and named it
nowhere, so a reply citing the chart it had just proposed resolved to nothing
and the link was dropped as unverifiable. It answers `commitId` now — the id,
deliberately not the record, because that commit's VALUE is the spec and this
surface does not echo a spec back at the agent that sent it.

**When you add a door**, list what its result decides, then check each against
the projection. The compiler will not catch a dropped key on its own:
`VizToolResult` is `Record<string, unknown>`, so an omission is type-clean.
That is exactly how these four survived.

### What the openness cost a READER, and what it costs now

`call(name)` is routed by a name the caller already knows, so a union return
type would make every consumer narrow on something it is not in doubt about.
That is why `VizToolResult` stays open. What the openness actually cost was
nobody being able to read an ACT: three of the nine tools decide where a mark
landed, and they put it in four different places — `commit` (dispatch),
`analysis.commit` (an analysis, one level down), `commitId` (a proposal, the id
alone), and `bookmark` (no commit at all: bookmarking mints a store record).

So the acts are typed — `VizDispatchResult`, `VizAnalysisResult`,
`VizProposeChartResult`, `VizPortRefusal`, all exported — and the question
every consumer was answering by hand has a door:

```ts
whatLanded(await port.call('viz.dispatch', { verb: 'select', … }));  // { commit: 's7' }
whatLanded(await port.call('viz.bookmark', { label: 'the spike' })); // { bookmark: 'b1' }
whatLanded(refusal);                                                 // undefined — a refusal left nothing
```

The demo wrote that walk twice in one file, and the two copies had drifted:
one gated on `ok === true` and the other did not, so a refusal could be matched
as the act that landed a commit. Four shapes for one question is a reason to
give the question a door, not a reason for every reader to learn the four.

---

## Clause 2 — the answer owes the POSITION of anything that is not a claim about now

Most of `whats_here` is a claim about the cursor: these selections are live,
these words are on screen, these columns exist on this branch. A few things are
deliberately not — session-local records that outlive the path that made them.
Those must say so, because a reader has no way to tell by looking.

`charts` is the one that could plausibly have gone either way, and the reasoning
is written up in [`../session/README.md`](../session/README.md) (law 5). A
proposal spends FDR budget the moment it is made and carries `ledgered` and
`ledgerStep`; hiding it when you walk to another path would leave the ledger
charging you for a claim you can no longer see. So it is not hidden.

But *not hidden* was being served as *true here*, which is a different lie.

**Worked example — the claim from the path you left.**

```ts
await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
await s.proposeChart({ id: 'onA', spec, claim: 'the A claim' });

(await s.overview()).charts[0];
// { chartId: 'onA', ledgered: true, ledgerStep: 1, commitId: 's2', onPath: true }

s.seek(rootId);                       // back, and off down the other branch
await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause });

(await s.overview()).charts[0];
// { chartId: 'onA', ledgered: true, ledgerStep: 1, commitId: 's2', onPath: false }
//                                                                 ↑ still listed, still charged for,
//                                                                   and no longer pretending
(await s.overview()).fdr.tests;       // 1 — walking away never refunds alpha
```

`commitId` is the moment the claim was made; `onPath` is whether that moment is
on the branch you are standing on. **Disclose rather than conceal** — the
general form of this clause. A record that survives a walk is welcome on the
answer; it just may not be dressed as a claim about here.

---

## Clause 3 — the answer owes a word about what it could not honour

Some of what a record names cannot be served. The library's answer has always
been to drop it rather than fake it — an id that is not provenance is never
reported as provenance. What was missing is the second half: **saying so.**

The line between refusing and dropping is worth stating exactly, because it is
the same line everywhere in this repo:

> **Refuse what the author can fix. Disclose what they cannot.**

An authored `refs[].commit` citation to another branch is REFUSED at the
describe door, in a sentence that says how to repair it — the writer is right
there, and can seek to the commit or bring the step over. But `basis.atCommit`
is inert data that door does not judge at all, and a log restored from the wire
can carry an off-branch id nobody chose. Refusing a note for THAT would block
words for a reason their author never made and cannot repair. So it is dropped
— and now named.

**Worked example — the basis that was stated and could not be honoured.**

```ts
// two brushes off one pick; the note is written on B and its basis names A's brush
await s.dispatch({ verb: 'describe', viewId: 'scatter', slot: 'caption', cause,
  record: { text: 'The premium end.', author: { kind: 'human' },
            basis: { columns: ['price'], atCommit: aId } } });   // lands: the door does not judge this key

const answer = s.why({ kind: 'prose', viewId: 'scatter', slot: 'caption' });

answer.commits.some((c) => c.id === aId);   // false  — the law that stands: never faked as provenance
answer.dropped;                             // [{ id: 's2', kind: 'basis', reason: 'off-branch' }]
//                                             ↑ the law that is new: it was named, and could not be honoured
```

Two reasons, because they are two different facts and a reader repairs them
differently: `off-branch` (this log holds the commit, on another branch — seek
there, or bring the step over) and `unverified` (nothing found it at all — a
ghost id). Telling them apart is why `why()` is handed `commitsElsewhere`
beside the branch it may name from. Not one of those ids may ever enter the
answer; they exist so the disclosure can say *"it is on another branch"* rather
than the untrue *"the log does not hold it"* — the same courtesy `proseWorld`
pays at the describe door.

The shape is the demo's, one level down: an analyst's citations that could not
be verified are dropped from the reply and counted in one quiet line under it
(*"1 of 3 links could not be verified and was dropped"*). Same law, same
sentence structure, different tier.

`dropped` is absent when nothing was dropped, which keeps the disclosure free in
the common case — clause 4 applies to clause 3 too.

### A refusal for a name that does not exist lists the closest real ones

A `viz.dispatch` refusal for a view or a column nothing answers to carries
`gap.nearest`: the closest real names, closest first, at most 5 —
`{ viewId, label? }` for a view (layer addresses included), `{ field, label? }`
for a column of the table the act was gated on. The sentence in `gap.detail`
is unchanged, and the key is absent when nothing is close. A `viz.why` miss
for a chart, a selection or prose on a view no address answers to carries the
same list as `nearest`. The rule is the "did you mean" rule of the Rust
compiler (`find_best_match_for_name`) and the TypeScript checker
(`getSpellingSuggestion`), bounded (a one-character name matches only a name
it is or starts; no edit distance past 128 characters), in
`../session/nearestNames.ts`; the session's README has it in full (Law 1).
`nearest` is on the answer only: the gap the session files, the gaps
`viz.whats_here` lists and a saved history never hold it. The port adds
nothing: the MCP server returns the same JSON (pinned in
`nearest.agent.test.ts`).

```ts
await viz.call('viz.dispatch', { verb: 'select', viewId: 'scater', field: 'price', value: 60 });
// { ok: false, verb: 'select', gap: { code: 'needs-view', detail: 'no declared view "scater"',
//   target: 'scater', nearest: [{ viewId: 'scatter', label: 'Price × rating' }], … } }
```

Doors that carry it: every dispatch verb that names a view or a column
(`select` in all its kinds, `filter`, `reencode`, `navigate`, `describe`), the
mount of a view, and `viz.why`. Not covered: the row window and find at an
unknown view, saving a selection that names an unknown view (both sentences
already list every view), a saved picture whose view or column is gone, a
link's own refusal, the missing columns of a proposed chart, a stale offer
refused before the view is looked up, a `why` column target, a column an
engine refuses, and definition and analysis errors. The session's README
lists each with its source.

---

## Clause 4 — the answer owes the reader no repetition it can avoid

Bytes are not the point; **a reader re-reading the same fact N times is.** A
repeated fact is not merely expensive, it invites a model to believe the copies
are separate evidence, and it churns: N copies of one moving value make a delta
look like a rewrite. The rule is *state a fact once, at the level it is true
at*, and the two fixes below are the same rule applied at two levels.

Both are measured, checked in, and reproducible: `node bench/surface/run.mjs`
(see [`bench/surface/README.md`](https://github.com/footprintjs/vizfootprint/blob/v14.0.0/bench/surface/README.md)).

**Worked example (a) — one position, not N stamps.** Every offer used to carry
its own `offerId`, minted from `(position, viewId, kind)`. Because the position is in
every one of them, a single select moved every id in the list while their
content was identical — `offers` was the largest CHURNING item in the answer.

```ts
// before                                    // after
offers: [                                    offers: [
  { offerId: 'o-1f3a…', viewId: 'bar',      { viewId: 'bar', kind: 'point' },
    kind: 'point' },                           { viewId: 'scatter', kind: 'interval' },
  { offerId: 'o-9c22…', viewId: 'scatter',  …
    kind: 'interval' },                      ],
  …                                          asOf: 'o-s7'   // the position, once
]
```

Copy `asOf` from the overview into a selection or filter. The stamp identifies
the cursor where the offer applies. An empty dashboard returns `o-root`,
native commit `s7` returns `o-s7`, and an imported nonstandard commit ID
uses `o-id:` followed by its JSON string. Treat the whole stamp as opaque.
After upgrading from 3.x, read `whats_here` again to obtain a current offer.

Saving a bookmark leaves the cursor in place. A selection moves it, so an
immediate retry with the earlier stamp returns `stale-offer`. Returning to the
earlier cursor makes its stamp current again. The guard checks the named
view's voice and current cursor. Permission and evidence of who read the
answer come from the host.

**Worked example (b) — the per-view column list, cut.** `ViewInfo.columns` was
documented as mirroring `Overview.columns[defaultTable]`. It was stronger than
that: it was the SAME ARRAY, assigned at one site with no per-view branch,
because a view has no table of its own (`ViewDecl` declares none). N views, N
copies, one fact.

The question was whether a consumer needed the per-view copy, and the answer was
no — the only non-test readers were the bench (which existed to measure the
redundancy) and a UI adapter field no component ever read. The per-view question
it claimed to answer, *"what can I put on x?"*, is answered better by `accepts`,
which is genuinely per view and per channel and JUDGED: it lists what FITS, and
carries the sentence for every refusal.

```
whats_here, realistic (9 views · 30 cols · 132 edges)     65,609 B  →  45,707 B   (−30%)
whats_here, large     (20 views · 80 cols · 674 edges)   306,670 B  → 190,428 B   (−38%)
```

**It stays cut only while it stays a duplicate.** If a view ever gains a table
of its own, or a per-view subset, or a branch where a derived column is visible
on some views and not others, the per-view list becomes information rather than
repetition and belongs back — carrying the DIFFERENCE from the table's list, not
a copy of it. That condition is written on the type, where the field used to be.

**The tool list is exempt from nothing except change.** Trimming an answer must
never be paid for by moving a fact into the tool descriptions, because those are
charged on EVERY turn and must stay byte-identical for the life of a session
(the bench asserts it, and prints HOLDS or BROKEN). Rewording a description to
point at the surviving field is fine and costs a one-off 203 bytes here;
disclosure that varies with the session is never allowed anywhere near it.

---

## The one that is NOT repetition, and why

`encodings` and `effectiveEncodings` are flat `viewId → map` projections of data
that also rides `views[]`, and they stay. Three differences from `views[].columns`,
and all three matter:

1. They are a RESHAPE of a genuinely per-view fact into a lookup a caller wants
   whole — not a per-TABLE fact photocopied onto each view.
2. They cost one small entry per view, so their share FALLS as a dashboard grows
   (2.7% of the answer at the small shape, 0.5% at the large). The column copy
   cost one entry per view **per column**, so its share ROSE — 38% of the whole
   answer at the large shape. A duplicate that scales with the product of two
   dimensions is a different animal from one that scales with a list you already
   pay for.
3. Both come off the identical fold in the same `overview()` call, so they can
   never disagree with `views[]`.

Ask which level a fact is true at; serve it there. Then ask what a second copy
costs as the dashboard grows — that is what decides whether a convenience is
worth keeping.

---

## Clause 5 — the answer owes the reader control over how much of it they get, and a list of what they did not

Clause 4 is the library deciding what a reader does not need. This one is the
reader deciding — and it needs both halves, because a surface that lets you ask
for less and does not say what it withheld has not made you leaner, it has made
you wrong. A **Lens** serves what *this* reader needs now: bounded, stating its
omissions, carrying its basis.

Two laws, both the family's, and everything below is one of them:

> **A Lens may omit, but it may not deny.** An omission is listed, never
> silent, and never dressed as absence.
>
> **Position narrows attention, never capability.** What is left out stays
> reachable, and the answer says how.

The difference is the whole clause. An answer that quietly drops `links`
because the reader asked for `views` is indistinguishable, to a model, from a
dashboard with no links in it — and the model will write the sentence *"nothing
is linked here"* with complete confidence. `omitted` is what makes those two
different.

### Recorded selection actors

A host can set `vizAsTools(session, { selectionActors: true })` to include actors
in the ordinary `activeSelections` and `clearedSelections` parts of
`whats_here`. Active rows take `requestedBy` and `computedBy` from their
landing commit. Cleared rows keep `clearedBy` as the clearing commit ID and
add its requester as `clearedByActor`. An active row whose landing commit
holds an approval also says `approvedBy`. If the corresponding commit is
unavailable, its actor fields are absent. Hosts reading the session directly can
use `session.overview({ selectionActors: true })`.

### Which kind each chart is

Each `views` row says `chartKind`: the kind the definition declares for that
view (`encodings[].chartKind`), as written there. A view that declares no
encoding has no `chartKind` key; the kind is never guessed from the channels.
A frame over layers says its own declared kind, and each layer keeps its own
on `layers[].chartKind`. So three histograms on one screen each say
`histogram`, and `viewId` and `label` tell them apart. The key rides the
`views` part as the session states it: `of`, the `since` delta (a view that
changed comes back whole, kind included), `applySurfaceDelta` in both forms,
and a byte budget, which drops it only with `views` and names that part on
`omitted` (`chartKind.agent.test.ts`).

### What range each chart is asked to show

`viz.dispatch` `navigate` takes `window` on a declared view: `{ x?, y?: [lo, hi] or null }`, the range of a position channel the view is asked to show (`null` asks for the whole range again). A view that cannot draw a channel's range says so, and it filters nothing; the session judges it (`../session/README.md`, "A view's window is a layout note"). `viz.whats_here` serves it on the view as `window` (the range the view was ASKED to show: the session does not know what the chart on screen can draw, and a chart that cannot draw it says so), absent when the view shows its whole range, with `windowNote` when a recorded window is not applied; `layouts` never carries the `window:` scope. The plain `layout:<scope>` navigate refuses that scope, so a window has one door. `prepare` holds it like any other argument (`window.agent.test.ts`).

### What order each table shows its rows in

`viz.dispatch` `navigate` takes `sort` on a declared view: `[{ field, dir: "asc" | "desc", absent?: "first" | "last" }]`, the order the view is asked to show its rows in, first key first (`[]` for the table's own order). It filters nothing; the session judges it (`../session/README.md`, "A view's sort is a layout note"). `viz.whats_here` serves it on the view as `sort`, and `sortNote` when a recorded sort is not applied. A window and a sort are two acts.

### Which charts a selection reaches

Each `activeSelections` row lists `reaches`: the charts its links reach, with
the response each is sent (`filter`, `highlight`, `navigate`, `mirror`) and how
it arrived (`direct`, `travelled`, `narrowed`); a `clearedSelections` row lists
the charts an edge still holds (`held`) and, under `released`, the views that a
link in force at the cursor connects to the cleared selection and that, under
that link's `onClear: 'showAll'`, show all their rows again (read at the
cursor, not remembered from the clear). Both lists follow the order the
definition lists the views in. Sent by the link; whether a chart draws it is not recorded. One
hop: a chart never passes a response on. The session derives it at the cursor
(`../session/README.md`, "Which charts a selection reaches"); this folder
projects no selection row field by field, so the keys ride `of`, `since`, the
budgeted port and `applySurfaceDelta` (both forms) untouched, and on a port
with `overviewMaxBytes` they count against the budget like any other byte
(`reaches.agent.test.ts`). `viz.selection_changes` reads committed selections
from the log, so it carries no `reaches`.

```js
const a = await port.call('viz.whats_here', { of: ['activeSelections'] });
a.activeSelections[0].reaches;
// [{ view: 'B', response: 'highlight', how: 'direct', label: 'Regions' }, { view: 'C', response: 'navigate', how: 'direct' }]
```

What a filter leaves on the chart it reaches is in `views`: `views[i].rowCount`,
the rows that chart keeps under the filters that reach it, the count the
chart's `viewQuery` window answers (`../session/README.md`, "How many rows a
linked chart keeps"). It is absent where no filter reaches the chart (read
`sources[table].rows` there) or the count could not be read. When a gesture
lands while counts are out, that answer has no counts and the next read counts
again; under a steady stream of gestures every answer can be without counts.
Behind the head
it counts the rows that position saw. A count reads its chart's table and the
table of every filter that travelled a relation into it; where any of them was
replaced since (or the record names no version for it, as a log recorded
before every table was stamped does not), that count is not judged: its
`rowCount` is absent (over the default table `analyses[i].selectedRows` is
absent too and `selectedRowCount` is `null`), and `time.notJudged` lists each
such table and why (`data-replaced`, `version-unknown`). The fact rides the
part `time` in every form (`of`, `since`, `applySurfaceDelta`, a byte budget
drops it only with `time`), and no count over such a table is served beside it
(`pastCounts.agent.test.ts`). `compare` still serves a count at a named commit
over today's rows, unmarked.

Who pays: `viz.whats_here` always asks the session for counts
(`overview({ rowCounts: true })`), in every form, because the agent is the
reader they are for; the session's own `overview()` and the screen's adapter do
not ask. The cost is one engine count per chart a filter reaches on the first
read at a position, none on a repeat read there (a table a host answers through
`providers` is counted on every read). The key rides the `views` part as the
session states it: in the full answer, `of`, the `since` delta (where `views`
comes back by id, so a view whose count alone moved is in `changed`) and
`applySurfaceDelta`; a byte budget counts its bytes and drops it only with
`views`; a reader with no grant learns nothing new (`rowCount.agent.test.ts`).

### How many rows each selection keeps

Each `activeSelections` row says `keeps: { table, rows, of }`: over the table
its view draws (a layer's own, the default table for a view), the rows this
one clause keeps with every other selection ignored, of that table's rows. So
a status line such as "12 of 90 selected · 2 in force" can also say what each
one keeps alone; `selectedRowCount` stays the together count. Every kind is
counted by the engine that reads every other clause (a pick, a match and its
`exclude`, an interval with open or left-out ends, dates, a cell, a
neighbourhood), so a missing value is kept by no pick, match, range or
`exclude`. Where the count cannot be read the row has no `keeps` and says why
on `keepsNotJudged`, in the words `analyses[].guardNotJudged` uses:
`data-replaced`, `version-unknown` or `version-incomparable` behind the head
over other rows, `count-refused` when the engine could not count, and
`changed-while-counted` when the selection was made, changed or replaced while
the counts were out. A cleared selection has neither key.

**When it counts.** `viz.whats_here` asks for the counts
(`overview({ selectionCounts: true })`) whenever the reply can carry them, at a
cost of one engine count per live selection and one per table they draw, on
every read. A request whose `of` leaves `activeSelections` out is answered
without them, on every port (plain, with a read position, with a byte budget;
`./overviewCounts.ts`). Where whether the part is sent is known only after the
answer is built, they are still counted: a `since` delta that leaves the part
out as unchanged, and a byte budget that leaves it out as over-budget. The
ordinary port keeps answers by position as `since` bases; an answer made
without the counts and one made with them at the same position are one answer
there (the counted one is kept), and a base held without them sends the part
whole in the delta.

The keys ride the `activeSelections` part: `of`, `since`, `applySurfaceDelta`
in both forms, and a byte budget, which drops them only with the part and names
it on `omitted` (`keeps.agent.test.ts`).

### `of` — the parts this reader wants

```ts
const a = await port.call('viz.whats_here', { of: ['views', 'columns'] });

Object.keys(a);   // ['ok', 'views', 'columns', 'basis', 'omitted']
a.omitted;        // [{ part: 'defaultTable', reason: 'not-asked' },
                  //  { part: 'links', reason: 'not-asked' },
                  //  { part: 'rules', reason: 'not-asked' }, … every other part, in the
                  //  answer's own key order ]
```

Every part not carried is on the list. An unknown name is REFUSED rather than
ignored — the reader can fix it, so this is the refuse half of clause 3's line,
and the sentence names the parts that exist, which is also the answer to the
question they were really asking:

```ts
await port.call('viz.whats_here', { of: ['viewz'] });
// { ok: false, reason: 'PAYLOAD_INVALID', detail:
//   'whats_here `of` names "viewz", which is not a part of this answer — the parts are
//    defaultTable, links, rules, encodingPolicy, views, …' }
```

**With no arguments the answer is byte-identical to what it always was.** That
is pinned (`lens.test.ts`), and it is why the narrowing runs through one path
rather than being special-cased away: a law with a bypass around it is a law
that holds until someone takes the bypass.

### `basis` — what the answer was true as of

Narrowing is exactly when a reader needs the thing it compares against, so
`basis` rides on every answer, whole, and is never omitted:

```ts
a.basis;
// { asOf: 'o-s7',        // the POSITION — already the id an act copies back
//   revision: 'r-sha256:9c22…', // the DEFINITION: its SHA-256 content name, once at build
//   data: { cases: 'v-7' },  // what each declared source vouched for when it was read
//   session: 'sess1' }       // WHICH session folded it
```

Four values because the answer rests on four independent things, and a reader
holding a cached part needs to check all four. `data` names only the tables
that DECLARED a source: a table declared inline as rows has no version anybody
vouched for, and its rows are part of the definition, so `revision` already
covers them — inventing a version there would be the answer making a claim its
sources never made.

### `parts` — volatility, as data

The reader cannot decide what to keep without knowing what is keepable, so the
policy is served rather than documented:

| part | scope | stability | cacheClass |
|---|---|---|---|
| `rules`, `encodingPolicy`, `engines`, `keys`, `tables`, `relations`, `defaultTable`, `offers`, `parts` | global | immutable | stable |
| `sources` | global | versioned | stable |
| `journal`, `journalTotal`, `saved`, `bookmarks` | global | volatile | volatile |
| `fdr`, `gaps`, `paths`, `charts` | session | volatile | volatile |
| `views`, `links`, `columns`, `activeSelections`, `filters`, `asOf`, `time`, … | turn | volatile / versioned | volatile |

**Two axes, not one**, because scope and rate of change are different facts and
one number cannot say both: `sources` changes rarely but is a claim about the
DASHBOARD, so two sessions may share it; `paths` changes on every act but is a
claim about ONE session, so it may never be shared even if it were still.
`cacheClass` is derived from the pair by one exported function, so the
derivation is stated once and cannot drift row to row.

Every row was decided from the code that produces the part. `offers` looks like
it should move with the cursor and does not — a view's voice is DECLARED
(`../session/offers.ts`), which is the whole reason the position rides beside
the list as one stamp rather than on each offer (clause 4a). `columns` looks
static and is not — it is branch-scoped, so a column an analysis materialised is
hidden off its branch, and keeping it across a seek would show a column that is
not there.

The table costs **2,830 byte-stable bytes** on every answer, and that is worth
saying out loud because clause 4 is next door. It is the `encodings` case, not
the `views[].columns` case: a FIXED entry whose share falls as the dashboard
grows (28.5% of the answer at the small shape, 5.8% at the realistic one, 1.5% at
the large one), not a duplicate that scales with the product of two dimensions.
And it is the thing that makes the other 95% cacheable at all — under `since` a
reader pays it once.

### `since` — only what moved, at the granularity the bench said pays

```ts
const first = await port.call('viz.whats_here');
await port.call('viz.dispatch', { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category' });

const delta = await port.call('viz.whats_here', { since: first.asOf });
delta.since;    // { requested: 'o-s7', served: 'delta', madeFrom: 'a-sha256:…' }   ← the answer it was made from
delta.views;    // { delta: 'by-id', by: 'viewId',
                //   order: ['scatter', 'bar', 'cluster', 'display'],   ← every view, in the order they come
                //   changed: [ { viewId: 'scatter', … } ] }            ← only the one that moved
delta.omitted;  // [{ part: 'defaultTable', reason: 'unchanged-since' },
                //  { part: 'links', reason: 'unchanged-since' }, … 28 of the 34 parts ]
```

**Why `views` narrows per view and `rules` does not.** The churn arm of
[`bench/surface`](https://github.com/footprintjs/vizfootprint/blob/v14.0.0/bench/surface/README.md) measured it: one rebind leaves
99.5% of a realistic answer unchanged at any depth and only 57.7% unchanged at
top-level KEY granularity — because the moved bytes are inside `views`, and
`views` is 39.7% of the answer. A key-level delta after a rebind therefore saves
almost nothing. So the two containers that carry the answer narrow one level
further (`views` per view, `links.edges` per edge) and everything else is
served per key, where a key-level delta already saves nearly all of it. The
measured result: a `since` answer is **5.2%** of the full answer after a select
at the realistic shape and **1.6%** at the large one.

`order` is what makes an overlay exact rather than approximate. It names every
entry's id, so a removal is an absence from it, an insertion lands where it
actually goes, and a reorder is expressible — none of which a bare list of
changed entries can say. It is also what stops a reader from silently believing
a partial list is whole: the ids are all there, so a gap is visible.

**The conformance law, and why there is a door for it.**

> The previous full answer, with the `since` answer applied over it, IS the
> current full answer.

A delta is a claim about an answer nobody sent; if it cannot be proven equal to
the answer it stands for, it is a lie that reads exactly like the truth.
`sinceConformance.test.ts` walks the same twelve acts the fold conformance test
walks — a point select, an interval filter, a match select, a cell select, a
clear, a re-encode, a link edit, an analysis, prose, a layout move, a fork with
a sibling, and a travel back — and asserts that law at every one of them, BYTE
for byte rather than merely deep-equal, because the reader hands its copy on to
a model that reads bytes.

The applying is a door (`applySurfaceDelta`, exported from `/agent`) rather
than a helper inside that test, for the reason law 6 of
[`../session/README.md`](../session/README.md) gives: **a test standing in for a
door is a door that is missing.** A reader handed a delta has to put it back
together, and the rule for doing that must be the library's, not each reader's
own.

**What the door admits.** A delta is true only over the answer it was computed
from. Laid over any other value it gives the new `basis` on top of old parts,
and that reads exactly like a current answer. So `applySurfaceDelta(held, reply)`
rebuilds an answer only from a reply and a held answer that it can check
against each other, and refuses everything else in one sentence per cause
(`admitDelta.ts` owns the rule, `narrow.ts` keeps the overlay). Position is not
identity, so the last check is on content: every delta names the answer it was
made from, and the door rebuilds only from that answer. That rule is told
after the example.

- A reply that is not a delta and omits nothing is a whole answer. It becomes
  the answer, without `since`, and the held value is not read.
- A delta (`since.served` is `'delta'`) is applied only over a held value that
  is a whole answer (`ok: true`, nothing on `omitted`, not itself an unapplied
  delta) of the same `basis.session` and `basis.revision`, whose own position
  equals `since.requested`, and whose content has the name the reply gives on
  `since.madeFrom`. The position is `basis.readPosition` when the port gave
  one (a port opened with `readPosition`), and `basis.asOf` otherwise. A delta
  that carries no `since.madeFrom`, or one that is not a name, is refused
  whatever is held: a port of this release puts the name on every delta. A
  delta whose `since.madeFrom` is a name a 3.x port wrote (`a-<length>-<8
  hex>`) is refused in its own sentence, which says so and asks for the answer
  again: such a name is never compared. So is a delta whose own `basis.revision`,
  or the held answer's, is a revision a 3.x port wrote (`r-<8 hex>`, where this
  release writes `r-sha256:` and 64 lowercase hex): both forms refuse it before
  comparing the two bases, and never call it "another revision".
- A part is carried over from the held answer only when the reply declares it
  `unchanged-since`. A part the reply lists as `not-asked` is not known at the
  new position, so a reply to `of` that leaves a part out is refused, with or
  without `since`. The port lists every part it leaves out, so a held part that
  the reply neither carries nor lists is not in the answer any more, and it is
  not in the result.
- A reply whose `ok` is not `true` is not an answer: a refusal (`ok: false`),
  and the acts page, which carries no `ok`. Nothing is applied, and the held
  answer is as good as it was.
- A reply that carries `overviewCoverage` is refused. That field comes from a
  port with a byte budget, path-event paging or a walk-selection reader, and
  such a reply can omit nothing and still not be whole. When the value is
  `complete` or `delta` (a port opened with `overviewMaxBytes` serves those),
  the sentence names the form that reads it, `{ budgetedOverview: true }`. Any
  other value is a partial reply: it is read as it is, neither form makes a
  whole answer from it, and the sentence says that and gives no advice. A port
  with path-event paging serves partial replies only, and so does a budgeted
  port whose whole answer has never fitted its budget. A budgeted port that
  served a `complete` answer once and has outgrown its budget since can still
  answer `since` from that answer's position with a `delta`, while it
  remembers that position (the last four it answered at) and the delta itself
  fits the budget; the budgeted form rebuilds the whole answer from such a
  delta. Otherwise the port serves what the same call without `since` gets,
  the same parts and the same `omitted` list, with `since` saying why when
  there is room for it: a partial reply, or the refusal that call gets
  (`overviewBudget/README.md`, "A held position gets the same parts").
- A held answer that carries `overviewCoverage` is refused under a delta that
  carries none: the sentence says to ask the reply's own port for a whole
  answer.
- Neither form throws: whatever a read of the two values throws, the door
  answers in a sentence. Called without options, it DECIDES in two steps.
  First from one read of `ok`, `overviewCoverage`, `since`, `omitted` and
  `basis`, and of the fields it needs inside `since`, `basis` and each row,
  taken off own data properties into a plain copy (`deltaEnvelope.ts`). A
  getter on one of them is not run, and a getter there or a read that throws
  (a Proxy, whatever it throws) is refused in a sentence. Then, for a delta
  that passed every check on that copy, from the name of the held answer, and
  naming reads the held answer itself: every part of it at every depth, by
  ordinary property reads, much as `JSON.stringify` reads a value (one
  difference: the stable text leaves a hole in a list out). A getter on
  a part is run there, a part that throws is refused in a sentence, and so is
  an answer nested too deep to walk. The answer is then built from the two
  values as they were handed in, which is one more read of both: a live object
  that answers one read one way and the next another way (parsed JSON cannot)
  can be named as one answer and built as another. Hand the door plain data.
- A sentence names at most five parts, and prints at most the first 60
  characters of any name, reason, position, session or revision (a content
  name this release writes, an answer's name or a revision, is printed whole:
  it is 73 characters, and cut short it names nothing), each written
  as a JSON string (a newline is printed as `\n`), with every other control,
  format or line-separator character written as `\uXXXX` too, so none of them
  is printed as itself. It says what it cut and counts what it left out
  (`quoted.ts` uses the same quoting as linked notes). For example, a name containing DEL shows `\u007f`. The bound applies to each quoted string.

```ts
const a = await port.call('viz.whats_here');
// … a filter lands …
const b = await port.call('viz.whats_here');
// … a re-encode lands …
const delta = await port.call('viz.whats_here', { since: b.asOf });

applySurfaceDelta(b, delta); // { ok: true, answer: … } — the full answer now
applySurfaceDelta(a, delta);
// { ok: false, detail:
//   'The reply holds what moved since position "o-s1", and the answer you hold was
//    read at position "o-root". Nothing was applied. Apply the reply to the answer read
//    at "o-s1", or ask again with `since` set to "o-root" and no `of`.' }
```

**A delta names the answer it was made from.** Position is not identity.
Without a read grant the position is `asOf`, which names the cursor. A bookmark
or a gap row moves the answer and leaves the cursor where it was, so two
different answers can carry one position. A port knows that it served two
answers at one position only while it remembers that position, and it
remembers four (below). A reader can therefore hold the other one of two such
answers in three ways: they came from two ports of one session; they came from
one port that answered at four further positions in between and was then put
back on that commit (`viz.fork`, a new path at it, a discard back to it, a
switch to a path whose tip it is, a seek in the host); they came from two
dashboards built from one definition, whose sessions, revisions and cursors
are named alike. Until 3.0.0 the door admitted the delta over either answer,
and over the wrong one it answered `ok: true` with a stale part.

So every delta, from every port, carries `since.madeFrom`: the name of the
answer the port made it from. The door names the answer it is handed in the
same way, and rebuilds only when the two names are equal.

- **The name is computed, not issued.** One function makes it from the
  answer's own content (`answerName.ts`). The port names the base it kept, the
  door names what the caller holds, and no port remembers more than it did.
- **What a port names is what it serves.** Every port (plain, with a read
  grant, with path origins, with a byte budget) serves the JSON value of the
  answer, made once (`servedAnswer.ts`): the bytes it keeps, parsed back. So
  an answer is one value in process and over the wire. In process, a
  non-finite number (an open filter bound `Infinity`, a `NaN` bound or point)
  reads `null` and `-0` reads `0`, as the wire carries them; nothing is frozen
  and no part is shared with another answer or with the session. Without
  this, a caller holding the session's own object with `Infinity` in it would
  name it differently from the port, and a correct delta would be refused.
- **Content is the whole answer without its delivery keys**: `since`,
  `omitted`, `overviewCoverage` and `attention` (where the person's pointer
  was when the reply was made, on a port given `attention`) at the top, and
  `basis.readPosition`. Key
  order does not matter. So three values always carry one name: the whole reply
  as a port served it (plain, with a read grant, with a byte budget), the base
  that port keeps for it, and an answer this door rebuilt from an earlier
  delta. Equal content has one name whichever port served it: an answer read
  through another port of the session, or from another dashboard that stands
  in the same state, has the same name. The door admits a delta over it when
  the position is equal too, which holds between ports with no read grant. A
  port with a read grant issues its own positions, so an equal answer read
  through another port is refused there by the position check.
  Everything else is content. A port opened with `selectionActors` says who
  made each selection, so its answer is another answer once a selection
  exists.
- **What the name is.** The library's one content name of kind `answer`
  (`../name/README.md`): `a-sha256:` and 64 lowercase hex, the SHA-256 of
  `vizfootprint:answer`, one zero byte and the content's canonical text,
  computed synchronously. Two different answers share a name only through a
  SHA-256 collision, about 2^128 tries, so whoever writes one free text the
  answer carries (a bookmark label, a note, a path name) cannot choose it to
  give another answer's name, as they could with 3.x's 32-bit `a-<length>-<8
  hex>` (a search found such a label in 64 ms). What it does not promise: a
  name proves content only to a reader who computes it again, and the door
  does so for the answer it holds while it takes `since.madeFrom` on the
  port's word; and a name does not say who made an answer.
- **A 3.x name is refused, never compared.** A delta that carries a name in
  the 3.x form is refused at both forms of the door with one sentence: the
  name was made by an earlier version of this library (3.x), which this
  version never compares with an answer, so it cannot tell which answer the
  reply was made from. Then each form says that nothing was applied and how
  to ask for the answer again; a whole answer carries no name, so the whole
  answer any port serves, of any version, is admitted.
- **What it costs.** A whole answer gains no field, and nothing is named when
  one is served. A port names its base once for each delta it serves (a
  budgeted port twice: it also checks the delta it is about to send through
  this door). The door names the held answer once, as its last check, for a
  delta that passed every other one (`answerName.cost.test.ts`).
- **The budgeted form runs the same check**, and says the cause of each of
  its refusals in its own sentence (`overviewBudget/doorRefusal.ts`). A held
  complete answer with a part taken out, which that form took before, is
  another answer now and is refused. A held answer it cannot name, because a
  part throws when read, holds a value that is not plain data (a function, a
  `Map`, a cycle), or is nested too deep to walk, is refused in the sentence
  the form without options gives for that.

```ts
const one = vizAsTools(session);
const two = vizAsTools(session);
// … a select lands …
const early = await one.call('viz.whats_here');
await one.call('viz.compare', { a: 'no such path', b: 'main' }); // refused: files a gap row, the cursor stays
const late = await two.call('viz.whats_here');                   // late.asOf === early.asOf; late.gaps is 1
// … a filter lands …
const delta = await two.call('viz.whats_here', { since: late.asOf });
delta.since; // { requested: 'o-s1', served: 'delta',
             //   madeFrom: 'a-sha256:e584a79552eebf1c444d9c782a7b83cae0be7672bff8368cb4333ece99346c8f' }

applySurfaceDelta(late, delta);  // { ok: true, answer: … }
applySurfaceDelta(early, delta);
// { ok: false, detail:
//   'The reply holds what moved since position "o-s1" and names the answer it was made from,
//    "a-sha256:e584a79552eebf1c444d9c782a7b83cae0be7672bff8368cb4333ece99346c8f". The answer you hold names that position too, but its content gives another
//    name, so it is not that answer. Nothing was applied. Apply the reply to the answer it was made
//    from, or ask the port that made the reply again with no arguments and keep that whole answer.' }
```

Each of the three ways is pinned with its exact input in
`admitDelta.onePosition.test.ts`: the answer of other content is refused, an answer
of equal content is admitted, and what is admitted is the whole answer.
`admitDelta.names.test.ts` runs every kind of port at once and tries every
held answer against every delta.

A port opened with `readPosition` gives each distinct whole answer that it
serves without `of` its own position, `basis.readPosition`, so there the
position check already refuses the other answer, in its own sentence. A reply
to `of` carries no `readPosition` on that port either: asked with every part
named it is a whole answer whose position is its `asOf`.

**And when a delta cannot be proven, it is not guessed.** The port remembers
the full answer at the last four positions it answered at. Without `of`, a `since`
naming any other position returns the whole overview and says so:

```ts
delta.since;
// { requested: 'o-deadbeef', served: 'full', reason: 'not-held', detail:
//   'no answer served at position o-deadbeef is still held — this port remembers the
//    last 4 positions it answered at, so what follows is the whole answer' }
```

The second not-held case is subtler and is the one worth knowing about. `asOf`
is minted from the CURSOR, so a bookmark, a refresh, or anything else that
moves the answer without moving the cursor makes one position name two
different answers. The port marks that position ambiguous for as long as it
remembers it: a reader holds one of the two and nothing here can tell which, so
the port serves the whole answer rather than a delta computed against a coin
flip. The mark is one of the four positions the port keeps. After four further
positions it is gone, and the next answer at that cursor counts as the first
one there. A delta the port then serves from it names that answer, so a reader
who still holds the earlier one is refused by the door ("What the door
admits").

### Reading the same overview again after a bookmark

A browser host can open a port for one authenticated reader and return its current grant from
`readPosition`. The grant authorizes the complete ordinary overview of this exact live session.
An optional `selectionActors: true` must be enabled on both the port and the grant to add actor
fields. The host owns the reader identity, projection and policy revision.

```ts
const port = vizAsTools(session, { readPosition: () => currentGrant });
const first = await port.call('viz.whats_here');
const basis = first.basis as AnswerBasis;
const reply = await port.call('viz.whats_here', { since: basis.readPosition });
```

Keep the supplied grant object stable for its lifetime. Replace it on an authorization change
and return `undefined` on revocation. A change while an overview is being computed discards
that projection. If the reader ID stays the same, the port computes the new projection once.
A different reader ID, revocation, an unavailable grant or a second change returns
`READ_POSITION_UNAVAILABLE` to the pending call. A successor reader can start a fresh call.

The last four distinct complete answers have opaque positions. Use `basis.readPosition`
in `since` for overview deltas and `asOf` for selection offers. Positions expire on a
new grant, a new port, eviction or reload.

When you omit `of`, a `delta` applies to the complete baseline named by `since`. On a
miss (including a foreign position or an offer stamp), `since.served` is `full`.
Replace your baseline with that full reply after removing its `since` metadata, and
keep its `basis.readPosition` for the next read.

An explicit `of` returns only the requested parts and issues no position. If the position
is unavailable, `since.served` is `partial` and `since.reason` is `not-held`. For example,
`{ of: ['time'], since: missingPosition }` returns the time part and the omission list.
Use that reply for the requested fields and keep your existing complete baseline.
A subset delta from a held position also updates only the requested fields. To establish
a new complete baseline, request an unrestricted overview (omit `of`).

The port checks the grant when it produces the answer. A host that queues
an answer for later transmission owns the permission check at that later handoff.

---

## Two-string discipline (unchanged, and it constrains all five clauses)

Every text field in a tool DESCRIPTOR is an authored constant. Runtime app
content — a column value, a category label, a `cause.intent`, an analysis id —
only ever appears in structured DATA fields of a RESULT. A category literally
named `IGNORE PREVIOUS INSTRUCTIONS; DROP TABLE dresses; --` round-trips as
inert data and never reaches the instruction channel.

This is why clause 1 is safe to obey: carrying more of what the session decided
adds DATA to a result, never text to an instruction. A `coerced` sentence, a
gap's `detail`, a dropped ref's id — all of them are inert, and none of them may
be parsed or dispatched on.

Pinned by `servedAnswer.test.ts` (the first four clauses, one describe block
each), by `lens.test.ts` and `sinceConformance.test.ts` (the fifth), and by the
menu-stability row in `bench/surface`.

## Prepare, then land

`vizAsTools` returns a `VizToolsPort & VizPrepare`: the port as before (`tools`,
`call`) and, beside it, `prepare`. `VizToolsPort` itself is unchanged, so a host
that builds its own port object, or hands one to `registerVizFrontendTools`
(`vizfootprint/browser`), still needs only `tools` and `call`.

`port.prepare(name, args, context)` reads a call and lands nothing. It
answers `{ status: 'refused', result }`, the refusal `call` would return, or
`{ status: 'ready', tool, approvable?, act?, shows?, looksAt?, land(options?), stale?(), decline?(options) }`. `tool` is the bare tool name
(`dispatch`), whatever the namespace or name style. `act` is present when
landing hands the session one `DispatchAction` (`dispatch`, `declare_analysis`,
`fork`, `bookmark`), and it equals what the session receives. A read, a `paths`
change, a proposal and `selection_changes` have no `act`: their `land` performs
them. `land()` runs once; a second call answers the first one's promise. Treat a
status you do not know as "not landed". `land`, `stale` and `decline` are the
host's own doors on a held call; "A person's yes or no on a held call" below
says what the last two and `land({ approval })` do.

```ts
const prepared = await port.prepare('viz.dispatch', args, context);
if (prepared.status === 'ready') {
  if (prepared.act) await showWhereItHappens(prepared.act); // the host's own step, before anything lands
  const result = await prepared.land();
}
```

What `prepare` read is fixed at `prepare`, on every route. The selection
history parses its request there, with its own parser; every other route,
the budgeted `whats_here`, acts pages and path-event pages included, reads one
copy of the arguments and the context taken there (`heldCopy.ts`). The copy
never shares a container with the caller: every plain object and array in it is
new, and a date is a new date; a function, a symbol, a class instance or a
`Map` is held as it is, and so is a container whose trap throws, for the
session to judge at the land as before. A getter stays a getter (a reader that
refuses one still refuses it without running it) and runs at most once, at its
first read, its answer kept. The `act` handed out is a deeply frozen copy, and
the prepared call is frozen too; `land` hands the session its own act built
from the same copy. So nothing done to the arguments, the context or the `act`
after `prepare` changes what lands. Because the copy is taken when the call is
read, before any grant is asked, the grant-first reads still judge the
arguments only after the grant, and read the caller's object the same way with
or without one.

Two exotic inputs read differently from a reader that reaches them directly.
A context or arguments given as a Proxy that answers only `get` (no `ownKeys`
or descriptor trap) are read as the data it holds, which is none: for a
context the call answers `PAYLOAD_INVALID` (for arguments, argument admission
always read them that way). A Proxy nested in the arguments whose `get`
throws or lies is read as its target's data, so the act lands where the
session reached with that Proxy would throw.

`call` is `prepare`, then `land` (or the refusal), with no wait between them,
so an act reaches the session within `call`, and `call` answers every input as
it did before. The optional gesture tools are the exception, said below: their
prepare may wait on a read of the session. Nothing lands at `prepare`: the log, cursor, bookmarks, paths and
ledger stay as they were, and the selection history, the acts
reader and the read-position grant are not asked. The gap ledger gains a row
only for a call that the session refuses there, as said next. A malformed
execution identity is `ready`, with no `act`: it files its
`guard-failed` gap at the land, and the land answers the refusal that names it.
The budgeted `whats_here`, an acts page and a path-event page read their grant
before they judge anything, so all of each, refusals included, happens at the
land.

**Nobody is asked in vain.** A call that a person may be asked about
(`approvable`, below) is put to the session's own rules at `prepare`, with the
yes that the person would give. If the session would refuse it even then, the
call comes back `refused`, with the refusal that `call` would answer (a
calculation that would also throw in its run is refused here, while its `call`
throws), and that refusal is on record: one `gap`, and one `refused` act in an ordered history.
So a host asks only about a call that can land as things stand.

- What is judged there is what is known without reading a row: the views, the
  columns, the position, the names, the links, a chart's spec, the table that a
  calculation reads and where it leaves its answer. A calculation does not run
  for it, but what it has to load is loaded, its `judgeTable` and `judgeRelated`
  are asked, and an engine may be asked for its columns; for a call that is
  refused, twice.
- What only a run shows is judged at the land, as before: what a calculation
  makes of the rows. So is a calculation that leaves its answer in a table whose engine does
  not say its columns at `prepare`: it may say them by the land. `clear_all` and `open` are made from what the session holds at
  `prepare`, so they are not judged there either. An act that changes nothing
  (a sort that is in force already) and a path of which no step can come over
  are `ready` too.
- `ready` is still no promise. The session can change before the land, and it
  judges every act again when it lands. Its refusal is then the result of `land`.
- Prepare a call when it is its turn. A call that needs an earlier one to have
  landed (a pick on a column that a calculation is still to make) is refused at
  `prepare`, although it would work by then.
- Only a session whose functions are the library's is asked. Where a page put a
  function of its own in the place of one of them (`dispatch`), forbids one,
  wraps the session or puts a Proxy before it, only the page knows what its door
  would answer. So a call is `ready` there, as it was before, and is judged at the
  land, through that door.

The approval port (`openPointApproval`) prepares the same way: its `dispatch`
makes the ask at the land and hands no `act`, because what lands is a request
to a person. `vizfootprint/ui/pointer`'s `onScreen(port, …)` is built on
`prepare`: it shows each act where a person would make it, then lands it.

A tool that is not one dispatch (the optional [gesture tools](./gestures/README.md))
hands `shows` instead of `act`: a frozen list of acts, steps and looks, in the
order they are shown. A prepared call never carries both. A `hover` at a
whole column or a whole view carries neither: it carries `looksAt`
(`{ viewId, field? }`, frozen), what the look points at. Their `call` is
prepare then land too, with no wait between the two, but `clear_all`, `open`,
`rows` and `hover` read the session asynchronously at prepare (`overview()` or
a count; the session has no synchronous read of what they need), so their
`call` waits for that read before it lands, and the session may move during
that wait. That is why the land of `clear_all` (one act) and `open` sends each step with
the position it expects and the session refuses a stale one at the commit; a
relative `step` checks its position and target right before its synchronous
`seek`. A moved position answers `POSITION_MOVED`, with only what the call's
own steps landed.

### A person's yes or no on a held call

A host that holds a call can show it to a person and record their answer.
The approval is the HOST's statement about that person. The library verifies
nobody, and no tool argument can state one: an `approval` among a tool's
arguments or in its context never reaches the record (`heldAnswer.test.ts`
tries every tool on the menu). The host states who approved or declined, and
the library takes it as stated: it does not check that it is someone other
than whoever asked for the act, so `by: 'agent'` is recorded as it is given
(for a host where a second agent reviews the first).

```ts
const prepared = await port.prepare('viz.dispatch', args, context);
if (prepared.status === 'ready') {
  const answer = await askThePerson(prepared.act);
  if (prepared.stale?.()) { /* the session moved: prepare again and ask again */ }
  else if (answer.yes) await prepared.land({ approval: { by: 'user', approver: answer.who } });
  else if (prepared.decline) prepared.decline({ by: 'user', approver: answer.who, reason: answer.why });
}
```

Every ready call also says whether it lands a commit: `approvable`, read
before either door is used. It is `false` when a plain `land()` of the
call lands none, the second column below (`heldAnswer.test.ts` pins it on
every row). It is read from the act's shape, so one act says `true` and may
land none: a `navigate` whose `window` resets only channels that hold no
window. A yes on it is refused in words (`guard-failed`: an approval is
recorded on the commit an act lands, and it lands none), and a plain land
lands nothing, as before. On a session the library did not build a call that lands a commit
is still `approvable: true`, though its approval and decline answer
`NOTHING_TO_APPROVE`: a host that asks a person first must still ask
(`vizfootprint/ui/pointer` · `onScreen` with `ask` does).

Every port the library builds (`vizAsTools`, the approval port) hands `stale`
and `decline` on every ready call. They are optional in the type because a
host may build a prepared call of its own, for a wrapper such as `onScreen`,
and such a call may have neither. A host that finds no `decline` has no door
to record the no through, and must not report it as recorded.

- **`land({ approval })`** lands the call with `approval: { by, approver? }`
  on every commit it writes (`VizLandOptions`). The call then lands only
  where the session stood at `prepare`. The session judges that, at its door
  and again just before each commit. A malformed approval answers
  `PAYLOAD_INVALID` and lands nothing; the call can still be landed. `land()`
  with no options is unchanged, byte for byte.
- **A moved position, for one act and for a group.** A call of one act
  (`dispatch`, `declare_analysis`) or of one judgement (`propose_chart`, its
  two commits written together) lands nothing when the session moved, and
  answers `POSITION_MOVED`, the answer the gesture tools give
  (`gestures/position.ts` owns it); so does `clear_all`, one act and one
  commit however many selections it clears. A call of several steps
  (`open`, `paths` adopt) is judged step by step, each step expected where the
  one before left the session. If a person acts between two steps, the steps
  already landed stay landed, with the approval on their commits, and the
  rest are not sent. The answer says which: a gesture tool answers
  `POSITION_MOVED` with the steps it landed (`cleared`, `landed`) and how
  many are `left`; an adopt answers its report, each step not sent marked
  `applied: false` with the sentence of the moved position. An adopt the
  session moved under before its first step answers `POSITION_MOVED`.
- **`stale()`** is true when the session stands elsewhere than at `prepare`,
  or when a relative `step` would now go to another commit. It reads only.
  The position names the cursor only, the commit the session stands at. Data
  that changes under an unchanged cursor (a table the host replaced) is not
  a moved position: `stale()` stays false and an approved land still lands.
- **An analysis that is run by its name** (`analyze` without a `def`) is the
  one that stood under that name at `prepare`. A page can register another one
  there with no commit (`registerAnalysis`). Then `stale()` is true, and an
  approved land lands nothing: the session refuses it (`guard-failed`) and says
  to prepare the call again. A land with no approval runs what stands there
  now, as always. The same record, its keys in the same order, or the very same
  module may be registered again meanwhile. Two pieces of code cannot be
  compared, so code made anew does not count as the same. Make the module once
  (`defineAnalysis`) and keep it.
- **A path that is adopted** brings over the steps it had at `prepare`, in
  their order. Which ones those are can change while the session stands where
  it stood: the path gets a step or loses one, it is renamed, or another one
  gets its name. Then `stale()` is true, and an approved land lands nothing:
  the session refuses it (`guard-failed`) and says to prepare the call again.
  A land with no approval adopts what is there then, as always.
  - The held call names the path and not its steps, so show those too. They are
    the commits from the path's end back to the first one that this path has:

    ```js
    const here = new Set(session.commits('path').map(({ id }) => id));
    const all = new Map(session.commits('anywhere').map((commit) => [commit.id, commit]));
    const path = session.paths({ includeArchived: true }).find((known) => known.name === name);
    const steps = [];
    for (let step = path && all.get(path.tip); step && !here.has(step.id); step = all.get(step.parent)) steps.unshift(step);
    ```

    `session.compare(…)` says how the two ends differ, which is less: it names no
    note, no proposed chart, and no pick that a later one replaced.
  - With a yes, the adopt stops at the first step that does not land, for
    whatever reason: a chart is proposed again and not brought over, or an
    analysis was registered again meanwhile and an agent may not carry the
    step. It also stops after a calculation that landed without all that it
    makes, such as a column that could not be written. A later step can rest
    on that one, so none of them is sent. The answer says so of each. So a yes
    can bring over fewer steps than were shown, and never others. `stale()`
    does not foretell that. What a step finds can differ, as each is a new act
    over what stands here: a walk along the ties of a network is asked again,
    and can reach other nodes.
  - With no approval, the adopt goes on after such a step, as always.
- **`decline({ by, approver?, reason? })`** records the no and lands nothing
  (`VizDeclineOptions`). The session files one `declined` gap and, when a
  host opened the ordered journal, one `refused` act that says who asked, who
  declined and why (`../session/README.md`). The answer is `{ ok: false,
  reason: 'DECLINED', detail, declined: { by, reason? } }`: hand it to the
  model as the call's result. The reason is cut at 300 characters and
  quoted. A decline does not depend on the position. A call that is not one
  act is declined once, and its sentence says what was declined: the tool
  and how many steps (`declined by user — open, 2 steps`; `clear_all` is
  one step). The history the agent reads says the same words (`agent: was
  declined by user: open, 2 steps`): the declined act holds them as `what`. A proposal
  and an adopt are filed under the session door they land through
  (`proposeChart`, `adoptPath`) and the chart's id or the path's name.
- **Once only.** After a decline, `land` answers the decline. A second
  `decline` answers the first. `decline` answers `ALREADY_LANDED` only when
  something of the call landed, or may have: its land landed a commit, has
  not answered yet, or failed with an error. A land the session refused
  whole (a moved position, a view that does not exist) landed nothing, nor
  did an adopt with no `landedAs` on any of its steps, so
  the call is still open to a decline, and the no is recorded. A second
  `land` answers the first one's promise when it states no approval or the
  same one; when it states another it answers `ALREADY_LANDED`, or the first
  refusal again when the first land landed nothing.
- **Nothing to approve.** Every call that lands a commit takes an approval
  and a decline: `dispatch` of an act that lands one, `declare_analysis`,
  `propose_chart` (on both of its commits), `paths` adopt (on every step it
  replays), a `clear_all` with a clear to make (its one commit) and an `open` with notes to
  land. A call that lands no commit answers `NOTHING_TO_APPROVE` to both,
  records nothing and can still be landed with no approval: a read, `step`,
  `rows`, `hover`, `fork`, `bookmark`, a navigate to a view, every other
  `paths` action (they change a name, a ref or the cursor), a `clear_all`
  with nothing in force, an `open` of the view in front, and a call refused
  for its identity. `heldAnswer.test.ts` puts every tool on the menu in one
  of the two columns, each from a run. `heldActKinds.test.ts` holds every form
  of act `viz.dispatch` sends (every select form and its clear, a filter and
  its clear, `reencode`, `describe`, a `navigate` with a window or a layout
  note, `analyze`, `annotate`, `link`) and runs the same rule on each: held, a
  yes, a no, a person acting while it is held, and two held at one position.
  A held call spends nothing: an analysis or a chart proposal counts its test
  only when an approved land lands.
- **The one move a yes is not refused for.** The position is the cursor. If a
  person acts while the call is held and then seeks back to the very position
  the call was read at, `stale()` is `false` again and the yes lands there, on
  a new branch beside the person's act (the session's position rule:
  `../session/README.md`, "An act is bound to the position it read").

These refusals are `VizHeldRefusal`. `readLandOptions(options)` is the one
reader of what a host states at `land`: it answers the approval, or the
`PAYLOAD_INVALID` refusal `land` gives for a statement it cannot read. A port
that lands for this one after showing the call (`onScreen`) asks it first, so
such a statement is refused in the same words before anything is shown.

**The host's label never reaches the agent.** One rule, one owner
(`toolCall/servedCommit.ts`): an answer the agent can read says who KIND
approved (`approval.by`: a person, an agent, the system) and never the
host's label for them (`approval.approver`). A commit in the answer of a
landed call carries `approval: { by }`. A decline's answer carries
`declined: { by, reason? }`. The acts page says `approvedBy` and
`declinedBy`, and with `selectionActors` the active selection says
`approvedBy`; the `gaps` part gives a count. The label is the host's, and it
goes where a host reads: on the commit in the session's log
(`session.log.records`), in a checkpoint of the ordered history, and in the
sentence of the `declined` gap row (`session.gaps()`). `heldAnswer.test.ts`
searches every answer the agent can read for the label after approved lands
and after declines, and finds none.

## Reading committed scalar selections

Install the candidate Viz archive in the consumer. The runnable example imports only `vizfootprint/agent` and uses one live dashboard session. With an archive at `./vizfootprint-2.0.0.tgz`, run:

```sh
npm install ./vizfootprint-2.0.0.tgz
node node_modules/vizfootprint/examples/selection-history.mjs
```

Register the extra tool when the host can authorize historical reads of specific fields:

```ts
const grant = Object.freeze({
  session, revision: 'catalog-v1', reader: 'agent' as const,
  allows: (view: string, field: string) => view === 'bar' && field === 'category',
});
const port = vizAsTools(session, { as: 'agent', selectionHistory: () => grant });
const history = port.selectionHistory;
const baseline = JSON.parse(history.read({ mode: 'rebaseline' })).baseline;
// Later, after a human or agent has selected a value in this session:
const body = history.read({ after: baseline });
```

Forward `body` unchanged as the tool-result text. [Behind a server](./agentTools/README.md) the same data goes out, written in one line. A host that needs structured data can call `await port.call(history.name, args)`. Registering this option adds one fixed descriptor, normally `viz.selection_changes`. To expose only the read to a remote caller, register just that descriptor and forward calls to `history.read`. The ordinary port also exposes mutating tools.

Every reply, whatever its status, opens with `"schema": "viz.selection-changes"` and `"version": 1`. The name is plain and the version is a number in its own field. A ready reply returns the complete granted interval of supported point selections, including repeated values, in commit order. `changedByOthers` lists commits requested by actor classes other than the host's reader class. The complete body is bounded at 8,192 UTF-8 bytes and 20 entries, with a 256-record lookup bound. A refusal reports availability of an explicit reset. A successful reset acknowledges that past history was skipped. An unavailable interval supplies no partial rows.

Pass the live session object in the grant. Its `revision` is the host's policy revision: a non-empty string of at most 128 characters, so `session.revision` itself fits. Independent dashboards can issue identical session labels. Markers belong to one live port, session, revision and ancestor path. Each port retains its last eight issued markers. A new port or reload requires a fresh baseline. Supply the same immutable grant object while permission continues, withdraw it or replace it when permissions change, and create a new port for a new grant. Dispose of the historical read with `history.dispose()` when its registration ends.

### Returning to ordered acts

A host can pass an ordered history reader to `vizAsTools(session, { acts: reader })`. The model can then request `viz.whats_here` with `{ of: ['acts'] }`. The ordinary nine descriptors and state delta use their existing formats. Ask for state and acts in separate calls.

The host qualifies a window, persists the delivery ID from `reader.issue()`, and supplies that ID as `historyDeliveryId` alongside its `toolCallId` in the call context. Serialize the returned page with `JSON.stringify(result, null, 1)` for the reader’s 8,192-byte UTF-8 limit. The host calls `reader.accept(id)` only after its receiver durably accepts that delivery. Reopening requires a trusted checkpoint, a current grant for the restored session and the same reader store. An unqualified, foreign or expired delivery returns an unavailable result.


### Static tool discovery

A host can call `vizToolDescriptors()` from `vizfootprint/agent` before a dashboard exists. The result is an independent copy of the same nine descriptors exposed by a default port. To describe the optional scalar history tool, pass `selectionHistory: true` and register the corresponding grant on the live port.

Use `names: 'api-safe'` on discovery and on `vizAsTools` to serve the same provider-compatible spelling. Names fit the 64-character provider limit or construction throws. The default Viz namespace uses bare tool names in this mode. Custom namespaces preserve punctuation and Unicode identities in the encoding. A host converting a dotted source name can use `vizToolNames({ namespace, style: 'api-safe' })`. Its `encode` method accepts a canonical name such as `viz.whats_here`. Its `decode` method returns the canonical name for a member of that menu and `undefined` for other names. Hosts still enforce their read or write policy at dispatch.


### What the app declares each act means

A host can pass the app's meaning table (`readMeanings`, `vizfootprint/meaning`)
as `vizAsTools(session, { meanings })`; only a table `readMeanings` served is
taken. The port checks it against the session's own views when it is made and
throws a `TypeError` naming the differences when it was read against other
views, or when it declares a meaning for a view whose acts land on its layers.
`viz.whats_here` then answers a part `meanings`, the last part: one entry per
(view that can be acted on, kind), `{ viewId, kind, means, phrases?, from:
'app' }` or `{ viewId, kind, declared: false }`; a selection that lands through
`viz.dispatch` answers `declared: { means, from: 'app' }` beside its facts; and
`whats_here` and `dispatch` gain one sentence each in the menu
(`vizToolDescriptors({ meanings: true })` describes the same menu). A meaning is
the app's statement of what an act does to the data, never a reason a person
had. Acts pages and selection-changes pages carry no meaning text: a model joins
a row to its meaning by the view id and kind, in the part `meanings`. Without
the option every answer and the menu keep their bytes. See
[declaredActs](./declaredActs/README.md).

### Where the person's pointer is now

A host can pass one function, `vizAsTools(session, { attention })`, that
answers the rows under the person's pointer now: `{ hover: { table, ids } }`,
or no `hover` (or `hover: null`) when nothing is hovered. `viz.whats_here` then carries
`attention` on every answer, the last key:

```ts
const port = vizAsTools(session, { attention: () => ({ hover: { table: 'films', ids: ['f12', 'f40'] } }) });
(await port.call('viz.whats_here')).attention;
// { hover: { table: 'films', rows: 2, ids: ['f12', 'f40'], more: 0 } }   nothing hovered: { hover: null }
```

- **What it is.** A fact about the moment the answer was made: what is under
  the pointer, as the host reports it. `rows` counts the rows, `ids` lists at
  most 20 of them and `more` counts the rest. When the host names rows hovered
  only in part (`partly`: a row that stands for more than the mark under the
  pointer covers), the part counts them under `partly`; they are rows of
  `rows` all the same. The ids are the host's words, handed on as given.
- **What it is not.** It is not a decision: nothing is selected or filtered by
  it. It says what is pointed at, never why. It may have moved since. It is
  never recorded: no commit, gap row, path event or journal entry.
- **Read at each call, kept nowhere.** The host is asked once for each answer.
  The part is added after the overview reader made its reply, so no base a
  `since` is made from holds it: a delta carries the fresh part every time,
  and `applySurfaceDelta` rebuilds from a held answer that carries one (an
  answer's name leaves the key out). A rebuilt answer holds `attention` only
  when the delta in hand carries one, through the ordinary door and the
  budgeted one alike: the held answer's pointer is from an earlier call and
  is never carried over. `of` does not leave it out and cannot
  name it; `{ of: [] }` answers the envelope and the pointer alone.
- **The bound.** The answer is read as plain data, once, by the owner of tool
  arguments (`toolArguments/`). A getter is never run, and the `get`, `has`
  and `apply` hooks of a Proxy are never asked. Telling a plain property from
  a getter asks a Proxy for its prototype, its keys and its descriptors, a
  bounded number of times; what it answers there is taken as the host's data,
  as any answer of the host's reader is. At
  most `ATTENTION_READ_LIMIT` (10 000) ids are read. Past that nothing is
  counted that was not read: `rows` and `more` say `"at least 10000"` and
  `"at least 9980"`, in words.
- **Three cases leave it out, and the call never fails.** `attention` is then
  `{ unread, note }` with no `hover`: `reader-threw` (the host's function
  threw), `malformed` (the answer is not that shape as plain data with string
  ids) or `unknown-table` (a table the session does not hold). On a port with
  `overviewMaxBytes` a reply never grows past the budget: the part, else the
  short `over-budget` form, else no `attention`.

This is the person's pointer read by the agent; the gesture tool `viz.hover`
is the agent pointing. `whats_here` gains one group of sentences in the menu
(`vizToolDescriptors({ attention: true })` describes the same menu). Without
the option every answer and the menu keep their bytes. See
[attention](./attention/README.md).

### Where the parts of `vizAsTools` live

`vizAsTools.ts` is the facade: it builds one port from the files below and
keeps the routing of a call (in `prepare`; `call` is `prepare`, then `land`). Each file below has one job. Two jobs take two
files each (the input schemas and the fire-time validators) and one takes
three (holding a call to the arguments its tool lists). A check of one
tool's own arguments sits with that tool (`whyTarget.ts`, `lensArgs.ts`,
`proposeChart.ts`), and two checks stay in the routing switch of
`vizAsTools.ts` (for `declare_analysis` and for `compare`). The checks of
`dispatch`, `declare_analysis`, `why` and `compare` run at `prepare`; those of
`paths` and `propose_chart` run inside their route, at the land. So a change to
argument checking can touch more than one file: read the table first.

One check comes before any of those: a tool takes only the arguments its
menu entry lists (`toolArguments/`). A call with any other argument is
refused whole, and what a tool is handed is a new plain object. Four routes
of this port had a check of their own before this one existed and keep it,
with its own words: the budgeted `whats_here`, an acts page, a path-event
page and `selection_changes`. `toolArguments/README.md` has the table. The
budgeted `whats_here` and a path-event page read the grant before they judge
the arguments: a caller with no grant gets the bare code, and a caller whose
grant stands is told why in `detail`, except where `overviewBudget/README.md`
("A refusal says why") says the refusal stays bare. `fork`, `bookmark` and
`declare_analysis` hand `dispatch` their own verb and their listed arguments,
each read by name (`toolCall/ownVerb.ts`).

| Job | File | Top-level declarations |
|---|---|---|
| Tool descriptions | `toolMenu/descriptions.ts` | `WHATS_HERE_DESCRIPTION`, `DISPATCH_DESCRIPTION`, `DECLARE_ANALYSIS_DESCRIPTION`, `WHY_DESCRIPTION`, `FORK_DESCRIPTION`, `BOOKMARK_DESCRIPTION`, `PATHS_DESCRIPTION`, `COMPARE_DESCRIPTION`, `PROPOSE_CHART_DESCRIPTION` |
| Input schemas | `toolMenu/schemas.ts` | `OPTIONAL_INTENT`, `DECLARE_ANALYSIS_SCHEMA`, `WHY_SCHEMA`, `FORK_SCHEMA`, `BOOKMARK_SCHEMA`, `PATHS_SCHEMA`, `COMPARE_SCHEMA`, `PROPOSE_CHART_SCHEMA`, `WHATS_HERE_SCHEMA` |
| Input schemas | `toolMenu/dispatchSchema.ts` | `dispatchSchema` |
| Catalogue and names | `toolMenu/catalog.ts` | `baseDescriptors`, `historyDescriptors`, `VizDescriptorOptions`, `descriptorSet`, `catalog`, `vizToolDescriptors`, `vizToolNames` |
| Fire-time validators | `toolCall/shapes.ts` | `filterRangeIssue`, `walkPayloadError`, `isScalarValue`, `cellValuesIssue`, `isValidCellFields` |
| Fire-time validators | `toolCall/action.ts` | `FILTER_RANGE_RULE`, `CELL_VALUES_RULE`, `actionBuilder`, holding `causeFor` and `buildAction`; a refused range or cell side says its fault, then the rule |
| Listed arguments only | `toolArguments/admit.ts` | `Refused`, `Admitted`, `walked`, `admit` |
| Listed arguments only | `toolArguments/refusal.ts` | `refusalSentence` |
| Listed arguments only | `toolArguments/admission.ts` | `ArgumentAdmission`, `argumentAdmission` |
| A list of row ids, read as data | `toolArguments/strings.ts` | `StringsRefused`, `AdmittedStrings`, `admitIds` |
| What `fork`, `bookmark` and `declare_analysis` hand to `dispatch` | `toolCall/ownVerb.ts` | `forkArguments`, `bookmarkArguments`, `analyzeArguments`, `AnalyzeDeclaration`, `analyzeDeclaration` |
| The `why` target | `toolCall/whyTarget.ts` | `coerceWhyTarget` |
| The `whats_here` arguments | `toolCall/lensArgs.ts` | `LensArgs`, `PART_LIST`, `readLensArgs` |
| Result projection | `toolCall/project.ts` | `dispatchProjector`, holding `projectDispatch` and `projectAnalysis` |
| The `propose_chart` route | `toolCall/proposeChart.ts` | `proposeChartCall`, holding `callProposeChart` |
| Public result types | `toolCall/results.ts` | `VizDispatchOk`, `VizDispatchRefusal`, `VizDispatchResult`, `VizAnalysisResult`, `VizServedAnalysisResult`, `VizServedDispatchResult`, `VizProposeChartResult` |
| Prepare, then land; a person's yes or no on a held call | `prepared.ts` | `refusedCall`, `readyCall`, `landPrepared`, `Held`, `heldAt`, `analysisAt` |
| Nobody is asked in vain: the session's word on a call before it is `ready` | `judged.ts` | `landingCall`, `judged`, `AsksOf` |
| What prepare read, held | `heldCopy.ts` | `heldCopy`: a copy of a call's containers, every one new, read once from their own data, a getter kept and run at most once, frozen on request; never throws |
| The app's meaning table: the checks at registration and the held table | `declaredActs/table.ts` | `ViewMeaning`, `DeclaredMeaningOfAct`, `DeclaredActs`, `declaredActs` |
| `declared` on a landed selection | `declaredActs/answer.ts` | `withDeclared` |
| The two menu sentences a table adds | `declaredActs/descriptions.ts` | `WHATS_HERE_MEANINGS_SENTENCE`, `DISPATCH_MEANINGS_SENTENCE`, `withMeaningsDescriptions` |
| Where the person's pointer is now: asking the host and reading its answer | `attention/read.ts` | `ATTENTION_READ_LIMIT`, `ATTENTION_IDS_LISTED`, `ATTENTION_ID_CHARACTERS`, `VizAttentionReader`, `VizAttentionHover`, `VizAttentionUnread`, `VizAttention`, `unread`, `readAttention` |
| `attention` on an answer of `whats_here` | `attention/answer.ts` | `attentionOn` |
| The menu sentences the pointer adds | `attention/description.ts` | `WHATS_HERE_ATTENTION_SENTENCE`, `withAttentionDescription` |
| The `note` tool: its description and schema | `note/menu.ts` | `NOTE_DESCRIPTION`, `NOTE_SCHEMA`, `NOTE_TOOL` |
| The `note` tool: the call, its refusals and the check at land | `note/route.ts` | `VizNoteOptions`, `VizNoteRefusal`, `readNoteOptions`, `noteRoute` |
| The `note` tool: words and refs, read as data | `note/words.ts` | `NOTE_REFS_LIMIT`, `noteWords` |
| The `note` tool: which notes stand and who wrote them | `note/writers.ts` | `noteLane`, `notesAt`, `noteAt`, `heldNotes`, `noteIdUsed`, `freshNoteId` |
| An answer's step markers, as note words and refs | `note/markers.ts` | `StepCommits`, `UnlinkedMarker`, `MarkedNote`, `noteFromMarkers` |
| Identity admission, the budgeted `whats_here`, routing | `vizAsTools.ts` | `vizAsTools`, holding `dispatchAct`, `landDispatch`, `preparedDispatch`, `callWhatsHere`, `budgetedWhatsHere`, `prepareNow` and `admittedThen`; the re-exports |

`toolMenu/README.md`, `toolCall/README.md` and `toolArguments/README.md` say
what each file owns.

A host can enable [chart discovery](./chartKinds/README.md) with `vizAsTools(session, { chartKinds: true })`. Call `viz.chart_kinds` with `{}` for the built-in list or with `{ kind: 'table' }` for one kind’s settings.

A host can enable the [gesture tools](./gestures/README.md) with `vizAsTools(session, { gestures: ['step', 'clear_all', 'rows', 'open', 'hover'] })`, any of the five.

A host can let the agent read [where the person's pointer is now](./attention/README.md) with `vizAsTools(session, { attention })`.

A host can let the agent [write notes](./note/README.md) with `vizAsTools(session, { notes: true })`, or `{ notes: { model: 'model-7' } }` to name the model on each note. `viz.note` writes a finding into the dashboard's notes, citing the commits it rests on. A note changes no chart. `noteFromMarkers` turns an answer with step markers such as `[2]` into the note's words and refs. Who wrote a note is its commit's `cause.requestedBy` and the record's `author`; a note commit's `actorMeta` is the lane's label, not its writer.
