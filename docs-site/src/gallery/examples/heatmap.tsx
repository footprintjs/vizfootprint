import type { ExampleProps } from '../cafe.ts';
import { VizHeatmap, useViewInteractions } from 'vizfootprint-ui';
import { hourCells } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'shops');
  return (
    <VizHeatmap
      viewId="shops"
      xField="hour"
      yField="shop"
      ariaLabel="Orders by shop and hour"
      data={hourCells(chart.keep)}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
