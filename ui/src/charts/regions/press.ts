import { slotValues } from '../../primitives/slotValues.js';
import { keyLike } from '../../contract/rowValues.js';
import type { RegionDatum } from '../VizMap.js';

/** Said when the rows hold no key for a region: its name alone cannot say which kind of value the column holds. */
export const REGION_WITHOUT_ROWS = 'no row on this map names that region, so nothing was selected';
/** Said when one region stands for several keys, such as `7` and `"7"`. */
export const REGION_WITH_SEVERAL_KEYS = 'the rows name that region by more than one value, so nothing was selected. Give the region one key in the data to select it';

/**
 * What a press on a region sends: the key its rows hold (`slotValues`, the one owner). A region already held can
 * always be pressed again to release it, also after its rows were filtered away. With no rows left at all, the
 * held values say what kind of key the column holds (`true` held, so the region "false" is `false`); with nothing
 * held either, the name is sent as it is.
 */
export function regionPress(region: string, data: readonly RegionDatum[], held: readonly unknown[]): { readonly value: unknown } | { readonly note: string } {
  const values = data.length === 0 ? [] : slotValues([region], data.map((datum) => ({ name: datum.region, cell: datum.cell })));
  if (values.length === 1) return { value: values[0] };
  const own = held.find((value) => String(value) === region);
  if (own !== undefined) return { value: own };
  const key = data.length > 0 ? undefined : held.length === 0 ? region : keyLike(region, held);
  if (key !== undefined) return { value: key };
  return { note: values.length === 0 ? REGION_WITHOUT_ROWS : REGION_WITH_SEVERAL_KEYS };
}
