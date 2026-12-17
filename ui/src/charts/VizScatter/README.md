# Scatter plots

Start with scales for the viewport and axes. The marks hook shares positions between brushing, nearby picks and rendering. The chart owns the accessible summary and SVG.

[chart](chart.tsx) · [marks](marks.tsx) · [scales](scales.tsx) · [types](types.ts)

## Brush and update behavior

The brush can cover one axis or both. Convert coordinates to data-space `{ rawValue, encoding }` and let the session form a clause. Evaluate the other views' clauses against each source row and dim excluded points. Keep the chart's own clause out of that decision. A supplied regression is an overlay.

A requested zero guide belongs at the actual origin. When an axis excludes zero, explain the refusal. Axis labels delegate to `onReencodeRequest` when the host handles encoding and otherwise open the built-in picker.

For a grouped plot, the legend counts painted points and reports the included share under a linked selection. With `selectGroups`, a legend entry emits the same category action as a bar. The locator can address the entry.

Keep base geometry separate from the selection overlay and the hover index. Rebuild the base on changes to data, encoding or plot size. Large plots draw in slices and report their progress until all points are available.

Use the shared margin from [chartPads.ts](../chartPads.ts) when aligning this chart in a frame.

Run `node_modules/.bin/vitest run ui/src/charts/VizScatter.coverage.test.tsx` from the repository root.
