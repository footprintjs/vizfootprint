# Checking expressions before reading rows

[column.ts](column.ts) handles expressions, filters and complete column requests. [ground.ts](ground.ts) creates the per-request column facts and traversal limits. [node.ts](node.ts) walks a tree and [operation.ts](operation.ts) checks its argument types.

The isolation test in `column.test.ts` is about two tables that share a column name. `../judge.test.ts` covers the full expression grammar.

## A table without rows

Such a table may not be able to show its columns, and a rollup over it is still an honest 0. So `judgeColumnBeforeRows` and `judgeGroupFilter` take a column without a type, or no list at all. A column nobody can type is `open`: it stands wherever some column could. Everything else is refused as ever: an unknown op, a wrong number of arguments, a reducer inside a reducer, and a name missing from the list, where there is one.

## Infer the type before evaluating rows

Judge a derived column against its own table before any change takes effect. Resolve operation names, arity, column existence and argument kinds from the declaration. A failure names the offending argument and explains what the operation expects.

For example, `div(cases, population)` over two number columns declares a numeric result and records both reads. Replacing `population` with a string column fails at argument two. The declared result stays numeric even when every row is absent. An ISO-backed date also retains its date type.

The sheet editor, column requests and aggregate measures and filters use the same validation. The evaluator checks the runtime cells separately.
