# VizFootprint package boundaries

`package.json` lists the public imports of `vizfootprint`. A source file can move without breaking a consumer that imports through those entries.

Use `vizfootprint/dense` for plot preparation and `vizfootprint/ui/session` for the session adapter without React.
Import the React pieces individually through `vizfootprint/ui/theme`, `vizfootprint/ui/primitives`,
`vizfootprint/ui/layout`, `vizfootprint/ui/sheet` and `vizfootprint/ui/time`.
The release includes compiled modules, editor declarations, styles, runnable examples and selected guides.
Use the [package guide](src/library.md) to find the corresponding source and longer guides at the release tag.

Publish only `vizfootprint`. The UI, Studio and Vega-Lite workspaces are private build inputs. The agent demo and website keep their own private installs. See [installation options](README.md#status-and-install) or the [release process](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/scripts/release/README.md).

---

## Law 1 — the doors are a list, and the list is the whole surface

The table lists the core module entries and the manifest. The [package guide](src/library.md) lists all typed imports, including charts, Studio and the Vega-Lite bridge.

| door | what it is |
|---|---|
| `vizfootprint` | the same module as `/agent`. The L5 entry declares itself "the one L5 entry" and re-exports the declare + connect halves, so the root is that barrel rather than a second list that could drift from it |
| `vizfootprint/dashboard-charts` | Propose adding or removing a chart, then recheck the revision before applying a decision. Includes a dedicated CommonJS require target. |
| `vizfootprint/agent` | L5 — `buildDashboard` → `createSession` → `vizAsTools` |
| `vizfootprint/def` | the `DashboardDef` schema, its validator and the typed parse door (`parseDashboardDef`), and `whatFits` beside `fitsFor` (with `policyRecommender` and `proposeCharts` beside both); re-exports the links and encoding planes and the source layer beside the def that declares them, and the one content name (`contentName` for a value, `contentNameOfText`, `contentNameOfBytes`, `contentNameFold`, `canonicalText`, from the leaf `src/name`) beside `inlineVersion` |
| `vizfootprint/session` | the interaction session: dispatch, cursor, branches, folds. `bindNetwork` turns a gesture on a drawn network into one act |
| `vizfootprint/analysis` | what an analysis answers (types), the layouts `layered` and `grid` with the types a layout of your own fills in, and `placesOnMap` for one map of boxes |
| `vizfootprint/calculations` | the twelve ready-made calculations, each to bring along by name (`{ analyses: [formula] }`), with the names that a calculation is made with, for one of your own too. **The one door of the core that needs the optional `footprintjs` peer**, see Law 3 |
| `vizfootprint/source` | the data-source layer: formats, vias, the adapter port, and the inline and http carriers |
| `vizfootprint/source/file` | **the one non-barrel door** — see Law 3 |
| `vizfootprint/live` | Apply bounded keyed updates and validate selections against the committed version. No chart or session dependencies. |
| `vizfootprint/data` | the query port, the clause predicate, the one-pass recorders, CSV, and `describeTable` (what is in a table, before there is a dashboard) |
| `vizfootprint/cause` | `Cause`, `Actor`, and the cause gate |
| `vizfootprint/meaning` | the meaning table: what each kind of act on each view means for the data, in the app's words — `readMeanings`, `meaningWords` and the bounds; free of the session (it takes `ViewActs`, which `ViewInfo` satisfies) |
| `vizfootprint/interaction` | Query visible marks by proximity or region, and read two tables as a network ready to draw (`networkOf`, `networkPicture`), or as one map of its boxes at a time (`treeOf`, `mapAt`, `mapOfPick`), with no rendering dependencies. |
| `vizfootprint/theme` | Read palettes, derive accent colors and create CSS variables for plain JavaScript or D3 without React. |
| `vizfootprint/selection` | the selection PORT, dependency-free: `SelectionPort`, `CauseClause`, `RegisteredSource` + the source registry, `builtinSelection()`, and the chart emission contract (`ChartEmission`, `ActorMeta`) |
| `vizfootprint/mosaic` | the Mosaic ADAPTER: `mosaicSelection()` answers the selection port with a live Mosaic `Selection` — the ONLY importer of the optional `@uwdata/mosaic-core` / `@uwdata/mosaic-sql` peers. The adapter alone; the port's own names come from `/selection` |
| `vizfootprint/prose` | mentions, refs, prose slots |
| `vizfootprint/log` | the TRACE: `CommitRecord`, the append-only log, the parser |
| `vizfootprint/branches` | git-style named branching over the log |
| `vizfootprint/record` | one path of a session as a Foottrace record, made from the definition and the log (`sessionRecord`). Experimental. It brings Foottrace and no engine, see Law 3 |
| `vizfootprint/renderer` | the runtime-free chart-spec shape gate |
| `vizfootprint/browser` | register the two read-only routes on a host-owned Viz port |
| `vizfootprint/mcp` | the MCP server — the ONLY place the optional SDK peer is imported |
| `vizfootprint/package.json` | the convention |

`vizfootprint/mcp` is the one door nothing imports yet. It is open anyway, and
on purpose: it is where the optional `@modelcontextprotocol/sdk` peer lives, and
keeping it a door is what keeps that peer out of every other entry.

`vizfootprint/mosaic` is the same rule for the second pair of optional peers.
`@uwdata/mosaic-core` and `@uwdata/mosaic-sql` were once the package's one
runtime dependency; since the selection port landed they are optional
`peerDependencies` (`>=0.28.0`, `peerDependenciesMeta.optional`), kept in
`devDependencies` so the adapter tests run against the real package. The log
defaults to the engine-free `builtinSelection()`; a host that already runs
Mosaic hands `mosaicSelection()` to the log and gets its clauses on a live
`Selection`. `src/mosaic/mosaicSelection/peers.ts` is the only module under `src/`
that imports either peer — pinned by a test — so no other door loads them.

**`src/detach`, `src/encoding`, `src/fdr`, `src/links` and `src/why` have
barrels and are not doors.** Nothing outside this package imports them (the
encoding and links planes are reachable through `/def`, which re-exports them
beside the def that declares them). They are not closed on principle — they are
closed because Law 2 says a door is opened by an importer, and none has asked.

### Why there is no `/fdr` door

Because FDR is not one surface. It is two halves of two surfaces that already
exist, and the split is a line this library draws everywhere else:

| you are… | the symbol | the door |
|---|---|---|
| DECLARING the correction | `FdrDecl`, `FdrStepper`, `createLordPlusPlus` | `vizfootprint/def` |
| OBSERVING what it produced | `FdrSummary`, `FdrStep` | `vizfootprint/session` |

You choose a stepper when you declare a dashboard, so the builtin ships beside
the declaration that names it and the interface it satisfies. You read the rows
while the session walks, so the row ships beside the summary it rows up to —
`FdrSummary.ledger` is `readonly FdrStep[]`, which is the tell: the two were
already reachable from one place and nameable from two, and a consumer holding
the summary should not have to go somewhere else for its own element type.

A `/fdr` door would cut across that line rather than along it, and would offer
one surface where the library has two. So `src/fdr` stays a barrel: it is the
implementation of a rule, not a surface anybody consumes as a unit. Both
widenings went on barrels that already existed, which is Law 2's first answer
and the one to reach for.

`createAlphaInvesting` and the option/state types are deliberately still
unexported — Law 2 again: no importer has asked.

---

## Law 2 — a symbol earns a BARREL first, a subpath second, and a door last

When a consumer needs something it cannot reach, there are three answers, and
they are ordered. Take the first one that is honest:

**1. Widen the barrel it already belongs to.** This is almost always the answer,
and it was the answer for six of the seven deep paths that existed the day this
file was written. `parseCSVTyped`, `matchesClause`, `PredicateClause`,
`SeriesPoint`, `SeriesGrain`, `MAGNITUDE_CHANNELS`, `familyOf`,
`BOOKMARK_VIEW_PREFIX`, `PROSE_VIEW_PREFIX` — every one of them was ALREADY on
its folder's barrel. The importers were not reaching past a closed door; they
were walking around an open one, because a relative path made both look the
same. Nothing was widened. The importers were pointed at the doors that were
already there.

**2. Give it its own subpath — only when the barrel must not carry it.** There
is exactly one such symbol today and its reason is a real one; see Law 3.

**3. Change the importer.** When the thing is not public at all. `src/session/dashboard.fixture.ts`
says in its own header that it is not shipped, and it is excluded from the
build. Two ui tests use it, and they still reach it by relative path — which is
correct, and is not an exception to anything: **a test is not a package
consumer.** It runs inside the checkout, against source, and an exports map does
not govern it. Production code in ui reaches nothing this way, and that is the
line: if a file that ships needs it, it needs a door; if a test needs it, a test
may take the relative path and no door is minted for it.

### The worked example: `MAGNITUDE_CHANNELS`

`ui/src/primitives/compat.ts` imported one `Set` of six strings from
`../../../src/def/types.js` — a leaf module three levels down.

- Answer 3? No: it ships, and the ui needs it.
- Answer 2, a `vizfootprint/def/types` subpath? Tempting, because the leaf is
  tiny and `/def` is a 69-export barrel that re-exports the links plane, the
  encoding plane and the source layer. But a subpath minted to avoid a big
  barrel is a subpath minted to avoid a bundler problem, and this one does not
  exist: the library declares `sideEffects: false`, the doors are ESM, and the
  demo's production build shakes the whole graph out. Measured, not assumed —
  `linksToMermaid`, `BUILTIN_COERCERS`, `wasmProvider` and
  `PLACEHOLDER_ENGINE_THRESHOLDS` all appear **zero** times in the built page,
  and the one wanted symbol appears once.
- Answer 1 it is. `MAGNITUDE_CHANNELS` was already exported from
  `src/def/index.ts`. The import became `from 'vizfootprint/def'` and nothing in
  the library changed at all.

That is the shape of nearly every one of these: **the door was already open, and
the deep path was the thing to delete.**

---

## Law 3 — `source/file` is the exception, and it is about NODE, not about size

`fileSource` is not on `src/source/index.ts`, and the barrel says why in its own
header: the file carrier imports `node:fs/promises`, so carrying it would drag
node into every browser build that touches a data source.

The header used to name the http carrier beside it, and that reading cost the
library a door: `httpSource` imports no runtime and reads the global `fetch` at
CALL time, so its presence changes nothing about what the barrel costs — and it
sat unreachable, written and tested and compiled, until a consumer needed it and
had to write its own copy. It is on the barrel now. The lesson is the law below,
read strictly: the test is COST, not category.

That is the only reason good enough to mint a subpath. `src/source/file.ts` is
the ONE file in the whole library that imports a node builtin (`node:fs/promises`,
`node:url`). Widening the barrel to carry `fileSource` would drag `node:fs` into
every browser build that touches a data source — a real breakage, not a size
preference. So the barrel stays browser-clean and the node carrier gets
`vizfootprint/source/file`.

The rule generalizes: **a subpath is for a symbol whose PRESENCE on the barrel
would change what the barrel costs to load.** Not for a symbol that feels
internal, not for one that feels heavy — for one that pulls a runtime, a peer,
or a dependency the barrel promises not to need. `vizfootprint/mcp` is the same
rule at folder scale (the optional MCP SDK), and so is `vizfootprint/mosaic`
(the optional Mosaic peers). `vizfootprint/record` is too: it needs Foottrace as
soon as it loads, and a page that only opens a session loads Foottrace
[with its first calculation](src/analysis/engine/README.md) and not before.
`vizfootprint/calculations` is there so that a page which calculates nothing asks
for nothing: only this door knows how a calculation is made and run, so only this
door of the core imports the optional `footprintjs` peer. An app without it opens every
other one, except `vizfootprint/studio/make`, which brings all twelve calculations.

### The optional peer that needs no subpath at all

`@duckdb/duckdb-wasm` (`>=1.29.0 || >=1.33.1-dev`, `peerDependenciesMeta.optional`) is the
in-browser SQL engine behind `engine: 'wasm'`. It is on `vizfootprint/data`,
the ordinary barrel — and that is safe for one reason only: **it is named in
exactly one module, inside a function, as a dynamic `import()`.**
`src/data/duckdbConnection.ts` holds that line, pinned by a test; nothing else
under `src/` may name the package. So a consumer who never declares a wasm
table never loads a byte of it, and one who does pays for the bundle on the
first read that needs an answer — not at import, and not at build.

That is why this peer got a rule instead of a door: a subpath would buy nothing
a dynamic import has not already bought. The mosaic and MCP peers are static
imports in their modules, so their COST is the module — hence a folder and a
door for each.

What a bundler needs from you: **leave the dynamic import dynamic.** Mark
`@duckdb/duckdb-wasm` external (Vite: `build.rollupOptions.external`; esbuild:
`--external:@duckdb/duckdb-wasm`) if you do not want it in your graph at all,
or install it and let the bundler emit it as its own chunk — which is what a
dynamic `import()` already asks for. Two things break the law: an `optimizeDeps`
entry or a manual chunk that pulls it into the entry graph (the bundle is then
downloaded by every visitor, including the ones with no wasm table), and any
transform that rewrites dynamic imports to static ones (`target: 'es5'` with
some toolchains) — that turns "never loaded" into "always loaded" without a
warning. The library's own bench had to stub `@uwdata/mosaic-core` for exactly
this class of reason, which is the measured version of this paragraph.

#### Why the range has a second clause, and why it is not simplified away

The range reads `>=1.29.0 || >=1.33.1-dev`, and the second clause is not
redundant. Semver's prerelease rule is that a version with a prerelease tag
(`1.33.1-dev45.0`) satisfies a range only if that range mentions a prerelease
*of the same [major, minor, patch] tuple* — so `>=1.29.0` alone REJECTS
upstream's own `latest`, which is a `-dev` build (`1.33.1-dev45.0` is what this
repo resolves, and what `@uwdata/mosaic-core` pins EXACTLY as its dependency).
A consumer installing the current package would meet an `invalid` peer warning
for having the only version there is. The second clause admits the `-dev` line
without loosening the floor: `>=1.29.0` still names the oldest stable this
engine is written against.

