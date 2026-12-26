# Run a declared analysis

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[What the call said](asCalled.ts) is read once, before anything else: the app may use
its options and its cause for the next call while the act runs. The rows it hands in stay
its own, and [an act that waits for the engine](heldRows.ts) holds a copy where it can.
[Declaration](declare.ts) checks [authority](authority.ts) and the registered
analysis. [Inputs](rows.ts) determine which rows may contribute. [Execution](perform.ts)
passes those rows to the analysis and [records](record.ts) its result. Before the
record, [landing](landing.ts) asks whether anything the analysis computed may land,
of the judges that [columns](columns.ts) and [tables](tables.ts) ask again when they
write: an act that can leave nothing behind is refused, and no step stands for it.

No log carries the rows that an app hands in. [Given rows](givenRows.ts) asks after the
run whether the table gives the same answer, and the act's commit says so where it does
not.

A step brought over from another path runs [what it ran there](carriedStep.ts), and
declares nothing.

Check [provenance](provenance.ts) when a derived field cannot be explained.
A rank result can refer to rows without registering another data table.

Run `npm test -- src/session/runtime/analysis/rank.test.ts` to check rank inputs, authority and result references, and
`npm test -- src/session/runtime/analysis/landing.test.ts` to check what may land and which table an unnamed record is about.
Run `npm test -- src/session/givenRows.session.test.ts` to check handed-in rows for every kind of calculation, and
`npm test -- src/session/runtime/analysis/givenRows.test.ts` to check them for code and for a table behind an engine.
Run `npm test -- src/session/runtime/navigation/analysisStep.test.ts` to check a step on another path.
