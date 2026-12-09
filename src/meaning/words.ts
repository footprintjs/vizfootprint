/**
 * The one owner of the label's wording. A declared meaning is the app's
 * statement of what an act does to the data: not something the record proves
 * and not a reason a person had. Every surface that shows one says so alike.
 */
import type { DeclaredMeaning } from './types.js';

/** The words that open every declared meaning a surface shows. */
export const DECLARED_BY_THE_APP = 'Declared by the app:';

/** A declared meaning in words, labelled as the app's: `Declared by the app: …`. */
export function meaningWords(meaning: DeclaredMeaning): string {
  return `${DECLARED_BY_THE_APP} ${meaning.means}`;
}
