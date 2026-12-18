import { useMemo } from 'react';
import type { ConversationView } from 'vizfootprint/conversation';
import { ChartFrame, VizBar, VizHistogram, VizLine, VizScatter, type ChartSize, type VizBarProps } from 'vizfootprint/ui';
import type { ConversationDashboardProps } from './ConversationDashboard.js';
import { Matrix } from './Matrix.js';

export interface PlotProps extends Pick<VizBarProps, 'onEmit' | 'selection'> {
  readonly view: ConversationView;
  readonly markScreenFor?: ConversationDashboardProps['markScreenFor'];
}

/** Reuse only the immutable projection supplied by the current authorized read.
 * Keep gestures, selections and readers out of this mapping. */
function plotData(view: ConversationView) {
  const { chartKind, rows, unit, statistic, scope, window } = view;
  if (chartKind === 'heatmap') return { chartKind };
  const x = view.channels.x!;
  const y = view.channels.y!;
  const common = { viewId: view.id, ariaLabel: view.title, measurement: { statistic, unit, scope, window } };
  if (chartKind === 'histogram') {
    return { chartKind, props: { ...common, field: x, fieldLabels: [{ field: x, unit }], data: view.bins! } };
  }
  const measure = { field: y, unit };
  if (chartKind === 'bar') {
    const data = rows.map(row => ({
      category: String(row[x]), cell: row[x], count: row[y] as number, rowCount: 1,
    }));
    return { chartKind, props: { ...common, field: x, data, measure } };
  }
  // Dates snap to their original strings and epochs stay numeric.
  const xUnit = view.intent === 'trend' && typeof rows[0]![x] === 'number' ? 'epoch ms' : view.xUnit;
  const fieldLabels = [{ field: x, unit: xUnit }, measure];
  if (chartKind === 'line') {
    const data = rows.map(row => {
      const time = row[x];
      const value = row[y] as number;
      return typeof time === 'number' ? { at: time, value } : { date: time as string, value };
    });
    return { chartKind, props: { ...common, dateField: x, valueField: y, fieldLabels, data } };
  }
  const data = rows.map((row, i) => ({ id: String(i), x: row[x] as number, y: row[y] as number, row }));
  return { chartKind, props: { ...common, xField: x, yField: y, fieldLabels, data } };
}

export function ConversationPlot({ view, onEmit, selection, markScreenFor }: PlotProps) {
  const plot = useMemo(() => plotData(view), [view]);
  if (plot.chartKind === 'heatmap') return <Matrix view={view} onEmit={onEmit} selection={selection} />;
  const screen = markScreenFor?.(view);

  const draw = (size: ChartSize) => {
    const live = { ...size, onEmit, selection };
    switch (plot.chartKind) {
      case 'histogram': return <VizHistogram {...plot.props} {...live} countLabel="observations" screen={screen} />;
      case 'bar': return <VizBar {...plot.props} {...live} markScreen={screen} />;
      case 'line': return <VizLine {...plot.props} {...live} screen={screen} />;
      case 'scatter': return <VizScatter {...plot.props} {...live} screen={screen} brushAxis="xy" />;
    }
  };
  return <div style={{ display: 'flex', minWidth: 0, height: 260 }}>
    <ChartFrame>{draw}</ChartFrame>
  </div>;
}
