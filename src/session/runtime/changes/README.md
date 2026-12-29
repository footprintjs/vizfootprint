# Guard and publish an action

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Guards](guards.ts) check that the position and offer are still current.
[Publication](publication.ts) keeps a commit and its changes in a single
scope. Inspect [clear](clear.ts) for selection removal.

[Refusals](refusal.ts) can suggest a nearby view or column. A suggestion
belongs in the response. It never changes the request or a stored gap.

Run `npm test -- src/session/runtime/changes/nearestRefusal.test.ts` to check misspelled view, layer and column names.

## Would it be refused now?

[refusalNow](refusalNow.ts) answers that before a person is asked for a yes. There is one rule book: the act goes through its own door, on a copy of the session that stops it where it would land. The agent port asks it at `prepare` ([judged](../../../agent/judged.ts)).

A door says where its judging ends: it calls `publication.judged()` once, after its last check that needs no row and before anything that it reads or writes to land. A new door does the same. Without that call the act stops at its commit, so nothing lands either way, but its rows are read for nothing. A calculation knows its landing place only after its run, so there a session that only judges (`publication.onlyJudges`) asks its record ([nowhereToLand](../analysis/landing.ts)).

| The answer | What is left behind |
|---|---|
| it would land, it has nothing to land, or it throws | nothing |
| the session's functions are not all the library's: a page put one of its own there, forbids one, wrapped the session, or put a Proxy before it | nothing: it is not judged |
| it would be refused, even with a yes | the refusal, as a land leaves it: one gap, one `refused` act |

Run `npm test -- src/session/runtime/changes/refusalNow.test.ts src/agent/judged.test.ts`. The second one makes many calls of every kind, good and wrong. It prepares each on one session, calls it on a twin, and compares the two.

## Watch a live session

A native session offers `onSessionChange(listener)`. The callback carries no rows, facts or authorization. Read the current session again when notified. Keep the returned function and call it to unsubscribe.

The [change signal](../../../def/changeSignal.ts) batches synchronous edits into one microtask so readers see the completed operation. Commits, history moves and gaps belong to one session. Bookmarks, saved selections and the data journal belong to the dashboard and can change from another session. Replay publishes its final position together. A notification does not create a step or prove that an action succeeded.

The returned function stays callable to unsubscribe. If its optional `ready()` returns false, replay is rebuilding an earlier step. Skip that read and let the next notification request a fresh one. Replay releases this guard even if rebuilding fails. Mounting a view also notifies the session, without adding a step.

See [subscription tests](subscription.test.ts) for isolation, replay and shared stores. The [session view adapter](../../../../ui/src/adapter/session/README.md) handles this subscription for a mounted dashboard.
