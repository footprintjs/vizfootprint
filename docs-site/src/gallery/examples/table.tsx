import type { ExampleProps } from '../cafe.ts';
import { VizTable, useViewInteractions } from 'vizfootprint/ui';
import { orders } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'list');
  return (
    <VizTable
      viewId="list"
      columns={['shop', 'drink', 'wait']}
      idField="id"
      width={420}
      height={240}
      ariaLabel="Orders"
      data={orders.filter(chart.keep).slice(0, 40)}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
