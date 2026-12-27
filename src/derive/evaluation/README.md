# Evaluating a derived column

[guards.ts](guards.ts) checks cell types. [compile.ts](compile.ts) builds and caches an expression plan. [reader.ts](reader.ts) supplies the current row and its absence rules. The plan can be reused across rows because it never captures a row.

Run `compile.test.ts` and the equivalence tests in `../walk.compile-equivalence.test.ts` after changing the evaluator.

## Missing values belong to columns

A null cell or an unavailable measurement is absent. When `report_state` is unavailable and the source carries `cases = 0`, the expression `cases / population` stays absent. The same row can still contain a valid measurement in a different column. Ask the cell reader about the column being read.

The default `arithmetic: 'present-only'` accepts a measured value only in the present state. A declaration can opt a column into `'carried'` arithmetic for the states it explicitly allows to carry numbers.

## Evaluation after validation

Compile a validated tree once. Resolve the operations, required argument kinds and lazy branches before visiting any row. Strict arguments are checked against actual cells. Missing arguments, a wrong kind, division by zero and invalid dates produce absence. Even `and(absent, false)` stays absent.

`isAbsent`, `coalesce`, `if` and `case` inspect inputs lazily. An absent condition cannot choose a branch. Value branches are evaluated only when chosen. For instance, `coalesce(cases, 0)` can return an unexpected text cell if it is present. Check the agreed output type at the column write boundary.

A reducer needs the whole group. [Group evaluation](../../calculations/derived/groups.ts) supplies its answer to the row plan, so `cases / sum(cases)` remains one expression. The group owns the rule for skipping unreadable observations.
