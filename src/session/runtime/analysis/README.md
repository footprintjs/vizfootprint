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
run how a replay can make the act again, and the act's commit says what it has to know.
[Handed rows](handedRows.ts) holds what was handed in against the rows of the table: are
they its own, and which of its columns do they have?

Its commit also says [who declared what it ran](ranBy.ts), where that is an agent and its
actor is not, or the other way round: the names that it lands answer for that one.
[Name world](nameWorld.ts) tells the name rule who holds and who declared what, here and now.
The rule is asked about the names that the act takes: a column that its table does not take
is a gap beside the others.

A step brought over from another path runs [what it ran there](carriedStep.ts), and
declares nothing. A call that a person says yes to runs [what they were shown](shown.ts),
or nothing.

Check [provenance](provenance.ts) when a derived field cannot be explained.
A rank result can refer to rows without registering another data table.

Run `npm test -- src/session/runtime/analysis/rank.test.ts` to check rank inputs, authority and result references, and
`npm test -- src/session/runtime/analysis/landing.test.ts` to check what may land and which table an unnamed record is about.
Run `npm test -- src/session/runtime/analysis/namesTaken.test.ts` to check which names the rule is asked about, and
`npm test -- src/session/runtime/analysis/ownNames.test.ts` to check what lands where the engine has other columns than the session last read.
Run `npm test -- src/session/givenRows.session.test.ts` to check handed-in rows for every kind of calculation,
`npm test -- src/session/runtime/analysis/givenRows.test.ts` to check them for code and for a table behind an engine, and
`npm test -- src/session/runtime/analysis/handedRows.test.ts` to check which rows are the table's own.
Run `npm test -- src/session/runtime/navigation/analysisStep.test.ts` to check a step on another path.