It is also why the package sits in `devDependencies` at that exact version
(`1.33.1-dev45.0`, no range): the gate REQUIRES it — `engineInvariant.test.ts`
opens a real DuckDB in node and `bench/step0-wasm` measures against it — while
the package itself only ever *optionally* depends on it. Before that entry the
tree got its copy transitively, through mosaic's exact pin, which meant the
suite's own requirement was invisible and one `npm install` away from vanishing.

---

## Law 4 — a deep import that works today stops working the moment there is an exports map

This is the part to read twice, because it is the one that will bite.

Before the `exports` map existed, `import { fileSource } from 'vizfootprint/source/file.js'`
would have resolved — Node's old rule was "any file under the package
directory". An `exports` map replaces that rule entirely. Every path not in the
map is now `ERR_PACKAGE_PATH_NOT_EXPORTED`, and the failure is at resolution,
not at type-check: a deep import can pass `tsc` under some settings and still
throw at runtime.

Two consequences worth stating plainly:

- **`exports` defines public imports.** The `files` list includes private
  chunks and declarations needed by those imports. Only selected Markdown
  guides ship from the source folders.
- **A relative path is not governed by any of this** — which is precisely why
  the demos stopped taking one. `demo/`, `demo-agent/`, `bench/` and `spikes/`
  live inside the package, so `../../src/...` resolves for them and the exports
  map never gets a vote. That was read for a while as "nothing asks them to
  change". It is the opposite: a place where the map has no vote is a place
  where **an open door and a closed one look identical**, and the whole finding
  this file was written on is that a relative path makes those two
  indistinguishable. So the demos import the package BY NAME — a package with an
  `exports` map can self-reference. The basic demo does that. The private
  agent demo resolves the same public entries through npm's workspace link. See "The demos walk through the doors" below. The moment code
  moves OUT of this package it stops being able to take the relative path at
  all, and the eleven paths in the demo repo are what that transition looked
  like.

