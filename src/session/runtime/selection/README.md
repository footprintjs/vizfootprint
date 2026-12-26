# Commit a selection

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Probe](probe.ts) checks a requested selection and its data.
[Cell](cell.ts) handles field pairs. [Neighbourhood](neighbourhood.ts)
handles graph walks. Use [range](range.ts) for the wording of each endpoint.

For a match, an empty list keeps no rows. A null value clears the
selection. Keep that distinction when recording and replaying an act.

[Take back](takeBack.ts) tells the clear of the pick in force from every other
act. It reads no rows, so the column and the table it names need not be here.

Run `npm test -- src/session/runtime/selection/matchSelect.test.ts src/session/runtime/selection/takeBack.test.ts` to check matches, exclusions and clears.
