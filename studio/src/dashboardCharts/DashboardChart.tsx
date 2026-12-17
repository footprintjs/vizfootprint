import { useId } from 'react';
import { numberText } from 'vizfootprint/def';
import { useChartDescription } from 'vizfootprint/ui';
import { chartContext } from './context.js';
import type { ChartData, ChartRecipe } from 'vizfootprint/dashboard-charts';
import { DashboardPlot, type DashboardPlotOptions } from './DashboardPlot.js';
import { Comparison } from './Comparison.js';
import { Distribution } from './Distribution.js';
import { Correlation } from './Correlation.js';
import { fieldName, ink, line, paper, secondary } from './marks.js';

export interface DashboardChartProps extends DashboardPlotOptions {
  readonly recipe: ChartRecipe;
  readonly data: ChartData;
}

type Field = Extract<ChartRecipe, { goal: 'compare' }>['measure'];

function same(a?: Field, b?: Field): boolean {
  return a?.field === b?.field && a?.unit === b?.unit && a?.label === b?.label;
}

// A delayed response must not borrow a different chart's heading or units.
// Row access and freshness within the same recipe remain the host's job.
function matches(recipe: ChartRecipe, data: ChartData): boolean {
  if (recipe.id !== data.id || recipe.title !== data.title) return false;
  if (recipe.goal === 'correlation') {
    return data.goal === 'correlation' && recipe.fields.length === data.fields.length &&
      recipe.fields.every((field, i) => same(field, data.fields[i]));
  }
  if (data.goal === 'correlation' || !same(recipe.measure, data.measure) || !same(recipe.group, data.group)) return false;
  return recipe.goal === 'compare'
    ? data.goal === 'compare' && recipe.aggregate === data.aggregate && same(recipe.category, data.category)
    : data.goal === 'distribution' && recipe.bins === data.bins;
}

function describe(data: ChartData): string {
  if (data.goal === 'correlation') return 'Pearson correlation';
  const measure = fieldName(data.measure);
  const grouping = data.group ? ` · Grouped by ${fieldName(data.group)}` : '';
  if (data.goal === 'distribution') return `Distribution of ${measure}${grouping}`;
  const aggregation = { observed: 'Observed', mean: 'Mean', sum: 'Sum' }[data.aggregate];
  return `${measure} · ${aggregation} by ${fieldName(data.category)}${grouping}`;
}

/** Render a measurement of a host-approved chart without reading or changing the dashboard. */
export function DashboardChart({ recipe, data, ...options }: DashboardChartProps) {
  if (!matches(recipe, data)) return <p role="status">The measurements do not match this chart.</p>;
  if (options.layout === 'plot') return <DashboardPlot data={data} {...options} />;
  return <ApprovedChart data={data} colorOf={options.colorOf} />;
}

function ApprovedChart({ data, colorOf }: Pick<DashboardChartProps, 'data' | 'colorOf'>) {
  const title = useId();
  useChartDescription(() => chartContext(data));
  const coverage = data.goal === 'correlation' ? 'contributed to at least one pair of distinct fields' : 'used';
  return (
    <figure data-vzf="dashboard-chart" data-goal={data.goal} data-chart-id={data.id} aria-labelledby={title}
      style={{ margin: 0, minWidth: 0, width: '100%', boxSizing: 'border-box', background: paper, color: ink,
        padding: 'clamp(12px, 2vw, 20px)', border: line, borderRadius: 14, overflowWrap: 'anywhere', lineHeight: 1.45 }}>
      <figcaption style={{ marginBottom: 12 }}>
        <strong id={title} style={{ display: 'block', fontSize: 18, lineHeight: 1.25 }}>{data.title}</strong>
        <div style={{ fontSize: 14, marginTop: 5 }}>{describe(data)}</div>
        <div style={{ fontSize: 12, color: secondary, marginTop: 3 }}>
          {numberText(data.rows - data.omitted)} of {numberText(data.rows)} rows {coverage} · {numberText(data.omitted)} omitted
        </div>
      </figcaption>
      {data.goal === 'compare' ? <Comparison data={data} colorOf={colorOf} />
        : data.goal === 'distribution' ? <Distribution data={data} colorOf={colorOf} /> : <Correlation data={data} />}
    </figure>
  );
}
