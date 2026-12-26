# Restore a recorded log

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Restore](restore.ts) checks a log before replaying it into a fresh session.
[Intent](intent.ts) identifies acts that need to run again, and what each of them ran.
[Cut tables](cutTables.ts) says which tables the earlier steps of a path cut, so
that a step over a summary comes back with its log.
[Not made](notMade.ts) holds the names whose act could not be made again. Nothing
stands under them, and an act that reads one of them is not made either. Which columns
a calculation of the library reads, its record says. Code is run, and
[its rows](codeRows.ts) note when it asks for a column that is not here.

[Error budget](errorBudget.ts) processes recorded tests in arrival order.
It reports differences from prior judgments and accounts for tests with
unreadable results. Dropping such a test would give later claims extra budget.

Run `npm test -- src/session/runtime/replay/replayCarriesBudget.test.ts` to check replay under the same and different test policies, and
`npm test -- src/session/runtime/replay/notMade.test.ts` to check what is not here afterwards and everything that reads it.
