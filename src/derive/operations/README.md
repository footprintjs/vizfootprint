# Operation catalog

[catalog.ts](catalog.ts) pairs op names with their argument rules and folds. [contract.ts](contract.ts) defines their types. [arguments.ts](arguments.ts) handles variable arity and casts. [values.ts](values.ts) compares individual cells and [tallies.ts](tallies.ts) summarizes groups.

Run `catalog.test.ts`, `../judge.test.ts` and `../walk.test.ts` after editing this vocabulary.

## Adding an operation

Keep declaration checks, row evaluation and the explanation in the same catalog entry. Specify numeric arity (`least`, `most`, `odd`), its wording (`takes`), argument kinds (`wants`, `repeat`), result type (`yields`), calculation (`of`) and explanation (`words`). Reject unknown operations. Expressions contain data only and cannot carry SQL, JavaScript or callback functions.

## Answers shared by all engines

- Round halves away from zero. `round(-0.5)` is `-1`. A remainder follows the dividend, so `-7 mod 3` is `-1`. Division is floating point.
- Compare strings by code unit and use default Unicode case mappings independent of locale. Reject non-ISO date text as absent.
- Reducers skip unreadable rows. An empty group yields zero for `count` and `countDistinct` and absence for the other reducers. A group mixing kinds has no ordered minimum or maximum.

An engine that cannot enforce these semantics must refuse the operation and identify it.
