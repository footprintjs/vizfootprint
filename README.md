# vizfootprint — Beta (experimental)

**Beta — source checkout only; not published on npm.** APIs and integrations remain experimental; X1'/X2 spikes are still in progress. The package retains `private: true`, which prevents npm publication. Use the checkout's build and compatibility instructions below.

## Routing with a consumer-owned rule

Routing requires a port: Viz names the candidates and validates their evidence;
the consumer supplies the scorer, policy and decision. Chart-only consumers do
not need an agent package. A host that uses AgentFootprint can keep its rule in
one place with this adapter (application/test code, not a library entry):

```ts
import { DEFAULT_ROUTING_POLICY, decideTier2, keywordScorer } from 'agentfootprint/skill-graph';
import { routeIntent, type RoutePort } from './src/links/route.js';

const scorer = keywordScorer();
const routing: RoutePort = {
  policy: DEFAULT_ROUTING_POLICY,
  scorer: { name: scorer.name, score: (phrase, candidates, signal) => scorer.score(
    { message: phrase }, candidates.map(({ id, text, examples }) => ({ id, intent: text, examples })), signal) },
  decide: (scores, current, policy) => decideTier2(scores, current, policy, scorer),
};
const answer = await routeIntent(phrase, nodes, routing, { incumbent });
```

Passing the same scorer to the decision preserves its declared floor and
categorical behavior. Viz provides no fallback scorer or routing thresholds.
Unknown/omitted/duplicate candidate IDs and non-number scores are refused;
NaN and infinities remain raw numeric evidence for the supplied rule. Callback
failure or malformed decision evidence produces the existing empty unmatched
answer. Missing required port configuration throws an error naming the input.
Callback inputs and returned evidence are copied at their ownership boundaries.
Both callbacks may deliver asynchronously, with no polling or retry. A decision's
callable `then` is observed once as its async protocol; ordinary decisions are
copied immediately. Score arrays are also copied immediately without reading an
extra `then` property. Both async callbacks are copied inside their actual delivery
observer, before producer code resumes; native Promise resolution alone does not
freeze a producer's value. Rejections become the same unmatched answer without
an unhandled error.
The optional abort signal is forwarded; Viz does not pretend an uncooperative
scorer completed merely because it was cancelled.

## Importing it

The library is `private` and always will be, but it is importable by name.
`npm run build` emits `dist/`, and seventeen doors are declared in `package.json`'s
`exports` map — `vizfootprint` (the L5 entry) plus `/agent`, `/def`, `/session`,
`/analysis`, `/source`, `/source/file`, `/data`, `/cause`, `/selection`, `/mosaic`,
`/prose`, `/log`, `/branches`, `/renderer`, `/mcp` and `/browser`.

```ts
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { fileSource } from 'vizfootprint/source/file';   // the node carrier, off the browser barrel
```

A relative path into `src/` is not a door and stops resolving the moment it
crosses out of this package. Which symbol belongs on a barrel, which earns a
subpath, and why the two resolutions (`dist/` outside, `src/` in a test run) are
one list twice: [`PACKAGING.md`](PACKAGING.md).

For a browser registrar, use `registerVizFrontendTools` from
`vizfootprint/browser` with an existing port and the current host grant.
It exposes scalar point selections and live path names. The host authorizes
the full projection and rechecks authority at send. See the
[browser registration contract](src/browser/README.md).

Node.js 22 or newer is required. The host supplies the required `footprintjs ^14.0.0`
peer; development uses engine 14.0.0. Viz executes the host's analysis charts, so
one physical engine must own both ends of that boundary. `foottrace ^2.1.0` is a
runtime dependency: Viz owns its recorded-value readers, without copied readers
or re-exported Foottrace names. Agent integration uses published AgentFootprint 15.

### Migration: next major — stable engine 14 and Foottrace 2.1

Engine 11/12/13 and the engine 14 release candidate are no longer accepted. Update
the host's engine and reader together, regenerate its genuine lock, and keep one
physical engine and reader across the application and Viz. The runtime metadata
change is breaking in Viz 1.0.0. All four workspaces remain private.

Required checks use the committed normal dependency graph. They never fetch a
sibling's source-run artifact or ask whether a newer sibling release exists.
The migration updates only its required packages and preserves main's locked
development tools; tool upgrades belong in separate changes.
Only the normal installed-identity controls remain on this path. The retired RC
route and its fixtures are preserved, unmerged, on `archive/rc-native-input` at
`75d7e9828b156a6aab4aa2e0e3fec5c607526ba8`. Both original coverage gates remain at 100%.

The development comparator is published ContextFootprint 0.1.1, installed normally
from the committed lock. No sibling archive is stored in this repository. The
packed comparison example still runs offline against that actual installed
comparator, and the dependency-free profile bundle keeps its existing checks.
Studio uses the published `footprint-storydeck ^0.14.1` alias with its engine 14
peer; its optional integration remains outside the UI library's dependency wall.

Viz is not published on npm. The hosted source run builds and retains the actual
`npm pack` snapshot, its SHA256, and exact source/run provenance for app use. A
packed build is not a claim that an application has adopted or tested it. See
[CHANGELOG.md](CHANGELOG.md) for the migration and corrections to the old notes.

## Data analysis without a dashboard

`profileData` and `profileGroups`, exported from `vizfootprint/data`, calculate
descriptive statistics over a selected snapshot. Grouped profiling partitions
that selection by declared fields, preserves missing-key coverage, and returns
a replayable filter for each group's contributing records. Both operations use
one shared streaming scanner with explicit field meaning, units and resource
limits, and run in Node.js or a browser Worker.