---

## The demos walk through the doors

A strict root `npm ci` builds the chart library without AgentFootprint. For the
mixed dashboard and the complete test suite, run `npm run install:demo-agent`
after that install. This uses a separate private package in `demo-agent/`.
Its engine, reader, context and React packages are links to that exact root
installation. The shared engine must own charts on both sides of an interaction.
The agent and debugger live only in the private install. Neither travels in a
release archive. Use `npm run typecheck:demo-agent` to check both the dashboard
and the real host routing fixture.

`demo/` and `demo-agent/` import `vizfootprint/log`, `vizfootprint/data`,
`vizfootprint/agent` and the rest, exactly as an outside consumer would. Nothing
about them changed except which spelling they use, and that is the point: **they
are the in-repo witness that the doors are the surface.** A symbol that is
reachable only by a deep path now fails to compile in a demo the same way it
fails to resolve in `vizfootprint-demo`, instead of quietly working here and
breaking there.

Three consequences to know:

- **The demos need `npm run build` first**, like every other door-resolver. The
  browser bundles (`demo/build.mjs`, `demo-agent/build.mjs`) run esbuild
  directly, so they resolve doors through the exports map to `dist/` — no vitest
  alias reaches them. Under vitest the same files are aliased back to `src/` by
  `vitest.alias.mjs`, which is the split the "Two resolutions, one list" section
  already describes.
