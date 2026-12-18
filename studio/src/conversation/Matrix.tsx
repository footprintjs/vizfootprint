import { amountText, numberText } from 'vizfootprint/def';
import { selfSelectedCell, useChartDescription } from 'vizfootprint/ui';
import type { PlotProps } from './ConversationPlot.js';

type Category = string | number | boolean;

function tint(value: number, peak: number) {
  const rgb = value < 0 ? '225, 114, 46' : '28, 148, 145';
  return `rgba(${rgb}, ${peak === 0 ? 0 : 0.32 * (Math.abs(value) / peak)})`;
}

/**
 * VizHeatmap's x axis is a range of numbers or dates. Here both axes are
 * categorical. A cell commits both original values in a single selection.
 */
export function Matrix({ view, selection, onEmit }: PlotProps) {
  const x = view.channels.x!;
  const y = view.channels.y!;
  const measure = view.channels.color!;
  const columns = [...new Set(view.rows.map(row => row[x] as Category))];
  const rows = [...new Set(view.rows.map(row => row[y] as Category))];
  const values = new Map(view.rows.map(row => [JSON.stringify([row[x], row[y]]), row[measure] as number]));
  const peak = Math.max(...Array.from(values.values(), Math.abs));
  const own = selection && selfSelectedCell(selection);

  useChartDescription(() => ({
    viewId: view.id, kind: 'heatmap', title: view.title, marks: values.size, omitted: 0, selection,
    actions: onEmit ? ['select'] : [],
    channels: {
      x: { field: x, scale: 'band', domain: columns.map(String) },
      y: { field: y, scale: 'band', domain: rows.map(String) },
      color: { field: measure, unit: view.unit, scale: 'diverging', domain: [-peak, peak] },
    },
    details: { missingCells: rows.length * columns.length - values.size },
  }));

  function cell(column: Category, row: Category) {
    const key = JSON.stringify([column, row]);
    const value = values.get(key);
    if (value === undefined) return <td key={key} style={{ fontSize: 12 }}>No measurement</td>;
    const selected = own?.fields[0] === x && own.fields[1] === y &&
      own.values[0] === column && own.values[1] === row;
    const style = {
      padding: '10px 4px', borderRadius: 5, backgroundColor: tint(value, peak),
      border: selected ? '2px solid currentColor' : '2px solid transparent',
    };
    if (!onEmit) return <td key={key} style={style}>{numberText(value)}</td>;
    return (
      <td key={key} style={{ padding: 0 }}>
        <button type="button" aria-pressed={selected}
          aria-label={`${x} ${column}, ${y} ${row}, ${measure} ${amountText(value, view.unit)}`}
          style={{ ...style, width: '100%', color: 'inherit', font: 'inherit', cursor: 'pointer', overflowWrap: 'anywhere' }}
          onClick={() => onEmit({ encoding: { kind: 'cell', fields: [x, y] }, rawValue: selected ? null : [column, row] })}>
          {numberText(value)}
        </button>
      </td>
    );
  }

  return (
    <div tabIndex={0} role="region" aria-label={view.title} style={{ maxHeight: 260, overflow: 'auto' }}>
      <table aria-label={view.title} style={{ width: '100%', tableLayout: 'fixed', minWidth: 90 * (columns.length + 1),
        textAlign: 'center', fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
        <caption style={{ textAlign: 'start', marginBottom: 8 }}>{measure} ({view.unit})</caption>
        <thead style={{ position: 'sticky', top: 0, background: 'var(--vzf-surface)', zIndex: 1 }}>
          <tr><th scope="col" style={{ position: 'sticky', left: 0, background: 'var(--vzf-surface)' }}>{y} / {x}</th>
            {columns.map(column => <th key={String(column)} scope="col">{String(column)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => <tr key={String(row)}>
            <th scope="row" style={{ textAlign: 'start', position: 'sticky', left: 0, background: 'var(--vzf-surface)' }}>{String(row)}</th>
            {columns.map(column => cell(column, row))}
          </tr>)}
        </tbody>
      </table>
    </div>
  );
}
