/**
 * HOW A KEY OF THE STATE IS SPELLED. One owner: the fold writes these keys (`./fold.ts`), and whoever asks a fold or a
 * record for one of them asks by the same spelling (`../record/`).
 */

/** What is picked in one view, or on one layer of it. */
export const selectionKey = (viewId: string): string => `selection:${viewId}`;
/** Which column one channel of a view shows. */
export const encodingKey = (viewId: string, channel: string): string => `encoding:${viewId}:${channel}`;
/** One link between two views. */
export const linkKey = (edgeId: string): string => `link:${edgeId}`;
/** The words in one slot of a view, of the dashboard or of a note; `<slot>:proposal` holds the draft beside them. */
export const proseKey = (viewId: string, slot: string): string => `prose:${viewId}:${slot}`;
/** The last run of one calculation. */
export const analysisKey = (analysisId: string): string => `analysis:${analysisId}`;