- **A demo may NOT open a door.** If a demo needs something no door serves, that
  is a finding about the public surface, and it goes to whoever owns the surface
  — never resolved by minting a subpath so a demo compiles. Moving the demos
  produced exactly one such finding, and it is worth reading as the worked
  example of this rule: `demo/src/analyst.ts` wanted `FdrStep` and
  `demo/demo.test.ts` wanted `createLordPlusPlus`, and neither was on any
  barrel. The answer was NOT a `/fdr` door — it was Law 2's first answer, twice,
  split by role: `FdrStep` onto `/session` beside `FdrSummary`, and
  `createLordPlusPlus` onto `/def` beside `FdrDecl` and `FdrStepper`. See "Why
  there is no `/fdr` door" under Law 1. **There is no relative import left in
  `demo/` or `demo-agent/`**, which is what makes this section a law rather than
  an aspiration: the next one to appear is a finding, not a habit.
- **A test may still take the relative path** (Law 2, answer 3) — the demo tests
  simply have no reason to any more, so they walk the doors too.

---

## The build

`npm run build` → `tsc -p tsconfig.build.json` → `dist/`, holding the emitted
`.js` beside its `.d.ts`, its `.js.map` and its `.d.ts.map`.

The core remains a plain ESM graph so entries can share modules and keep
`node:fs` confined to the file reader. The UI and Studio workspaces build
bundles and separate declarations. The root install builds core first, then
UI, the Vega-Lite bridge and Studio. Rebuild affected workspaces before
testing a change in the demos.

