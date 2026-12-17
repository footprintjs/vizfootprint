import type { ExampleProps } from '../cafe.ts';
import { VizScatter, useViewInteractions } from 'vizfootprint/ui';
import { colourOf, orders } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'waits');
  return (
    <VizScatter
      viewId="waits"
      encoding={{ x: 'hour', y: 'wait', color: 'drink' }}
      colorOf={colourOf}
      ariaLabel="Wait by hour of the day"
      data={orders.filter(chart.keep).map((row) => ({
        id: String(row.id), x: row.hour, y: row.wait, category: row.drink, row,
      }))}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
