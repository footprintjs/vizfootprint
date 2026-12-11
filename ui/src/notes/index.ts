/** The Text tool: a note on the dashboard as a cockpit cell, with links to what the session holds. See ./README.md. */
export { NoteCell, noteRecord } from './NoteCell.js';
export type { NoteCellProps, NoteSaveOutcome } from './NoteCell.js';
export { linkablesOf, mentionWorldOf, bracketSafe, RECENT_COMMITS } from './linkables.js';
export type { Linkable } from './linkables.js';
// who wrote a note, in words: the cell's tags and the story's line read the same words
export { analystTag, modelTag, noteAuthorName, noteByline, sameAuthor, slotsByline } from './byline.js';
export type { NoteAuthor } from './byline.js';
