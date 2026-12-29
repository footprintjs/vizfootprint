# Reference

## Importing it

Import from the public package names. In a source checkout, `npm run build` emits `dist/`.
The [package index](../../src/library.md) maps the public imports to their source and guides.
Start with [chart proposals and history](../../skills/vizfootprint/references/grid.md)
for `vizfootprint/dashboard-charts`, or the [replay example](../../skills/vizfootprint/examples/history.mjs)
for saved notes and chart changes.

```ts
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { fileSource } from 'vizfootprint/source/file';   // the node carrier, off the browser barrel
```

Charts come from `vizfootprint/ui`. Import its stylesheet once and put the charts inside one root,
`<VizTheme>` or an element of yours with `className="vzf"`. A chart outside a root has no colours or
layout. The [UI guide](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/ui/README.md) shows
the smallest example.

A relative path into `src/` is not a door and stops resolving the moment it
crosses out of this package. Which symbol belongs on a barrel, which earns a
subpath, and why the two resolutions (`dist/` outside, `src/` in a test run) are
one list twice: [`PACKAGING.md`](../../PACKAGING.md).

For a browser registrar, use `registerVizFrontendTools` from
`vizfootprint/browser` with an existing port and the current host grant.
It exposes scalar point selections and live path names. The host authorizes
the full projection and rechecks authority at send. See the
[browser registration contract](../../src/browser/README.md).

Use Node.js 22 or newer. A page that shows, filters and links charts needs no engine. A page that calculates installs
`footprintjs` beside VizFootprint, because `vizfootprint/calculations` runs each calculation with it. So does a page with
`vizfootprint/studio/make`.
Viz accepts stable FootPrintJS `^14.0.0 || ^15.0.0 || ^16.0.0 || ^17.0.0` and reads records with
`foottrace ^2.1.0 || ^3.1.0 || ^4.0.0`. Match the reader to the engine’s peer range.
For example, use FootPrintJS 17.0.0 with Foottrace 4.6.3, 16.0.0 with 4.6.2,
15.3.0 with 4.2.0, or 15.0.0 with 3.3.1. Install one copy of each across the chart and host.
With FootPrintJS 16 or 17, use AgentFootprint 22.1.3 or later: 22.1.2 accepts neither.

Studio’s `desk`, `make` and `story` entries require a compatible StoryDeck.
Without FootPrintJS, or with FootPrintJS 16 or 17, use StoryDeck 0.45.0.
With FootPrintJS 15.3.0 and Foottrace 4, use StoryDeck 0.44.0.
StoryDeck 0.43.0 with Foottrace 3 and 0.14.1 with FootPrintJS 14 remain supported.
See the [Studio installation commands](../../studio/README.md).
The development lock selects FootPrintJS 14.11.0 and Foottrace 3.3.1. A root `npm ci` builds core, UI, Studio and the Vega-Lite bridge without AgentFootprint.
Run `npm run build -w vizfootprint-studio` to build Studio.

### Demo setup

To run the dashboard demo and agent tests from a source checkout, install the
private host after building the chart library. Its separate lock selects
AgentFootprint 21.3.0 and shares the root engine and reader.

```sh
npm ci --strict-peer-deps
npm run install:demo-agent
npm run typecheck:demo-agent
npm test
npm run demo:agent
```

A chart application can use another framework. Keep one authorized dashboard
session and give the framework the tool definitions from `vizAsTools(session)`.
Dispatch each call through that same port and return its result to the caller.

The [agent example](../../skills/vizfootprint/README.md) uses a scripted model with a real dashboard session.

### Engine and recording compatibility

Update the host’s engine and reader together and regenerate its lock. Use `npm ls footprintjs foottrace --all` to check for duplicate versions.

To keep the native Mosaic dependency out of a strict TypeScript app, use [built-in selections](../../src/selection/README.md). See the [Mosaic guide](../../src/mosaic/README.md) for the optional adapter’s type requirements.

## Data analysis without a dashboard

For a single number, [choose a calculation by size](../../src/data/calculation/README.md).
`calculateMeasure` routes to a scoped profile, a local SQL engine or a backend
adapter. `compareMeasures` checks that two observations refer to comparable
peers or periods. [Run the example](../../examples/measure-data.mjs) to compare two
windows with different row counts.

`profileData` and `profileGroups`, exported from `vizfootprint/data`, calculate
descriptive statistics over a selected snapshot. Grouped profiling partitions
that selection by declared fields, preserves missing-key coverage, and returns
a replayable filter for each group's contributing records. Both operations use
one shared streaming scanner with explicit field meaning, units and resource
limits, and run in Node.js or a browser Worker.

