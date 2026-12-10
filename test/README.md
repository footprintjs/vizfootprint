# Consumer integrations

These tests exercise foreign host packages without importing them anywhere in
the library's `src` tree. Vitest runs them in the ordinary root suite. The
separate no-emit configuration preserves their type checks after the original
library type check; it does not change the library's build root or exclusions.

`loop-table/` is a test of the same kind over the library's own UI package. It
needs `src/` and `ui/src` in one run, so it belongs to neither package. It has
a no-emit configuration of its own (`loop-table/tsconfig.json`, run by
`npm run typecheck`) because it needs JSX and the DOM types. See
`loop-table/README.md`.

`declaration-runs.test.mjs` is a differential test over the library's own
build. `declaration-runs.twins.mjs` performs acts in which no act has an agent
actor — one actor's acts one after another, seeded interleavings of a
person's, the system's and the host's acts (declaring runs, plain runs,
`registerAnalysis`, refused runs, runs on a chosen table or with handed rows),
in which every provider call waits for a seeded scheduler so acts overlap and
settle in either order, and four named overlapping cases — plus an agent's
runs of declarations no agent made, as declared.
`declaration-runs.before.json` is what the build before the name rule
(`src/session/names/`) answered for them: the answers, the commits, the
tables, the rows and the registered analyses. The current build must answer
the same. To record it again, build the commit before the rule and run the
twins' `runDeclarationRuns` with that build's `buildDashboard` and
`memoryProvider`. It was re-recorded for two deliberate changes since, each
named in the test's header: per-row values land by row key, and an act is
bound to the position it read (of overlapping acts, the first to commit lands
and the others are refused as moved).