### Debug a release

Read the installed version with `node -p "require('vizfootprint/package.json').version"`.
Open the matching `v<version>` tag in a separate checkout and run
`npm ci --strict-peer-deps`. Reproduce the issue against that local build with
its matching source and maps. For a Node script, use `node --enable-source-maps`.
The release packer removes implementation comments and extra whitespace in
the core JavaScript, so maps from a local build apply only to its own output.
The release keeps declaration documentation for editor help. It leaves out the
declarations of internal modules that no public entry reaches.

### Two resolutions, one list

An app resolves public imports through the root `exports` map into the
corresponding build directory. A source test needs every import to resolve
to the same source module. Mixing a builder from `dist/` with a fixture from
`src/` would load two registries, two commit counters and incomplete coverage.

`vitest.alias.mjs` derives `DOORS` from the same public declarations as the guides.
`packaging.test.mjs` checks that list against the core exports. For the
workspace entries, the guide generator and test aliases use the same mapping
from each exported declaration to its source file.

---

## Consumers

Consumers install one archive and import only the features they need. Loading
`vizfootprint/session` requires no React. A React app can load a chart on
demand with `import('vizfootprint/ui/bar')`. The [install table](README.md#status-and-install)
covers the optional StoryDeck and Vega-Lite peers.

The UI and Studio builds keep shared VizFootprint imports external. This lets
charts and a desk in the same app use one session registry. Use the
[release checks](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/scripts/release/README.md)
to verify the packed archive in an isolated app. Local workspace links can
conceal missing files and undeclared dependencies.

---

## Adding a door — the checklist

1. **Ask Law 2 first.** Is the symbol already on a barrel? Nine times in ten it
   is, and there is no door to add — only an importer to correct.
2. **If it is not, widen the barrel** unless Law 3 applies (it pulls a runtime,
   a peer, or a dependency the barrel promises not to need).
3. **If Law 3 applies, mint the subpath**, and write the reason into the
   barrel's own header the way `src/source/index.ts` does — the next person
   deciding this will read the barrel, not this file.
4. **Update the public exports.** Edit the owning package’s exports in its manifest, then run
   `npm run exports:sync`. UI and Studio build entries, test aliases and source links
   follow that map. Each declaration needs a single matching .ts or .tsx file.
5. **Document the entry.** Add a task to `scripts/guides/library.mjs` and run
   `npm run docs:generate` and `npm run docs:check`. Add core entries to
   the table above.
6. **Verify a real install.** From an app with the packed release installed,
   check that `import.meta.resolve` points to a built module, then import the
   symbol and run the example.

## Shared assertion dependency

`profileStatisticAssertion` is exported through the existing `vizfootprint/data`
entry. It projects one computed profile statistic into ContextFootprint's
`Assertion` shape; it does not collect data, infer claims or enforce answers.
See `src/data/profile/README.md` and `examples/profile-assertion.mjs`.

ContextFootprint is NOT a dependency of the packed library. `profileStatisticAssertion`
returns the library's own `ProfileAssertion` (`src/data/profile/assertion.types.ts`),
which is structurally ContextFootprint's `Assertion` — the port is our shape, and a
host that uses ContextFootprint hands the record to its comparator untouched. The
package is pinned at published 0.1.1 as a dev-time dependency of this repository
only, for the compile-time pin that both assertion shapes stay assignable and for
the comparison example. Normal `npm ci` supplies the comparator from the committed
lock. The package check copies that actual installed package into its disposable
consumer, including its license and both module builds; it never fetches a live
release or reads a stored sibling archive. Viz's packed runtime does not depend
on the comparator.

The package check runs the observation/comparison example against the actual
packed archive, then bundles and runs it without any installed packages. Ordinary
profile operations do not retain the shared comparator in their browser bundle.
No renderer, Node, agent or optional engine dependency may survive either bundle.
