# What a reader door hands out

`../reader.ts · openReader` chooses one projection per door, in one place: the ordinary reader (no receiver) gets the ordinary projection; a `native-match`, `native-undo` or `native-link` receiver gets the projection of its format's version. The value-omission receiver has its own (`../valueOmission/projection.ts`).

| File | Its one job |
|---|---|
| `bodies.ts` | the page bodies every door serves (`ready`, `unavailable`, `entry-too-large`, `unsupported-value`) and the 8,192-byte page budget |
| `carry.ts` | carriers: a flat value checked before it is encoded, a cell's two sides, a walk's question and answer, each read from own data properties and built fresh |
| `ordinary.ts` | the ordinary projection: every value it can carry rides (a cell and a walk with `fields`, the record's `correlationId`); one it cannot is named in `omitted`; an act too large alone loses its largest parts, named |
| `versionOne.ts` | the version-1 receiver projection, as released: the same fields, value kinds and reason words as then, and the same refusals. It changes only with the number in `../../formatNames.ts · RECEIVER_FORMATS`. `versionOneHolds` says whether a stored page holds only what version 1 could give, which an upgraded receiver asks of a page that waited from before its cutover |

`versionOne.differential.test.mjs` drains generated histories (a cell, a walk, an analysis, too-large values, a match, labelled commits, moves that name their caller) with a receiver of each format, on this build and on the previous release (`VIZ_PREVIOUS_SESSION_ENTRY`, `VIZ_PREVIOUS_DEF_ENTRY`, as `../nativeMatchUpgrade.test.mjs` takes them), and holds every page equal byte for byte.
