import type { ChartData } from 'vizfootprint/dashboard-charts';
import type { ChartDescriptionInput } from 'vizfootprint-ui';

/** Only describe the host-approved reading. Even the matrix needs no raw rows. */
export function chartContext(data: ChartData): ChartDescriptionInput {
  const shared = { viewId: data.id, title: data.title, omitted: data.omitted, actions: [] };
  if (data.goal === 'correlation') {
    const missing = data.cells.filter(pair => pair.r === null).length;
    const measures = Object.fromEntries(data.fields.map((field, i) => [`measure${i + 1}`, field]));
    return {
      ...shared, kind: 'heatmap', marks: data.cells.length - missing,
      channels: { ...measures, color: { label: 'Pearson r', scale: 'diverging' } },
      details: { rows: data.rows, fields: data.fields.length, missingCells: missing },
    };
  }
  const color = data.group;
  const groups = data.groups.length;
  if (data.goal === 'distribution') return {
    ...shared, kind: 'histogram', marks: data.buckets.length,
    channels: { x: data.measure, y: { label: 'Rows per bin', scale: 'linear' }, color },
    details: { rows: data.rows, groups, bins: data.bins },
  };
  return {
    ...shared, kind: 'bar', marks: data.bars.length,
    channels: { x: { ...data.measure, scale: 'linear' }, y: { ...data.category, scale: 'band' }, color },
    details: { rows: data.rows, groups, aggregate: data.aggregate },
  };
}
