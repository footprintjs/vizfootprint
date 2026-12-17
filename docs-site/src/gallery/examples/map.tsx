import type { ExampleProps } from '../cafe.ts';
import { VizMap, useViewInteractions } from 'vizfootprint/ui';
import { countBy, town } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'shops');
  return (
    <VizMap
      viewId="shops"
      geo={town}
      coordinates="planar"
      regionField="shop"
      valueLabel="Orders"
      ariaLabel="Orders by part of town"
      data={countBy('shop', chart.keep).map(({ category, count }) => ({
        region: category, value: count,
      }))}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
