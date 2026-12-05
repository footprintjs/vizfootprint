import { isEarlierSourceVersion } from '../earlier/index.js';

export { isEarlierSourceVersion as isLegacySourceVersion } from '../earlier/index.js';

/** Compare source stamps. Replay can display an old stamp but cannot use it to judge identity. */
export function compareSourceVersions(first: string | null | undefined, second: string | null | undefined): 'same' | 'different' | 'not-judged' {
  if (isEarlierSourceVersion(first) || isEarlierSourceVersion(second)) return 'not-judged';
  return first === second ? 'same' : 'different';
}
