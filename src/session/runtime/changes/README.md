# Guard and publish an action

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Guards](guards.ts) check that the position and offer are still current.
[Publication](publication.ts) keeps a commit and its changes in a single
scope. Inspect [clear](clear.ts) for selection removal.

[Refusals](refusal.ts) can suggest a nearby view or column. A suggestion
belongs in the response. It never changes the request or a stored gap.

Run `npm test -- src/session/runtime/changes/nearestRefusal.test.ts` to check misspelled view, layer and column names.
