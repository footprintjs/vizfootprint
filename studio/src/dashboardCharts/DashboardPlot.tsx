import { numberText } from 'vizfootprint/def';
import { VizBar, VizHistogram, useChartDescription, type VizBarProps } from 'vizfootprint/ui';
import type { ChartData } from 'vizfootprint/dashboard-charts';
import { chartContext } from './context.js';
import { Correlation } from './Correlation.js';

export interface DashboardPlotOptions {
  /** A host provides the card, heading, units and grid. The plot inherits its chart theme. */
  readonly layout?: 'panel' | 'plot';
  readonly width?: number;
  readonly height?: number;
  readonly viewId?: string;
  /** Connect a comparison or histogram to the host's optional pointer port. */
  readonly markScreen?: VizBarProps['markScreen'];
  /** Both layouts pass the group name, or the category for ungrouped bars. Plain bins use the brand. */
  readonly colorOf?: VizBarProps['colorOf'];
  /** Use the existing host handler and selection for linked bars and bins. */
  readonly onEmit?: VizBarProps['onEmit'];
  readonly selection?: VizBarProps['selection'];
  readonly selected?: VizBarProps['selected'];
}

// The ordinary heatmap represents unsigned counts. Preserve the signed scale,
// sample sizes, and missing-cell explanations of the correlation reader.
function Matrix({ data, viewId }: { data: Extract<ChartData, { goal: 'correlation' }>; viewId: string }) {
  useChartDescription(() => ({ ...chartContext(data), viewId }));
  // Keep the explanation visible. The existing, focusable table region
  // scrolls on both axes inside the remaining measured space.
  return <div style={{ height: '100%', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', gridTemplateColumns: 'minmax(0, 1fr)' }}>
    <Correlation data={data} />
  </div>;
}

export function DashboardPlot({ data, viewId = data.id, width, height, colorOf, markScreen, onEmit, selection, selected }: DashboardPlotOptions & { data: ChartData }) {
  if (data.goal === 'correlation') return <Matrix data={data} viewId={viewId} />;
  const field = data.goal === 'compare' ? data.category.field : data.measure.field;
  // A shared clause address can be rebound. A value on the previous
  // channel must not outline (or clear) the same label on the new one.
  if (selection) {
    const { clauses, selfClauseId } = selection;
    selection = { ...selection, clauses: new Map([...clauses].filter(([id, clause]) =>
      (id !== selfClauseId && clause.response !== 'mirror') || (!clause.narrowed && clause.field === field))) };
  }
  // Keep the viewBox and the actual plot the same size. Shrinking just
  // the SVG's parent letterboxes it and moves the effective bin boundary.
  const noteHeight = 20;
  const plotHeight = data.omitted && height !== undefined ? Math.max(1, height - noteHeight) : height;
  const common = { viewId, width, height: plotHeight, groupField: data.group?.field, ariaLabel: data.title, onEmit, selection };
  const plot = data.goal === 'compare'
    ? <VizBar {...common} field={data.category.field} fieldLabels={[data.category]} measure={data.measure}
        data={data.bars.map(bar => ({ ...bar, category: String(bar.cell) }))}
        selected={selected} colorOf={colorOf} markScreen={markScreen} />
    : <VizHistogram {...common} field={data.measure.field} fieldLabels={[data.measure]}
        data={data.buckets} colorOf={colorOf} screen={markScreen} />;
  if (!data.omitted) return plot;
  // The frame clips overflow. Reserve a row for the omission notice.
  return <div style={{ display: 'grid', height: '100%', gridTemplateRows: `minmax(0, 1fr) ${noteHeight}px` }}>
    <div style={{ minWidth: 0 }}>{plot}</div>
    <span role="note" style={{ lineHeight: noteHeight + 'px', fontSize: 12, overflow: 'auto' }}>{numberText(data.omitted)} of {numberText(data.rows)} rows omitted</span>
  </div>;
}
