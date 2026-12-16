/** The cafe's average waits in minutes, as the floor above tells them. */
import { DRINKS } from '../home/floor/script.ts';

export interface Row { readonly category: string; readonly count: number }
export const WAITS: readonly Row[] = DRINKS.map(([category, , count]) => ({ category, count }));
