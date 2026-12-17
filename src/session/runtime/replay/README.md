# Restore a recorded log

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Restore](restore.ts) checks a log before replaying it into a fresh session.
[Intent](intent.ts) identifies acts that need to run again.

[Error budget](errorBudget.ts) processes recorded tests in arrival order.
It reports differences from prior judgments and accounts for tests with
unreadable results. Dropping such a test would give later claims extra budget.

Run `npm test -- src/session/runtime/replay/replayCarriesBudget.test.ts` to check replay under the same and different test policies.
