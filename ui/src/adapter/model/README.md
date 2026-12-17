# Snapshot model

[SessionViewState](state.ts) combines these data types. Most imports disappear when TypeScript emits JavaScript. Empty values and the [saved layout reader](layout.ts) are the runtime exceptions.

The host can supply a default arrangement before any layout is recorded. Once an arrangement exists, read it from the current cursor. The round-trip test in `layout.test.ts` includes chart IDs containing separators.

## Normalizing two sources

A local `SessionLike` and a polled state endpoint both supply the same `SessionViewState`. Derive flags and normalize each raw record before it reaches a component. React hooks, other stores and plain render loops can consume that same snapshot.

Use the core library's public types for raw facts. Keep the view's own types at the output boundary so changes in raw session or log structures stay local to the adapter.
