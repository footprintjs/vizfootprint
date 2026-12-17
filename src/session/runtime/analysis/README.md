# Run a declared analysis

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Declaration](declare.ts) checks [authority](authority.ts) and the registered
analysis. [Inputs](rows.ts) determine which rows may contribute. [Execution](perform.ts)
passes those rows to the analysis and [records](record.ts) its result.

Check [provenance](provenance.ts) when a derived field cannot be explained.
A rank result can refer to rows without registering another data table.

Run `npm test -- src/session/runtime/analysis/rank.test.ts` to check rank inputs, authority and result references.
