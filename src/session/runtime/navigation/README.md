# Move through history

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Seek](seek.ts) moves the cursor. The [fold](fold.ts) reconstructs state
along its parent chain. [Path operations](paths.ts) handle branching and
archiving. [Undo](undo.ts) builds a plan and [applies it](applyRecipe.ts).

[Adopt](adopt.ts) carries the steps of another path over, one after the other. With
a person's yes it stops at the first one that does not land: [yes ends](yesEnds.ts).
[Shown path](shownPath.ts) holds which steps those are, for a call that waits for the yes.
[Left behind](leftBehind.ts) holds the ones that would give another answer here, as no
log carries their rows, and the later steps that read what those landed or whose rows
a pick on it had chosen. [Walk again](walkAgain.ts) judges a walk before it is asked
again here, by an adopt, a bring-over or an undo.

[Compare](compare.ts) reads each tip separately. A missing field at one
tip leaves its count unknown. A verified empty result has a count of zero.

Run `npm test -- src/session/runtime/navigation/compareColumns.test.ts` to check comparisons across different schemas and cursors, and
`npm test -- src/session/runtime/navigation/leftBehind.test.ts src/session/runtime/navigation/walkAgain.test.ts` to check what stays behind when a path is adopted. Run `npm test -- src/agent/heldPath.test.ts` to check what a yes covers.
