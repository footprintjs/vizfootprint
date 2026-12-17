# Evaluating a derived column

[guards.ts](guards.ts) checks cell types. [compile.ts](compile.ts) builds and caches an expression plan. [reader.ts](reader.ts) supplies the current row and its absence rules. The plan can be reused across rows because it never captures a row.

Run `compile.test.ts` and the equivalence tests in `../walk.compile-equivalence.test.ts` after changing the evaluator.
