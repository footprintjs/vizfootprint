import type { ExampleProps } from '../cafe.ts';
import { VizBoxPlot, useViewInteractions } from 'vizfootprint-ui';
import { waitBoxes } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'waits');
  return (
    <VizBoxPlot
      viewId="waits"
      xField="drink"
      yField="wait"
      ariaLabel="Wait by drink, in minutes"
      data={waitBoxes(chart.keep)}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
