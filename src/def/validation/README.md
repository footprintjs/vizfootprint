# Validation order

[dashboard.ts](dashboard.ts) collects all problems in declaration order. It hands the same default table to [links](links.ts) and [encodings](encodings.ts). [Data checks](data.ts) share one set of absence fields across tables. [Levels](levels.ts) are judged beside the table's key. [Actors](actors.ts) validate view identities and capabilities before any links use them. [Policy](policy.ts) checks the remaining settings last.

Parsing leaves host locators writable. Building may seal locators only after every phase succeeds. `dashboard.test.ts` checks that a partial definition reports errors from multiple phases.

## Collect issues without executing declarations

`validateDashboardDef` returns the problems together. It should never call a supplied function or interpret a string while inspecting the definition. Validate a raw `AnalysisDef` through the same `validateAnalysisDef` used for a standalone analysis. A previously constructed `AnalysisModule` has already passed its constructor checks and needs a shape check here.

Run `../validate.coverage.test.ts` for invalid declarations.
