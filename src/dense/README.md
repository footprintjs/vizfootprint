# Dense plots without a renderer

Load `vizfootprint/dense` on demand in Node, a browser, or a custom renderer.
The [runnable example](../../examples/dense.mjs) queries a projected line across a gap.

1. [Capture](data.ts) detaches an ordered snapshot with unique IDs. Prepare a new handle when the data changes.
2. [Projection](plot.ts) reuses the last picture while the window and dimensions match. A missing observation separates line runs. Only drawn marks participate in screen queries.
3. [Async preparation](async.ts) sends numeric inputs to an [executor](../execution/README.md). The ID lookup and source evidence stay local. Both paths retain the frozen projected centers as the search snapshot. The first narrow query builds just the branches it visits and reuses them on later queries. See the [index guide](../interaction/search/README.md) or run `src/interaction/search/area.test.ts` in the repository.

Use `data.row(id)` for the original observation, `plot.mark(id)` for the displayed center and `plot.detail(id)` for the source bucket. A bucket can include multiple observations. Read its rows before attributing a value to a specific ID.

For a line with a target count, use `sampling: 'bucket-envelope'`. It keeps endpoints and extremes inside buckets across each run's own x range. The older spelling `'m4'` still works and remains in the summary when requested.

Choose `sampling: 'm4-pixel'` for M4 on the plot's shared drawing columns. The plot accepts a positive integer `budget` shared with other modes. It derives `summary.budget` from `4 * (width - 12)` regardless of that input. A gap splits a run even within one column. Check `summary.drawn` for the actual count.

The [React adapter](../../ui/src/dense/README.md) accepts the same picture. The sampling and projection rules live in the [numeric kernel](../execution/dense/README.md).
