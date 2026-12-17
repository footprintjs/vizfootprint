# Restore a bookmark or selection

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Bookmarks](bookmarks.ts) name positions. [Saved selections](selections.ts)
hold conditions. [References](references.ts) find text linked to either kind.
Use [apply](apply.ts) for an explicit request to apply a selection.

[Rows](rows.ts) can read saved conditions or the state at a specific commit.
For a cited commit, check data at the cited position before identifying marks.

Run `npm test -- src/session/runtime/saved/savedRows.test.ts` to check typed keys, table scope and row placement.
