# Choose a chart from a question

“How did wait times change?” needs one reported measurement per time.
Pass the question's goal and the columns for the requested result.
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

The [goal rules](rules.ts) list the supported previews in preference order.

| Goal | Supply | Preview kinds |
| --- | --- | --- |
| `compare` | One category and one measurement per category | bar |
| `grouped` | One measurement per category and group | bar, heatmap |
| `trend` | One measurement per time across at least two dates | line, scatter |
| `distribution` | One measurement on individual observations | histogram |
| `relationship` | Two measurements on the same observations | scatter |
| `matrix` | One measurement per category pair | heatmap |
| `correlation` | Paired observations for the signed Pearson recipe | Recipe only |
| `geography` | A region field matched to registered geometry | map |

The order of two dimensions or measures sets their axes. Provide authorized,
aligned observations with known units. Supply `rows`, `nonMissing` and
`cardinality` when known. Report empty fields as zero. Refresh counts after
filtering. Counts alone cannot establish that two values occur on the same row.

## Migrating from the first preview

For comparisons and trends, report counts proving a unique key or declare
`grain` after checking the data. For a grouped comparison or matrix, check
the actual pairs and declare the grain even for a full rectangular grid.
Two repeated pairs and two missing pairs can have identical marginal counts.
Each returned key must already have one measurement. A declared grain cannot
override contradictory counts.

```js
const byShift = recommendChart({
  intent: 'grouped',
  columns: [
    { name: 'desk', type: 'string' },
    { name: 'shift', type: 'string', cardinality: 3 },
    { name: 'wait', type: 'number', unit: 'ms' },
  ],
  grain: { keys: ['desk', 'shift'], unit: 'ms' },
});
```

Compute any reduction upstream and name its statistic and unit. Comparisons
keep the supplied order. Apply and disclose any sorting, ties, totals or
top-eight cut in the host. Compare up to 24 categories. Grouped bars require
at most eight known groups. For `matrix` and `grouped`, allow `heatmap` only
if you draw a categorical matrix that preserves signed values, zero and
missing cells. The stock binned count heatmap needs different input.

For `correlation`, use the [signed Pearson recipe](../README.md) with the
original paired observations. The preview refuses a column passed as
`coefficient`. It cannot verify a coefficient from a field name. The recipe
reports sample counts for each pair and distinguishes unavailable cells from zero.

For `geography`, pass `region: 'state'` and
`geometry: { field: 'state', values: ['Ohio'], featureKeys: ['Ohio', 'Utah'] }`.
Supply all distinct values in this slice and the keys from the host geometry.
The preview covers locations only. Use the map renderer's `valueField` and
`valueLabel` with one host-computed value per region for a measured map.

## What the app controls

1. Provide the scoped columns, `rules` and any `absence` declarations used by
   `proposeCharts`. Restrict `available` to the chart kinds your host renders.
2. The chooser asks `proposeCharts` to check each planned binding, including
   mandatory channels and joint constraints. The optional `prefer` callback
   sees a frozen list of eligible kinds. It cannot replace a field.
3. Use the returned `channels`, `reason`, per-channel `reasons`, `source` and
   `alternatives` to explain the preview. Check `unused` for every extra
   field and the reason it was omitted. If `ok` is false, show the reason.
   `unchecked` lists what the supplied counts could not settle: a limit nobody
   counted for, such as 24 categories, or bars left out because nobody counted
   the groups. Each sentence names the count to supply. The list is absent when
   no missing count could refuse the chart or bring in another one. What you
   declare yourself is taken as given: a `grain`, and the `values` of a geometry.
   For a permanent panel, follow the [viewer approval flow](../README.md).

## Optional model handoff

```js
const { chartIntentTool } = await import('vizfootprint/dashboard-charts');
const tool = chartIntentTool(['trend', 'compare', 'distribution']);
console.log(tool.inputSchema.properties.intent.enum);
const goal = tool.read({ intent: 'trend' });
```

The tool descriptor contains a name, description and JSON schema. Send these
through your model adapter with a question, available labels and the previous
goal if relevant. Keep `read` on the host to validate the reply against
the issued menu. Leave the view unchanged for `unsupported` or an invalid
reply (`undefined`). Resolve the goal against the current
authorized result and discard late replies after a filter or manual change.
The helper makes no network calls and never commits a dashboard edit.
