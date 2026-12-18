import { amountText, numberText } from 'vizfootprint/def';
import { categoricalMatrix, measurementDetails, useChartDescription } from 'vizfootprint/ui';
import type { PlotProps } from './ConversationPlot.js';

/**
 * VizHeatmap's x axis is a range of numbers or dates. Here both axes are
 * categorical. A cell commits both original values in a single selection.
 */
export function Matrix({ view, selection, onEmit }: PlotProps) {
  const x = view.channels.x!;
  const y = view.channels.y!;
  const measure = view.channels.color!;
  const { columns, rows, domain, marks, missingCells, cell } = categoricalMatrix(view.rows, x, y, measure, selection);

  useChartDescription(includeValues => ({
    viewId: view.id, kind: 'heatmap', title: view.title, marks, omitted: 0, selection,
    actions: onEmit ? ['select'] : [],
    channels: {
      x: { field: x, scale: 'band', domain: columns.map(String) },
      y: { field: y, scale: 'band', domain: rows.map(String) },
      color: { field: measure, unit: view.unit, scale: 'diverging', domain },
    },
    details: { missingCells, ...measurementDetails(view, includeValues) },
  }));

  function drawCell(column: typeof columns[number], row: typeof rows[number]) {
    const { key, value, selected, strength } = cell(column, row);
    if (value === undefined) return <td key={key} style={{ fontSize: 12 }}>No measurement</td>;
    const shade = value < 0 ? 'var(--vzf-group-orange)' : 'var(--vzf-group-aqua)';
    const style = {
      padding: '10px 4px', borderRadius: 5, backgroundColor: `color-mix(in srgb, ${shade} ${32 * strength}%, transparent)`,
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
    <div tabIndex={0} role="region" aria-label={`Scroll ${view.title}`} style={{ maxHeight: 260, overflow: 'auto' }}>
      <table aria-label={`${view.title} · ${measure} (${view.unit})`} style={{ width: '100%', tableLayout: 'fixed', minWidth: 90 * (columns.length + 1),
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
            {columns.map(column => drawCell(column, row))}
          </tr>)}
        </tbody>
      </table>
    </div>
  );
}
