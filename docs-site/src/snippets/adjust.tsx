import { VizBar, useViewInteractions } from 'vizfootprint/ui';
import { bars } from './rows.ts';
import { view } from './view.ts';

// show
export function NumberOfFlights() {
  const chart = useViewInteractions(view, 'flown');
  return (
    <VizBar
      viewId="flown"
      field="airport"
      groupField="airline"
      data={bars(chart.keep)}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
// end
