# Data contracts

Read columns for metadata and clauses for the selection language. The query module defines evaluation and find requests. A provider reports its capabilities and can refuse unsupported operations.

[clauses](clauses.ts) · [columns](columns.ts) · [provider](provider.ts) · [query](query.ts)

## Clause identity across engines

A commit keeps its selection meaning when the host changes between memory, WASM and server execution, including automatic placement. `PredicateClause` and `CauseClauseSpec` share the five kinds used by the log.

- `point` and `interval` refer to one field.
- `match` tests membership in a set. `exclude` negates membership. Mosaic's text search has different semantics.
- `cell` and `neighbourhood` carry the two column names in `fields`. Their `field` contains a display label. Use `clauseFields` when resolving the columns.

A provider declares its capabilities. Unsupported operations return a typed `DataProviderRejection` with `ok: false` and a reason so callers can distinguish refusal from an empty answer. `replaceRows` returns the shared `RefreshDelta` contract.

Run `../engineInvariant.test.ts` after a provider or clause change.
