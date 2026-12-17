# Describe the committed picture

Use `bindChartContext` from `vizfootprint/ui/binding` for charts drawn by Highcharts, visx, D3, ECharts or your own renderer. Load just the adapter you need.

Create one stable `createDashboardContext()` per dashboard and permission scope. Mount `DashboardContextProvider` from `vizfootprint/ui` around the authorized charts. Set `dataVersion` when the dataset changes, even if the axes and counts stay the same. Set `cursor` to the displayed history position. For separately mounted React renderers, use the `dashboardContext` option of `bindRenderer` or `mountFacetGrid`. A grid publishes one view with its ordered panels.

Read `dashboard.read()` after React commits. The chart publishes its own resolved fields, units, scales, omissions and supported gestures. Leave absent counts unknown. Retain `partial`, `unavailable` and `omittedCharts`. No prompt needs to run during rendering. Keep a preview or story out with a nested provider whose context is null.

For a dashboard with sensitive selections, use `includeValues: false`. Labels and metadata still need approval. Value changes that leave the description unchanged still require a measurement read. Arbitrary custom SVG and third-party renderers require their own integration.

[Small mounted example](../examples/dashboard.mjs)
