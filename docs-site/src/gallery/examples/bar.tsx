import type { ExampleProps } from '../cafe.ts';
import { VizBar, useViewInteractions } from 'vizfootprint/ui';
import { countBy } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'drinks');
  return (
    <VizBar
      viewId="drinks"
      field="drink"
      ariaLabel="Orders by drink"
      data={countBy('drink', chart.keep)}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
