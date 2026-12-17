# Snapshot model

[SessionViewState](state.ts) combines these data types. Most imports disappear when TypeScript emits JavaScript. Empty values and the [saved layout reader](layout.ts) are the runtime exceptions.

The host can supply a default arrangement before any layout is recorded. Once an arrangement exists, read it from the current cursor. The round-trip test in `layout.test.ts` includes chart IDs containing separators.
