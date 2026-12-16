import type { CSSProperties } from 'react';
import { numberText } from 'vizfootprint/def';
import type { ChartData } from 'vizfootprint/dashboard-charts';
import { displayValues, fieldName, header, line, paper, secondary, table } from './marks.js';

type Reading = Extract<ChartData, { goal: 'correlation' }>;
type Pair = Reading['cells'][number];

const reasons = {
  'too-few-pairs': 'Too few pairs',
  constant: 'No variation',
  'numeric-range': 'Outside numeric range',
};

const rowHeading: CSSProperties = {
  ...header, position: 'sticky', left: 0, background: paper, borderRight: line, width: 76, textAlign: 'start',
};

function coefficient({ r, reason }: Pair, shown: ReadonlyMap<number, number>) {
  if (r === null) return reason ? reasons[reason] : 'Unavailable';
  const rounded = shown.get(r)!;
  return `r ${rounded === r ? '=' : '≈'} ${r > 0 ? '+' : ''}${rounded}`;
}

function CorrelationValue({ pair, shown }: { pair: Pair; shown: ReadonlyMap<number, number> }) {
  const { r, n, omitted } = pair;
  const tint = r !== null && r < 0 ? '225, 114, 46' : '28, 148, 145';
  return (
    <td style={{ textAlign: 'center', padding: '10px 5px', borderBottom: line,
      backgroundColor: `rgba(${tint}, ${Math.abs(r ?? 0) * 0.22})` }}>
      <strong title={r === null ? undefined : String(r)}>{coefficient(pair, shown)}</strong>
      <div style={{ fontSize: 12, marginTop: 2 }}>n = {numberText(n)}</div>
      <div style={{ fontSize: 12 }}>{numberText(omitted)} omitted</div>
    </td>
  );
}

/** Row and column headings stay paired with signed coefficients, even without colour. */
export function Correlation({ data }: { data: Reading }) {
  const shown = displayValues(data.cells.flatMap(({ r }) => r === null ? [] : [r]));
  return (
    <>
      <p style={{ margin: '0 0 8px', color: secondary, fontSize: 12 }}>
        r ranges from −1 to +1. Each cell uses its own complete observations (n). Scroll sideways if the table is wider than the panel.
      </p>
      <div role="region" aria-label={data.title} tabIndex={0} style={{ overflowX: 'auto' }}>
        <table aria-label="Pearson correlation" style={{ ...table, tableLayout: 'fixed', minWidth: 76 + data.fields.length * 94 }}>
          <thead><tr>
            <th scope="col" style={rowHeading}>Field</th>
            {data.fields.map(field => (
              <th key={field.field} scope="col" style={{ ...header, textAlign: 'center' }}>{fieldName(field)}</th>
            ))}
          </tr></thead>
          <tbody>{data.fields.map((field, y) => (
            <tr key={field.field}>
              <th scope="row" style={rowHeading}>{fieldName(field)}</th>
              {data.cells.filter(pair => pair.y === y).map(pair => <CorrelationValue key={pair.x} pair={pair} shown={shown} />)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
