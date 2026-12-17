# Checking expressions before reading rows

[column.ts](column.ts) handles expressions, filters and complete column requests. [ground.ts](ground.ts) creates the per-request column facts and traversal limits. [node.ts](node.ts) walks a tree and [operation.ts](operation.ts) checks its argument types.

The isolation test in `column.test.ts` is about two tables that share a column name. `../judge.test.ts` covers the full expression grammar.
