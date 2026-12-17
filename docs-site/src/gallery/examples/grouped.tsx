import type { ExampleProps } from '../cafe.ts';
import { VizBar, useViewInteractions } from 'vizfootprint/ui';
import { countBy } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'shops');
  return (
    <VizBar
      viewId="shops"
      field="shop"
      groupField="drink"
      ariaLabel="Orders by shop and drink"
      data={countBy('shop', chart.keep, 'drink')}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
