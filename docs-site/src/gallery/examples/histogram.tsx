import type { ExampleProps } from '../cafe.ts';
import { VizHistogram, useViewInteractions } from 'vizfootprint-ui';
import { waitBins } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'waits');
  return (
    <VizHistogram
      viewId="waits"
      field="wait"
      ariaLabel="How long people wait, in minutes"
      data={waitBins(chart.keep)}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
