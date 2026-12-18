# Choose a chart from a question

“How did wait times change?” has a time axis even if the result also has a
desk label. Pass the question's goal and the columns for the requested result.
This plain JavaScript entry works in Node and browsers without React.

```js
const { recommendChart } = await import('vizfootprint/dashboard-charts');
const columns = [
  { name: 'day', type: 'date', cardinality: 7, nonMissing: 7, rows: 7 },
  { name: 'wait', type: 'number', role: 'measure', nonMissing: 7, rows: 7 },
];
const request = { intent: 'trend', columns };
const automatic = recommendChart(request);
const preferred = recommendChart({
  ...request,
  available: ['line', 'scatter'],
  prefer: kinds => kinds.includes('scatter') ? 'scatter' : undefined,
});
for (const result of [automatic, preferred]) {
  if (result.ok) console.log(result.chartKind, result.channels, result.source);
  else console.log(result.reason);
}
```

Both previews bind `day` to x and `wait` to y. The first picks a line. The
second picks points. A host can also pass a fixed preference such as
`prefer: 'scatter'`. A missing preference or a callback returning `undefined`
keeps the first eligible kind. An unavailable preference returns a refusal.

| Goal | Supply | Automatic choice |
| --- | --- | --- |
| `compare` | One category and one measure per category | Bar |
| `grouped` | Category, group, measure per pair | Grouped bars for up to eight known groups, otherwise heatmap |
| `trend` | One date field and a measure over at least two dates | Line, with scatter as an alternative |
| `distribution` | One measure on individual observations | Histogram |
| `relationship` | Two numeric measures on the same observations | Scatter |
| `matrix` | Two categories and one measure per pair | Heatmap |
| `correlation` | Two category labels and an already computed numeric field named by `coefficient` | Heatmap |
| `geography` | A string field named by `region` matched to host geometry | Map of locations |

The order of two dimensions or measures sets their axes. Provide authorized,
aligned observations with known units. Compute aggregates and correlations
upstream and retain sample counts for inspection. Field counts can rule out a
chart, but cannot establish that two values occur on the same row. Supply
`rows`, `nonMissing` and `cardinality` when known. Omit unknown counts. Report
empty fields as zero. Refresh the schema after filtering.

## What the app controls

1. Provide the scoped columns, `rules` and any `absence` declarations used by
   `proposeCharts`. Restrict `available` to the chart kinds your host renders.
2. The chooser asks `proposeCharts` to check each planned binding, including
   mandatory channels and joint constraints. The optional `prefer` callback
   sees a frozen list of eligible kinds. It cannot replace a field.
3. Use the returned `channels`, `reason`, per-channel `reasons`, `source` and
   `alternatives` to explain the preview. If `ok` is false, show the reason.
   For a permanent panel, follow the [viewer approval flow](../README.md).

## Optional model handoff

```js
const { chartIntentTool } = await import('vizfootprint/dashboard-charts');
const tool = chartIntentTool(['trend', 'compare', 'distribution']);
console.log(tool.inputSchema.properties.intent.enum);
```

The tool descriptor contains a name, description and JSON schema. Send these
through your model adapter with a question, available labels and the previous
goal if relevant. Validate the returned goal against the offered list. On
`unsupported`, leave the view unchanged. Resolve the goal against the current
authorized result and discard late replies after a filter or manual change.
The helper makes no network calls and never commits a dashboard edit.
