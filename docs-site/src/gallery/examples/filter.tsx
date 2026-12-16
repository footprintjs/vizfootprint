import { countBy, type ExampleProps } from '../cafe.ts';
import { ColumnFilter, VizBar, useSessionView, useViewInteractions } from 'vizfootprint-ui';

export default function Example({ view }: ExampleProps) {
  const { columns } = useSessionView(view);
  const filter = useViewInteractions(view, 'filter');
  const chart = useViewInteractions(view, 'drinks');
  return (
    <>
      <ColumnFilter columns={columns['orders'] ?? []} onEmit={filter.onEmit} />
      <VizBar viewId="drinks" field="drink" height={200} ariaLabel="Orders by drink" data={countBy('drink', chart.keep)} />
    </>
  );
}
