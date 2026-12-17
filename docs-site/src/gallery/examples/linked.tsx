import type { ExampleProps } from '../cafe.ts';
import { VizBar, VizHistogram, useViewInteractions } from 'vizfootprint/ui';
import { countBy, waitBins } from '../cafe.ts';

export default function Example({ view }: ExampleProps) {
  const drinks = useViewInteractions(view, 'drinks');
  const shops = useViewInteractions(view, 'shops');
  const waits = useViewInteractions(view, 'waits');
  // Nothing else is needed. `keep` already knows what the other charts picked.
  return (
    <div className="side-by-side">
      <VizBar viewId="drinks" field="drink" height={230} ariaLabel="Orders by drink" data={countBy('drink', drinks.keep)} selection={drinks.selection} onEmit={drinks.onEmit} />
      <VizBar viewId="shops" field="shop" height={230} ariaLabel="Orders by shop" data={countBy('shop', shops.keep)} selection={shops.selection} onEmit={shops.onEmit} />
      <VizHistogram viewId="waits" field="wait" height={230} ariaLabel="Wait, in minutes" data={waitBins(waits.keep)} selection={waits.selection} onEmit={waits.onEmit} />
    </div>
  );
}
