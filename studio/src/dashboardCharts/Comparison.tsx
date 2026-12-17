import { numberText } from 'vizfootprint/def';
import type { ChartData } from 'vizfootprint/dashboard-charts';
import type { DashboardPlotOptions } from './DashboardPlot.js';
import { displayValues, fieldName, header, panelColor, secondary, table, wash } from './marks.js';

type Reading = Extract<ChartData, { goal: 'compare' }>;

/** The bar encodes a measured value. Only the last column counts observations. */
export function Comparison({ data, colorOf }: { data: Reading; colorOf?: DashboardPlotOptions['colorOf'] }) {
  const color = panelColor(data.groups, colorOf);
  const values = data.bars.map(bar => bar.count);
  const peak = Math.max(...values);
  const shown = displayValues(values);
  return (
    <table aria-label={data.title} style={{ ...table, tableLayout: 'fixed' }}>
      <thead><tr>
        <th scope="col" style={{ ...header, width: '30%', textAlign: 'start' }}>
          {fieldName(data.category)}{data.group && <> / {fieldName(data.group)}</>}
        </th>
        <th scope="col" style={{ ...header, textAlign: 'end' }}>{fieldName(data.measure)}</th>
        <th scope="col" style={{ ...header, width: '16%', textAlign: 'end' }}>Rows</th>
      </tr></thead>
      <tbody>{data.bars.map(({ category, cell, count, rowCount, group }, i) => (
        <tr key={i}>
          <th scope="row" style={{ padding: '8px 4px', textAlign: 'start', fontWeight: 600 }}>{category}
            {group !== undefined && <span style={{ display: 'block', color: secondary, fontWeight: 400 }}>{group}</span>}
          </th>
          <td title={numberText(count)} style={{ padding: '8px 4px', textAlign: 'end', fontWeight: 600 }}>
            {shown.get(count) !== count && '≈ '}{numberText(shown.get(count)!)}
            <div aria-hidden="true" style={{ marginTop: 3, borderRadius: 3, background: wash }}>
              <div style={{ height: 9, width: `${peak === 0 ? 0 : count / peak * 100}%`,
                background: color(group, String(cell)), borderRadius: 3 }} />
            </div>
          </td>
          <td style={{ padding: '8px 4px', textAlign: 'end', color: secondary }}>{numberText(rowCount)}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
