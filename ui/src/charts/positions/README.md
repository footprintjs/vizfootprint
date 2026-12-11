# Missing positions

Start with `missing.ts`. Null, an absent value, NaN and blank text have no position. Numeric zero is still drawable on a linear axis. A row missing both coordinates counts once in its chart's warnings.

| Chart | Missing horizontal position | Missing vertical position |
|---|---|---|
| Scatter | Omit the point | Omit the point |
| Line | Split that series in input order before ordering the placed points | Leave a gap, unless another row supplies a value at the same position in the same series |
| Bar | Omit the bar without a category | Omit the bar without a count |
| Histogram | Omit a bin without both edges | Omit a bin without a count |
| Box plot | Omit the box without a category | Omit the box if a quartile, median or whisker end is missing |
| Heatmap | Omit a tile without both bin edges | Omit a tile without a row label. A supplied tile with a missing count also stays unpainted |
| Network | Omit the node or edge if any required x is missing | Apply the same rule to y |
| Map | Omit the region if a vertex lacks a longitude or planar x | Apply the same rule to latitude or planar y |
| Table | Keep the row and display its cells | Same |

`aggregates.ts` admits bars and bins before grouping so a missing count cannot displace a real zero. `line.ts` tracks each series' breaks. `geography.ts` and `network.ts` admit complete geometry before projection. `heatmap.ts` distinguishes an unknown supplied tile from an absent combination in a sparse grid of counts.

A frame identifies the layer that omitted the mark. A facet panel reports its own omissions. Bound stock-chart SVG and PNG exports carry the painted warnings. An area chart uses the optional Vega-Lite bridge. Its host owns the specification and warning text. A null measure at a known x splits a quantitative area. When x itself is missing, Vega-Lite sorts the remaining x values together. Give each continuous run a separate detail key and normalize blank numeric cells to null to preserve the gap.

A missing x separates the observations before and after it in that series. Each section orders its own x positions and averages only its own duplicate observations. An unnamed map feature keeps its original one-based ordinal for its measure, label, locator and selection when another outline is omitted.
