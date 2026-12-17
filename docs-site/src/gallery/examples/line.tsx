import type { ExampleProps } from '../cafe.ts';
import { VizLine, useViewInteractions } from 'vizfootprint/ui';
import { colourOf, waitByDay } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'days');
  return (
    <VizLine
      viewId="days"
      encoding={{ x: 'day', y: 'wait', color: 'shop' }}
      selectSeries
      colorOf={colourOf}
      ariaLabel="Mean wait by day, in minutes"
      data={waitByDay(chart.keep, ['North', 'South', 'East'])}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
