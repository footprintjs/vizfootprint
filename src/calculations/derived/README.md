# The acts of the derive grammar

[The grammar](../../derive/README.md) says what a derived column may be, and judges and walks one. The files here land one through FootPrintJS, so only a page that calculates loads them. The laws are in the grammar's guide.

| file | one job |
|---|---|
| `analysis.ts` | THE ACT: the record's factory — one column, judged at the cursor, landed through `analyze` |
| `aggregate.ts` | THE ACT's twin: the `aggregate` record's factory — one TABLE of one row per group, judged at the cursor, landed through `analyze` (law 13) |
| `rollup/` | the `rollup` record's factory: an aggregate's measures over the rows that a declared relation ties to each row here ([README](rollup/README.md)) |
| `keyed.ts` | the `keyedColumn` record's factory — values a host computed, joined on the table's declared key in one walk (`joinByKey`), and the join's counts (law 14) |
| `groups.ts` | a GROUP of rows through one tree: two passes, the tallies, the broadcast — and `groupRowsOf`, pass one stopping before the broadcast: one row per group |
| `rows.ts` | the rows a fold walks: one reader over a moving row or over columns, the absence law already in it |
| `measures.ts` | the measures an act takes, judged once for `aggregate` and `rollup`: at least one, each under a name of its own, each a sound tree |
| `words.ts` | the tree as a sentence, in the table's own words |
