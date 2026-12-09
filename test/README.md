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
build. `declaration-runs.twins.mjs` performs the acts a host that uses no
agent declaration performs (runs of the definition's, the host's and a
person's declarations, by an agent, a person and the system), and
`declaration-runs.before.json` is what the build before the name rule
(`src/session/declarationOwnership.ts`) answered for them: the answers, the
commits, the tables and the rows. The current build must answer the same.
