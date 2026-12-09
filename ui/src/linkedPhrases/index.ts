/**
 * linkedPhrases/ — words linked to the charts both ways, through the one hover
 * owner (`../charts/hover`): the dashboard's one hover (`dashboardHover.ts`),
 * the rows each cited saved selection holds (`savedRows.ts`), what a phrase
 * lights and says (`phraseRows.ts`), one text's voice (`useLinkedPhrases.ts`)
 * and the table each view draws (`viewTable.ts`).
 * See README.md.
 */
export { createDashboardHover, useDashboardHover, useDashboardPin } from './dashboardHover.js';
export type { DashboardHover, HoverPin } from './dashboardHover.js';
export { attentionOf } from './attention.js';
export { useSavedRows, usePhraseLinking, savedRowsWhen } from './savedRows.js';
export type { PhraseLinking, SavedRowsSource } from './savedRows.js';
export { phraseRows, drawnWords, filteredWords, partlyWords, pointedWords } from './phraseRows.js';
export type { PhraseRows } from './phraseRows.js';
export { useLinkedPhrases, bothHandlers } from './useLinkedPhrases.js';
export { viewTableOf } from './viewTable.js';
export type { LinkedPhrase, LinkedPhrasesOptions, PhrasePin } from './useLinkedPhrases.js';
