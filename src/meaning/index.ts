/**
 * `vizfootprint/meaning` — what each kind of act on each view means for the
 * data, in the app's words. The app writes the table beside its dashboard
 * definition; `readMeanings` checks it against the views and answers lookups
 * in both directions. Free of the session: it takes the few view facts it
 * needs as a plain shape (`ViewActs`, which `ViewInfo` satisfies). See
 * `./README.md`.
 */
export { readMeanings } from './readMeanings.js';
export { isServedMeanings } from './serve.js';
export { meaningWords, DECLARED_BY_THE_APP } from './words.js';
export { MEANING_MAX_CHARACTERS, MEANINGS_MAX_ROWS, PHRASE_MAX_CHARACTERS, PHRASES_MAX } from './bounds.js';
export { MEANINGS_MAX_PROBLEMS } from './problems.js';
export { HINTED_ROWS } from './nearest.js';
export type {
  ActMeaning,
  DeclaredMeaning,
  Meanings,
  MeaningsResult,
  UndeclaredAct,
  ViewActs,
  ViewKindMeaning,
} from './types.js';
