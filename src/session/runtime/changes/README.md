# Guard and publish an action

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Guards](guards.ts) check that the position and offer are still current.
[Publication](publication.ts) keeps a commit and its changes in a single
scope. Inspect [clear](clear.ts) for selection removal.

[Refusals](refusal.ts) can suggest a nearby view or column. A suggestion
belongs in the response. It never changes the request or a stored gap.

Run `npm test -- src/session/runtime/changes/nearestRefusal.test.ts` to check misspelled view, layer and column names.

## Watch a live session

A native session offers `onSessionChange(listener)`. The callback carries no rows, facts or authorization. Read the current session again when notified. Keep the returned function and call it to unsubscribe.

The [change signal](../../../def/changeSignal.ts) batches synchronous edits into one microtask so readers see the completed operation. Commits, history moves and gaps belong to one session. Bookmarks, saved selections and the data journal belong to the dashboard and can change from another session. Replay publishes its final position together. A notification does not create a step or prove that an action succeeded.

The returned function stays callable to unsubscribe. If its optional `ready()` returns false, replay is rebuilding an earlier step. Skip that read and let the next notification request a fresh one. Replay releases this guard even if rebuilding fails. Mounting a view also notifies the session, without adding a step.

See [subscription tests](subscription.test.ts) for isolation, replay and shared stores. The [session view adapter](../../../../ui/src/adapter/session/README.md) handles this subscription for a mounted dashboard.
