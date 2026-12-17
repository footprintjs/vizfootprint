# Building a dashboard

Use the [public builders](../buildDashboard.ts) for an inline dashboard or one backed by source adapters. Both paths validate before creating providers. The asynchronous path seals the definition before waiting for carriers.

- [inline.ts](inline.ts) and [sources.ts](sources.ts) own the two startup sequences.
- [engines.ts](engines.ts) chooses an engine. [providers.ts](providers.ts) checks its contract.
- [landing.ts](landing.ts) describes the stores that [refresh.ts](refresh.ts) and [assemble.ts](assemble.ts) share. Refreshes queue per dashboard and update those stores in place.
- [checks.ts](checks.ts) returns frame notes synchronously and loads [lint.ts](lint.ts) on the first request for a provider check.

Run the adjacent builder comparison in `checks.test.ts` and the source suite in `../source.def.test.ts` when changing a store.
