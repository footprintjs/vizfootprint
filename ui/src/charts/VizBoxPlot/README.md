# Box plots

Read layout for category compatibility and outlier geometry. The chart renders those positions and exposes the same categories to selection.

[chart](chart.tsx) · [layout](layout.ts) · [types](types.ts)

## Statistics and gestures

Supply one `BoxPlotDatum` per category. The host can use `boxSummary` for type-7 quartiles, Tukey whiskers and outliers. Recompute those summaries on the filtered values. The renderer only positions the supplied statistics.

A press anywhere in the category's column or Enter on its control toggles the point on `xField`. The outline and toggle use the same selected category. A second press clears it with `rawValue: undefined`. Each outlier has its own description but no separate row action or keyboard stop.

Use categories on x and numeric or date values on y. A narrow band can shorten the printed label. Keep the full name in the target's accessible label and title.

Use the shared margin from [chartPads.ts](../chartPads.ts) when aligning this chart in a frame.

Run `node_modules/.bin/vitest run ui/src/charts/VizBoxPlot.test.tsx` from the repository root.
