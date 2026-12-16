import { createViewLocators } from 'vizfootprint-ui';
import type { ViewLookup } from 'vizfootprint-ui/pointer';

// show
export const locators = createViewLocators(['share', 'flown']);
const x = { share: 'airline', flown: 'airport' };

export const views: ViewLookup = (viewId) => {
  const locate = locators.get(viewId);
  if (!locate) return undefined;
  return {
    locate,
    // The element the chart is drawn in.
    element: `[data-chart="${viewId}"]`,
    shows: { x: x[viewId as keyof typeof x] },
    bands: ['x'],
  };
};
// end