Structural organization (records into relations or an evidence graph), data
analysis and UI rendering have separate responsibilities. See the
[profiling guide](src/data/profile/README.md),
[grouped profiling guide](src/data/profile/groups.README.md), and public API
examples for [profiling](examples/profile-data.mjs) and
[grouped profiling](examples/group-profile-data.mjs). From the source checkout,
run `npm run check:profile-package` to verify the packed import and standalone
dependency boundary; this development check requires the checkout's dev dependencies.

Progressive semantic discovery uses `listProfileOperations`,
`describeProfileOperation` and `summarizeProfileResult`. One set of definitions
produces tool descriptions and UI explanations; bounded result summaries retain
scope, units, methods, coverage and saved references. See the
[semantic context guide](src/data/profile/semantics.README.md). Agent hosts can
serve these through their existing skill state and context ledger.

The optional [semantic evaluation harness](scripts/profile-semantics-eval/README.md)
checks this path through a real SkillGraph and recorded model requests. See the
[first controlled Haiku result](docs/PROFILE_SEMANTICS_EVALUATION_2026-09-13.md)
for measured outcomes, experiment corrections and limits.

`rankData` ranks a declared numeric observation over a bounded selected snapshot,
with exact source keys, units and missing-value counts. The native `rank`
analysis uses the same operation through the existing session commit lifecycle.
See [ranking existing observations](src/data/rank/README.md).

## The foottrail core

Underneath the branching paths below sits a small, standalone pattern:
`src/cause/` (who requested a change vs. who computed it), `src/log/` (a
frozen, append-only, parent-linked commit log — never edited, only grown),
and `src/branches/` (named refs beside that log, proven import-pure by a
structural test). footprintjs records a run of a pre-drawn plan, so its log
is a straight line; this records an exploration with no pre-drawn plan, so
its log is a tree — a branching record of everywhere you went, not just
where you ended up. Its future package name is **foottrail**. Read
[`docs/foottrail.md`](docs/foottrail.md) for the full pattern, what it
deliberately leaves out, and the rule for when it becomes its own package.

## The interaction grammar — four planes, one shape

Everything a person or an agent does to a dashboard is declared as data on the def, judged by one validator behind three doors (build throws, dispatch refuses with a sentence, lint lists), and landed as a commit with a cause. Four planes share that shape: the **data** plane (`src/links`: what one view's selection does to another, and one chart following another's bindings), the **encoding** plane (`src/encoding`: which column may sit on which channel), the **prose** plane (`src/prose`: a view's words with an author, a level of claim and a basis), and the arrangement plane (the layout acts). Each folder has a small README with an example.

## Named paths over your analysis history

Every interaction lands as a commit in an append-only log, so your analysis
history is already a tree: go back and try something else, and a new lane
starts — nothing is ever rewritten or lost.

The `branches` layer gives those lanes names, git-style:

- Work normally and you stay on `main`. Travel back and act, and the new lane
  names itself from your stated intent — say "premium focus" and you get a
  path called `premium-focus`.
- `paths()` lists every path; `switchPath('main')` jumps back to one by name;
  `renamePath` and `newPathAt` manage them. Every piece of bookkeeping is
  journaled, so even branch management is auditable.
- `compare('main', 'premium-focus')` tells you exactly how two paths differ:
  which selections, visual encodings, and analyses changed or exist on only
  one side — with real row counts for each side.
- `bringOver(commitId)` copies one step from another path onto yours;
  `undo(commitId)` reverts one step by restoring what its parent had. Both
  land as ordinary commits whose cause records the story (`replayedFrom` /
  `revertOf`, plus any conflicts) — nothing hidden, and a test that already
  spent alpha is never silently refunded.
- Logs from before naming existed? `deriveBranches(records)` names every lane
  deterministically — the same log always gets the same names.

## Tidying up without erasing anything

Exploring makes dead ends. You can put them away — the record never shrinks:

- `archivePath('premium-focus')` hides a path from the listing while keeping its
  name, its last step, and every commit on it. `restorePath` is the exact
  inverse. An archived path is *frozen*: it can't be switched to, renamed, or
  extended (each says "restore it first"), your only path can't be archived, and
  the path you are standing on detaches HEAD when you hide it — so the next thing
  you do starts a fresh named path instead of quietly re-opening what you put away.
- `discardFromHere()` drops everything after where you are on your own path —
  and keeps the abandoned part as an archived path you can restore. One
  transaction in the branch journal, zero deletions: the old last step still
  folds to exactly the same state.
- `adoptPath('premium-focus')` replays another path's steps onto yours since the
  common ancestor, in order, each as an ordinary commit that records what it
  replayed. Conflicts are noted per step, steps that genuinely cannot be replayed
  are skipped with a reason, and the other path is left untouched.

The rule these all obey, stated in the tools and on screen in the same words:
**hidden, not erased — the statistics remember.** Archiving or rewinding never
refunds alpha, never lowers the test count, and never removes a ledger row —
`compare()` and `why()` still answer about a hidden path, and the online-FDR
ledger reads exactly the same before and after.

Agents get the same power through two fixed tools, `paths` and `compare`, on
the `vizAsTools` port and the MCP server — plus `whats_here` now says which
path you are on and how many paths are archived.

Date-order notes in a stack count occurrences read across its binding layers, not unique table cells. The full basis remains accessible when a small chart uses a compact note; selection consequences are limited to line date intervals. Plain bar, histogram, heat map, box plot and scatter views still omit folded date-order facts.
