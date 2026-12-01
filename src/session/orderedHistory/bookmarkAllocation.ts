import { BOOKMARK_ID_PREFIX, raiseMinted } from '../../def/recordIds.js';
import type { Entry } from './types.js';

/** The dashboard can spend numbers outside this session. Visible evidence is only a lower bound. */
export function validateBookmarkCounter(counter: unknown, entries: readonly Entry[], bookmarks: readonly {id: string}[]): number {
  if (typeof counter !== 'number' || !Number.isSafeInteger(counter) || counter < 0 || counter >= Number.MAX_SAFE_INTEGER) {
    throw new Error('checkpoint bookmark allocation counter is unavailable');
  }
  const observed = { minted: 0 };
  for (const row of entries) {
    if (row.kind === 'bookmark') raiseMinted(BOOKMARK_ID_PREFIX, [row.bookmark], observed);
  }
  for (const bookmark of bookmarks) raiseMinted(BOOKMARK_ID_PREFIX, [bookmark.id], observed);
  if (counter < observed.minted) throw new Error('checkpoint bookmark allocation counter precedes an observed ID');
  return counter;
}
