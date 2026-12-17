import { countBy, type ExampleProps } from '../cafe.ts';
import { useContext, useMemo } from 'react';
import { ContextOf } from '../contextOf.ts';
import { VizBar, useViewInteractions } from 'vizfootprint/ui';
import { ChartAccess, createChartAccess } from 'vizfootprint/ui/accessibility';

export default function Example({ view }: ExampleProps) {
  const context = useContext(ContextOf)!; // the dashboard's own context
  const access = useMemo(() => createChartAccess(context, { viewId: 'drinks', unit: 'orders' }), [context]);
  const chart = useViewInteractions(view, 'drinks');
  return (
    <>
      <VizBar
        viewId="drinks" field="drink" height={200} ariaLabel="Orders by drink"
        markScreen={access.screen}
        data={countBy('drink', chart.keep)}
        selection={chart.selection} onEmit={chart.onEmit}
      />
      <ChartAccess access={access} announce />
    </>
  );
}
