# Columns from related tables

[columns.ts](../../analysis/bringOver/columns.ts) indexes the related table once per key and follows each join in original row order. [validate.ts](../../analysis/bringOver/validate.ts) checks table references, missing columns and duplicate keys. [analysis.ts](analysis.ts) runs that work through FootPrintJS.

The row test in `src/analysis/bringOver/columns.test.ts` distinguishes zero values from missing endpoints. `./bringOver.test.ts` checks the full analysis.

## What a relation permits

Suppose `edges.source` and `edges.target` both reference `nodes.id`. A recorded `{ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] }` writes `source_x`, `source_y`, `target_x` and `target_y`. The chart can filter those columns, revisit them at the history cursor and replay the same coordinates. A private lookup in a renderer would lose that history.

The declared relation supplies both the permission and the join keys. The same operation can copy a customer region into sales rows. A formula or derived column can then read the local result by name. An undeclared join fails before evaluation, and so does a column that the related table does not have: the refusal names the column, also when an assistant only [asks what an act would do](../../agent/README.md). As everywhere in the library, a table has the columns of its first row.

A missing endpoint yields `null` and increments the skipped count. Each join column has its own `total`, `counted` and `skipped` under `COUNTS_SUFFIX`. Refuse duplicate keys in the related table because choosing the first row would depend on scan order.
