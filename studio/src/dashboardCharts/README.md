# Dashboard charts

Load the read-only chart panel separately from the dashboard editor and the reporting tools.

```tsx
import { buildChart, type ChartRecipe } from 'vizfootprint/dashboard-charts';
import { DashboardChart } from 'vizfootprint-studio/dashboard-charts';

const recipe: ChartRecipe = {
  id: 'service-wait',
  title: 'Waiting time across service desks',
  goal: 'compare',
  category: { field: 'desk', label: 'Desk' },
  measure: { field: 'minutes', label: 'Wait', unit: 'min' },
  aggregate: 'mean',
};
const data = buildChart(recipe, [
  { desk: 'A', minutes: 3 },
  { desk: 'A', minutes: 5 },
  { desk: 'B', minutes: 8 },
]);

export function WaitPanel() {
  return <DashboardChart recipe={recipe} data={data} />;
}
```

Use a complete authorized slice for each reading. The host owns the viewer's
approval, chart layout, and access to the current revision. On a change of
viewer, access, data, or selection, retire stale readings before rendering
their replacements. The panel checks that the id, title, goal, fields, units,
and options match the recipe. That check cannot detect stale data for an
unchanged recipe. Pass the result of `buildChart` directly. Handle a rejected
measurement in the host and show its reason.

- **Comparisons** show the observed value, mean, or sum and the number of
  contributing rows. One scale starts at zero across all categories and groups.
  Labels use up to three decimal places or three significant figures below one.
- **Distributions** use the same edges and vertical scale for each group.
  Open **Bin counts** for exact interval boundaries and counts. Every interval
  includes its lower edge. Only the final one includes its upper edge.
- **Correlations** show signed Pearson coefficients, rounded to three significant
  figures with ≈ when needed. The table lists the observation count and omissions
  for each field pair. Insufficient observations, a constant field, or an
  unsupported numeric range produce an explanation. A wide table can be scrolled
  horizontally by touch or keyboard while the row headings remain visible.

The ≈ sign marks rounded values. Exact bar values and coefficients appear
in the title of each measurement. When rounding would hide a difference,
the panel shows the exact values directly. Histogram edges always stay exact.

The panel never changes selections. It uses native HTML tables with text for
each measurement and inherits the existing `--vzf-*` theme with light defaults.
No global style import is necessary. A figure exposes `data-vzf="dashboard-chart"`,
`data-chart-id`, and `data-goal` for host styling and tests.
