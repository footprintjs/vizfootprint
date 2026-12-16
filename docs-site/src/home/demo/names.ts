/** The names the live section uses for its question and its two charts. */
export const QUESTION = 'Which airline is late less often?';

export const SHARE = 'share';
export const FLOWN = 'flown';
export type ChartId = typeof SHARE | typeof FLOWN;

export const TITLES: Readonly<Record<ChartId, string>> = { [SHARE]: 'Share of flights delayed', [FLOWN]: 'Number of flights' };

/** A bookmark's name is used once in a session, so an answer kept again on another path gets a number. */
export function numbered(name: string, used: readonly string[]): string {
  let n = 1;
  let free = name;
  while (used.includes(free)) free = `${name} (${++n})`;
  return free;
}
/** The name without that number. */
export const plain = (name: string) => name.replace(/ \(\d+\)$/, '');

const INK: Readonly<Record<string, string>> = { Alaska: 'var(--first)', 'America West': 'var(--second)' };
export const inkOf = (airline: string) => INK[airline] ?? 'var(--fg-faint)';
