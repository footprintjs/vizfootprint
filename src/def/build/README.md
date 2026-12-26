# Building a dashboard

Use the [public builders](../buildDashboard.ts) for an inline dashboard or one backed by source adapters. Both paths validate before creating providers. The asynchronous path seals the definition before waiting for carriers.

- [inline.ts](inline.ts) and [sources.ts](sources.ts) own the two startup sequences.
- [hostOptions.ts](hostOptions.ts) judges what the page brings beside the definition, for both.
- [engines.ts](engines.ts) chooses an engine. [providers.ts](providers.ts) checks its contract.
- [landing.ts](landing.ts) describes the stores that [refresh.ts](refresh.ts) and [assemble.ts](assemble.ts) share. Refreshes queue per dashboard and update those stores in place.
- [checks.ts](checks.ts) returns frame notes synchronously and loads [lint.ts](lint.ts) on the first request for a provider check.

Run the adjacent builder comparison in `checks.test.ts` and the source suite in `../source.def.test.ts` when changing a store.

## What a build commits to

`buildDashboard(def)` validates the definition, resolves the data provider for each table and prepares the declared analyses. `createSession()` then connects the layers through one interaction session. An inline build needs no model key.

`data[table].engine` can request memory, optional DuckDB WASM or the server interface. The server stub returns a typed refusal. `auto` uses `chooseEngine` to select among available engines. A host-supplied provider replaces the declared route and the audit records that choice. Preserve the same typed clauses and replay semantics regardless of engine.

A synchronous build defers a WASM table's load to its first read. Use `buildDashboardAsync` when that load should finish before the dashboard is returned.
