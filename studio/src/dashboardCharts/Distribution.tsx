import { numberText } from 'vizfootprint/def';
import type { ChartData } from 'vizfootprint/dashboard-charts';
import type { DashboardPlotOptions } from './DashboardPlot.js';
import { fieldName, header, line, panelColor, secondary, table } from './marks.js';

type Reading = Extract<ChartData, { goal: 'distribution' }>;

/** Shared bin edges and one shared vertical scale allow direct group comparisons. */
export function Distribution({ data, colorOf }: { data: Reading; colorOf?: DashboardPlotOptions['colorOf'] }) {
  const color = panelColor(data.groups, colorOf);
  const groups = data.groups.length ? data.groups : [undefined];
  const peak = Math.max(...data.buckets.map(bin => bin.count));
  const measure = fieldName(data.measure);
  return (
    <>
      <div style={{ fontSize: 12, color: secondary }}>Rows per bin · Scale 0–{numberText(peak)}</div>
      {groups.map(group => {
        const bins = data.buckets.filter(bin => bin.group === group);
        const last = bins.length - 1;
        const tint = color(group);
        return (
          <div key={group ?? ''} style={{ marginTop: 12 }}>
            {group !== undefined && <strong style={{ fontSize: 14 }}>{group}</strong>}
            <div aria-hidden="true" style={{ display: 'flex', alignItems: 'end', height: 112, gap: 1, borderBottom: line }}>
              {bins.map(({ count, x0, x1 }, i) => (
                <div key={i} title={`[${x0}, ${x1}${i === last ? ']' : ')'} · ${numberText(count)}`}
                  style={{ flex: 1, height: `${count / peak * 100}%`, background: tint, borderRadius: '2px 2px 0 0' }} />
              ))}
            </div>
            <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'space-between', gap: 12,
              fontSize: 12, color: secondary, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
              <span>{bins[0]!.x0}</span><span style={{ textAlign: 'end' }}>{bins[last]!.x1}</span>
            </div>
            <details style={{ fontSize: 13, marginTop: 4 }}>
              <summary style={{ cursor: 'pointer', paddingBlock: 5 }}>Bin counts{group !== undefined && ` for ${group}`}</summary>
              <table aria-label={group ?? data.title} style={{ ...table, tableLayout: 'fixed' }}>
                <thead><tr>
                  <th scope="col" style={header}>{measure}</th>
                  <th scope="col" style={{ ...header, width: '25%', textAlign: 'end' }}>Rows</th>
                </tr></thead>
                <tbody>{bins.map(({ x0, x1, count }, i) => (
                  <tr key={i}>
                    <th scope="row" style={{ textAlign: 'start', fontWeight: 400, padding: 4 }}>
                      {x0} to {i === last ? 'and including' : 'under'} {x1}
                    </th>
                    <td style={{ padding: 4, textAlign: 'end', fontWeight: 600 }}>{numberText(count)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </details>
          </div>
        );
      })}
    </>
  );
}
