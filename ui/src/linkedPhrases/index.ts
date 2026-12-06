/**
 * linkedPhrases/ — words linked to the charts both ways, through the one hover
 * owner (`../charts/hover`): the dashboard's one hover (`dashboardHover.ts`),
 * the rows each cited saved selection holds (`savedRows.ts`), what a phrase
 * lights and says (`phraseRows.ts`) and one text's voice (`useLinkedPhrases.ts`).
 * See README.md.
 */
export { createDashboardHover, useDashboardHover } from './dashboardHover.js';
export type { DashboardHover, HoverKeys } from './dashboardHover.js';
export { useSavedRows, usePhraseLinking, savedRowsWhen } from './savedRows.js';
export type { PhraseLinking, SavedRowsSource } from './savedRows.js';
export { phraseRows, filteredWords, pointedWords } from './phraseRows.js';
export type { PhraseRows } from './phraseRows.js';
export { useLinkedPhrases, bothHandlers } from './useLinkedPhrases.js';
export type { LinkedPhrase } from './useLinkedPhrases.js';
