/** The cafe's average waits in minutes, as the floor above tells them. */
import { countBy } from '../gallery/cafe.ts';
import { DRINKS } from '../home/floor/script.ts';

export interface Row { readonly category: string; readonly count: number }
export const WAITS: readonly Row[] = DRINKS.map(([category, , count]) => ({ category, count }));
/** How many orders each shop has, of one drink or of all. */
export const byShop = (drink?: string): readonly Row[] => countBy('shop', (row) => !drink || row.drink === drink) as readonly Row[];
