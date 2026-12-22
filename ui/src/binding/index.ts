/** A plain JavaScript producer for the same context that React charts consume. */
export { createDashboardContext, type DashboardContext, type DashboardUpdate } from '../chartContext/store.js';
export type { DashboardContextOptions, DashboardSnapshot, ChartDescription, ChartChannel } from '../chartContext/types.js';
export { applyDashboardUpdate } from '../chartContext/apply.js';
export type { MarkFrame, MarkScreen, ScreenMark } from '../contract/locate.js';
export { bindChartContext, type ChartBindingOptions } from './bind.js';
export { expectDashboardCharts, setDashboardPosition } from './position.js';
export type { BoundDescription, ChartContextAdapter, ContextSink } from './types.js';
export { networkSurface, type NetworkSurface, type NetworkSurfaceFrame, type NetworkSurfaceOptions, type NetworkSurfaceState } from './network/surface.js';
export { networkDescription } from './network/description.js';
export { networkSelected } from './network/chosen.js';
export { networkNotes } from './network/words.js';
export type { NetworkFrame } from './network/frame.js';
export { selectionForView } from '../contract/selection/view.js';
