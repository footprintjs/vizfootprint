# Selection predicates

The descriptor preserves Mosaic’s recorded spelling. The executable module generates database filters. The matcher evaluates rows in memory. Compare both evaluators on missing cells and interval endpoints.

[descriptor](descriptor.ts) · [executable](executable.ts) · [literals](literals.ts) · [matcher](matcher.ts)

## A `Date` cell is a moment

The matcher compares a `Date` cell by the moment it is, in a point, a list, a cell side and a walk. The moments of a list are read once per list, when the first `Date` cell asks, so other columns pay nothing. [The rule and where DuckDB differs](../README.md#a-date-cell-is-a-moment). Tests: [dateCells.test.ts](dateCells.test.ts).

## Recorded and executable predicates

Keep the roles of the SQL strings separate.

- `mosaicDescriptorSQL` reproduces the selection port's spelling for `CommitRecord.predicateSQL`. A point cleared with `undefined` or an interval cleared with a null value records the string `"null"`. A point whose value is null selects missing cells using `IS NULL`.
- `resolvePredicateSQL` describes the filter the data providers evaluate. A one-sided interval needs a comparison against its finite end. A string bound is a literal. Mosaic’s descriptor can instead contain `BETWEEN 150 AND NULL` or quote a string like a column name.
- `executablePredicateSQL` also preserves numeric precision for engines that parse a decimal literal as fixed point.

Keep literal formatting compatible with Mosaic's `literalToSQL` and the point null handling of `isInDistinct`. The memory engine can do this without importing Mosaic. Run `../predicate.test.ts` and `../engineInvariant.test.ts` when changing either spelling.
