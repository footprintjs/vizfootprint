/** The names the live section uses for its question and its two charts. */
export const QUESTION = 'Which airline is late less often?';

export const SHARE = 'share';
export const FLOWN = 'flown';
export type ChartId = typeof SHARE | typeof FLOWN;

export const TITLES: Readonly<Record<ChartId, string>> = { [SHARE]: 'Share of flights delayed', [FLOWN]: 'Number of flights' };

const INK: Readonly<Record<string, string>> = { Alaska: 'var(--first)', 'America West': 'var(--second)' };
export const inkOf = (airline: string) => INK[airline] ?? 'var(--fg-faint)';