Structural organization (records into relations or an evidence graph), data
analysis and UI rendering have separate responsibilities. See the
[profiling guide](../../src/data/profile/README.md),
[grouped profiling guide](../../src/data/profile/groups.README.md), and public API
examples for [profiling](../../examples/profile-data.mjs) and
[grouped profiling](../../examples/group-profile-data.mjs). From the source checkout,
run `npm run check:profile-package` to verify the packed import and standalone
dependency boundary; this development check requires the checkout's dev dependencies.

Progressive semantic discovery uses `listProfileOperations`,
`describeProfileOperation` and `summarizeProfileResult`. One set of definitions
produces tool descriptions and UI explanations; bounded result summaries retain
scope, units, methods, coverage and saved references. See the
[semantic context guide](../../src/data/profile/semantics.README.md). Agent hosts can
serve these through their existing skill state and context ledger.

The optional [semantic evaluation harness](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/scripts/profile-semantics-eval/README.md)
checks this path through a real SkillGraph and recorded model requests. See the
[first controlled Haiku result](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/docs/PROFILE_SEMANTICS_EVALUATION_2026-09-13.md)
for measured outcomes, experiment corrections and limits.

`rankData` ranks a declared numeric observation over a bounded selected snapshot,
with exact source keys, units and missing-value counts. The native `rank`
analysis uses the same operation through the existing session commit lifecycle.
See [ranking existing observations](../../src/data/rank/README.md).

## The trail underneath

Underneath the branching paths below sits a small, standalone pattern:
`src/cause/` (who requested a change vs. who computed it), `src/log/` (a
frozen, append-only, parent-linked commit log — never edited, only grown),
and `src/branches/` (named refs beside that log, proven import-pure by a
structural test). footprintjs records a run of a pre-drawn plan, so its log
is a straight line; this records an exploration with no pre-drawn plan, so
its log is a tree — a branching record of everywhere you went, not just
where you ended up. Read
[`docs/foottrail.md`](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/docs/foottrail.md) for the full pattern and what it
deliberately leaves out.

## The interaction grammar — four planes, one shape

An act on one of four planes is declared as data on the def, judged by one validator behind three doors (build throws, dispatch refuses with a sentence, lint lists), and landed as a commit with a cause. The four planes share that shape: the **data** plane (`src/links`: what one view's selection does to another, and one chart following another's bindings), the **encoding** plane (`src/encoding`: which column may sit on which channel), the **prose** plane (`src/prose`: a view's words with an author, a level of claim and a basis), and the arrangement plane (the layout acts). Each folder has a small README with an example.

A map, a histogram and a year slider can share [one set of interaction rules](../../skills/vizfootprint/references/actions.md).
Hover or focus a bin to preview its records. Select it once to filter a table, highlight a second chart and leave a trend untouched.
Replay restores the confirmed selection.

In React, bind each view with `useViewInteractions` from `vizfootprint/ui`.
The [shared interaction example](https://github.com/footprintjs/vizfootprint/blob/v12.2.0/examples/composition/README.md#shared-interactions) connects `DataTime` to a histogram and detail bars. Its browser check shows which chart descriptions change on each turn.

## Named paths over your analysis history

Every recorded act lands as a commit in an append-only log, so your analysis
history is already a tree: go back and try something else, and a new lane
starts — nothing is ever rewritten or lost.

The `branches` layer gives those lanes names, git-style:

- Work normally and you stay on `main`. Travel back and act, and the new lane
  names itself from your stated intent — say "premium focus" and you get a
  path called `premium-focus`.
- `paths()` lists every path; `switchPath('main')` jumps back to one by name;
  `renamePath` and `newPathAt` manage them. A switch, a rename and a new path
  are each written to a journal in order, without the name of who made it.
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

## Execution costs

Use direct JS for occasional work. Keep a [browser executor](../../src/execution/browser/README.md) for heavy updates when responsiveness matters. In the 100,000-row shuffled case, the median timer delay / total time in milliseconds was **20.7 / 20.5** for direct computation and **5.2 / 27.0** for a reused worker. These are local measurements on `6bf18e5aeeb5`. The repository’s `PERFORMANCE.md` links to the seven runs per mode and explains the limits.

**Pick the level of detail.** For a target count, use `sampling: 'bucket-envelope'`. To retain highs and lows per plot column, choose [`sampling: 'm4-pixel'`](../../ui/src/dense/README.md). This mode derives its own budget. Gaps split lines in both modes. For nearby picks, use the table key as the field. Hosts supplying only a dispatch function must also declare [`idField`](../../src/selection/picking/README.md).
