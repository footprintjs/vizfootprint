/** What the snippets stand on: the flight rows, and a stand-in for a page that is not there when the checks run. */
import type { ViewLookup } from 'vizfootprint-ui/pointer';
import { ROWS, flightBars } from '../home/demo/bars.ts';

export const rows = ROWS.map((row) => ({ ...row }));
export const bars = (keep: (row: Readonly<Record<string, unknown>>) => boolean) => flightBars(keep);

/** On a real page this answers where each chart is. With no page there is nothing to show, and the step still lands. */
export const views: ViewLookup = () => undefined;
