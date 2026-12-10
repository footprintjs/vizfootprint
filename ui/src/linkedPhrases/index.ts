/**
 * linkedPhrases/ — words linked to the charts both ways, through the one hover
 * owner (`../charts/hover`): the dashboard's one hover (`dashboardHover.ts`),
 * the rows each cited saved selection holds (`savedRows.ts`) and each cited
 * step selects (`momentRows.ts`), what a phrase
 * lights and says (`phraseRows.ts`), one text's voice (`useLinkedPhrases.ts`),
 * which refs of some words cite what is lit now (`litRefs.ts`), a citation's
 * one element (`citedLinkProps.ts`, `CitedLink.tsx`) and the table each view draws
 * (`viewTable.ts`).
 * See README.md.
 */
export { createDashboardHover, useDashboardHover, useDashboardPin } from './dashboardHover.js';
export type { DashboardHover, HoverPin } from './dashboardHover.js';
export { attentionOf } from './attention.js';
export { useSavedRows, usePhraseLinking, savedRowsWhen } from './savedRows.js';
export { useMomentRows } from './momentRows.js';
export type { MomentRows } from './momentRows.js';
export type { PhraseLinking, SavedRowsSource } from './savedRows.js';
export { phraseRows, phraseMark, drawnWords, filteredWords, partlyWords, pointedWords } from './phraseRows.js';
export { litRefs } from './litRefs.js';
export type { LitNow, LitRef } from './litRefs.js';
export { citedLink, citedLinkTag, ROWS_BEING_READ } from './citedLinkProps.js';
export type { CitedLinkKind, CitedLinkParts, CitedLinkProps, CitedTarget } from './citedLinkProps.js';
export { CitedLink } from './CitedLink.js';
export type { CitedLinkComponentProps } from './CitedLink.js';
export type { PhraseRows } from './phraseRows.js';
export { useLinkedPhrases, bothHandlers } from './useLinkedPhrases.js';
export { viewTableOf } from './viewTable.js';
export type { LinkedPhrase, LinkedPhrasesOptions, PhrasePin } from './useLinkedPhrases.js';
