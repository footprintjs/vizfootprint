# Move through history

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Seek](seek.ts) moves the cursor. The [fold](fold.ts) reconstructs state
along its parent chain. [Path operations](paths.ts) handle branching and
archiving. [Undo](undo.ts) builds a plan and [applies it](applyRecipe.ts).

[Compare](compare.ts) reads each tip separately. A missing field at one
tip leaves its count unknown. A verified empty result has a count of zero.

Run `npm test -- src/session/runtime/navigation/compareColumns.test.ts` to check comparisons across different schemas and cursors.
