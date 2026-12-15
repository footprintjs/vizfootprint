import { storeFor, type DashboardContext } from '../chartContext/store.js';
import type { DashboardSnapshot } from '../chartContext/types.js';

/** Declare required views before loading lazy renderers. Release the group when the layout changes. */
export function expectDashboardCharts(context: DashboardContext, views: readonly string[]): () => void {
  return storeFor(context).expectCharts(views);
}

/** A non-React dashboard owner replaces the whole position. A new dataset requires a full read. */
export function setDashboardPosition(
  context: DashboardContext, { cursor, dataVersion }: Pick<DashboardSnapshot, 'cursor' | 'dataVersion'>,
): void {
  storeFor(context).setPosition({ cursor, dataVersion });
}
